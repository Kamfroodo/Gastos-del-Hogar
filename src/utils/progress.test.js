import { describe, expect, it } from 'vitest';
import { getPaidPct, getProgressMessages } from './progress';

const totals = (over = {}) => ({
  totalIncome: 1000000,
  totalExpenses: 500000,
  balance: 500000,
  paidExpenses: 0,
  pendingExpenses: 500000,
  paidCount: 0,
  pendingCount: 3,
  ...over,
});
const row = (category, status, pct, remaining) => ({ category, status, pct, remaining, limit: 1, spent: 0 });
const ids = (m) => m.map((x) => x.id);

describe('getProgressMessages', () => {
  it('sin gastos con monto no dice nada', () => {
    expect(getProgressMessages(totals({ totalExpenses: 0, balance: 1000000 }))).toEqual([]);
  });

  it('sin ingresos registrados no avisa de déficit', () => {
    const m = getProgressMessages(totals({ totalIncome: 0, balance: -500000 }));
    expect(ids(m)).not.toContain('deficit');
  });

  it('avisa del déficit primero', () => {
    const m = getProgressMessages(totals({ balance: -20000, totalExpenses: 1020000 }));
    expect(m[0]).toMatchObject({ id: 'deficit', tone: 'bad' });
    expect(m[0].text).toContain('$20.000');
  });

  it('una categoría excedida pasa antes que una cercana al límite', () => {
    const rows = [row('Ocio', 'warn', 85, 15000), row('Alimentación', 'over', 120, -20000)];
    const m = getProgressMessages(totals(), rows);
    expect(ids(m).slice(0, 2)).toEqual(['budget-over', 'budget-warn']);
    expect(m[0].text).toContain('Alimentación');
    expect(m[0].text).toContain('$20.000');
  });

  it('cuenta las demás excedidas', () => {
    const rows = [row('A', 'over', 120, -1000), row('B', 'over', 130, -5000)];
    expect(getProgressMessages(totals(), rows)[0].text).toContain('y 1 más');
    expect(getProgressMessages(totals(), rows)[0].text).toContain('B se pasó');
  });

  it('celebra cuando todo está pagado', () => {
    const m = getProgressMessages(totals({ paidCount: 3, pendingCount: 0, paidExpenses: 500000, pendingExpenses: 0 }));
    expect(ids(m)).toContain('all-paid');
    expect(ids(m)).not.toContain('paid-progress');
  });

  it('muestra el avance de pagos desde el 50 %', () => {
    const half = totals({ paidCount: 1, paidExpenses: 250000, pendingExpenses: 250000 });
    expect(ids(getProgressMessages(half))).toContain('paid-progress');
    const little = totals({ paidCount: 1, paidExpenses: 100000, pendingExpenses: 400000 });
    expect(ids(getProgressMessages(little))).not.toContain('paid-progress');
  });

  it('con presupuestos en orden destaca el más avanzado', () => {
    const rows = [row('Ocio', 'ok', 55, 1), row('Alimentación', 'ok', 70, 1), row('Salud', 'ok', 10, 1)];
    const m = getProgressMessages(totals(), rows);
    expect(m.find((x) => x.id === 'budget-ok').text).toContain('70 % del presupuesto de Alimentación');
  });

  it('nunca devuelve más de 3 mensajes', () => {
    const rows = [row('A', 'over', 120, -1), row('B', 'warn', 90, 1)];
    const t = totals({ balance: -5, paidCount: 3, pendingCount: 0, paidExpenses: 500000 });
    expect(getProgressMessages(t, rows).length).toBeLessThanOrEqual(3);
  });
});

describe('meta de ahorro', () => {
  it('avisa lo que falta para la meta', () => {
    const m = getProgressMessages(totals({ balance: 60000 }), [], 100000);
    expect(m.find((x) => x.id === 'goal-short').text).toContain('te faltan $40.000');
  });
  it('celebra cuando se cumple y reemplaza el mensaje de saldo libre', () => {
    const m = getProgressMessages(totals({ balance: 150000 }), [], 100000);
    expect(ids(m)).toContain('goal-met');
    expect(ids(m)).not.toContain('free');
  });
  it('sin meta todo queda como antes', () => {
    expect(ids(getProgressMessages(totals()))).toContain('free');
  });
  it('sin ingresos no habla de la meta', () => {
    expect(ids(getProgressMessages(totals({ totalIncome: 0, balance: -500000 }), [], 100000))).not.toContain('goal-short');
  });
});

describe('getPaidPct', () => {
  it('usa montos y, sin montos, la cantidad', () => {
    expect(getPaidPct(totals({ paidExpenses: 125000 }))).toBe(25);
    expect(getPaidPct({ totalExpenses: 0, paidExpenses: 0, paidCount: 1, pendingCount: 3 })).toBe(25);
    expect(getPaidPct({ totalExpenses: 0, paidExpenses: 0, paidCount: 0, pendingCount: 0 })).toBe(0);
  });
});
