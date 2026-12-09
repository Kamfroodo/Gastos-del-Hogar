import { describe, expect, it } from 'vitest';
import { getBudgetRows, spentByCategory, summarizeBudgets } from './budgets';

const exp = (category, amount) => ({ id: `${category}${amount}`, category, amount });
const CATS = ['Vivienda', 'Ocio', 'Salud'];

describe('spentByCategory', () => {
  it('suma por categoría e ignora montos 0 o inválidos', () => {
    const s = spentByCategory([exp('Ocio', 100), exp('Ocio', 50), exp('Salud', 0), exp('Vivienda', 'x')]);
    expect(s).toEqual({ Ocio: 150 });
  });

  it('un gasto sin categoría cuenta como Otros', () => {
    expect(spentByCategory([{ amount: 10 }])).toEqual({ Otros: 10 });
  });
});

describe('getBudgetRows', () => {
  const row = (rows, c) => rows.find((r) => r.category === c);

  it('sin presupuesto: estado none y se informa lo gastado', () => {
    const rows = getBudgetRows(CATS, [exp('Ocio', 500)], {});
    expect(row(rows, 'Ocio')).toMatchObject({ status: 'none', limit: 0, spent: 500 });
  });

  it('bajo el 80 %: ok', () => {
    const r = row(getBudgetRows(CATS, [exp('Ocio', 79)], { Ocio: 100 }), 'Ocio');
    expect(r).toMatchObject({ status: 'ok', pct: 79, remaining: 21 });
  });

  it('desde el 80 % hasta el 100 % exacto: warn', () => {
    expect(row(getBudgetRows(CATS, [exp('Ocio', 80)], { Ocio: 100 }), 'Ocio').status).toBe('warn');
    const full = row(getBudgetRows(CATS, [exp('Ocio', 100)], { Ocio: 100 }), 'Ocio');
    expect(full).toMatchObject({ status: 'warn', remaining: 0, pct: 100 });
  });

  it('pasado del límite: over, con restante negativo y pct sobre 100', () => {
    const r = row(getBudgetRows(CATS, [exp('Ocio', 101)], { Ocio: 100 }), 'Ocio');
    expect(r).toMatchObject({ status: 'over', remaining: -1, pct: 101 });
  });

  it('presupuesto 0, negativo o inválido equivale a no tener presupuesto', () => {
    const rows = getBudgetRows(CATS, [exp('Ocio', 5)], { Ocio: 0, Salud: -3, Vivienda: 'abc' });
    expect(rows.every((r) => r.status === 'none')).toBe(true);
  });

  it('conserva el orden de las categorías dadas', () => {
    expect(getBudgetRows(CATS, [], {}).map((r) => r.category)).toEqual(CATS);
  });
});

describe('summarizeBudgets', () => {
  it('cuenta excedidas, cercanas y con presupuesto', () => {
    const rows = getBudgetRows(
      CATS,
      [exp('Vivienda', 150), exp('Ocio', 90)],
      { Vivienda: 100, Ocio: 100 }
    );
    const s = summarizeBudgets(rows);
    expect(s.over.map((r) => r.category)).toEqual(['Vivienda']);
    expect(s.warn.map((r) => r.category)).toEqual(['Ocio']);
    expect(s.withBudget).toBe(2);
  });
});
