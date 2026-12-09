import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createExpensesForPeriod,
  copyContributionsFromPrevMonth,
  copyFixedExpensesFromPrevMonth,
  createEmptyState,
  ensurePeriodData,
  getPeriodTotals,
  importDataFromJson,
  loadAppData,
  saveAppData,
  splitByIncome,
  validateAppData,
} from './storage';

const STORAGE_KEY = 'gastos_hogar_v1';
const CORRUPT_KEY = 'gastos_hogar_v1_corrupt';

/** localStorage mínimo en memoria (los tests corren en Node, sin DOM). */
function installLocalStorage() {
  const store = new Map();
  const fake = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: vi.fn((k, v) => store.set(k, String(v))),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  vi.stubGlobal('localStorage', fake);
  return { store, fake };
}

const expense = (over = {}) => ({
  id: 'e1',
  name: 'Luz',
  amount: 1000,
  category: 'Servicios Básicos',
  date: '2026-05-01',
  paid: false,
  isFixed: true,
  isDefault: true,
  ...over,
});

const stateWith = (periods, people = []) => ({ version: 1, people, periods, budgets: {}, debts: [] });
const ana = { id: 'p1', name: 'Ana' };
const beto = { id: 'p2', name: 'Beto' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validateAppData', () => {
  it('normaliza un estado válido', () => {
    const result = validateAppData({
      people: [{ id: 'p1', name: '  Ana  ' }],
      periods: {
        '2026-12': {
          expenses: [{ id: 'e1', name: ' Luz ', amount: '1500.6' }],
          contributions: { p1: { salary: 100 } },
        },
      },
    });

    expect(result.version).toBe(1);
    expect(result.people).toEqual([{ id: 'p1', name: 'Ana' }]);
    const [e] = result.periods['2026-12'].expenses;
    expect(e).toMatchObject({
      name: 'Luz',
      amount: 1501,
      category: 'Otros',
      date: '2026-12-01',
      paid: false,
      isFixed: false,
    });
    expect(result.periods['2026-12'].contributions.p1).toEqual({ salary: 100, other: 0 });
  });

  it('descarta aportes de personas que no existen', () => {
    const result = validateAppData({
      people: [ana],
      periods: {
        '2026-01': { expenses: [], contributions: { p1: { salary: 1 }, fantasma: { salary: 9 } } },
      },
    });
    expect(Object.keys(result.periods['2026-01'].contributions)).toEqual(['p1']);
  });

  it('acepta un período sin contributions', () => {
    const result = validateAppData({ people: [], periods: { '2026-01': { expenses: [] } } });
    expect(result.periods['2026-01'].contributions).toEqual({});
  });

  it.each([
    ['null', null],
    ['un array', []],
    ['sin people', { periods: {} }],
    ['people que no es array', { people: {}, periods: {} }],
    ['sin periods', { people: [] }],
    ['periods como array', { people: [], periods: [] }],
  ])('rechaza la raíz inválida: %s', (_label, input) => {
    expect(() => validateAppData(input)).toThrow(/formato válido/);
  });

  it('rechaza personas sin id o sin nombre', () => {
    expect(() => validateAppData({ people: [{ name: 'Ana' }], periods: {} })).toThrow(/persona n\.º 1/);
    expect(() => validateAppData({ people: [{ id: 'a', name: '   ' }], periods: {} })).toThrow(
      /persona n\.º 1/
    );
  });

  it('rechaza personas repetidas', () => {
    expect(() =>
      validateAppData({ people: [ana, { id: 'p1', name: 'Otra' }], periods: {} })
    ).toThrow(/repetidas/);
  });

  it('rechaza claves de período con mal formato', () => {
    for (const key of ['foo', '2026-13', '2026-1', '26-01', '2026-00']) {
      expect(() => validateAppData({ people: [], periods: { [key]: { expenses: [] } } })).toThrow(
        /no es válido/
      );
    }
  });

  it('rechaza un período sin lista de gastos', () => {
    expect(() => validateAppData({ people: [], periods: { '2026-01': {} } })).toThrow(
      /lista de gastos/
    );
  });

  it('rechaza gastos inválidos, repetidos o con monto negativo / no numérico', () => {
    const wrap = (expenses) => ({ people: [], periods: { '2026-01': { expenses } } });
    expect(() => validateAppData(wrap([{ name: 'sin id', amount: 1 }]))).toThrow(/Gasto inválido/);
    expect(() => validateAppData(wrap([{ id: 'e', name: 'a', amount: -5 }]))).toThrow(/Monto/);
    expect(() => validateAppData(wrap([{ id: 'e', name: 'a', amount: 'abc' }]))).toThrow(/Monto/);
    expect(() =>
      validateAppData(
        wrap([
          { id: 'e', name: 'a', amount: 1 },
          { id: 'e', name: 'b', amount: 2 },
        ])
      )
    ).toThrow(/repetidos/);
  });

  it('rechaza aportes con formato inválido', () => {
    expect(() =>
      validateAppData({
        people: [ana],
        periods: { '2026-01': { expenses: [], contributions: [] } },
      })
    ).toThrow(/aportes/);
    expect(() =>
      validateAppData({
        people: [ana],
        periods: { '2026-01': { expenses: [], contributions: { p1: { salary: -1 } } } },
      })
    ).toThrow(/Monto/);
  });

  it('no modifica el objeto de entrada', () => {
    const input = { people: [{ id: 'p1', name: ' Ana ' }], periods: {} };
    const snapshot = JSON.stringify(input);
    validateAppData(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe('loadAppData / saveAppData', () => {
  beforeEach(() => {
    installLocalStorage();
  });

  it('devuelve un estado vacío si no hay nada guardado', () => {
    expect(loadAppData()).toEqual(createEmptyState());
  });

  it('guarda y recupera los datos', () => {
    const state = stateWith({ '2026-05': { expenses: [expense()], contributions: {} } }, [ana]);
    expect(saveAppData(state)).toBe(true);
    expect(loadAppData()).toEqual(state);
  });

  it('con JSON corrupto empieza vacío y conserva una copia del original', () => {
    localStorage.setItem(STORAGE_KEY, '{esto no es json');
    expect(loadAppData()).toEqual(createEmptyState());
    expect(localStorage.getItem(CORRUPT_KEY)).toBe('{esto no es json');
  });

  it('con datos que no pasan la validación también conserva una copia', () => {
    const raw = JSON.stringify({ people: [{ id: 'x' }], periods: {} });
    localStorage.setItem(STORAGE_KEY, raw);
    expect(loadAppData()).toEqual(createEmptyState());
    expect(localStorage.getItem(CORRUPT_KEY)).toBe(raw);
  });

  it('saveAppData devuelve false (y no lanza) si el almacenamiento falla', () => {
    localStorage.setItem.mockImplementationOnce(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(saveAppData(createEmptyState())).toBe(false);
    spy.mockRestore();
  });
});

describe('importDataFromJson', () => {
  const fileOf = (content) => new File([content], 'respaldo.json', { type: 'application/json' });

  it('acepta el formato exportado por la app', async () => {
    const data = stateWith({ '2026-02': { expenses: [expense()], contributions: {} } }, [ana]);
    const file = fileOf(JSON.stringify({ app: 'Gastos del Hogar', exportedAt: 'x', data }));
    const result = await importDataFromJson(file);
    expect(result.people).toEqual([ana]);
    expect(result.periods['2026-02'].expenses).toHaveLength(1);
  });

  it('acepta un estado sin envoltorio', async () => {
    const result = await importDataFromJson(fileOf(JSON.stringify(stateWith({}, [ana]))));
    expect(result.people).toEqual([ana]);
  });

  it('rechaza JSON mal formado con un mensaje legible', async () => {
    await expect(importDataFromJson(fileOf('{nope'))).rejects.toThrow('no es un JSON válido');
  });

  it('rechaza archivos de más de 5 MB sin leerlos', async () => {
    const text = vi.fn();
    await expect(importDataFromJson({ size: 6 * 1024 * 1024, text })).rejects.toThrow(
      /demasiado grande/
    );
    expect(text).not.toHaveBeenCalled();
  });

  it('rechaza estructuras inválidas', async () => {
    await expect(
      importDataFromJson(fileOf(JSON.stringify({ people: [], periods: { '2026-01': {} } })))
    ).rejects.toThrow(/lista de gastos/);
  });

  it('no escribe nada en localStorage (guardar es decisión del llamador)', async () => {
    const { fake } = installLocalStorage();
    await importDataFromJson(fileOf(JSON.stringify(stateWith({}, [ana]))));
    expect(fake.setItem).not.toHaveBeenCalled();
  });
});

describe('splitByIncome', () => {
  const contrib = (salary, other = 0) => ({ salary, other });
  const sum = (obj) => Object.values(obj).reduce((s, v) => s + v, 0);

  it('reparte en proporción al aporte', () => {
    const shares = splitByIncome([ana, beto], { p1: contrib(1000), p2: contrib(3000) }, 400);
    expect(shares).toEqual({ p1: 100, p2: 300 });
  });

  it('las partes enteras suman exactamente el total (mayor resto)', () => {
    const shares = splitByIncome([ana, beto], { p1: contrib(100), p2: contrib(200) }, 100);
    expect(shares).toEqual({ p1: 33, p2: 67 });
    expect(sum(shares)).toBe(100);
  });

  it('suma exacta con tres personas y restos repartidos', () => {
    const carla = { id: 'p3', name: 'Carla' };
    const shares = splitByIncome(
      [ana, beto, carla],
      { p1: contrib(1), p2: contrib(1), p3: contrib(1) },
      100
    );
    expect(sum(shares)).toBe(100);
    expect(Object.values(shares).sort()).toEqual([33, 33, 34]);
  });

  it('suma exacta con montos reales y sin números negativos', () => {
    const people = [ana, beto];
    const contributions = { p1: contrib(1234567, 89000), p2: contrib(765432) };
    for (const amount of [1, 7, 99999, 1234567, 2000001]) {
      const shares = splitByIncome(people, contributions, amount);
      expect(sum(shares)).toBe(amount);
      expect(Math.min(...Object.values(shares))).toBeGreaterThanOrEqual(0);
    }
  });

  it('suma sueldo y otro ingreso', () => {
    const shares = splitByIncome([ana, beto], { p1: contrib(500, 500), p2: contrib(1000) }, 10);
    expect(shares).toEqual({ p1: 5, p2: 5 });
  });

  it('quien no aporta paga 0, aunque sobre resto', () => {
    const shares = splitByIncome([ana, beto], { p1: contrib(1000), p2: contrib(0) }, 7);
    expect(shares).toEqual({ p1: 7, p2: 0 });
  });

  it('una sola persona paga todo', () => {
    expect(splitByIncome([ana], { p1: contrib(10) }, 555)).toEqual({ p1: 555 });
  });

  it('sin ingresos o sin monto todas las partes son 0', () => {
    expect(splitByIncome([ana, beto], {}, 100)).toEqual({ p1: 0, p2: 0 });
    expect(splitByIncome([ana], { p1: contrib(100) }, 0)).toEqual({ p1: 0 });
    expect(splitByIncome([], {}, 100)).toEqual({});
  });
});

describe('getPeriodTotals', () => {
  it('calcula ingresos, gastos, saldo y pagados/pendientes', () => {
    const period = {
      expenses: [
        expense({ id: 'a', amount: 300, paid: true }),
        expense({ id: 'b', amount: 200, paid: false }),
      ],
      contributions: { p1: { salary: 400, other: 100 }, p2: { salary: 50, other: 0 } },
    };
    expect(getPeriodTotals(period, [ana, beto])).toEqual({
      totalIncome: 550,
      totalExpenses: 500,
      balance: 50,
      paidExpenses: 300,
      pendingExpenses: 200,
      paidCount: 1,
      pendingCount: 1,
    });
  });

  it('tolera períodos vacíos o indefinidos', () => {
    expect(getPeriodTotals(undefined, []).balance).toBe(0);
  });

  it('ignora aportes de personas que ya no están', () => {
    const period = { expenses: [], contributions: { fantasma: { salary: 999 } } };
    expect(getPeriodTotals(period, [ana]).totalIncome).toBe(0);
  });
});

describe('ensurePeriodData', () => {
  it('crea el mes con los 5 gastos predeterminados y sus montos', () => {
    const next = ensurePeriodData(createEmptyState(), 2026, 5);
    const { expenses } = next.periods['2026-05'];
    expect(expenses.map((e) => e.name)).toEqual([
      'Luz',
      'Agua',
      'Gas',
      'Internet',
      'Arriendo/Dividendo',
    ]);
    expect(expenses.map((e) => e.amount)).toEqual([45000, 15000, 20000, 25000, 400000]);
    expect(expenses.every((e) => e.isFixed && !e.paid)).toBe(true);
    expect(expenses[0].date).toBe('2026-05-01');
  });

  it('no toca un mes existente ni muta el estado original', () => {
    const original = stateWith({ '2026-05': { expenses: [], contributions: {} } });
    expect(ensurePeriodData(original, 2026, 5)).toBe(original);

    const empty = createEmptyState();
    ensurePeriodData(empty, 2026, 6);
    expect(empty.periods).toEqual({});
  });
});

describe('copyFixedExpensesFromPrevMonth', () => {
  it('avisa si no hay mes anterior', () => {
    const result = copyFixedExpensesFromPrevMonth(createEmptyState(), 2026, 5);
    expect(result).toMatchObject({ copiedCount: 0, reason: 'no_prev_data' });
  });

  it('avisa si el mes anterior no tiene fijos con monto', () => {
    const state = stateWith({
      '2026-04': { expenses: [expense({ amount: 0 }), expense({ id: 'x', isFixed: false })], contributions: {} },
    });
    expect(copyFixedExpensesFromPrevMonth(state, 2026, 5)).toMatchObject({
      copiedCount: 0,
      reason: 'no_fixed_expenses',
    });
  });

  it('rellena un gasto existente en $0 y agrega los que faltan, como pendientes', () => {
    const state = stateWith({
      '2026-04': {
        expenses: [
          expense({ id: 'a', name: 'Luz', amount: 5000, paid: true }),
          expense({ id: 'b', name: 'Netflix', amount: 9000, isDefault: false, category: 'Ocio' }),
        ],
        contributions: {},
      },
    });
    const result = copyFixedExpensesFromPrevMonth(state, 2026, 5);

    expect(result.copiedCount).toBe(2);
    expect(result.reason).toBe('ok');
    const may = result.nextState.periods['2026-05'].expenses;
    const luz = may.find((e) => e.name === 'Luz');
    const netflix = may.find((e) => e.name === 'Netflix');
    expect(luz.amount).toBe(5000);
    expect(luz.paid).toBe(false);
    expect(netflix).toMatchObject({ amount: 9000, category: 'Ocio', paid: false, isFixed: true });
    expect(may.filter((e) => e.name === 'Luz')).toHaveLength(1);
  });

  it('compara los nombres sin importar mayúsculas ni espacios', () => {
    const state = stateWith({
      '2026-04': { expenses: [expense({ name: '  luz ', amount: 100 })], contributions: {} },
    });
    const result = copyFixedExpensesFromPrevMonth(state, 2026, 5);
    expect(result.nextState.periods['2026-05'].expenses.filter((e) => /luz/i.test(e.name))).toHaveLength(1);
  });

  it('no pisa montos ya escritos este mes', () => {
    const state = stateWith({
      '2026-04': { expenses: [expense({ amount: 5000 })], contributions: {} },
      '2026-05': { expenses: [expense({ id: 'm', amount: 7777 })], contributions: {} },
    });
    const result = copyFixedExpensesFromPrevMonth(state, 2026, 5);
    expect(result).toMatchObject({ copiedCount: 0, reason: 'already_populated' });
    expect(result.nextState.periods['2026-05'].expenses[0].amount).toBe(7777);
  });

  it('en enero toma diciembre del año anterior', () => {
    const state = stateWith({
      '2025-12': { expenses: [expense({ amount: 4200 })], contributions: {} },
    });
    const result = copyFixedExpensesFromPrevMonth(state, 2026, 1);
    expect(result.copiedCount).toBe(1);
    expect(result.nextState.periods['2026-01']).toBeDefined();
  });
});

describe('copyContributionsFromPrevMonth', () => {
  const prevPeriod = (contributions) => ({ expenses: [], contributions });

  it('avisa si no hay personas', () => {
    expect(copyContributionsFromPrevMonth(createEmptyState(), 2026, 5).reason).toBe('no_people');
  });

  it('avisa si no hay mes anterior', () => {
    const state = stateWith({}, [ana]);
    expect(copyContributionsFromPrevMonth(state, 2026, 5).reason).toBe('no_prev_data');
  });

  it('avisa si el mes anterior no tiene ingresos', () => {
    const state = stateWith({ '2026-04': prevPeriod({ p1: { salary: 0, other: 0 } }) }, [ana]);
    expect(copyContributionsFromPrevMonth(state, 2026, 5).reason).toBe('no_prev_income');
  });

  it('copia sueldo y otro ingreso a quienes no tienen este mes', () => {
    const state = stateWith(
      { '2026-04': prevPeriod({ p1: { salary: 1000, other: 50 }, p2: { salary: 2000, other: 0 } }) },
      [ana, beto]
    );
    const result = copyContributionsFromPrevMonth(state, 2026, 5);

    expect(result).toMatchObject({ copiedCount: 2, reason: 'ok' });
    expect(result.nextState.periods['2026-05'].contributions).toEqual({
      p1: { salary: 1000, other: 50 },
      p2: { salary: 2000, other: 0 },
    });
  });

  it('no pisa a quien ya tiene ingresos este mes', () => {
    const state = stateWith(
      {
        '2026-04': prevPeriod({ p1: { salary: 1000, other: 0 }, p2: { salary: 2000, other: 0 } }),
        '2026-05': prevPeriod({ p1: { salary: 1111, other: 0 } }),
      },
      [ana, beto]
    );
    const result = copyContributionsFromPrevMonth(state, 2026, 5);

    expect(result.copiedCount).toBe(1);
    expect(result.nextState.periods['2026-05'].contributions).toEqual({
      p1: { salary: 1111, other: 0 },
      p2: { salary: 2000, other: 0 },
    });
  });

  it('si todos ya tienen ingresos, no cambia nada', () => {
    const state = stateWith(
      {
        '2026-04': prevPeriod({ p1: { salary: 1000, other: 0 } }),
        '2026-05': prevPeriod({ p1: { salary: 5, other: 0 } }),
      },
      [ana]
    );
    const result = copyContributionsFromPrevMonth(state, 2026, 5);
    expect(result).toMatchObject({ copiedCount: 0, reason: 'already_populated' });
    expect(result.nextState).toBe(state);
  });

  it('en enero toma diciembre del año anterior', () => {
    const state = stateWith({ '2025-12': prevPeriod({ p1: { salary: 900, other: 0 } }) }, [ana]);
    const result = copyContributionsFromPrevMonth(state, 2026, 1);
    expect(result.nextState.periods['2026-01'].contributions.p1.salary).toBe(900);
  });
});

describe('presupuestos por categoría', () => {
  const base = { people: [], periods: {} };

  it('un respaldo antiguo sin presupuestos se carga con budgets vacío', () => {
    expect(validateAppData(base).budgets).toEqual({});
  });

  it('conserva montos válidos, redondea y descarta los de 0', () => {
    const r = validateAppData({ ...base, budgets: { Ocio: 50000.4, Salud: 0, Vivienda: '300000' } });
    expect(r.budgets).toEqual({ Ocio: 50000, Vivienda: 300000 });
  });

  it('rechaza montos negativos, no numéricos o una estructura inválida', () => {
    expect(() => validateAppData({ ...base, budgets: { Ocio: -1 } })).toThrow(/presupuesto de Ocio/);
    expect(() => validateAppData({ ...base, budgets: { Ocio: 'mucho' } })).toThrow(/presupuesto/);
    expect(() => validateAppData({ ...base, budgets: [1, 2] })).toThrow(/presupuestos/);
    expect(() => validateAppData({ ...base, budgets: { ' ': 5 } })).toThrow(/sin categoría/);
  });

  it('el estado vacío trae budgets vacío y sobrevive a guardar y cargar', () => {
    expect(createEmptyState().budgets).toEqual({});
    installLocalStorage();
    const state = { ...createEmptyState(), budgets: { Ocio: 40000 } };
    saveAppData(state);
    expect(loadAppData().budgets).toEqual({ Ocio: 40000 });
  });
});
describe('foto de las personas', () => {
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const load = (avatar) =>
    validateAppData({ people: [{ id: 'p1', name: 'Ana', avatar }], periods: {} }).people[0];

  it('conserva un JPEG válido', () => {
    expect(load(jpeg).avatar).toBe(jpeg);
  });
  it('descarta fotos no válidas sin rechazar el archivo', () => {
    expect(load('https://x.cl/a.png')).toEqual({ id: 'p1', name: 'Ana' });
    expect(load('data:image/svg+xml;base64,PHN2Zz4=')).toEqual({ id: 'p1', name: 'Ana' });
  });
});

describe('gastos fijos que se cargan solos', () => {
  const prev = {
    '2026-04': {
      expenses: [
        expense({ id: 'a', name: 'Luz', amount: 52000, paid: true, dueDay: 15, date: '2026-04-15' }),
        expense({ id: 'b', name: 'Netflix', amount: 9000, isFixed: true, isDefault: false, date: '2026-04-31' }),
        expense({ id: 'c', name: 'Supermercado', amount: 80000, isFixed: false, isDefault: false }),
      ],
      contributions: {},
    },
  };

  it('sin meses anteriores usa los predeterminados', () => {
    const list = createExpensesForPeriod({}, 2026, 5);
    expect(list.map((e) => e.name)).toEqual(['Luz', 'Agua', 'Gas', 'Internet', 'Arriendo/Dividendo']);
  });

  it('copia solo los fijos del último mes: monto, vencimiento, sin pagar', () => {
    const list = createExpensesForPeriod(prev, 2026, 5);
    expect(list.map((e) => e.name)).toEqual(['Luz', 'Netflix']);
    expect(list[0]).toMatchObject({ amount: 52000, paid: false, dueDay: 15, date: '2026-05-15' });
  });

  it('usa el último mes guardado aunque haya meses intermedios vacíos', () => {
    const list = createExpensesForPeriod(prev, 2026, 8);
    expect(list.map((e) => e.name)).toEqual(['Luz', 'Netflix']);
  });

  it('ajusta el día al largo del mes y los ids son estables', () => {
    const feb = createExpensesForPeriod({ '2026-01': prev['2026-04'] }, 2026, 2);
    expect(feb[1].date).toBe('2026-02-28');
    expect(createExpensesForPeriod(prev, 2026, 5).map((e) => e.id)).toEqual(
      createExpensesForPeriod(prev, 2026, 5).map((e) => e.id)
    );
  });

  it('un fijo eliminado el mes pasado no vuelve', () => {
    const noLuz = { '2026-04': { expenses: [prev['2026-04'].expenses[1]], contributions: {} } };
    expect(createExpensesForPeriod(noLuz, 2026, 5).map((e) => e.name)).toEqual(['Netflix']);
  });

  it('el día de vencimiento se valida al importar', () => {
    const load = (dueDay) =>
      validateAppData({
        people: [],
        periods: { '2026-05': { expenses: [{ id: 'e1', name: 'Luz', amount: 1, dueDay }], contributions: {} } },
      }).periods['2026-05'].expenses[0];
    expect(load(15).dueDay).toBe(15);
    expect('dueDay' in load(0)).toBe(false);
    expect('dueDay' in load(40)).toBe(false);
    expect('dueDay' in load('15')).toBe(false);
  });
});

describe('reparto y quién pagó al importar', () => {
  const load = (extra, people = [{ id: 'p1', name: 'Ana' }, { id: 'p2', name: 'Beto' }]) =>
    validateAppData({
      people,
      periods: { '2026-05': { expenses: [{ id: 'e1', name: 'Cena', amount: 100, ...extra }], contributions: {} } },
    }).periods['2026-05'].expenses[0];

  it('conserva paidBy, split y porcentajes válidos', () => {
    const e = load({ paidBy: 'p1', split: 'custom', shares: { p1: 60, p2: 40 } });
    expect(e).toMatchObject({ paidBy: 'p1', split: 'custom', shares: { p1: 60, p2: 40 } });
  });
  it('descarta lo inválido sin rechazar el archivo', () => {
    const e = load({ paidBy: 'fantasma', split: 'raro', shares: { p1: -5 } });
    expect('paidBy' in e || 'split' in e || 'shares' in e).toBe(false);
    expect('split' in load({ split: 'income' })).toBe(false);
    expect(load({ split: 'custom', shares: { p1: 'x', p2: 50 } }).shares).toEqual({ p2: 50 });
  });
});

describe('foto de boleta', () => {
  const H = '11111111-1111-4111-8111-111111111111';
  const load = (receiptPath) =>
    validateAppData({
      people: [],
      periods: { '2026-05': { expenses: [{ id: 'e1', name: 'Luz', amount: 1, receiptPath }], contributions: {} } },
    }).periods['2026-05'].expenses[0];

  it('conserva una ruta válida y descarta las demás', () => {
    expect(load(`${H}/a1b2.jpg`).receiptPath).toBe(`${H}/a1b2.jpg`);
    expect('receiptPath' in load('../../etc/passwd')).toBe(false);
    expect('receiptPath' in load('https://x.cl/a.jpg')).toBe(false);
  });

  it('no se copia al mes siguiente con los gastos fijos', () => {
    const periods = {
      '2026-04': { expenses: [expense({ id: 'a', receiptPath: `${H}/a1b2.jpg` })], contributions: {} },
    };
    const next = createExpensesForPeriod(periods, 2026, 5);
    expect(next).toHaveLength(1);
    expect('receiptPath' in next[0]).toBe(false);
  });
});
