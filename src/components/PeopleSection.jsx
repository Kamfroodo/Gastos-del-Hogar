import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, ImageOff, Pencil, Trash2, UserPlus, Users, X } from 'lucide-react';
import { formatCLP } from '../utils/format';
import BalanceCard from './BalanceCard';
import MoneyInput from './MoneyInput';

export default function PeopleSection({
  people,
  contributions,
  totalIncome,
  expenseTotals,
  shares,
  balance,
  onCopyPrevContributions,
  onAddPerson,
  onRenamePerson,
  onSetAvatar,
  onDeletePerson,
  onUpdateContribution,
}) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  // Al terminar de editar, el foco vuelve al botón "Editar" de esa persona.
  const refocusEditFor = useRef(null);
  const editInputRef = useRef(null);

  // Al empezar a editar, el foco pasa al campo de nombre (el elemento se acaba de montar).
  useEffect(() => {
    if (editingId !== null) editInputRef.current?.focus();
  }, [editingId]);

  useEffect(() => {
    if (editingId === null && refocusEditFor.current) {
      document.getElementById(`edit-person-${refocusEditFor.current}`)?.focus();
      refocusEditFor.current = null;
    }
  }, [editingId]);

  const cancelEdit = (id) => {
    refocusEditFor.current = id;
    setEditingId(null);
    setEditingName('');
  };

  // Reparto de los gastos del mes en proporción a lo que aporta cada persona.
  const canSplit = totalIncome > 0 && expenseTotals.total > 0;
  const totalShares = shares.total;
  const pendingShares = shares.pending;

  const handleAdd = (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddPerson(trimmed);
    setNewName('');
  };

  const startEdit = (person) => {
    setEditingId(person.id);
    setEditingName(person.name);
  };

  const confirmEdit = (id) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenamePerson(id, trimmed);
    }
    cancelEdit(id);
  };

  return (
    <section className="card" aria-label="Personas que aportan">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Users size={18} className="icon-accent" aria-hidden="true" />
            Personas que aportan
          </h2>
          <p className="card-subtitle">
            Registra el ingreso mensual de cada integrante; los gastos se reparten según lo que
            aporta cada uno
          </p>
        </div>

        {people.length > 0 && (
          <button
            type="button"
            className="btn btn-soft"
            onClick={onCopyPrevContributions}
            title="Copia sueldos e ingresos del mes anterior a quienes aún no tienen este mes"
          >
            <Copy size={15} aria-hidden="true" />
            Copiar aportes del mes anterior
          </button>
        )}
      </div>

      <form className="person-add-form" onSubmit={handleAdd}>
        <input
          id="new-person-input"
          type="text"
          className="input-field"
          placeholder="Nombre de la persona..."
          aria-label="Nombre de la nueva persona"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          <UserPlus size={15} aria-hidden="true" />
          Agregar
        </button>
      </form>

      {people.length === 0 ? (
        <div className="empty-state">
          Aún no hay personas registradas. Agrega a quienes aportan al hogar para calcular ingresos y porcentajes.
        </div>
      ) : (
        <div className="people-list">
          {totalIncome > 0 && expenseTotals.total === 0 && (
            <p className="split-hint">
              Cuando ingreses montos en los gastos, aquí verás cuánto le corresponde a cada uno.
            </p>
          )}
          {totalIncome === 0 && (
            <p className="split-hint">
              Ingresa los sueldos para ver cuánto le corresponde pagar a cada persona.
            </p>
          )}
          {people.map((person) => {
            const c = contributions[person.id] || { salary: 0, other: 0 };
            const personTotal = (Number(c.salary) || 0) + (Number(c.other) || 0);
            const sharePct =
              totalIncome > 0 ? Math.round((personTotal / totalIncome) * 1000) / 10 : 0;

            return (
              <div key={person.id} className="person-card">
                <div className="person-top">
                  {editingId === person.id ? (
                    <div style={{ display: 'flex', gap: '6px', flex: 1 }}>
                      <input
                        type="text"
                        className="input-field"
                        aria-label={`Nombre de ${person.name}`}
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') confirmEdit(person.id);
                          if (e.key === 'Escape') cancelEdit(person.id);
                        }}
                        ref={editInputRef}
                      />
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => confirmEdit(person.id)}
                        aria-label="Guardar nombre"
                      >
                        <Check size={16} className="icon-success" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => cancelEdit(person.id)}
                        aria-label="Cancelar edición"
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="person-name-wrap">
                        <label className="avatar-button" title="Cambiar foto">
                          <span className="avatar-circle" aria-hidden="true">
                            {person.avatar ? (
                              <img src={person.avatar} alt="" width="44" height="44" />
                            ) : (
                              person.name.charAt(0).toUpperCase()
                            )}
                            <span className="avatar-badge">
                              <Camera size={11} />
                            </span>
                          </span>
                          <span className="sr-only">Cambiar foto de {person.name}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) onSetAvatar(person.id, file);
                            }}
                          />
                        </label>
                        <span>{person.name}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '2px' }}>
                        {person.avatar && (
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => onSetAvatar(person.id, null)}
                            title="Quitar foto"
                            aria-label={`Quitar foto de ${person.name}`}
                          >
                            <ImageOff size={14} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          id={`edit-person-${person.id}`}
                          type="button"
                          className="btn-icon"
                          onClick={() => startEdit(person)}
                          title="Editar nombre"
                          aria-label={`Editar ${person.name}`}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          id={`del-person-${person.id}`}
                          type="button"
                          className="btn-icon danger"
                          onClick={() => onDeletePerson(person.id)}
                          title="Eliminar persona"
                          aria-label={`Eliminar ${person.name}`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="person-inputs">
                  <div>
                    <label className="field-label" htmlFor={`sal-${person.id}`}>
                      Sueldo (CLP)
                    </label>
                    <MoneyInput
                      id={`sal-${person.id}`}
                      className="input-field"
                      placeholder="0"
                      value={c.salary}
                      onChange={(amount) => onUpdateContribution(person.id, 'salary', amount)}
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor={`oth-${person.id}`}>
                      Otro ingreso (CLP)
                    </label>
                    <MoneyInput
                      id={`oth-${person.id}`}
                      className="input-field"
                      placeholder="0"
                      value={c.other}
                      onChange={(amount) => onUpdateContribution(person.id, 'other', amount)}
                    />
                  </div>
                </div>

                <div className="person-footer">
                  <div className="person-share-row">
                    <span>Aporte total: {formatCLP(personTotal)}</span>
                    <span className="share-pct">{sharePct}% del total</span>
                  </div>
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-label={`Participación de ${person.name} en el ingreso total`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, sharePct)}
                    aria-valuetext={`${sharePct}%`}
                  >
                    <div
                      className="progress-fill progress-fill--primary"
                      style={{ width: `${Math.min(100, sharePct)}%` }}
                    />
                  </div>
                </div>

                {canSplit && personTotal > 0 && (
                  <dl className="person-split">
                    <div>
                      <dt>Parte de los gastos</dt>
                      <dd>{formatCLP(totalShares[person.id])}</dd>
                    </div>
                    <div>
                      <dt>Falta pagar</dt>
                      <dd>{formatCLP(pendingShares[person.id])}</dd>
                    </div>
                    <div>
                      <dt>Le queda libre</dt>
                      <dd className={personTotal - totalShares[person.id] < 0 ? 'is-negative' : ''}>
                        {formatCLP(personTotal - totalShares[person.id])}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            );
          })}
        </div>
      )}

      {people.length >= 2 && <BalanceCard balance={balance} />}
    </section>
  );
}
