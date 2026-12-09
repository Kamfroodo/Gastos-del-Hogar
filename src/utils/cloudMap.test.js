import { describe, expect, it } from 'vitest';
import { appDataFromRows, diffRows, emptyRows, rowsFromAppData, toUuid } from './cloudMap';

const H = '11111111-1111-4111-8111-111111111111';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const data = () => ({
  version: 1,
  people: [{ id: 'per-1', name: 'Ana' }, { id: 'per-2', name: 'Beto', avatar: 'data:image/jpeg;base64,/9j/4AAQ' }],
  periods: {
    '2026-12': {
      expenses: [
        { id: 'exp-a', name: 'Luz', amount: 45000, category: 'Servicios Básicos', date: '2026-12-15', paid: false, isFixed: true, isDefault: true, dueDay: 15, paidBy: 'per-1', split: 'custom', shares: { 'per-1': 60, 'per-2': 40 } },
        { id: 'exp-def0~2026-12', name: 'Agua', amount: 15000, category: 'Servicios Básicos', date: '2026-12-01', paid: true, isFixed: true, isDefault: true },
      ],
      contributions: { 'per-1': { salary: 1000000, other: 0 } },
    },
  },
  budgets: { Ocio: 50000 },
  debts: [{ id: 'debt-1', name: 'Visa', type: 'Tarjeta de crédito', balance: 200000, installment: 100000, dueDay: 10, payments: [{ period: '2026-12', amount: 100000 }] }],
});

describe('toUuid', () => {
  it('genera UUID v4 válidos, deterministas y distintos por hogar', () => {
    const a = toUuid('exp-abc', H);
    expect(a).toMatch(UUID);
    expect(toUuid('exp-abc', H)).toBe(a);
    expect(toUuid('exp-abc', '22222222-2222-4222-8222-222222222222')).not.toBe(a);
    expect(toUuid('exp-abd', H)).not.toBe(a);
  });
  it('conserva un UUID que ya lo es', () => {
    expect(toUuid('AAAAAAAA-1111-4111-8111-111111111111', H)).toBe('aaaaaaaa-1111-4111-8111-111111111111');
  });
  it('no repite en miles de ids', () => {
    const s = new Set();
    for (let i = 0; i < 5000; i += 1) s.add(toUuid(`exp-${i}~2026-12`, H));
    expect(s.size).toBe(5000);
  });
});

describe('rowsFromAppData / appDataFromRows', () => {
  it('ida y vuelta conserva los datos', () => {
    const rows = rowsFromAppData(data(), H);
    const asArrays = Object.fromEntries(Object.entries(rows).map(([t, m]) => [t, [...m.values()]]));
    const back = appDataFromRows(asArrays);
    const exp = back.periods['2026-12'].expenses.find((e) => e.name === 'Luz');
    expect(exp).toMatchObject({ amount: 45000, dueDay: 15, split: 'custom', isFixed: true });
    expect(exp.paidBy).toBe(back.people.find((p) => p.name === 'Ana').id);
    expect(back.people.find((p) => p.name === 'Beto').avatar).toBeDefined();
    expect(back.budgets).toEqual({ Ocio: 50000 });
    expect(back.debts[0]).toMatchObject({ name: 'Visa', balance: 200000, dueDay: 10 });
    expect(back.debts[0].payments).toEqual([{ period: '2026-12', amount: 100000 }]);
    expect(Object.values(back.periods['2026-12'].contributions)).toEqual([{ salary: 1000000, other: 0 }]);
  });

  it('los ids de las filas son UUID y paid_by apunta a una persona existente', () => {
    const rows = rowsFromAppData(data(), H);
    const ids = [...rows.hh_expenses.values()].map((r) => r.id);
    ids.forEach((id) => expect(id).toMatch(UUID));
    const luz = [...rows.hh_expenses.values()].find((r) => r.name === 'Luz');
    expect(rows.hh_people.has(luz.paid_by)).toBe(true);
  });

  it('paid_by de una persona que ya no existe queda en null', () => {
    const d = data();
    d.people = d.people.filter((p) => p.id !== 'per-1');
    const luz = [...rowsFromAppData(d, H).hh_expenses.values()].find((r) => r.name === 'Luz');
    expect(luz.paid_by).toBeNull();
  });

  it('la ruta de la boleta hace el viaje de ida y vuelta', () => {
    const d = data();
    d.periods['2026-12'].expenses[1].receiptPath = `${H}/abc.jpg`;
    const rows = rowsFromAppData(d, H);
    const agua = [...rows.hh_expenses.values()].find((r) => r.name === 'Agua');
    expect(agua.receipt_path).toBe(`${H}/abc.jpg`);
    const back = appDataFromRows(Object.fromEntries(Object.entries(rows).map(([t, m]) => [t, [...m.values()]])));
    expect(back.periods['2026-12'].expenses.find((e) => e.name === 'Agua').receiptPath).toBe(`${H}/abc.jpg`);
  });

  it('un estado vacío no genera filas', () => {
    const rows = emptyRows();
    expect(Object.values(rows).every((m) => m.size === 0)).toBe(true);
  });
});

describe('diffRows', () => {
  const R = (d) => rowsFromAppData(d, H);

  it('sin cambios no hay nada que enviar', () => {
    expect(diffRows(R(data()), R(data())).count).toBe(0);
  });

  it('un cambio de monto actualiza solo esa fila', () => {
    const next = data();
    next.periods['2026-12'].expenses[0].amount = 52000;
    const d = diffRows(R(data()), R(next));
    expect(d.count).toBe(1);
    expect(d.upserts.hh_expenses[0]).toMatchObject({ name: 'Luz', amount: 52000 });
    expect(d.deletes).toEqual({});
  });

  it('agregar y quitar', () => {
    const next = data();
    next.periods['2026-12'].expenses.pop();
    next.periods['2026-12'].expenses.push({ id: 'exp-new', name: 'Gas', amount: 20000, category: 'Servicios Básicos', date: '2026-12-01', paid: false, isFixed: false, isDefault: false });
    const d = diffRows(R(data()), R(next));
    expect(d.upserts.hh_expenses.map((r) => r.name)).toEqual(['Gas']);
    expect(d.deletes.hh_expenses.map((r) => r.name)).toEqual(['Agua']);
  });

  it('quitar un presupuesto, un aporte y un pago de cuota', () => {
    const next = data();
    next.budgets = {};
    next.periods['2026-12'].contributions = {};
    next.debts[0].payments = [];
    const d = diffRows(R(data()), R(next));
    expect(d.deletes.hh_budgets).toHaveLength(1);
    expect(d.deletes.hh_contributions).toHaveLength(1);
    expect(d.deletes.hh_debt_payments).toHaveLength(1);
  });

  it('subir todo desde cero (migrar datos locales)', () => {
    const d = diffRows(emptyRows(), R(data()));
    expect(d.upserts.hh_people).toHaveLength(2);
    expect(d.upserts.hh_expenses).toHaveLength(2);
    expect(d.upserts.hh_debt_payments).toHaveLength(1);
    expect(d.deletes).toEqual({});
  });

  it('un id de la app y el UUID tras recargar dan las mismas filas (no re-escribe)', () => {
    const rows = R(data());
    const back = appDataFromRows(Object.fromEntries(Object.entries(rows).map(([t, m]) => [t, [...m.values()]])));
    expect(diffRows(rows, R(back)).count).toBe(0);
  });
});
