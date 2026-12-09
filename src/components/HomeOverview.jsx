import { useMemo } from 'react';
import { CheckCircle2, ChevronRight, Clock, PieChart, Plus, Receipt } from 'lucide-react';
import { CATEGORY_COLORS, formatCLP, formatShortDate } from '../utils/format';
import CategoryIcon from './CategoryIcon';

const LIMIT = 5;
const amountOf = (e) => Number(e.amount) || 0;

/** Pendientes primero por vencimiento (los que no tienen día, al final), luego por monto. */
function sortPending(expenses) {
  return expenses
    .filter((e) => !e.paid)
    .sort((a, b) => (a.dueDay || 99) - (b.dueDay || 99) || amountOf(b) - amountOf(a));
}

function topCategories(expenses) {
  const totals = {};
  expenses.forEach((e) => {
    totals[e.category] = (totals[e.category] || 0) + amountOf(e);
  });
  const grand = Object.values(totals).reduce((s, v) => s + v, 0);
  return Object.entries(totals)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, LIMIT)
    .map(([category, total]) => ({ category, total, pct: grand ? Math.round((total / grand) * 100) : 0 }));
}

/**
 * Resumen de la pestaña Inicio: lo que hay que pagar, en qué se va el dinero y lo último que se
 * registró. Todo sale de los gastos del mes que se está viendo.
 */
export default function HomeOverview({ expenses, onAdd, onGoToExpenses }) {
  const pending = useMemo(() => sortPending(expenses), [expenses]);
  const categories = useMemo(() => topCategories(expenses), [expenses]);
  const recent = useMemo(
    () => [...expenses].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, LIMIT),
    [expenses]
  );

  if (expenses.length === 0) {
    return (
      <section className="card home-empty" aria-label="Primeros pasos">
        <Receipt size={28} aria-hidden="true" className="icon-accent" />
        <p>Aún no hay gastos este mes. Agrega el primero y aquí verás lo que falta pagar y en qué se va tu dinero.</p>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" /> Registrar gasto
        </button>
      </section>
    );
  }

  return (
    <section className="home-overview" aria-label="Resumen del mes">
      <div className="home-actions">
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" /> Registrar gasto
        </button>
        <button type="button" className="btn btn-secondary" onClick={onGoToExpenses}>
          Ver todos los gastos <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="home-grid">
        <article className="card">
          <h2 className="card-title">
            <Clock size={18} aria-hidden="true" className="icon-accent" /> Por pagar
          </h2>
          {pending.length === 0 ? (
            <p className="home-ok">
              <CheckCircle2 size={18} aria-hidden="true" /> Todo al día: no quedan gastos pendientes.
            </p>
          ) : (
            <ul className="home-list">
              {pending.slice(0, LIMIT).map((e) => (
                <li key={e.id}>
                  <span className="home-main">
                    <strong>{e.name}</strong>
                    <small>{e.dueDay ? `Vence el ${e.dueDay}` : 'Sin fecha de vencimiento'}</small>
                  </span>
                  <span className="home-amount">{formatCLP(amountOf(e))}</span>
                </li>
              ))}
            </ul>
          )}
          {pending.length > LIMIT && <p className="home-more">y {pending.length - LIMIT} más en Gastos</p>}
        </article>

        <article className="card">
          <h2 className="card-title">
            <PieChart size={18} aria-hidden="true" className="icon-accent" /> En qué se va
          </h2>
          {categories.length === 0 ? (
            <p className="home-more">Aún no hay montos cargados.</p>
          ) : (
            <ul className="home-list">
              {categories.map(({ category, total, pct }) => (
                <li key={category} className="home-cat">
                  <span className="home-main">
                    <strong>
                      <CategoryIcon category={category} size={15} /> {category}
                    </strong>
                    <span className="progress-track" aria-hidden="true">
                      <span
                        className="progress-fill"
                        style={{
                          width: `${pct}%`,
                          background: CATEGORY_COLORS[category] || CATEGORY_COLORS.Otros,
                          display: 'block',
                        }}
                      />
                    </span>
                  </span>
                  <span className="home-amount">
                    {formatCLP(total)} <small>{pct}%</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card">
          <h2 className="card-title">
            <Receipt size={18} aria-hidden="true" className="icon-accent" /> Últimos gastos
          </h2>
          <ul className="home-list">
            {recent.map((e) => (
              <li key={e.id}>
                <span className="home-main">
                  <strong>{e.name}</strong>
                  <small>
                    {e.date ? formatShortDate(e.date) : 'Sin fecha'} · {e.paid ? 'Pagado' : 'Pendiente'}
                  </small>
                </span>
                <span className="home-amount">{formatCLP(amountOf(e))}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
