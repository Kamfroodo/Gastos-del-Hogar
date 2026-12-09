import { describe, expect, it } from 'vitest';
import { getBalance, getPersonShares, splitByWeights } from './split';

const ana = { id: 'a', name: 'Ana' };
const beto = { id: 'b', name: 'Beto' };
const people = [ana, beto];
const contrib = { a: { salary: 1000000, other: 0 }, b: { salary: 500000, other: 0 } };
const ex = (o) => ({ id: 'x', amount: 100000, paid: false, ...o });

describe('splitByWeights', () => {
  it('suma exacto con el mayor resto', () => {
    const s = splitByWeights([ana, beto, { id: 'c', name: 'C' }], [1, 1, 1], 100);
    expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('sin pesos o sin monto devuelve ceros', () => {
    expect(splitByWeights(people, [0, 0], 100)).toEqual({ a: 0, b: 0 });
    expect(splitByWeights(people, [1, 1], 0)).toEqual({ a: 0, b: 0 });
  });
});

describe('getPersonShares', () => {
  it('según ingresos: 2/3 y 1/3', () => {
    const s = getPersonShares([ex()], people, contrib);
    expect(s.total).toEqual({ a: 66667, b: 33333 });
  });
  it('partes iguales y 60/40 por gasto', () => {
    const s = getPersonShares(
      [ex({ split: 'equal' }), ex({ id: 'y', split: 'custom', shares: { a: 60, b: 40 } })],
      people, contrib
    );
    expect(s.total).toEqual({ a: 50000 + 60000, b: 50000 + 40000 });
  });
  it('lo pendiente solo cuenta gastos sin pagar', () => {
    const s = getPersonShares([ex({ split: 'equal', paid: true }), ex({ id: 'y', split: 'equal' })], people, contrib);
    expect(s.total.a).toBe(100000);
    expect(s.pending.a).toBe(50000);
  });
});

describe('getBalance', () => {
  it('quien pagó de más recibe; propone el traspaso', () => {
    const b = getBalance([ex({ amount: 120000, paidBy: 'a', split: 'equal' })], people, contrib);
    expect(b.rows.find((r) => r.id === 'a').net).toBe(60000);
    expect(b.transfers).toEqual([{ from: 'Beto', to: 'Ana', amount: 60000 }]);
  });
  it('compensa pagos cruzados', () => {
    const b = getBalance(
      [ex({ amount: 100000, paidBy: 'a', split: 'equal' }), ex({ id: 'y', amount: 40000, paidBy: 'b', split: 'equal' })],
      people, contrib
    );
    expect(b.transfers).toEqual([{ from: 'Beto', to: 'Ana', amount: 30000 }]);
  });
  it('proporcional a sueldos y, sin ingresos, partes iguales', () => {
    const prop = getBalance([ex({ amount: 90000, paidBy: 'a' })], people, contrib);
    expect(prop.transfers).toEqual([{ from: 'Beto', to: 'Ana', amount: 30000 }]);
    const none = getBalance([ex({ amount: 90000, paidBy: 'a' })], people, {});
    expect(none.transfers).toEqual([{ from: 'Beto', to: 'Ana', amount: 45000 }]);
  });
  it('ignora gastos sin «quién pagó» o de una persona que ya no existe', () => {
    const b = getBalance([ex(), ex({ id: 'y', paidBy: 'zzz' })], people, contrib);
    expect(b.trackedCount).toBe(0);
    expect(b.transfers).toEqual([]);
  });
});
