import { useState } from 'react';
import { supabase, urlAuthError } from '../../services/supabase';
import AuthShell from './AuthShell';
import ForgotPassword from './ForgotPassword';

const ERRORS = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'User already registered': 'Ese correo ya tiene cuenta. Prueba con «Entrar».',
  'Email rate limit exceeded': 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
};
const friendly = (m) =>
  ERRORS[m] || (/password/i.test(m) ? 'La contraseña debe tener al menos 8 caracteres.' : m);

export default function LoginScreen({ invited, onGuest, onBack }) {
  const [mode, setMode] = useState('signin'); // signin | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState(urlAuthError ? 'No se pudo entrar con Google: ' + urlAuthError : '');

  const google = async () => {
    setError('');
    setBusy(true);
    // Siempre se vuelve a la raíz (sin parámetros): la invitación pendiente ya quedó guardada.
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (err) {
      setError(friendly(err.message));
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const creds = { email: email.trim(), password };
    const { error: err } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword(creds)
        : await supabase.auth.signUp(creds);
    if (err) setError(friendly(err.message));
    setBusy(false);
  };

  if (forgot) return <ForgotPassword initialEmail={email} onBack={() => setForgot(false)} />;

  return (
    <AuthShell
      title="Gastos del Hogar"
      subtitle={
        invited
          ? 'Te invitaron a un hogar. Entra para unirte.'
          : 'Lleva las cuentas de tu casa, solo o en familia.'
      }
    >
      <button type="button" className="btn btn-secondary auth-google" onClick={google} disabled={busy}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.4-4.8 7.1l7.6 5.9c4.4-4.1 7-10.1 7-17.5z" />
          <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.500 42.600 14.600 48 24 48z" />
        </svg>
        Continuar con Google
      </button>

      <p className="auth-divider">
        <span>o con tu correo</span>
      </p>

      <form onSubmit={submit} className="auth-form" noValidate>
        <div>
          <label className="field-label" htmlFor="auth-email">
            Correo
          </label>
          <input
            id="auth-email"
            type="email"
            className="input-field"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="field-label" htmlFor="auth-password">
            Contraseña
          </label>
          <input
            id="auth-password"
            type="password"
            className="input-field"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === 'signup' ? 8 : 6}
          />
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || !email || password.length < (mode === 'signup' ? 8 : 6)}>
          {mode === 'signin' ? 'Entrar' : 'Crear cuenta'}
        </button>
        <button
          type="button"
          className="btn-link auth-switch"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setError('');
          }}
        >
          {mode === 'signin' ? '¿Primera vez? Crear una cuenta' : 'Ya tengo cuenta: Entrar'}
        </button>
        {mode === 'signin' && (
          <button type="button" className="btn-link auth-switch" onClick={() => setForgot(true)}>
            ¿Olvidaste tu contraseña?
          </button>
        )}
      </form>

      {onGuest && (
        <button type="button" className="btn btn-soft auth-guest" onClick={onGuest}>
          Probar sin cuenta
          <small>Tus datos se quedan solo en este navegador</small>
        </button>
      )}
      {onBack && (
        <button type="button" className="btn-link auth-switch" onClick={onBack}>
          Volver a mis datos locales
        </button>
      )}
    </AuthShell>
  );
}
