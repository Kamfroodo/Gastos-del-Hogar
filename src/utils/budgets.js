/** La meta de ahorro mensual se guarda junto a los presupuestos, con esta clave (no es una categoría de gasto). */
export const SAVINGS_GOAL_KEY = 'Ahorro mensual';

/** Porcentaje del presupuesto a partir del cual se avisa («cerca del límite»). */
export const WARN_THRESHOLD = 0.8;

/** Gasto del mes por categoría: { [categoría]: total }. */
export function spentByCategory(expenses) {
  const spent = {};
  expenses.forEach((e) => {
    const amount = Number(e.amount) || 0;
    if (amount <= 0) return;
    const cat = e.category || 'Otros';
    spent[cat] = (spent[cat] || 0) + amount;
  });
  return spent;
}

/**
 * Estado de cada categoría respecto a su presupuesto mensual.
 * status: 'none' (sin presupuesto) | 'ok' | 'warn' (≥80 % y hasta el 100 %) | 'over' (excedido).
 * remaining es negativo cuando se excedió. pct no se limita a 100 (la barra lo recorta).
 */
export function getBudgetRows(categories, expenses, budgets) {
  const spent = spentByCategory(expenses);
  return categories.map((category) => {
    const limit = Math.round(Number(budgets?.[category]) || 0);
    const used = spent[category] || 0;
    if (limit <= 0) {
      return { category, limit: 0, spent: used, remaining: 0, pct: 0, status: 'none' };
    }
    const ratio = used / limit;
    let status = 'ok';
    if (used > limit) status = 'over';
    else if (ratio >= WARN_THRESHOLD) status = 'warn';
    return {
      category,
      limit,
      spent: used,
      remaining: limit - used,
      pct: Math.round(ratio * 100),
      status,
    };
  });
}

/** Resumen para anunciar: cuántas categorías están excedidas / cerca del límite. */
export function summarizeBudgets(rows) {
  return {
    over: rows.filter((r) => r.status === 'over'),
    warn: rows.filter((r) => r.status === 'warn'),
    withBudget: rows.filter((r) => r.status !== 'none').length,
  };
}
