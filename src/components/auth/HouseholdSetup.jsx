import { useState } from 'react';
import AuthShell from './AuthShell';

export default function HouseholdSetup({ defaultName, hasLocalData, onCreate, onSignOut }) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState('family');
  const [displayName, setDisplayName] = useState(defaultName || '');
  const [upload, setUpload] = useState(hasLocalData);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Ponle un nombre a tu hogar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onCreate({ name: name.trim(), mode, displayName: displayName.trim(), upload });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Crea tu hogar" subtitle="Un hogar es tu casa: ahí viven los gastos, los ingresos y las personas.">
      <form onSubmit={submit} className="auth-form" noValidate>
        <div>
          <label className="field-label" htmlFor="hh-name">
            Nombre del hogar
          </label>
          <input
            id="hh-name"
            className="input-field"
            placeholder="Ej: Casa Camilo"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            aria-invalid={error ? 'true' : undefined}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="hh-me">
            Tu nombre
          </label>
          <input id="hh-me" className="input-field" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <fieldset className="split-fields">
          <legend className="field-label">¿Cómo lo usarás?</legend>
          <label className="checkbox-row">
            <input type="radio" name="hh-mode" checked={mode === 'family'} onChange={() => setMode('family')} />
            En familia o en pareja (invitaré a otras personas)
          </label>
          <label className="checkbox-row">
            <input type="radio" name="hh-mode" checked={mode === 'solo'} onChange={() => setMode('solo')} />
            Solo yo
          </label>
        </fieldset>
        {hasLocalData && (
          <label className="checkbox-row">
            <input type="checkbox" checked={upload} onChange={(e) => setUpload(e.target.checked)} />
            Subir los datos que ya tengo en este navegador
          </label>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Creando…' : 'Crear hogar'}
        </button>
        <button type="button" className="btn-link auth-switch" onClick={onSignOut}>
          Cerrar sesión
        </button>
      </form>
    </AuthShell>
  );
}
