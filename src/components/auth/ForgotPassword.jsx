import { useState } from 'react';
import { supabase } from '../../services/supabase';
import AuthShell from './AuthShell';

const friendly = (m = '') =>
  /rate limit|seconds|too many/i.test(m)
    ? 'Ya se envió un enlace hace poco. Espera un minuto e inténtalo de nuevo.'
    : 'No se pudo enviar el correo. Revisa tu conexión e inténtalo de nuevo.';

/** Pide el correo y envía el enlace para elegir una contraseña nueva. */
export default function ForgotPassword({ initialEmail = '', onBack }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    });
    if (err) setError(friendly(err.message));
    else setSent(true);
    setBusy(false);
  };

  return (
    <AuthShell
      title="Recupera tu contraseña"
      subtitle="Escribe el correo de tu cuenta y te enviaremos un enlace para elegir una nueva."
    >
      {sent ? (
        <p className="auth-notice" role="status">
          Si ese correo tiene una cuenta, te enviamos un enlace. Revisa también la carpeta de spam. El enlace
          dura poco tiempo.
        </p>
      ) : (
        <form onSubmit={submit} className="auth-form" noValidate>
          <div>
            <label className="field-label" htmlFor="forgot-email">
              Correo
            </label>
            <input
              id="forgot-email"
              type="email"
              className="input-field"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy || !email.includes('@')}>
            Enviar enlace
          </button>
        </form>
      )}
      <button type="button" className="btn-link auth-switch" onClick={onBack}>
        Volver a entrar
      </button>
    </AuthShell>
  );
}
