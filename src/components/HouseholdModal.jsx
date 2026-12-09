import { useEffect, useRef, useState } from 'react';
import { Copy, LogOut, MessageCircle, UserMinus, X } from 'lucide-react';
import { loadAppData } from '../services/storage';
import { hasLocalContent } from '../utils/mergeData';
import useDialog from '../hooks/useDialog';
import { createInvite, listMembers, removeMember, renameHousehold, setHouseholdMode, setMemberRole } from '../services/cloud';

const ROLES = { admin: 'Administrador', member: 'Miembro', viewer: 'Solo ver' };

export default function HouseholdModal({ cloud, onClose, onImportLocal }) {
  const [members, setMembers] = useState(null);
  const [error, setError] = useState('');
  const [invite, setInvite] = useState(null);
  const [inviteRole, setInviteRole] = useState('member');
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState(cloud.name);
  const closeRef = useRef(null);
  const dialogRef = useDialog({ onClose, initialFocusRef: closeRef });
  const isAdmin = cloud.role === 'admin';
  const [localCount] = useState(() => (hasLocalContent(loadAppData()) ? 1 : 0));
  const [importStep, setImportStep] = useState('idle'); // idle | confirm | done
  const [importResult, setImportResult] = useState(null);
  const canImport = cloud.role !== 'viewer' && onImportLocal && localCount > 0;

  useEffect(() => {
    let cancelled = false;
    listMembers(cloud.householdId)
      .then((m) => !cancelled && setMembers(m))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [cloud.householdId]);

  const run = async (fn) => {
    setError('');
    try {
      await fn();
      setMembers(await listMembers(cloud.householdId));
    } catch (e) {
      setError(e.message);
    }
  };

  const makeInvite = async () => {
    setError('');
    setCopied(false);
    try {
      const { token } = await createInvite(cloud.householdId, inviteRole);
      setInvite(`${window.location.origin}${window.location.pathname}?invite=${token}`);
    } catch (e) {
      setError(e.message);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
    } catch {
      setError('No se pudo copiar. Selecciona el link y cópialo a mano.');
    }
  };

  const leave = () =>
    run(async () => {
      await removeMember(cloud.householdId, cloud.userId);
      cloud.onLeft();
    });

  return (
    <div className="modal-backdrop">
      <div ref={dialogRef} className="modal-card" role="dialog" aria-modal="true" aria-labelledby="hh-modal-title">
        <div className="modal-header">
          <h2 id="hh-modal-title">Hogar</h2>
          <button ref={closeRef} type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="form-grid">
          {isAdmin ? (
            <div>
              <label className="field-label" htmlFor="hh-rename">
                Nombre del hogar
              </label>
              <div className="inline-field">
                <input id="hh-rename" className="input-field" value={name} onChange={(e) => setName(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!name.trim() || name.trim() === cloud.name}
                  onClick={() =>
                    run(async () => {
                      await renameHousehold(cloud.householdId, name.trim());
                      cloud.onRenamed();
                    })
                  }
                >
                  Guardar
                </button>
              </div>
            </div>
          ) : (
            <p>
              <strong>{cloud.name}</strong> · tu rol: {ROLES[cloud.role]}
            </p>
          )}

          {isAdmin && (
            <div>
              <label className="field-label" htmlFor="hh-mode">
                Cómo usan este hogar
              </label>
              <select
                id="hh-mode"
                className="input-field"
                value={cloud.mode}
                onChange={(e) =>
                  run(async () => {
                    await setHouseholdMode(cloud.householdId, e.target.value);
                    cloud.onRenamed();
                  })
                }
              >
                <option value="family">En familia o en pareja (vista completa)</option>
                <option value="solo">Una sola persona (vista simple)</option>
              </select>
            </div>
          )}

          {cloud.households.length > 1 && (
            <div>
              <label className="field-label" htmlFor="hh-switch">
                Cambiar de hogar
              </label>
              <select id="hh-switch" className="input-field" value={cloud.householdId} onChange={(e) => cloud.onSwitch(e.target.value)}>
                {cloud.households.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <h3 className="balance-title">Miembros</h3>
            {members === null ? (
              <p role="status">Cargando…</p>
            ) : (
              <ul className="member-list">
                {members.map((m) => {
                  const me = m.user_id === cloud.userId;
                  return (
                    <li key={m.user_id}>
                      <span>
                        {m.display_name || 'Sin nombre'}
                        {me && ' (tú)'}
                      </span>
                      {isAdmin ? (
                        <span className="member-actions">
                          <label className="sr-only" htmlFor={`role-${m.user_id}`}>
                            Rol de {m.display_name || 'miembro'}
                          </label>
                          <select
                            id={`role-${m.user_id}`}
                            className="input-field"
                            value={m.role}
                            onChange={(e) => run(() => setMemberRole(cloud.householdId, m.user_id, e.target.value))}
                          >
                            {Object.entries(ROLES).map(([v, l]) => (
                              <option key={v} value={v}>
                                {l}
                              </option>
                            ))}
                          </select>
                          {!me && (
                            <button
                              type="button"
                              className="btn-icon danger"
                              aria-label={`Quitar a ${m.display_name || 'este miembro'} del hogar`}
                              onClick={() => run(() => removeMember(cloud.householdId, m.user_id))}
                            >
                              <UserMinus size={15} aria-hidden="true" />
                            </button>
                          )}
                        </span>
                      ) : (
                        <span className="badge badge-category">{ROLES[m.role]}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {isAdmin && (
            <div>
              <h3 className="balance-title">Invitar a alguien</h3>
              <div className="inline-field">
                <label className="sr-only" htmlFor="inv-role">
                  Rol de la invitación
                </label>
                <select id="inv-role" className="input-field" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                  <option value="member">Miembro (agrega y edita)</option>
                  <option value="viewer">Solo ver</option>
                </select>
                <button type="button" className="btn btn-primary" onClick={makeInvite}>
                  Crear link
                </button>
              </div>
              {invite && (
                <div className="invite-box">
                  <label className="sr-only" htmlFor="inv-link">
                    Link de invitación
                  </label>
                  <input id="inv-link" className="input-field" readOnly value={invite} onFocus={(e) => e.target.select()} />
                  <div className="inline-field">
                    <button type="button" className="btn btn-secondary" onClick={copy}>
                      <Copy size={15} aria-hidden="true" />
                      {copied ? '¡Copiado!' : 'Copiar'}
                    </button>
                    <a
                      className="btn btn-secondary"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={`https://wa.me/?text=${encodeURIComponent(`Únete a «${cloud.name}» en Gastos del Hogar: ${invite}`)}`}
                    >
                      <MessageCircle size={15} aria-hidden="true" />
                      Enviar por WhatsApp
                      <span className="sr-only"> (se abre en una pestaña nueva)</span>
                    </a>
                  </div>
                  <p className="split-hint">El link vence en 7 días.</p>
                </div>
              )}
            </div>
          )}

          {canImport && (
            <div>
              <h3 className="balance-title">Datos de este dispositivo</h3>
              {importStep === 'done' ? (
                <p role="status">
                  Listo: se agregaron {importResult.people} {importResult.people === 1 ? 'persona' : 'personas'},{' '}
                  {importResult.expenses} {importResult.expenses === 1 ? 'gasto' : 'gastos'} y {importResult.debts}{' '}
                  {importResult.debts === 1 ? 'cuenta' : 'cuentas'} a «{cloud.name}».
                </p>
              ) : (
                <>
                  <p className="split-hint">
                    Tienes datos guardados solo en este dispositivo (de cuando usabas la app sin cuenta). Puedes sumarlos a
                    este hogar: no se borra ni se cambia nada de lo que ya hay, y si lo repites no se duplica.
                  </p>
                  {importStep === 'confirm' ? (
                    <div className="home-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setImportResult(onImportLocal());
                          setImportStep('done');
                        }}
                      >
                        Sí, subir a «{cloud.name}»
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => setImportStep('idle')}>
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={() => setImportStep('confirm')}>
                      Subir los datos de este dispositivo
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={leave}>
              Salir de este hogar
            </button>
            <button type="button" className="btn btn-primary" onClick={cloud.onSignOut}>
              <LogOut size={15} aria-hidden="true" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
