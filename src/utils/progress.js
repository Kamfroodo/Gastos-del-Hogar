import { formatCLP } from './format';

/** Porcentaje de gastos pagados (por monto; si no hay montos, por cantidad). */
export function getPaidPct({ totalExpenses, paidExpenses, paidCount, pendingCount }) {
  const totalCount = paidCount + pendingCount;
  if (totalExpenses > 0) return Math.round((paidExpenses / totalExpenses) * 100);
  return totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;
}

/**
 * Mensajes cortos sobre cómo va el mes, del más urgente al más amable (máximo 3).
 * tone: 'bad' | 'warn' | 'good' | 'info'. icon: nombre de ícono que resuelve el componente.
 * Sin gastos con monto no hay nada que decir, así que no devuelve mensajes.
 */
export function getProgressMessages(totals, budgetRows = [], savingsGoal = 0) {
  const { totalIncome, totalExpenses, balance, paidExpenses, paidCount, pendingCount } = totals;
  if (!(totalExpenses > 0)) return [];

  const messages = [];
  const paidPct = getPaidPct(totals);

  // Sin ingresos registrados el «déficit» es solo que aún no se han cargado: no se avisa.
  if (balance < 0 && totalIncome > 0) {
    messages.push({
      id: 'deficit',
      tone: 'bad',
      icon: 'down',
      text: `Los gastos superan a los ingresos por ${formatCLP(-balance)}.`,
    });
  }

  const over = budgetRows.filter((r) => r.status === 'over').sort((a, b) => a.remaining - b.remaining);
  if (over.length > 0) {
    const r = over[0];
    const extra = over.length > 1 ? ` (y ${over.length - 1} más)` : '';
    messages.push({
      id: 'budget-over',
      tone: 'bad',
      icon: 'alert',
      text: `${r.category} se pasó de su tope por ${formatCLP(-r.remaining)}${extra}.`,
    });
  }

  const warn = budgetRows.filter((r) => r.status === 'warn').sort((a, b) => b.pct - a.pct);
  if (warn.length > 0) {
    const r = warn[0];
    messages.push({
      id: 'budget-warn',
      tone: 'warn',
      icon: 'alert',
      text: `Llevas ${r.pct} % del presupuesto de ${r.category}; quedan ${formatCLP(r.remaining)}.`,
    });
  }

  if (pendingCount === 0 && paidCount > 0) {
    messages.push({
      id: 'all-paid',
      tone: 'good',
      icon: 'party',
      text: '¡Todo pagado este mes! Buen trabajo.',
    });
  } else if (paidPct >= 50) {
    messages.push({
      id: 'paid-progress',
      tone: 'info',
      icon: 'check',
      text: `Llevas ${paidPct} % de los gastos pagados; faltan ${formatCLP(totalExpenses - paidExpenses)}.`,
    });
  }

  if (over.length === 0 && warn.length === 0) {
    const calm = budgetRows
      .filter((r) => r.status === 'ok' && r.pct >= 50)
      .sort((a, b) => b.pct - a.pct)[0];
    if (calm) {
      messages.push({
        id: 'budget-ok',
        tone: 'info',
        icon: 'target',
        text: `Llevas ${calm.pct} % del presupuesto de ${calm.category}; todo en orden.`,
      });
    }
  }

  if (savingsGoal > 0 && totalIncome > 0) {
    messages.push(
      balance >= savingsGoal
        ? {
            id: 'goal-met',
            tone: 'good',
            icon: 'piggy',
            text: `Meta de ahorro cumplida: te quedan ${formatCLP(balance)} y tu meta es ${formatCLP(savingsGoal)}.`,
          }
        : {
            id: 'goal-short',
            tone: balance > 0 ? 'info' : 'warn',
            icon: 'target',
            text: `Para tu meta de ahorro de ${formatCLP(savingsGoal)} te faltan ${formatCLP(savingsGoal - Math.max(balance, 0))}.`,
          }
    );
  }

  if (balance > 0 && totalIncome > 0 && !(savingsGoal > 0)) {
    const freePct = Math.round((balance / totalIncome) * 100);
    messages.push({
      id: 'free',
      tone: 'good',
      icon: 'piggy',
      text: `Después de los gastos te quedan ${formatCLP(balance)} (${freePct} % de tus ingresos).`,
    });
  }

  return messages.slice(0, 3);
}
