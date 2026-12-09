import { Copy, PiggyBank } from 'lucide-react';
import { formatCLP } from '../utils/format';
import MoneyInput from './MoneyInput';

/** Vista simple (una sola persona): mis ingresos del mes y mi meta de ahorro mensual. */
export default function IncomeCard({ person, contribution, balance, goal, onUpdateContribution, onChangeGoal, onCopyPrev }) {
  const c = contribution || { salary: 0, other: 0 };
  const total = (Number(c.salary) || 0) + (Number(c.other) || 0);
  const saved = Math.max(0, balance);
  const pct = goal > 0 ? Math.min(100, Math.round((saved / goal) * 100)) : 0;
  const met = goal > 0 && balance >= goal;

  return (
    <section className="card" aria-label="Mis ingresos y mi meta">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <PiggyBank size={18} className="icon-accent" aria-hidden="true" />
            Mis ingresos y mi meta
          </h2>
          <p className="card-subtitle">Lo que ganas este mes y cuánto quieres ahorrar.</p>
        </div>
      </div>

      <button type="button" className="btn btn-soft" onClick={onCopyPrev}>
        <Copy size={15} aria-hidden="true" />
        Copiar ingresos del mes anterior
      </button>

      {person && (
        <div className="person-inputs simple-inputs">
          <div>
            <label className="field-label" htmlFor="simple-salary">
              Mi sueldo (CLP)
            </label>
            <MoneyInput
              id="simple-salary"
              className="input-field"
              placeholder="0"
              value={c.salary}
              onChange={(amount) => onUpdateContribution(person.id, 'salary', amount)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="simple-other">
              Otros ingresos (CLP)
            </label>
            <MoneyInput
              id="simple-other"
              className="input-field"
              placeholder="0"
              value={c.other}
              onChange={(amount) => onUpdateContribution(person.id, 'other', amount)}
            />
          </div>
        </div>
      )}
      <p className="simple-total">
        Ingreso total del mes: <strong>{formatCLP(total)}</strong>
      </p>

      <div className="simple-goal">
        <label className="field-label" htmlFor="simple-goal">
          Meta de ahorro mensual (CLP)
        </label>
        <MoneyInput id="simple-goal" className="input-field" placeholder="Sin meta" value={goal} onChange={onChangeGoal} />
        {goal > 0 && (
          <>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Avance de tu meta de ahorro"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-valuetext={`${pct}% de la meta`}
            >
              <div className={`progress-fill ${met ? 'progress-fill--ok' : 'progress-fill--primary'}`} style={{ width: `${pct}%` }} />
            </div>
            <p className="budget-detail">
              <span>
                Ahorro de este mes: {formatCLP(saved)} de {formatCLP(goal)}
              </span>
              <span className={`budget-status budget-status--${met ? 'ok' : 'none'}`}>
                {met ? '¡Meta cumplida!' : `Te faltan ${formatCLP(goal - saved)}`}
              </span>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
