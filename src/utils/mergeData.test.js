import { describe, expect, it } from 'vitest';
import { hasLocalContent, mergeLocalData } from './mergeData';
import { toUuid } from './cloudMap';

const H = '11111111-1111-4111-8111-111111111111';
const exp = (id, o = {}) => ({ id, name: 'X', amount: 1000, category: 'Otros', date: '2026-12-01', paid: false, isFixed: false, ...o });
const empty = () => ({ version: 1, people: [], periods: {}, budgets: {}, debts: [] });

describe('hasLocalContent', () => {
  it('detecta datos vacíos y con contenido', () => {
    expect(hasLocalContent(empty())).toBe(false);
    expect(hasLocalContent({ ...empty(), budgets: { Ocio: 5 } })).toBe(true);
    expect(hasLocalContent({ ...empty(), periods: { '2026-12': { expenses: [exp('a')], contributions: {} } } })).toBe(true);
  });
});

describe('mergeLocalData', () => {
  const local = {
    ...empty(),
    people: [{ id: 'per-1', name: 'Ana' }, { id: 'per-2', name: 'Luis' }],
    periods: {
      '2026-12': {
        expenses: [exp('exp-1', { paidBy: 'per-1', split: 'custom', shares: { 'per-1': 60, 'per-2': 40 }, receiptPath: 'x/y.jpg' })],
        contributions: { 'per-1': { salary: 900000, other: 0 } },
      },
    },
    budgets: { Ocio: 50000 },
    debts: [{ id: 'debt-1', name: 'Auto', type: 'loan', balance: 1, installment: 1, payments: [] }],
  };

  it('suma todo a un hogar vacío', () => {
    const { data, added } = mergeLocalData(empty(), local, H);
    expect(added).toEqual({ people: 2, expenses: 1, debts: 1 });
    expect(data.people).toHaveLength(2);
    expect(data.budgets.Ocio).toBe(50000);
    expect(data.periods['2026-12'].expenses[0].receiptPath).toBeUndefined();
  });
  it('reutiliza personas con el mismo nombre y reasigna quién pagó y los repartos', () => {
    const cloud = { ...empty(), people: [{ id: 'cloud-ana', name: ' ana ' }] };
    const { data, added } = mergeLocalData(cloud, local, H);
    expect(added.people).toBe(1);
    const e = data.periods['2026-12'].expenses[0];
    expect(e.paidBy).toBe('cloud-ana');
    expect(Object.keys(e.shares)).toEqual(['cloud-ana', 'per-2']);
    expect(data.periods['2026-12'].contributions['cloud-ana'].salary).toBe(900000);
  });
  it('no duplica al subir dos veces (los ids de la nube son UUID derivados)', () => {
    const first = mergeLocalData(empty(), local, H).data;
    const asCloud = {
      ...first,
      periods: { '2026-12': { ...first.periods['2026-12'], expenses: [{ ...first.periods['2026-12'].expenses[0], id: toUuid('exp-1', H) }] } },
      debts: [{ ...first.debts[0], id: toUuid('debt-1', H) }],
    };
    const { added } = mergeLocalData(asCloud, local, H);
    expect(added).toEqual({ people: 0, expenses: 0, debts: 0 });
  });
  it('no pisa aportes ni presupuestos que el hogar ya tiene', () => {
    const cloud = {
      ...empty(),
      people: [{ id: 'c1', name: 'Ana' }],
      budgets: { Ocio: 99 },
      periods: { '2026-12': { expenses: [], contributions: { c1: { salary: 1, other: 0 } } } },
    };
    const { data } = mergeLocalData(cloud, local, H);
    expect(data.budgets.Ocio).toBe(99);
    expect(data.periods['2026-12'].contributions.c1.salary).toBe(1);
  });
});
