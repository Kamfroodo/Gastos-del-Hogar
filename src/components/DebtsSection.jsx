import { CheckCircle2, Landmark, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { formatCLP } from '../utils/format';
import {
  debtProgressPct,
  installmentsLeft,
  paymentFor,
  summarizeDebts,
} from '../utils/debts';

export default function DebtsSection({
  debts,
  periodKey,
  onAddClick,
  onEditClick,
  onDeleteDebt,
  onPay,
  onUndoPay,
}) {
  const { totalBalance, monthlyDue } = summarizeDebts(debts, periodKey);

  return (
    <section className="card" aria-label="Cuentas por pagar">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Landmark size={18} className="icon-accent" aria-hidden="true" />
            Cuentas por pagar
          </h2>
          <p className="card-subtitle">
            Tarjetas, créditos y préstamos. No se suman a los gastos del mes para no contarlos dos
            veces.
          </p>
        </div>
        <button id="add-debt-btn" type="button" className="btn btn-primary" onClick={onAddClick}>
          <Plus size={16} aria-hidden="true" />
          Agregar cuenta
        </button>
      </div>

      {debts.length > 0 && (
        <p className="debt-summary">
          <span>
            Deuda total: <strong>{formatCLP(totalBalance)}</strong>
          </span>
          <span>
            Cuotas por pagar este mes: <strong>{formatCLP(monthlyDue)}</strong>
          </span>
        </p>
      )}

      {debts.length === 0 ? (
        <div className="empty-state">
          <p>
            Aún no hay cuentas por pagar. Agrega una tarjeta o un crédito para seguir su saldo y
            sus cuotas.
          </p>
        </div>
      ) : (
        <ul className="debt-list">
          {debts.map((d) => {
            const paid = paymentFor(d, periodKey);
            const left = installmentsLeft(d);
            const done = d.balance <= 0;
            const pct = debtProgressPct(d);
            return (
              <li key={d.id} className={`debt-item ${done ? 'is-done' : ''}`}>
                <div className="debt-head">
                  <div>
                    <strong className="debt-name">{d.name}</strong>
                    <span className="badge badge-category">{d.type}</span>
                    {done && <span className="badge badge-paid">Saldada</span>}
                  </div>
                  <div className="debt-actions">
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => onEditClick(d)}
                      aria-label={`Editar ${d.name}`}
                      title="Editar"
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button
                      id={`del-debt-${d.id}`}
                      type="button"
                      className="btn-icon danger"
                      onClick={() => onDeleteDebt(d.id)}
                      aria-label={`Eliminar ${d.name}`}
                      title="Eliminar"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <p className="debt-detail">
                  <span>Saldo: {formatCLP(d.balance)}</span>
                  {d.installment > 0 && <span>Cuota: {formatCLP(d.installment)}</span>}
                  {d.dueDay && <span>Vence el {d.dueDay}</span>}
                  {left !== null && !done && (
                    <span>
                      {left} {left === 1 ? 'cuota' : 'cuotas'} por pagar
                    </span>
                  )}
                </p>

                <div
                  className="progress-track"
                  role="progressbar"
                  aria-label={`Avance de pago de ${d.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                  aria-valuetext={`${pct}% pagado`}
                >
                  <div className="progress-fill progress-fill--green" style={{ width: `${pct}%` }} />
                </div>

                {!done && !paid && (
                  <button type="button" className="btn btn-secondary debt-pay" onClick={() => onPay(d.id)}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Registrar pago de la cuota
                  </button>
                )}
                {paid && (
                  <p className="debt-paid">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Cuota de este mes pagada ({formatCLP(paid.amount)})
                    <button type="button" className="btn-link" onClick={() => onUndoPay(d.id)}>
                      <Undo2 size={13} aria-hidden="true" />
                      Deshacer
                    </button>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
