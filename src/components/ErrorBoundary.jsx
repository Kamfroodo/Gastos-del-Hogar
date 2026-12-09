import { Component } from 'react';

const STORAGE_KEY = 'gastos_hogar_v1';

/** Descarga lo que haya guardado en este dispositivo, por si la app no vuelve a abrir. */
function downloadBackup() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* sin acceso al almacenamiento */
  }
  const blob = new Blob([raw || '{}'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gastos-del-hogar-copia.json';
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Si algo falla al dibujar la app, en vez de una pantalla en blanco se explica qué pasó,
 * se deja recargar y se permite sacar una copia de los datos del dispositivo.
 */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Error de la aplicación:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-container auth-screen">
        <main className="auth-card" role="alert">
          <h1 className="auth-title">Algo salió mal</h1>
          <p>
            La app tuvo un problema inesperado. Tus datos no se borraron: recarga la página para
            volver a intentarlo.
          </p>
          <div className="home-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Recargar
            </button>
            <button type="button" className="btn btn-secondary" onClick={downloadBackup}>
              Descargar copia de mis datos
            </button>
          </div>
        </main>
      </div>
    );
  }
}
