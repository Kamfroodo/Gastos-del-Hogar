import { Cloud, CloudOff, LoaderCircle, TriangleAlert } from 'lucide-react';

const TEXT = {
  synced: 'Guardado en la nube',
  saving: 'Guardando…',
  offline: 'Sin conexión: se guardará al volver',
  error: 'No se pudo guardar',
  loading: 'Cargando…',
};

/** Estado de sincronización. Solo los problemas se anuncian al lector de pantalla. */
export default function SyncStatus({ status }) {
  if (status === 'local') return null;
  const Icon = status === 'saving' || status === 'loading' ? LoaderCircle : status === 'offline' ? CloudOff : status === 'error' ? TriangleAlert : Cloud;
  const problem = status === 'offline' || status === 'error';
  return (
    <span className={`sync-status sync-status--${status}`} role={problem ? 'status' : undefined}>
      <Icon size={14} aria-hidden="true" className={status === 'saving' ? 'spin' : undefined} />
      {TEXT[status]}
    </span>
  );
}
