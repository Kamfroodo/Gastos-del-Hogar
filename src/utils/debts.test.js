import { describe, expect, it } from 'vitest';
import {
  debtProgressPct,
  debtsToDueItems,
  installmentsLeft,
  payInstallment,
  summarizeDebts,
  undoPayment,
  validateDebts,
} from './debts';

const debt = (o = {}) => ({ id: 'd1', name: 'Visa', type: 'Tarjeta de crédito', balance: 300000, installment: 100000, dueDay: 10, payments: [], ...o });

describe('pagos de cuotas', () => {
  it('descuenta la cuota del saldo y registra el mes', () => {
    const d = payInstallment(debt(), '2026-12');
    expect(d.balance).toBe(200000);
    expect(d.payments).toEqual([{ period: '2026-12', amount: 100000 }]);
  });
  it('no paga dos veces el mismo mes', () => {
    const once = payInstallment(debt(), '2026-12');
    expect(payInstallment(once, '2026-12')).toBe(once);
  });
  it('la última cuota no deja saldo negativo', () => {
    expect(payInstallment(debt({ balance: 40000 }), '2026-12').balance).toBe(0);
  });
  it('deshacer devuelve el monto', () => {
    const d = undoPayment(payInstallment(debt(), '2026-12'), '2026-12');
    expect(d.balance).toBe(300000);
    expect(d.payments).toEqual([]);
  });
  it('sin cuota definida paga todo el saldo', () => {
    expect(payInstallment(debt({ installment: 0 }), '2026-12').balance).toBe(0);
  });
});

describe('resumen y avance', () => {
  it('avance y cuotas restantes', () => {
    const d = payInstallment(debt(), '2026-12');
    expect(debtProgressPct(d)).toBe(33);
    expect(installmentsLeft(d)).toBe(2);
    expect(installmentsLeft(debt({ installment: 0 }))).toBeNull();
  });
  it('suma saldo y cuotas pendientes del mes', () => {
    const paid = payInstallment(debt({ id: 'd2' }), '2026-12');
    const s = summarizeDebts([debt(), paid, debt({ id: 'd3', balance: 0 })], '2026-12');
    expect(s).toEqual({ totalBalance: 500000, monthlyDue: 100000, activeCount: 2 });
  });
  it('cuotas como ítems de vencimiento solo si tienen día', () => {
    const items = debtsToDueItems([debt(), debt({ id: 'd2', dueDay: undefined })], '2026-12');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: 'Cuota Visa', amount: 100000, paid: false, dueDay: 10 });
  });
});

describe('validateDebts', () => {
  it('sin lista devuelve vacío y normaliza campos', () => {
    expect(validateDebts(undefined)).toEqual([]);
    const [d] = validateDebts([{ id: 'a', name: ' Banco ', balance: '1000.4', type: 'raro', dueDay: 40 }]);
    expect(d).toEqual({ id: 'a', name: 'Banco', type: 'Otro', balance: 1000, installment: 0, payments: [] });
  });
  it('rechaza estructuras inválidas', () => {
    expect(() => validateDebts('x')).toThrow();
    expect(() => validateDebts([{ id: 'a' }])).toThrow();
    expect(() => validateDebts([{ id: 'a', name: 'X', balance: -5 }])).toThrow();
    expect(() => validateDebts([{ id: 'a', name: 'X' }, { id: 'a', name: 'Y' }])).toThrow();
  });
});
