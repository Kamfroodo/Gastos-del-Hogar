import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, X } from 'lucide-react';
import { EXPENSE_CATEGORIES, getDefaultDateForPeriod, guessCategory } from '../utils/format';
import useDialog from '../hooks/useDialog';
import MoneyInput from './MoneyInput';
import { SPLIT_LABELS, SPLIT_MODES } from '../utils/split';
import { compressReceipt } from '../utils/receipt';

export default function ExpenseModal({ isOpen, ...props }) {
  // Se monta solo mientras está abierto: cada apertura parte con estado limpio.
  if (!isOpen) return null;
  return <ExpenseModalContent {...props} />;
}

function ExpenseModalContent({ initialExpense, people = [], receipts = null, localMode = false, year, month, onClose, onSave }) {
  const [name, setName] = useState(initialExpense?.name || '');
  const [amount, setAmount] = useState(initialExpense?.amount || 0);
  const [category, setCategory] = useState(
    initialExpense ? initialExpense.category || EXPENSE_CATEGORIES[0] : 'Otros'
  );
  const [dueDay, setDueDay] = useState(initialExpense?.dueDay ? String(initialExpense.dueDay) : '');
  const [paidBy, setPaidBy] = useState(
    people.some((p) => p.id === initialExpense?.paidBy) ? initialExpense.paidBy : ''
  );
  const [split, setSplit] = useState(initialExpense?.split || 'income');
  const [shares, setShares] = useState(() =>
    Object.fromEntries(
      people.map((p) => [
        p.id,
        String(initialExpense?.shares?.[p.id] ?? Math.round((100 / Math.max(people.length, 1)) * 10) / 10),
      ])
    )
  );
  const [splitError, setSplitError] = useState('');
  // Foto de la boleta: la ruta ya guardada, o una foto nueva (reducida) que se sube al guardar.
  const [receiptPath, setReceiptPath] = useState(initialExpense?.receiptPath || '');
  const [newBlob, setNewBlob] = useState(null);
  const [preview, setPreview] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(false);

  useEffect(() => {
    if (!newBlob) return undefined;
    const url = URL.createObjectURL(newBlob);
    setPreview(url); // eslint-disable-line react-hooks/set-state-in-effect
    return () => URL.revokeObjectURL(url);
  }, [newBlob]);

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setPhotoBusy(true);
    try {
      setNewBlob(await compressReceipt(file));
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = () => {
    setNewBlob(null);
    setPreview('');
    setReceiptPath('');
    setPhotoError('');
  };

  const [date, setDate] = useState(
    initialExpense?.date || getDefaultDateForPeriod(year, month)
  );
  const [paid, setPaid] = useState(Boolean(initialExpense?.paid));
  const [isFixed, setIsFixed] = useState(Boolean(initialExpense?.isFixed));
  const [nameError, setNameError] = useState('');

  const nameRef = useRef(null);
  const dialogRef = useDialog({ onClose, initialFocusRef: nameRef });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Escribe un nombre para el gasto.');
      nameRef.current?.focus();
      return;
    }
    let customShares;
    if (split === 'custom' && people.length >= 2) {
      customShares = Object.fromEntries(people.map((p) => [p.id, Number(shares[p.id]) || 0]));
      const sum = Object.values(customShares).reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > 0.01) {
        setSplitError(`Los porcentajes deben sumar 100 (ahora suman ${Math.round(sum * 10) / 10}).`);
        return;
      }
    }
    let finalReceipt = receiptPath;
    if (newBlob && receipts) {
      setSaving(true);
      try {
        finalReceipt = await receipts.upload(newBlob);
      } catch (err) {
        setPhotoError(`No se pudo subir la foto: ${err.message}`);
        setSaving(false);
        return;
      }
    }
    onSave({
      id: initialExpense?.id,
      name: trimmed,
      amount,
      category,
      date: date || getDefaultDateForPeriod(year, month),
      paid,
      isFixed,
      isDefault: Boolean(initialExpense?.isDefault),
      ...(dueDay ? { dueDay: Number(dueDay) } : {}),
      ...(finalReceipt ? { receiptPath: finalReceipt } : {}),
      ...(paidBy ? { paidBy } : {}),
      ...(people.length >= 2 && split !== 'income' ? { split } : {}),
      ...(customShares ? { shares: customShares } : {}),
    });
  };

  return (
    // No se cierra al hacer clic fuera: un toque accidental no debe perder lo escrito.
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
      >
        <div className="modal-header">
          <h2 id="expense-modal-title">{initialExpense ? 'Editar gasto' : 'Agregar gasto'}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div>
            <label className="field-label" htmlFor="exp-name">
              Nombre del gasto
            </label>
            <input
              ref={nameRef}
              id="exp-name"
              type="text"
              className="input-field"
              placeholder="Ej: Supermercado, Luz, Farmacia..."
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError('');
                if (!initialExpense && !categoryTouched) {
                  setCategory(guessCategory(e.target.value) || 'Otros');
                }
              }}
              required
              aria-required="true"
              aria-invalid={nameError ? 'true' : undefined}
              aria-describedby={nameError ? 'exp-name-error' : undefined}
            />
            {nameError && (
              <p id="exp-name-error" className="field-error" role="alert">
                {nameError}
              </p>
            )}
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="exp-amount">
                Monto (CLP)
              </label>
              <MoneyInput
                id="exp-amount"
                className="input-field"
                placeholder="0"
                value={amount}
                onChange={setAmount}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="exp-category">
                Categoría
              </label>
              <select
                id="exp-category"
                className="input-field"
                value={category}
                onChange={(e) => {
                  setCategoryTouched(true);
                  setCategory(e.target.value);
                }}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="exp-date">
                Fecha
              </label>
              <input
                id="exp-date"
                type="date"
                className="input-field"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="exp-paid">
                ¿Está pagado?
              </label>
              <select
                id="exp-paid"
                className="input-field"
                value={paid ? 'si' : 'no'}
                onChange={(e) => setPaid(e.target.value === 'si')}
              >
                <option value="no">No (Pendiente)</option>
                <option value="si">Sí (Pagado)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="exp-due">
              Día de vencimiento (opcional)
            </label>
            <select
              id="exp-due"
              className="input-field"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
            >
              <option value="">Sin vencimiento</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Día {d} de cada mes
                </option>
              ))}
            </select>
          </div>

          {people.length > 0 && (
            <div className="form-row-2">
              <div>
                <label className="field-label" htmlFor="exp-paidby">
                  ¿Quién pagó? (opcional)
                </label>
                <select
                  id="exp-paidby"
                  className="input-field"
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                >
                  <option value="">Sin indicar</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {people.length >= 2 && (
                <div>
                  <label className="field-label" htmlFor="exp-split">
                    Cómo se reparte
                  </label>
                  <select
                    id="exp-split"
                    className="input-field"
                    value={split}
                    onChange={(e) => {
                      setSplit(e.target.value);
                      setSplitError('');
                    }}
                  >
                    {SPLIT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {SPLIT_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {people.length >= 2 && split === 'custom' && (
            <fieldset className="split-fields">
              <legend className="field-label">Porcentaje de cada persona (suma 100)</legend>
              {people.map((p) => (
                <div key={p.id} className="split-field">
                  <label htmlFor={`share-${p.id}`}>{p.name}</label>
                  <input
                    id={`share-${p.id}`}
                    type="text"
                    inputMode="decimal"
                    className="input-field"
                    value={shares[p.id]}
                    onChange={(e) => {
                      setShares((prev) => ({ ...prev, [p.id]: e.target.value }));
                      setSplitError('');
                    }}
                    aria-invalid={splitError ? 'true' : undefined}
                    aria-describedby={splitError ? 'split-error' : undefined}
                  />
                  <span aria-hidden="true">%</span>
                </div>
              ))}
              {splitError && (
                <p id="split-error" className="field-error" role="alert">
                  {splitError}
                </p>
              )}
            </fieldset>
          )}

          {receipts && (
            <div>
              <span className="field-label" id="exp-receipt-label">
                Foto de la boleta (opcional)
              </span>
              {(preview || receiptPath) && (
                <div className="receipt-preview">
                  {preview ? (
                    <img src={preview} alt="Vista previa de la boleta" />
                  ) : (
                    <span>Este gasto ya tiene una foto guardada.</span>
                  )}
                  <button type="button" className="btn btn-secondary" onClick={removePhoto}>
                    Quitar foto
                  </button>
                </div>
              )}
              <div className="receipt-actions">
                <button type="button" className="btn btn-secondary" onClick={() => cameraRef.current?.click()}>
                  <Camera size={18} aria-hidden="true" /> Tomar foto
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => galleryRef.current?.click()}>
                  <ImageIcon size={18} aria-hidden="true" /> Elegir de la galería
                </button>
              </div>
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={pickPhoto}
                aria-label="Tomar foto de la boleta con la cámara"
              />
              <input
                ref={galleryRef}
                type="file"
                accept="image/*"
                hidden
                onChange={pickPhoto}
                aria-label="Elegir foto de la boleta desde la galería"
              />
              {photoBusy && <p className="split-hint" role="status">Preparando la foto…</p>}
              {photoError && (
                <p id="receipt-error" className="field-error" role="alert">
                  {photoError}
                </p>
              )}
            </div>
          )}
          {localMode && (
            <p className="split-hint">Inicia sesión para adjuntar la foto de la boleta.</p>
          )}

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isFixed}
              onChange={(e) => setIsFixed(e.target.checked)}
            />
            Gasto fijo mensual (incluir al copiar del mes anterior)
          </label>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || photoBusy}>
              {saving ? 'Guardando…' : initialExpense ? 'Guardar cambios' : 'Agregar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
