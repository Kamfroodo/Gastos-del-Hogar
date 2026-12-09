import { daysInMonth, getDefaultDateForPeriod, getPeriodKey, getPreviousPeriod } from '../utils/format';
import { isValidAvatar } from '../utils/avatar';
import { validateDebts } from '../utils/debts';
import { SPLIT_MODES } from '../utils/split';
import { isValidReceiptPath } from '../utils/receipt';

/**
 * Capa única de persistencia de datos.
 * Actualmente utiliza localStorage, pero toda la lectura/escritura pasa por aquí
 * para poder reemplazarlo fácilmente por una API REST, Supabase o Firebase en el futuro.
 */

const STORAGE_KEY = 'gastos_hogar_v1';

export const DEFAULT_EXPENSE_TEMPLATES = [
  { name: 'Luz', amount: 45000, category: 'Servicios Básicos' },
  { name: 'Agua', amount: 15000, category: 'Servicios Básicos' },
  { name: 'Gas', amount: 20000, category: 'Servicios Básicos' },
  { name: 'Internet', amount: 25000, category: 'Servicios Básicos' },
  { name: 'Arriendo/Dividendo', amount: 400000, category: 'Vivienda' },
];

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultExpensesForPeriod(year, month) {
  const defaultDate = getDefaultDateForPeriod(year, month);
  const key = getPeriodKey(year, month);
  return DEFAULT_EXPENSE_TEMPLATES.map((tpl, i) => ({
    id: `exp-def${i}~${key}`, // determinista: el mes «virtual» mantiene los mismos ids
    name: tpl.name,
    amount: tpl.amount ?? 0,
    category: tpl.category,
    date: defaultDate,
    paid: false,
    isFixed: true,
    isDefault: true,
  }));
}

export function createEmptyState() {
  return {
    version: 1,
    people: [],
    periods: {},
    budgets: {},
    debts: [],
  };
}

const CORRUPT_BACKUP_KEY = 'gastos_hogar_v1_corrupt';
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const PERIOD_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Porcentajes de un reparto personalizado: solo números finitos y no negativos. */
function cleanShares(raw) {
  const out = {};
  Object.entries(raw).forEach(([id, v]) => {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) out[id] = n;
  });
  return out;
}

