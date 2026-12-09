import { describe, expect, it } from 'vitest';
import {
  MAX_MONEY_DIGITS,
  formatCLP,
  formatShortDate,
  formatThousands,
  getPeriodKey,
  getPreviousPeriod,
  parseMoney,
} from './format';

describe('formatThousands', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1000, '1.000'],
    [1250000, '1.250.000'],
    [1234567890, '1.234.567.890'],
  ])('%s → %s', (input, expected) => {
    expect(formatThousands(input)).toBe(expected);
  });

  it('redondea y descarta el signo y los valores no numéricos', () => {
    expect(formatThousands(1500.6)).toBe('1.501');
    expect(formatThousands(-2500)).toBe('2.500');
    expect(formatThousands('abc')).toBe('0');
    expect(formatThousands(undefined)).toBe('0');
  });
});

describe('formatCLP', () => {
  it('antepone $ y mantiene el signo negativo delante', () => {
    expect(formatCLP(1250000)).toBe('$1.250.000');
    expect(formatCLP(-4500)).toBe('-$4.500');
    expect(formatCLP(0)).toBe('$0');
    expect(formatCLP(null)).toBe('$0');
  });
});

describe('parseMoney', () => {
  it('lee solo los dígitos, venga como venga el texto', () => {
    expect(parseMoney('1.250.000')).toBe(1250000);
    expect(parseMoney('$ 1250000')).toBe(1250000);
    expect(parseMoney('12a3')).toBe(123);
    expect(parseMoney('007')).toBe(7);
  });

  it('devuelve 0 para vacío o sin dígitos', () => {
    expect(parseMoney('')).toBe(0);
    expect(parseMoney('abc')).toBe(0);
    expect(parseMoney(null)).toBe(0);
    expect(parseMoney(undefined)).toBe(0);
  });

  it('ignora signo y decimales: solo pesos enteros y positivos', () => {
    expect(parseMoney('-500')).toBe(500);
    expect(parseMoney('1,5')).toBe(15);
  });

  it('limita el largo para no perder precisión', () => {
    const huge = '9'.repeat(30);
    const result = parseMoney(huge);
    expect(String(result)).toHaveLength(MAX_MONEY_DIGITS);
    expect(Number.isSafeInteger(result)).toBe(true);
  });

  it('es la inversa de formatThousands', () => {
    for (const n of [0, 5, 999, 1000, 123456, 1250000, 999999999999]) {
      expect(parseMoney(formatThousands(n))).toBe(n);
    }
  });
});

describe('períodos y fechas', () => {
  it('getPeriodKey rellena el mes con cero', () => {
    expect(getPeriodKey(2026, 3)).toBe('2026-03');
    expect(getPeriodKey(2026, 12)).toBe('2026-12');
  });

  it('getPreviousPeriod cruza el año en enero', () => {
    expect(getPreviousPeriod(2026, 5)).toEqual({ year: 2026, month: 4 });
    expect(getPreviousPeriod(2026, 1)).toEqual({ year: 2025, month: 12 });
  });

  it('formatShortDate pasa de ISO a día/mes/año', () => {
    expect(formatShortDate('2026-05-09')).toBe('09/05/2026');
    expect(formatShortDate('')).toBe('');
    expect(formatShortDate('sinfecha')).toBe('');
  });
});
