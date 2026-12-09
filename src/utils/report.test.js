import { describe, expect, it } from 'vitest';
import { buildMonthSummary, whatsappUrl } from './report';

const e = (category, amount, o = {}) => ({ id: category + amount, name: category, category, amount, paid: false, ...o });
const totals = (o = {}) => ({
  totalIncome: 1500000,
  totalExpenses: 850000,
  balance: 650000,
  paidExpenses: 510000,
  pendingExpenses: 340000,
  paidCount: 2,
  pendingCount: 1,
  ...o,
});
const cats = ['Alimentación', 'Ocio'];

describe('buildMonthSummary', () => {
  const periods = { '2026-11': { expenses: [e('Alimentación', 280000), e('Ocio', 100000)], contributions: {} } };
  const base = {
    year: 2026,
    month: 12,
    totals: totals(),
    expenses: [e('Alimentación', 400000), e('Ocio', 100000)],
    periods,
    budgets: {},
    categories: cats,
  };

  it('incluye ingresos, gastos, saldo y avance de pago', () => {
    const t = buildMonthSummary(base);
    expect(t).toContain('*Gastos del Hogar · Diciembre 2026*');
    expect(t).toContain('Ingresos: $1.500.000');
    expect(t).toContain('Saldo: $650.000');
    expect(t).toContain('Pagado: 60 % (faltan $340.000)');
  });
  it('compara con el mes anterior y nombra la categoría que más cambió', () => {
    const t = buildMonthSummary(base);
    expect(t).toContain('$470.000 más que noviembre'); // 850.000 vs 380.000
    expect(t).toContain('Mayor cambio: Alimentación, $120.000 más que noviembre');
  });
  it('sin mes anterior guardado no compara', () => {
    const t = buildMonthSummary({ ...base, periods: {} });
    expect(t).not.toContain('que noviembre');
    expect(t).not.toContain('Mayor cambio');
  });
  it('avisa presupuestos excedidos y todo pagado', () => {
    const t = buildMonthSummary({
      ...base,
      totals: totals({ pendingExpenses: 0, paidCount: 3, pendingCount: 0 }),
      budgets: { Ocio: 50000 },
    });
    expect(t).toContain('Todo pagado');
    expect(t).toContain('Presupuesto excedido: Ocio');
  });
  it('sin ingresos omite ingresos y saldo', () => {
    const t = buildMonthSummary({ ...base, totals: totals({ totalIncome: 0, balance: -850000 }) });
    expect(t).not.toContain('Ingresos:');
    expect(t).not.toContain('Saldo:');
  });
  it('arma el enlace de WhatsApp codificado', () => {
    expect(whatsappUrl('a b\nc')).toBe('https://wa.me/?text=a%20b%0Ac');
  });
});