/** Día del mes (1–31) en que vence un gasto; opcional. */
export const isValidDueDay = (v) => Number.isInteger(v) && v >= 1 && v <= 31;

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function toAmount(value, where) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Monto inválido en ${where}.`);
  }
  return Math.round(n);
}

/**
 * Valida y normaliza un estado completo. Lanza Error con un mensaje legible
 * si la estructura no es válida. Nunca devuelve datos parciales.
 */
export function validateAppData(candidate) {
  if (
    !isPlainObject(candidate) ||
    !Array.isArray(candidate.people) ||
    !isPlainObject(candidate.periods)
  ) {
    throw new Error('El archivo no tiene el formato válido de Gastos del Hogar.');
  }

  const seenPeople = new Set();
  const people = candidate.people.map((p, i) => {
    if (
      !isPlainObject(p) ||
      typeof p.id !== 'string' ||
      !p.id ||
      typeof p.name !== 'string' ||
      !p.name.trim()
    ) {
      throw new Error(`La persona n.º ${i + 1} no es válida (falta id o nombre).`);
    }
    if (seenPeople.has(p.id)) {
      throw new Error(`Hay personas repetidas en el archivo (${p.name}).`);
    }
    seenPeople.add(p.id);
    // La foto es opcional; si no es un JPEG propio válido se descarta sin rechazar el archivo.
    return isValidAvatar(p.avatar)
      ? { id: p.id, name: p.name.trim(), avatar: p.avatar }
      : { id: p.id, name: p.name.trim() };
  });

  const periods = {};
  Object.entries(candidate.periods).forEach(([key, period]) => {
    if (!PERIOD_KEY_RE.test(key)) {
      throw new Error(`El período "${key}" no es válido (se esperaba AAAA-MM).`);
    }
    if (!isPlainObject(period) || !Array.isArray(period.expenses)) {
      throw new Error(`El período ${key} no tiene una lista de gastos válida.`);
    }

    const seenExpenses = new Set();
    const expenses = period.expenses.map((e, i) => {
      const where = `${key}, gasto n.º ${i + 1}`;
      if (
        !isPlainObject(e) ||
        typeof e.id !== 'string' ||
        !e.id ||
        typeof e.name !== 'string' ||
        !e.name.trim()
      ) {
        throw new Error(`Gasto inválido en ${where} (falta id o nombre).`);
      }
      if (seenExpenses.has(e.id)) {
        throw new Error(`Hay gastos repetidos en ${key} (${e.name}).`);
      }
      seenExpenses.add(e.id);
      return {
        id: e.id,
        name: e.name.trim(),
        amount: toAmount(e.amount ?? 0, where),
        category: typeof e.category === 'string' && e.category ? e.category : 'Otros',
        date: typeof e.date === 'string' && ISO_DATE_RE.test(e.date) ? e.date : `${key}-01`,
        paid: Boolean(e.paid),
        isFixed: Boolean(e.isFixed),
        isDefault: Boolean(e.isDefault),
        ...(isValidDueDay(e.dueDay) ? { dueDay: e.dueDay } : {}),
        ...(isValidReceiptPath(e.receiptPath) ? { receiptPath: e.receiptPath } : {}),
        ...(typeof e.paidBy === 'string' && seenPeople.has(e.paidBy) ? { paidBy: e.paidBy } : {}),
        ...(SPLIT_MODES.includes(e.split) && e.split !== 'income' ? { split: e.split } : {}),
        ...(e.split === 'custom' && isPlainObject(e.shares) ? { shares: cleanShares(e.shares) } : {}),
      };
    });

    const rawContrib = period.contributions ?? {};
    if (!isPlainObject(rawContrib)) {
      throw new Error(`Los aportes del período ${key} no son válidos.`);
    }
    const contributions = {};
    Object.entries(rawContrib).forEach(([personId, c]) => {
      if (!seenPeople.has(personId)) return; // aporte de una persona que ya no existe
      if (!isPlainObject(c)) {
        throw new Error(`Aporte inválido en ${key}.`);
      }
      contributions[personId] = {
        salary: toAmount(c.salary ?? 0, `sueldo de ${key}`),
        other: toAmount(c.other ?? 0, `otro ingreso de ${key}`),
      };
    });

    periods[key] = { expenses, contributions };
  });

  // Presupuestos mensuales por categoría (opcional: respaldos antiguos no lo traen).
  const rawBudgets = candidate.budgets ?? {};
  if (!isPlainObject(rawBudgets)) {
    throw new Error('Los presupuestos del archivo no son válidos.');
  }
  const budgets = {};
  Object.entries(rawBudgets).forEach(([category, value]) => {
    if (!category.trim()) throw new Error('Hay un presupuesto sin categoría.');
    const amount = toAmount(value ?? 0, `presupuesto de ${category}`);
    if (amount > 0) budgets[category] = amount;
  });

  const debts = validateDebts(candidate.debts);

  return { version: 1, people, periods, budgets, debts };
}

/**
 * Carga todo el estado desde localStorage. Si los datos guardados están
 * corruptos, se conserva una copia en otra clave antes de empezar vacío,
 * para que el siguiente guardado no los destruya.
 */
export function loadAppData() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    return validateAppData(JSON.parse(raw));
  } catch (err) {
    console.error('Datos guardados no válidos:', err);
    try {
      if (raw) localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
    } catch {
      /* sin espacio: nada más que hacer */
    }
    return createEmptyState();
  }
}

/**
 * Guarda todo el estado en localStorage. Devuelve true si tuvo éxito.
 */
export function saveAppData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.error('Error al guardar en localStorage:', err);
    return false;
  }
}

/**
 * Gastos con los que arranca un mes que aún no existe: los gastos fijos del último mes guardado
 * anterior (con su monto y día de vencimiento, sin pagar) o, si no hay ninguno, los
 * predeterminados. Así los gastos fijos se cargan solos cada mes. Los ids son deterministas
 * (mismo mes → mismos ids) para que el mes sin guardar sea estable entre renders.
 */
export function createExpensesForPeriod(periods, year, month) {
  const key = getPeriodKey(year, month);
  const earlier = Object.keys(periods || {})
    .filter((k) => PERIOD_KEY_RE.test(k) && k < key && Array.isArray(periods[k]?.expenses))
    .sort();
  if (earlier.length === 0) return createDefaultExpensesForPeriod(year, month);

  const source = earlier[earlier.length - 1];
  const last = daysInMonth(year, month);
  return periods[source].expenses
    .filter((e) => e.isFixed)
    .map((e) => {
      const day = Math.min(Number(String(e.date || '').slice(8, 10)) || 1, last);
      // La foto de la boleta es de ese gasto de ese mes: no se copia al mes siguiente.
      const { receiptPath: _boleta, ...base } = e;
      const clone = {
        ...base,
        id: `${String(e.id).split('~')[0]}~${key}`,
        date: `${key}-${String(day).padStart(2, '0')}`,
        paid: false,
      };
      return clone;
    });
}

/**
 * Obtiene (o inicializa con los gastos fijos del mes anterior) los datos de un mes/año.
 */
export function ensurePeriodData(state, year, month) {
  const key = getPeriodKey(year, month);
  if (state.periods[key]) {
    return state;
  }
  const nextState = {
    ...state,
    periods: {
      ...state.periods,
      [key]: {
        expenses: createExpensesForPeriod(state.periods, year, month),
        contributions: {},
      },
    },
  };
  return nextState;
}

/**
 * Calcula los totales de ingresos y gastos de un período específico.
 */
export function getPeriodTotals(periodData, people) {
  const expenses = periodData?.expenses || [];
  const contributions = periodData?.contributions || {};

  const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const paidExpenses = expenses
    .filter((e) => e.paid)
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const pendingExpenses = totalExpenses - paidExpenses;

  const totalIncome = people.reduce((sum, person) => {
    const c = contributions[person.id];
    if (!c) return sum;
    return sum + (Number(c.salary) || 0) + (Number(c.other) || 0);
  }, 0);

  return {
    totalIncome,
    totalExpenses,
    balance: totalIncome - totalExpenses,
    paidExpenses,
    pendingExpenses,
    paidCount: expenses.filter((e) => e.paid).length,
    pendingCount: expenses.filter((e) => !e.paid).length,
  };
}

const contributionTotal = (c) => (Number(c?.salary) || 0) + (Number(c?.other) || 0);

/**
 * Reparte `amount` entre las personas en proporción a su aporte del mes.
 * Usa el método del mayor resto: las partes son enteras y suman exactamente `amount`.
 * Devuelve { [personId]: parte }. Sin ingresos o sin monto, todas las partes son 0.
 */
export function splitByIncome(people, contributions, amount) {
  const shares = {};
  people.forEach((p) => {
    shares[p.id] = 0;
  });

  const target = Math.round(Number(amount) || 0);
  const incomes = people.map((p) => contributionTotal(contributions?.[p.id]));
  const totalIncome = incomes.reduce((s, v) => s + v, 0);
  if (totalIncome <= 0 || target <= 0) return shares;

  const raw = incomes.map((inc) => (target * inc) / totalIncome);
  const floors = raw.map(Math.floor);
  let remainder = target - floors.reduce((s, v) => s + v, 0);

  raw
    .map((value, idx) => ({ idx, frac: value - Math.floor(value) }))
    .filter(({ idx }) => incomes[idx] > 0)
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ idx }) => {
      if (remainder > 0) {
        floors[idx] += 1;
        remainder -= 1;
      }
    });

  people.forEach((p, idx) => {
    shares[p.id] = floors[idx];
  });
  return shares;
}

/**
 * Copia los aportes (sueldo y otro ingreso) del mes anterior al actual.
 * Solo rellena a quienes aún no tienen ingresos este mes; nunca pisa valores ya escritos.
 */
export function copyContributionsFromPrevMonth(state, year, month) {
  const prev = getPreviousPeriod(year, month);
  const prevPeriod = state.periods[getPeriodKey(prev.year, prev.month)];

  if (state.people.length === 0) {
    return { nextState: state, copiedCount: 0, reason: 'no_people' };
  }
  if (!prevPeriod) {
    return { nextState: state, copiedCount: 0, reason: 'no_prev_data' };
  }

  const prevHasIncome = state.people.some(
    (p) => contributionTotal(prevPeriod.contributions?.[p.id]) > 0
  );
  if (!prevHasIncome) {
    return { nextState: state, copiedCount: 0, reason: 'no_prev_income' };
  }

  const currKey = getPeriodKey(year, month);
  const ensured = ensurePeriodData(state, year, month);
  const currPeriod = ensured.periods[currKey];
  const contributions = { ...currPeriod.contributions };
  let copiedCount = 0;

  state.people.forEach((p) => {
    const prevC = prevPeriod.contributions?.[p.id];
    if (contributionTotal(prevC) <= 0) return;
    if (contributionTotal(contributions[p.id]) > 0) return;
    contributions[p.id] = {
      salary: Number(prevC.salary) || 0,
      other: Number(prevC.other) || 0,
    };
    copiedCount += 1;
  });

  if (copiedCount === 0) {
    return { nextState: state, copiedCount: 0, reason: 'already_populated' };
  }

  return {
    nextState: {
      ...ensured,
      periods: { ...ensured.periods, [currKey]: { ...currPeriod, contributions } },
    },
    copiedCount,
    reason: 'ok',
  };
}

/**
 * Copia los gastos fijos del mes anterior al mes actual.
 * - Si un gasto fijo ya existe por nombre en el mes actual con monto 0, actualiza su monto.
 * - Si no existe en el mes actual, lo agrega con estado pendiente (paid: false).
 */
/** Monto sin completar: en $0, o todavía igual al valor predeterminado de la plantilla. */
function isUntouchedAmount(expense) {
  const amount = Number(expense.amount);
  if (amount === 0) return true;
  if (!expense.isDefault) return false;
  const tpl = DEFAULT_EXPENSE_TEMPLATES.find((t) => t.name === expense.name);
  return Boolean(tpl) && amount === tpl.amount;
}

export function copyFixedExpensesFromPrevMonth(state, year, month) {
  const prev = getPreviousPeriod(year, month);
  const prevKey = getPeriodKey(prev.year, prev.month);
  const currKey = getPeriodKey(year, month);

  const prevPeriod = state.periods[prevKey];
  if (!prevPeriod || !Array.isArray(prevPeriod.expenses)) {
    return { nextState: state, copiedCount: 0, reason: 'no_prev_data' };
  }

  const prevFixed = prevPeriod.expenses.filter((e) => e.isFixed && Number(e.amount) > 0);
  if (prevFixed.length === 0) {
    return { nextState: state, copiedCount: 0, reason: 'no_fixed_expenses' };
  }

  const existed = Boolean(state.periods[currKey]);
  const ensuredState = ensurePeriodData(state, year, month);
  const currPeriod = ensuredState.periods[currKey];
  const currExpenses = [...currPeriod.expenses];
  const defaultDate = getDefaultDateForPeriod(year, month);
  let copiedCount = 0;

  prevFixed.forEach((prevItem) => {
    const normalizedName = prevItem.name.trim().toLowerCase();
    const existingIdx = currExpenses.findIndex(
      (e) => e.name.trim().toLowerCase() === normalizedName
    );

    if (existingIdx !== -1) {
      if (isUntouchedAmount(currExpenses[existingIdx])) {
        currExpenses[existingIdx] = {
          ...currExpenses[existingIdx],
          amount: Number(prevItem.amount),
          category: prevItem.category,
          isFixed: true,
          ...(prevItem.dueDay ? { dueDay: prevItem.dueDay } : {}),
        };
        copiedCount += 1;
      }
    } else {
      currExpenses.push({
        id: createId('exp'),
        name: prevItem.name,
        amount: Number(prevItem.amount),
        category: prevItem.category,
        date: defaultDate,
        paid: false,
        ...(prevItem.dueDay ? { dueDay: prevItem.dueDay } : {}),
        isFixed: true,
        isDefault: Boolean(prevItem.isDefault),
      });
      copiedCount += 1;
    }
  });

  // Un mes nuevo ya cargó solo los fijos del mes anterior: se cuentan como copiados.
  if (!existed) copiedCount = Math.max(copiedCount, prevFixed.length);

  if (copiedCount === 0) {
    return { nextState: ensuredState, copiedCount: 0, reason: 'already_populated' };
  }

  return {
    nextState: {
      ...ensuredState,
      periods: {
        ...ensuredState.periods,
        [currKey]: {
          ...currPeriod,
          expenses: currExpenses,
        },
      },
    },
    copiedCount,
    reason: 'ok',
  };
}

/**
 * Exporta todos los datos a un archivo JSON descargable.
 */
export function exportDataAsJson(state) {
  const payload = {
    app: 'Gastos del Hogar',
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `gastos-hogar-respaldo-${today}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Lee y valida un archivo de respaldo. NO guarda nada: el llamador decide
 * si aplicarlo (tras confirmación del usuario).
 */
export async function importDataFromJson(file) {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error('El archivo es demasiado grande (máximo 5 MB).');
  }
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  const candidate = parsed?.app === 'Gastos del Hogar' && parsed?.data ? parsed.data : parsed;
  return validateAppData(candidate);
}
