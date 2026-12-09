import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DEBT_TYPES } from '../utils/debts';
import useDialog from '../hooks/useDialog';
import MoneyInput from './MoneyInput';

export default function DebtModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <DebtModalContent {...props} />;
}

function DebtModalContent({ initialDebt, onClose, onSave }) {
  const [name, setName] = useState(initialDebt?.name || '');
  const [type, setType] = useState(initialDebt?.type || DEBT_TYPES[0]);
  const [balance, setBalance] = useState(initialDebt?.balance || 0);
  const [installment, setInstallment] = useState(initialDebt?.installment || 0);
  const [dueDay, setDueDay] = useState(initialDebt?.dueDay ? String(initialDebt.dueDay) : '');
  const [error, setError] = useState('');
  const nameRef = useRef(null);
  const dialogRef = useDialog({ onClose, initialFocusRef: nameRef });

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escribe un nombre para la cuenta.');
      nameRef.current?.focus();
      return;
    }
    onSave({
      id: initialDebt?.id,
      name: trimmed,
      type,
      balance,
      installment,
      payments: initialDebt?.payments || [],
      ...(dueDay ? { dueDay: Number(dueDay) } : {}),
    });
  };

  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="debt-modal-title"
      >
        <div className="modal-header">
          <h2 id="debt-modal-title">{initialDebt ? 'Editar cuenta por pagar' : 'Agregar cuenta por pagar'}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div>
            <label className="field-label" htmlFor="debt-name">
              Nombre
            </label>
            <input
              ref={nameRef}
              id="debt-name"
              type="text"
              className="input-field"
              placeholder="Ej: Visa, Crédito de consumo, Préstamo a mamá"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              aria-required="true"
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? 'debt-name-error' : undefined}
            />
            {error && (
              <p id="debt-name-error" className="field-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="debt-type">
                Tipo
              </label>
              <select id="debt-type" className="input-field" value={type} onChange={(e) => setType(e.target.value)}>
                {DEBT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="debt-due">
                Día de vencimiento
              </label>
              <select id="debt-due" className="input-field" value={dueDay} onChange={(e) => setDueDay(e.target.value)}>
                <option value="">Sin vencimiento</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Día {d} de cada mes
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="debt-balance">
                Saldo que debes (CLP)
              </label>
              <MoneyInput id="debt-balance" className="input-field" placeholder="0" value={balance} onChange={setBalance} />
            </div>
            <div>
              <label className="field-label" htmlFor="debt-installment">
                Cuota mensual (CLP)
              </label>
              <MoneyInput
                id="debt-installment"
                className="input-field"
                placeholder="0"
                value={installment}
                onChange={setInstallment}
              />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary">
              {initialDebt ? 'Guardar cambios' : 'Agregar cuenta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
