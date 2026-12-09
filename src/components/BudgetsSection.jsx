import { AlertTriangle, CheckCircle2, Target } from 'lucide-react';
import { EXPENSE_CATEGORIES, formatCLP } from '../utils/format';
import { getBudgetRows, summarizeBudgets } from '../utils/budgets';
import MoneyInput from './MoneyInput';
import CategoryIcon from './CategoryIcon';

function statusText(row) {
  switch (row.status) {
    case 'over':
      return `Excedido por ${formatCLP(-row.remaining)}`;
    case 'warn':
      return row.remaining === 0
        ? 'Justo en el límite'
        : `Cerca del límite: te quedan ${formatCLP(row.remaining)} de ${formatCLP(row.limit)}`;
    case 'ok':
      return `Te quedan ${formatCLP(row.remaining)} de ${formatCLP(row.limit)}`;
    default:
      return row.spent > 0 ? 'Sin presupuesto definido' : 'Sin presupuesto';
  }
}

export default function BudgetsSection({ expenses, budgets, onChangeBudget }) {
  const rows = getBudgetRows(EXPENSE_CATEGORIES, expenses, budgets);
  const { over, warn, withBudget } = summarizeBudgets(rows);

  let summary;
  let summaryTone = 'neutral';
  if (withBudget === 0) {
    summary = 'Define un tope mensual en las categorías que quieras vigilar.';
  } else if (over.length > 0) {
    summaryTone = 'over';
    summary = `${over.length} ${over.length === 1 ? 'categoría excedida' : 'categorías excedidas'}: ${over
      .map((r) => r.category)
      .join(', ')}${warn.length ? ` · ${warn.length} cerca del límite` : ''}`;
  } else if (warn.length > 0) {
    summaryTone = 'warn';
    summary = `${warn.length} ${warn.length === 1 ? 'categoría cerca' : 'categorías cerca'} del límite: ${warn
      .map((r) => r.category)
      .join(', ')}`;
  } else {
    summaryTone = 'ok';
    summary = 'Todo dentro del presupuesto este mes.';
  }

  return (
    <section className="card budget-card" aria-label="Presupuestos por categoría">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Target size={18} className="icon-accent" aria-hidden="true" />
            Presupuestos por categoría
          </h2>
          <p className="card-subtitle">
            Un tope mensual por categoría; se aplica a todos los meses. Avisa al llegar al 80 %.
          </p>
        </div>
      </div>

      <p className={`budget-summary budget-summary--${summaryTone}`} role="status">
        {summaryTone === 'ok' && <CheckCircle2 size={16} aria-hidden="true" />}
        {(summaryTone === 'over' || summaryTone === 'warn') && (
          <AlertTriangle size={16} aria-hidden="true" />
        )}
        <span>{summary}</span>
      </p>

      <ul className="budget-list">
        {rows.map((row) => (
          <li key={row.category} className={`budget-row budget-row--${row.status}`}>
            <div className="budget-row-head">
              <span className="budget-name">
                <CategoryIcon category={row.category} size={16} />
                {row.category}
              </span>
              <MoneyInput
                className="input-field budget-input"
                aria-label={`Presupuesto mensual de ${row.category} en pesos`}
                placeholder="Sin tope"
                value={row.limit}
                onChange={(amount) => onChangeBudget(row.category, amount)}
              />
            </div>

            {row.status !== 'none' && (
              <div
                className="progress-track"
                role="progressbar"
                aria-label={`Gasto de ${row.category} respecto a su presupuesto`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, row.pct)}
                aria-valuetext={`${row.pct}% del presupuesto usado`}
              >
                <div
                  className={`progress-fill progress-fill--${row.status}`}
                  style={{ width: `${Math.min(100, row.pct)}%` }}
                />
              </div>
            )}

            <p className="budget-detail">
              <span>
                {row.limit > 0 ? `Gastado ${formatCLP(row.spent)}` : formatCLP(row.spent)}
              </span>
              <span className={`budget-status budget-status--${row.status}`}>
                {(row.status === 'over' || row.status === 'warn') && (
                  <AlertTriangle size={13} aria-hidden="true" />
                )}
                {statusText(row)}
              </span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
