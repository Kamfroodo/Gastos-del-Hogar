import { describe, expect, it } from 'vitest';
import { SORT_OPTIONS, matchesQuery, normalizeText, sortExpenses } from './expenses';

const e = (id, name, over = {}) => ({
  id,
  name,
  amount: 0,
  category: 'Otros',
  date: '2026-05-01',
  ...over,
});

const ids = (list) => list.map((x) => x.id);

describe('normalizeText', () => {
  it('quita tildes, pasa a minúsculas y recorta espacios', () => {
    expect(normalizeText('  Alimentación ')).toBe('alimentacion');
    expect(normalizeText('ÑANDÚ')).toBe('nandu');
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
  });
});

describe('matchesQuery', () => {
  const luz = e('1', 'Luz', { category: 'Servicios Básicos', amount: 45000 });
  const super_ = e('2', 'Supermercado', { category: 'Alimentación', amount: 85990 });

  it('una búsqueda vacía o de solo espacios coincide con todo', () => {
    expect(matchesQuery(luz, '')).toBe(true);
    expect(matchesQuery(luz, '   ')).toBe(true);
    expect(matchesQuery(luz, undefined)).toBe(true);
  });

  it('busca en el nombre sin distinguir mayúsculas', () => {
    expect(matchesQuery(luz, 'LUZ')).toBe(true);
    expect(matchesQuery(luz, 'lu')).toBe(true);
    expect(matchesQuery(luz, 'agua')).toBe(false);
  });

  it('busca en la categoría e ignora las tildes', () => {
    expect(matchesQuery(super_, 'alimentacion')).toBe(true);
    expect(matchesQuery(super_, 'ALIMENTACIÓN')).toBe(true);
    expect(matchesQuery(luz, 'basicos')).toBe(true);
  });

  it('todas las palabras deben coincidir (AND), en cualquier orden', () => {
    expect(matchesQuery(luz, 'luz servicios')).toBe(true);
    expect(matchesQuery(luz, 'servicios luz')).toBe(true);
    expect(matchesQuery(luz, 'luz alimentacion')).toBe(false);
  });

  it('busca en el monto con 2 o más dígitos, con o sin puntos y $', () => {
    expect(matchesQuery(luz, '45000')).toBe(true);
    expect(matchesQuery(luz, '45.000')).toBe(true);
    expect(matchesQuery(luz, '$45.000')).toBe(true);
    expect(matchesQuery(luz, '450')).toBe(true);
    expect(matchesQuery(luz, '99')).toBe(false);
  });

  it('un solo dígito no busca en el monto (demasiado ruido)', () => {
    expect(matchesQuery(luz, '4')).toBe(false);
    expect(matchesQuery(luz, '0')).toBe(false);
  });

  it('un gasto de $0 no coincide con búsquedas numéricas', () => {
    const agua = e('3', 'Agua', { amount: 0 });
    expect(matchesQuery(agua, '00')).toBe(false);
    expect(matchesQuery(agua, '10')).toBe(false);
    expect(matchesQuery(agua, 'agua')).toBe(true); // por nombre sí
  });

  it('mezcla texto y número', () => {
    expect(matchesQuery(luz, 'luz 45000')).toBe(true);
    expect(matchesQuery(luz, 'luz 99999')).toBe(false);
  });
});

describe('sortExpenses', () => {
  const list = [
    e('a', 'Gas', { amount: 20000, date: '2026-05-10' }),
    e('b', 'Agua', { amount: 5000, date: '2026-05-02' }),
    e('c', 'Ñoquis', { amount: 5000, date: '2026-05-20' }),
    e('d', 'Luz', { amount: 45000, date: '2026-05-05' }),
    e('e', 'Zapatos', { amount: 0, date: '' }),
  ];

  it('default conserva el orden y devuelve una copia', () => {
    const out = sortExpenses(list, 'default');
    expect(ids(out)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(out).not.toBe(list);
  });

  it('un modo desconocido se comporta como default', () => {
    expect(ids(sortExpenses(list, 'inventado'))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('no modifica la lista original', () => {
    const before = ids(list);
    sortExpenses(list, 'name');
    sortExpenses(list, 'amount-desc');
    expect(ids(list)).toEqual(before);
  });

  it('por nombre usa el orden del español (Ñ después de N, sin importar tildes)', () => {
    expect(ids(sortExpenses(list, 'name'))).toEqual(['b', 'a', 'd', 'c', 'e']);
    const accents = [e('1', 'Árbol'), e('2', 'Zorro'), e('3', 'Banco')];
    expect(ids(sortExpenses(accents, 'name'))).toEqual(['1', '3', '2']);
  });

  it('por nombre ordena los números como números (Cuota 2 antes que Cuota 10)', () => {
    const cuotas = [e('1', 'Cuota 10'), e('2', 'Cuota 2'), e('3', 'Cuota 1')];
    expect(ids(sortExpenses(cuotas, 'name'))).toEqual(['3', '2', '1']);
  });

  it('por monto, de mayor a menor y de menor a mayor', () => {
    expect(ids(sortExpenses(list, 'amount-desc'))).toEqual(['d', 'a', 'b', 'c', 'e']);
    expect(ids(sortExpenses(list, 'amount-asc'))).toEqual(['e', 'b', 'c', 'a', 'd']);
  });

  it('es estable: ante empates mantiene el orden de ingreso', () => {
    // b y c tienen el mismo monto (5000): siempre b antes que c, en ambos sentidos
    expect(ids(sortExpenses(list, 'amount-desc')).indexOf('b')).toBeLessThan(
      ids(sortExpenses(list, 'amount-desc')).indexOf('c')
    );
    expect(ids(sortExpenses(list, 'amount-asc')).indexOf('b')).toBeLessThan(
      ids(sortExpenses(list, 'amount-asc')).indexOf('c')
    );
  });

  it('por fecha, con los gastos sin fecha siempre al final', () => {
    expect(ids(sortExpenses(list, 'date-asc'))).toEqual(['b', 'd', 'a', 'c', 'e']);
    expect(ids(sortExpenses(list, 'date-desc'))).toEqual(['c', 'a', 'd', 'b', 'e']);
  });

  it('tolera montos no numéricos como 0', () => {
    const weird = [e('1', 'A', { amount: 'abc' }), e('2', 'B', { amount: 10 })];
    expect(ids(sortExpenses(weird, 'amount-desc'))).toEqual(['2', '1']);
  });

  it('lista vacía', () => {
    expect(sortExpenses([], 'name')).toEqual([]);
  });
});

describe('SORT_OPTIONS', () => {
  it('tiene valores únicos y empieza por el orden de ingreso', () => {
    const values = SORT_OPTIONS.map((o) => o.value);
    expect(new Set(values).size).toBe(values.length);
    expect(values[0]).toBe('default');
  });

  it('todas las opciones (salvo default) tienen un criterio de orden', () => {
    const sample = [e('1', 'B', { amount: 2 }), e('2', 'A', { amount: 1 })];
    for (const { value } of SORT_OPTIONS.filter((o) => o.value !== 'default')) {
      expect(sortExpenses(sample, value)).toHaveLength(2);
    }
  });
});
