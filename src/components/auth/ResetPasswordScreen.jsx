import { useState } from 'react';
import { supabase } from '../../services/supabase';
import AuthShell from './AuthShell';

const MIN = 8;

const friendly = (m = '') => {
  if (/different from the old/i.test(m)) return 'La contraseña nueva debe ser distinta de la anterior.';
  if (/password/i.test(m)) return `La contraseña debe tener al menos ${MIN} caracteres.`;
  if (/session|jwt|expired/i.test(m)) return 'El enlace venció. Pide uno nuevo desde «¿Olvidaste tu contraseña?».';
  return 'No se pudo cambiar la contraseña. Inténtalo de nuevo.';
};

/** Se muestra al volver del enlace del correo: elegir la contraseña nueva. */
export default function ResetPasswordScreen({ onDone }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const mismatch = again.length > 0 && password !== again;
  const valid = password.length >= MIN && password === again;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setError('');
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) setError(friendly(err.message));
    else onDone();
  };

  return (
    <AuthShell title="Elige una contraseña nueva" subtitle={`Mínimo ${MIN} caracteres.`}>
      <form onSubmit={submit} className="auth-form" noValidate>
        <div>
          <label className="field-label" htmlFor="new-password">
            Contraseña nueva
          </label>
          <input
            id="new-password"
            type="password"
            className="input-field"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={MIN}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="new-password-again">
            Repite la contraseña
          </label>
          <input
            id="new-password-again"
            type="password"
            className="input-field"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            aria-invalid={mismatch}
            aria-describedby={mismatch ? 'new-password-mismatch' : undefined}
            required
          />
          {mismatch && (
            <p id="new-password-mismatch" className="field-error">
              Las contraseñas no coinciden.
            </p>
          )}
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || !valid}>
          Guardar contraseña
        </button>
      </form>
    </AuthShell>
  );
}
