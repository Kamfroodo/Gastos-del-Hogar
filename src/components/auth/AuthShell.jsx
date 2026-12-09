import { House } from 'lucide-react';

/** Marco común de las pantallas de entrada (login, crear hogar, invitación). */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="app-container auth-screen">
      <main id="contenido" tabIndex={-1} style={{ outline: 'none' }}>
        <div className="card auth-card">
          <div className="auth-logo" aria-hidden="true">
            <House size={26} />
          </div>
          <h1 className="auth-title">{title}</h1>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}
