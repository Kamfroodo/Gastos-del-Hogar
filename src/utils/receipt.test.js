import { describe, expect, it } from 'vitest';
import { fitWithin, isValidReceiptPath } from './receipt';

describe('fitWithin', () => {
  it('reduce el lado largo a 1280 manteniendo la proporción', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 960, height: 1280 });
  });
  it('no agranda las fotos pequeñas', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it('nunca devuelve 0', () => {
    expect(fitWithin(10000, 1).height).toBe(1);
  });
});

describe('isValidReceiptPath', () => {
  const H = '11111111-1111-4111-8111-111111111111';
  it('acepta «hogar/archivo»', () => {
    expect(isValidReceiptPath(`${H}/abc-123.jpg`)).toBe(true);
  });
  it('rechaza rutas peligrosas o ajenas', () => {
    expect(isValidReceiptPath('../x.jpg')).toBe(false);
    expect(isValidReceiptPath(`${H}/../otro/a.jpg`)).toBe(false);
    expect(isValidReceiptPath('no-uuid/a.jpg')).toBe(false);
    expect(isValidReceiptPath(`${H}/a/b.jpg`)).toBe(false);
    expect(isValidReceiptPath(null)).toBe(false);
  });
});
