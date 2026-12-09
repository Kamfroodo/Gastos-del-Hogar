/**
 * Cuentas por pagar: tarjetas, créditos y préstamos con saldo, cuota mensual y vencimiento.
 * Un pago registra { period: 'AAAA-MM', amount } y descuenta del saldo; se puede deshacer.
 * No suman a los «gastos del mes» (evita contar dos veces lo que ya se anotó como gasto).
 */
export const DEBT_TYPES = ['Tarjeta de crédito', 'Crédito', 'Préstamo familiar', 'Otro'];

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const intAmount = (v, where) => {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Monto inválido en ${where}.`);
  return Math.round(n);
};

export function validateDebts(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('La lista de cuentas por pagar no es válida.');
  const seen = new Set();
  return raw.map((d, i) => {
    if (!isObj(d) || typeof d.id !== 'string' || !d.id || typeof d.name !== 'string' || !d.name.trim()) {
      throw new Error(`La cuenta por pagar n.º ${i + 1} no es válida (falta id o nombre).`);
    }
    if (seen.has(d.id)) throw new Error(`Hay cuentas por pagar repetidas (${d.name}).`);
    seen.add(d.id);
    const payments = Array.isArray(d.payments)
      ? d.payments
          .filter((p) => isObj(p) && PERIOD_RE.test(p.period))
          .map((p) => ({ period: p.period, amount: intAmount(p.amount, `pago de ${d.name}`) }))
      : [];
    return {
      id: d.id,
      name: d.name.trim(),
      type: DEBT_TYPES.includes(d.type) ? d.type : 'Otro',
      balance: intAmount(d.balance, `saldo de ${d.name}`),
      installment: intAmount(d.installment, `cuota de ${d.name}`),
      ...(Number.isInteger(d.dueDay) && d.dueDay >= 1 && d.dueDay <= 31 ? { dueDay: d.dueDay } : {}),
      payments,
    };
  });
}

export const paymentFor = (debt, periodKey) => debt.payments.find((p) => p.period === periodKey);

/** Paga la cuota del mes (o lo que quede). No hace nada si ya se pagó ese mes. */
export function payInstallment(debt, periodKey) {
  if (paymentFor(debt, periodKey) || debt.balance <= 0) return debt;
  const amount = debt.installment > 0 ? Math.min(debt.installment, debt.balance) : debt.balance;
  return {
    ...debt,
    balance: debt.balance - amount,
    payments: [...debt.payments, { period: periodKey, amount }],
  };
}

/** Deshace el pago de ese mes y devuelve el monto al saldo. */
export function undoPayment(debt, periodKey) {
  const p = paymentFor(debt, periodKey);
  if (!p) return debt;
  return {
    ...debt,
    balance: debt.balance + p.amount,
    payments: debt.payments.filter((x) => x !== p),
  };
}

export const totalPaid = (debt) => debt.payments.reduce((s, p) => s + p.amount, 0);

/** Avance de 0 a 100 respecto de lo que se debía al inicio (saldo + pagado). */
export function debtProgressPct(debt) {
  const paid = totalPaid(debt);
  const total = paid + debt.balance;
  return total > 0 ? Math.round((paid / total) * 100) : 0;
}

/** Cuotas que faltan al ritmo actual (null si no hay cuota definida). */
export function installmentsLeft(debt) {
  return debt.installment > 0 ? Math.ceil(debt.balance / debt.installment) : null;
}

export function summarizeDebts(debts, periodKey) {
  const active = debts.filter((d) => d.balance > 0);
  return {
    totalBalance: active.reduce((s, d) => s + d.balance, 0),
    monthlyDue: active
      .filter((d) => !paymentFor(d, periodKey))
      .reduce((s, d) => s + Math.min(d.installment || d.balance, d.balance), 0),
    activeCount: active.length,
  };
}

/** Las cuotas como ítems de vencimiento (misma forma que un gasto) para alertas y calendario. */
export function debtsToDueItems(debts, periodKey) {
  return debts
    .filter((d) => d.dueDay && (d.balance > 0 || paymentFor(d, periodKey)))
    .map((d) => ({
      id: `debt-${d.id}`,
      name: `Cuota ${d.name}`,
      amount: Math.min(d.installment || d.balance, d.balance) || paymentFor(d, periodKey)?.amount || 0,
      paid: Boolean(paymentFor(d, periodKey)),
      dueDay: d.dueDay,
      kind: 'debt',
    }));
}
