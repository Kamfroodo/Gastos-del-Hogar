import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import Root from './Root.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>
);

// Sin conexión: el service worker guarda la app la primera vez que se abre. Solo en la
// versión compilada (en desarrollo la caché estorbaría al editar).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('No se pudo activar el modo sin conexión:', err);
    });
  });
}
