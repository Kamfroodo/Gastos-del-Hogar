import { BellRing } from 'lucide-react';
import { getDueAlerts } from '../utils/due';

/**
 * Vencimientos próximos (3 días) o atrasados del mes en curso. Solo se muestra en el mes real:
 * en otros meses «hoy» no tiene relación con los vencimientos.
 */
export default function DueAlerts({ expenses, active }) {
  if (!active) return null;
  const { alerts, extra } = getDueAlerts(expenses, new Date());
  if (alerts.length === 0) return null;

  return (
    <section className="progress-messages" aria-label="Vencimientos">
      <ul>
        {alerts.map((a) => (
          <li key={a.id} className={`progress-msg progress-msg--${a.tone}`}>
            <BellRing size={16} aria-hidden="true" />
            <span>{a.text}</span>
          </li>
        ))}
        {extra > 0 && (
          <li className="progress-msg progress-msg--info">
            <span>y {extra} {extra === 1 ? 'vencimiento más' : 'vencimientos más'}</span>
          </li>
        )}
      </ul>
    </section>
  );
}
