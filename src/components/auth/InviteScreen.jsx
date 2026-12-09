import { useEffect, useState } from 'react';
import { acceptInvite, previewInvite } from '../../services/cloud';
import AuthShell from './AuthShell';

const ROLE_TEXT = { member: 'Miembro (puede agregar y editar)', viewer: 'Solo ver' };

export default function InviteScreen({ token, defaultName, onAccepted, onCancel }) {
  const [state, setState] = useState({ status: 'loading' });
  const [displayName, setDisplayName] = useState(defaultName || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    previewInvite(token)
      .then((p) => !cancelled && setState(p ? { status: 'ok', preview: p } : { status: 'invalid' }))
      .catch(() => !cancelled && setState({ status: 'invalid' }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      const hid = await acceptInvite(token, displayName.trim());
      onAccepted(hid);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (state.status === 'loading') {
    return (
      <AuthShell title="Invitación">
        <p role="status">Revisando la invitación…</p>
      </AuthShell>
    );
  }
  if (state.status === 'invalid') {
    return (
      <AuthShell title="Invitación no válida" subtitle="El link venció, fue revocado o ya se usó. Pide uno nuevo a quien te invitó.">
        <button type="button" className="btn btn-primary" onClick={onCancel}>
          Continuar
        </button>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={`Únete a «${state.preview.household_name}»`} subtitle={`Entrarás como: ${ROLE_TEXT[state.preview.role] || state.preview.role}.`}>
      <div className="auth-form">
        <div>
          <label className="field-label" htmlFor="inv-name">
            Tu nombre
          </label>
          <input id="inv-name" className="input-field" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary" onClick={accept} disabled={busy}>
          {busy ? 'Entrando…' : 'Unirme al hogar'}
        </button>
        <button type="button" className="btn-link auth-switch" onClick={onCancel}>
          Ahora no
        </button>
      </div>
    </AuthShell>
  );
}
