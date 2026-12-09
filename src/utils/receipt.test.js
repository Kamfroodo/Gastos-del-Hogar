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

import { findOrphanReceipts, usedReceiptPaths } from './receipt';

describe('boletas huérfanas', () => {
  const H = '11111111-1111-4111-8111-111111111111';
  const f = (id, hoursAgo) => ({ name: `${id}.jpg`, created_at: new Date(Date.now() - hoursAgo * 3600e3).toISOString() });
  const A = '22222222-2222-4222-8222-222222222222';
  const B = '33333333-3333-4333-8333-333333333333';
  const C = '44444444-4444-4444-8444-444444444444';

  it('reúne las rutas usadas de todos los meses', () => {
    const used = usedReceiptPaths({ '2026-01': { expenses: [{ receiptPath: `${H}/${A}.jpg` }, {}] }, '2026-02': { expenses: [] } });
    expect([...used]).toEqual([`${H}/${A}.jpg`]);
  });
  it('solo marca las fotos sin gasto y con más de un día', () => {
    const used = new Set([`${H}/${A}.jpg`]);
    const files = [f(A, 100), f(B, 100), f(C, 2)];
    expect(findOrphanReceipts(H, files, used)).toEqual([`${H}/${B}.jpg`]);
  });
  it('no borra nada si los datos no tienen ninguna boleta pero hay fotos', () => {
    expect(findOrphanReceipts(H, [f(A, 100)], new Set())).toEqual([]);
  });
  it('ignora nombres raros y fechas inválidas', () => {
    const files = [{ name: '../x.jpg', created_at: new Date(0).toISOString() }, { name: `${A}.jpg`, created_at: 'no' }];
    expect(findOrphanReceipts(H, files, new Set(['x']))).toEqual([]);
  });
  it('limita cuántas borra por vuelta', () => {
    const many = Array.from({ length: 150 }, (_, i) => f(`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`, 100));
    expect(findOrphanReceipts(H, many, new Set(['x'])).length).toBe(100);
  });
});
