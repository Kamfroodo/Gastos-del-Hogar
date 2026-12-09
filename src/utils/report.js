import { MONTH_NAMES, formatCLP, getPeriodKey, getPreviousPeriod } from './format';
import { getBudgetRows, spentByCategory } from './budgets';
import { getPaidPct } from './progress';

const diffText = (diff, unit) =>
  diff === 0 ? `igual que ${unit}` : `${formatCLP(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} que ${unit}`;

/**
 * Resumen del mes en texto para compartir (WhatsApp usa *negrita*). Compara con el mes anterior
 * solo si ese mes está guardado con gastos. `totals` viene de getPeriodTotals.
 */
export function buildMonthSummary({ year, month, totals, expenses, periods, budgets, categories }) {
  const prev = getPreviousPeriod(year, month);
  const prevPeriod = periods?.[getPeriodKey(prev.year, prev.month)];
  const prevName = MONTH_NAMES[prev.month - 1].toLowerCase();
  const prevExpenses = prevPeriod?.expenses || [];
  const prevTotal = prevExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const lines = [`*Gastos del Hogar · ${MONTH_NAMES[month - 1]} ${year}*`];
  if (totals.totalIncome > 0) lines.push(`Ingresos: ${formatCLP(totals.totalIncome)}`);

  const count = totals.paidCount + totals.pendingCount;
  let spentLine = `Gastos: ${formatCLP(totals.totalExpenses)} (${count} ${count === 1 ? 'gasto' : 'gastos'})`;
  if (prevTotal > 0) spentLine += `, ${diffText(totals.totalExpenses - prevTotal, prevName)}`;
  lines.push(spentLine);

  if (totals.totalIncome > 0) lines.push(`Saldo: ${formatCLP(totals.balance)}`);

  if (totals.totalExpenses > 0) {
    const pct = getPaidPct(totals);
    lines.push(
      totals.pendingExpenses > 0
        ? `Pagado: ${pct} % (faltan ${formatCLP(totals.pendingExpenses)})`
        : 'Todo pagado ✅'
    );
  }

  if (prevTotal > 0) {
    const now = spentByCategory(expenses);
    const before = spentByCategory(prevExpenses);
    const biggest = Object.keys({ ...now, ...before })
      .map((c) => ({ c, d: (now[c] || 0) - (before[c] || 0) }))
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    if (biggest && biggest.d !== 0) {
      lines.push(
        `Mayor cambio: ${biggest.c}, ${diffText(biggest.d, prevName)}`
      );
    }
  }

  const over = getBudgetRows(categories, expenses, budgets).filter((r) => r.status === 'over');
  if (over.length > 0) lines.push(`Presupuesto excedido: ${over.map((r) => r.category).join(', ')}`);

  return lines.join('\n');
}

export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
