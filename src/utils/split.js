/**
 * Reparto de gastos entre personas y balance de «quién pagó qué».
 * Modos de reparto de un gasto: 'income' (según lo que aporta cada uno; el predeterminado),
 * 'equal' (partes iguales) y 'custom' (porcentajes propios que suman 100).
 */
export const SPLIT_MODES = ['income', 'equal', 'custom'];
export const SPLIT_LABELS = {
  income: 'Según los ingresos de cada uno',
  equal: 'En partes iguales',
  custom: 'Porcentajes personalizados',
};

const contributionTotal = (c) => (Number(c?.salary) || 0) + (Number(c?.other) || 0);

/**
 * Reparte `amount` según `weights` con el método del mayor resto: partes enteras que suman
 * exactamente `amount`. Sin pesos positivos o sin monto, todas las partes son 0.
 * Devuelve { [personId]: parte }.
 */
export function splitByWeights(people, weights, amount) {
  const shares = {};
  people.forEach((p) => {
    shares[p.id] = 0;
  });
  const target = Math.round(Number(amount) || 0);
  const total = weights.reduce((s, v) => s + v, 0);
  if (total <= 0 || target <= 0) return shares;

  const raw = weights.map((w) => (target * w) / total);
  const floors = raw.map(Math.floor);
  let remainder = target - floors.reduce((s, v) => s + v, 0);
  raw
    .map((value, idx) => ({ idx, frac: value - Math.floor(value) }))
    .filter(({ idx }) => weights[idx] > 0)
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ idx }) => {
      if (remainder > 0) {
        floors[idx] += 1;
        remainder -= 1;
      }
    });
  people.forEach((p, idx) => {
    shares[p.id] = floors[idx];
  });
  return shares;
}

function weightsFor(expense, people, contributions, equalIfNoIncome) {
  const equal = people.map(() => 1);
  if (expense.split === 'equal') return equal;
  if (expense.split === 'custom' && expense.shares) {
    const w = people.map((p) => Math.max(0, Number(expense.shares[p.id]) || 0));
    return w.some((v) => v > 0) ? w : equal;
  }
  const w = people.map((p) => contributionTotal(contributions?.[p.id]));
  return equalIfNoIncome && w.every((v) => v <= 0) ? equal : w;
}

const add = (target, part) => {
  Object.keys(part).forEach((id) => {
    target[id] = (target[id] || 0) + part[id];
  });
};

/**
 * Parte de cada persona en los gastos del mes: { total, pending } por id.
 * Los gastos «según ingresos» se reparten juntos (misma exactitud de siempre); los iguales y
 * personalizados, uno por uno.
 */
export function getPersonShares(expenses, people, contributions) {
  const result = { total: {}, pending: {} };
  people.forEach((p) => {
    result.total[p.id] = 0;
    result.pending[p.id] = 0;
  });

  [
    ['total', () => true],
    ['pending', (e) => !e.paid],
  ].forEach(([key, include]) => {
    const list = expenses.filter(include);
    const incomeSum = list
      .filter((e) => !e.split || e.split === 'income')
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    add(result[key], splitByWeights(people, weightsFor({}, people, contributions, false), incomeSum));
    list
      .filter((e) => e.split === 'equal' || e.split === 'custom')
      .forEach((e) => {
        add(result[key], splitByWeights(people, weightsFor(e, people, contributions, false), e.amount));
      });
  });
  return result;
}

/**
 * Balance entre personas con los gastos que indican «quién pagó» (paidBy).
 * net > 0: puso de más y le deben; net < 0: debe. transfers: quién le paga a quién para quedar a mano.
 * Si nadie tiene ingresos, los gastos «según ingresos» se toman como partes iguales.
 */
export function getBalance(expenses, people, contributions) {
  const ids = new Set(people.map((p) => p.id));
  const tracked = expenses.filter((e) => e.paidBy && ids.has(e.paidBy) && Number(e.amount) > 0);
  const rows = people.map((p) => ({ id: p.id, name: p.name, paid: 0, owed: 0, net: 0 }));
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));

  tracked.forEach((e) => {
    byId[e.paidBy].paid += Math.round(Number(e.amount));
    const parts = splitByWeights(people, weightsFor(e, people, contributions, true), e.amount);
    people.forEach((p) => {
      byId[p.id].owed += parts[p.id];
    });
  });
  rows.forEach((r) => {
    r.net = r.paid - r.owed;
  });

  const debtors = rows.filter((r) => r.net < 0).map((r) => ({ ...r, left: -r.net })).sort((a, b) => b.left - a.left);
  const creditors = rows.filter((r) => r.net > 0).map((r) => ({ ...r, left: r.net })).sort((a, b) => b.left - a.left);
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].left, creditors[j].left);
    if (amount > 0) transfers.push({ from: debtors[i].name, to: creditors[j].name, amount });
    debtors[i].left -= amount;
    creditors[j].left -= amount;
    if (debtors[i].left === 0) i += 1;
    if (creditors[j].left === 0) j += 1;
  }

  return { rows, transfers, trackedCount: tracked.length };
}
