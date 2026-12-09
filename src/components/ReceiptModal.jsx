import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import useDialog from '../hooks/useDialog';

/** Muestra la foto de la boleta de un gasto (el enlace se pide al servidor: el bucket es privado). */
export default function ReceiptModal({ expense, getUrl, onClose }) {
  const [state, setState] = useState({ status: 'loading' });
  const closeRef = useRef(null);
  const dialogRef = useDialog({ onClose, initialFocusRef: closeRef });

  useEffect(() => {
    let cancelled = false;
    getUrl(expense.receiptPath)
      .then((url) => !cancelled && setState({ status: 'ok', url }))
      .catch((e) => !cancelled && setState({ status: 'error', message: e.message }));
    return () => {
      cancelled = true;
    };
  }, [expense.receiptPath, getUrl]);

  return (
    <div className="modal-backdrop">
      <div ref={dialogRef} className="modal-card receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
        <div className="modal-header">
          <h2 id="receipt-title">Boleta de {expense.name}</h2>
          <button ref={closeRef} type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {state.status === 'loading' && <p role="status">Cargando la foto…</p>}
        {state.status === 'error' && (
          <p className="field-error" role="alert">
            {state.message}
          </p>
        )}
        {state.status === 'ok' && (
          <img className="receipt-img" src={state.url} alt={`Foto de la boleta de ${expense.name}`} />
        )}
      </div>
    </div>
  );
}
