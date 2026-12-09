import { CalendarDays } from 'lucide-react';
import { MONTH_NAMES, formatCLP } from '../utils/format';
import { getCalendarEvents, getMonthGrid } from '../utils/calendar';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const STATUS_LABEL = { paid: 'Pagado', late: 'Atrasado', pending: 'Pendiente' };

/**
 * Calendario de vencimientos del mes. La grilla es visual (aria-hidden); la lista de abajo
 * lleva el mismo contenido en texto para lector de pantalla y para pantallas angostas.
 */
export default function CalendarSection({ items, year, month, todayDay }) {
  const events = getCalendarEvents(items, year, month, todayDay);
  const byDay = {};
  events.forEach((e) => {
    (byDay[e.day] ||= []).push(e);
  });
  const weeks = getMonthGrid(year, month);

  return (
    <section className="card" aria-label="Calendario de vencimientos">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <CalendarDays size={18} className="icon-accent" aria-hidden="true" />
            Calendario de vencimientos
          </h2>
          <p className="card-subtitle">
            {MONTH_NAMES[month - 1]} {year} · gastos y cuotas con día de vencimiento
          </p>
        </div>
      </div>

      <table className="cal-grid" aria-hidden="true">
        <thead>
          <tr>
            {WEEKDAYS.map((w) => (
              <th key={w}>{w}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, wi) => (
            <tr key={wi}>
              {week.map((day, di) => (
                <td key={di} className={`${day === null ? 'cal-empty' : ''} ${day === todayDay ? 'cal-today' : ''}`}>
                  {day !== null && (
                    <>
                      <span className="cal-day">{day}</span>
                      <span className="cal-dots">
                        {(byDay[day] || []).map((e) => (
                          <span key={e.id} className={`cal-dot cal-dot--${e.status}`} />
                        ))}
                      </span>
                    </>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {events.length === 0 ? (
        <div className="empty-state">
          <p>
            No hay vencimientos este mes. Define un <strong>día de vencimiento</strong> en un gasto o
            una cuenta para verlo aquí.
          </p>
        </div>
      ) : (
        <ul className="cal-list">
          {events.map((e) => (
            <li key={e.id} className={`cal-item cal-item--${e.status}`}>
              <span className="cal-item-day">{e.day}</span>
              <span className="cal-item-name">{e.name}</span>
              <span className="cal-item-amount">{e.amount > 0 ? formatCLP(e.amount) : ''}</span>
              <span className={`badge badge-${e.status === 'paid' ? 'paid' : 'pending'}`}>
                {STATUS_LABEL[e.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
