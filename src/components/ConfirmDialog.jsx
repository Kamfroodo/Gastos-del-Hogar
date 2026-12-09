import { useRef } from 'react';
import useDialog from '../hooks/useDialog';

export default function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);
  // El foco inicial va en la opción segura (Cancelar).
  const dialogRef = useDialog({ onClose: onCancel, initialFocusRef: cancelRef });

  return (
    // El fondo solo es una comodidad con el mouse; el teclado cierra con Esc (useDialog).
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
      >
        <div className="modal-header">
          <h2 id="confirm-title">{title}</h2>
        </div>
        <div id="confirm-desc" className="confirm-body">
          {children}
        </div>
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="btn btn-secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
