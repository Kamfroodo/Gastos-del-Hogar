import { daysInMonth } from './format';

/**
 * Vencimientos de un mes como eventos por día. Recibe ítems con { id, name, amount, paid, dueDay }
 * (gastos y cuotas de cuentas por pagar). `todayDay` es el día de hoy si el mes es el actual
 * (para marcar atrasados) o null en otros meses.
 */
export function getCalendarEvents(items, year, month, todayDay = null) {
  const last = daysInMonth(year, month);
  return items
    .filter((i) => i.dueDay)
    .map((i) => {
      const day = Math.min(i.dueDay, last);
      const status = i.paid ? 'paid' : todayDay !== null && day < todayDay ? 'late' : 'pending';
      return { id: i.id, name: i.name, amount: Number(i.amount) || 0, day, status };
    })
    .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, 'es'));
}

/** Filas de semanas (lunes a domingo); los huecos son null. */
export function getMonthGrid(year, month) {
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const cells = [...Array(offset).fill(null)];
  for (let d = 1; d <= daysInMonth(year, month); d += 1) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
