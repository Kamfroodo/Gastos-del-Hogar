import { daysInMonth, formatCLP } from './format';

/** Con cuántos días de anticipación se avisa un vencimiento. */
export const DUE_WINDOW_DAYS = 3;

/**
 * Vencimientos próximos o atrasados de un mes (los gastos sin pagar que tienen día de vencimiento).
 * `today` debe estar dentro del mes de `expenses`; para otros meses no se avisa nada.
 * Devuelve { alerts (máx. 3, el más urgente primero), extra (cuántos más hay) }.
 */
export function getDueAlerts(expenses, today = new Date(), windowDays = DUE_WINDOW_DAYS) {
  const last = daysInMonth(today.getFullYear(), today.getMonth() + 1);
  const items = [];
  expenses.forEach((e) => {
    if (e.paid || !e.dueDay) return;
    const day = Math.min(e.dueDay, last);
    const diff = day - today.getDate();
    if (diff > windowDays) return;

    const amount = Number(e.amount) > 0 ? `: ${formatCLP(e.amount)}` : '';
    let text;
    if (diff < 0) {
      const n = -diff;
      text = `${e.name} venció el ${day} (hace ${n} ${n === 1 ? 'día' : 'días'})${amount}`;
    } else if (diff === 0) {
      text = `${e.name} vence hoy${amount}`;
    } else if (diff === 1) {
      text = `${e.name} vence mañana, el ${day}${amount}`;
    } else {
      text = `Se vence ${e.name} el ${day} (en ${diff} días)${amount}`;
    }
    items.push({ id: e.id, diff, tone: diff <= 0 ? 'bad' : 'warn', text });
  });

  items.sort((a, b) => a.diff - b.diff);
  return { alerts: items.slice(0, 3), extra: Math.max(0, items.length - 3) };
}
