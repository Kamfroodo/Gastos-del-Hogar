import { validateAppData } from '../services/storage';

/**
 * Traduce entre los datos de la app (un objeto con personas, meses, presupuestos y cuentas) y
 * las filas de las tablas hh_* de Supabase, y calcula qué filas cambiaron entre dos estados.
 * Es puro (sin red): la sincronización solo envía el resultado de diffRows.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Hash de 128 bits (cyrb128) → UUID determinista. Un id que ya es UUID se conserva.
function hash128(str) {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i += 1) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

export function toUuid(id, householdId) {
  if (UUID_RE.test(id)) return id.toLowerCase();
  const [a, b, c, d] = hash128(`${householdId}|${id}`);
  const hex = [a, b, c, d].map((n) => n.toString(16).padStart(8, '0')).join('');
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Cómo se identifica cada fila en su tabla (clave primaria) y con qué se hace el upsert. */
export const TABLES = {
  hh_people: { key: (r) => r.id, conflict: 'id' },
  hh_debts: { key: (r) => r.id, conflict: 'id' },
  hh_expenses: { key: (r) => r.id, conflict: 'id' },
  hh_contributions: { key: (r) => `${r.person_id}|${r.period}`, conflict: 'person_id,period' },
  hh_budgets: { key: (r) => r.category, conflict: 'household_id,category' },
  hh_debt_payments: { key: (r) => r.id, conflict: 'id' },
};
/** Orden de escritura: primero lo referenciado (personas, cuentas) y luego lo que las usa. */
export const UPSERT_ORDER = ['hh_people', 'hh_debts', 'hh_expenses', 'hh_contributions', 'hh_budgets', 'hh_debt_payments'];
export const DELETE_ORDER = [...UPSERT_ORDER].reverse();

/** Datos de la app → { tabla: Map(clave → fila) }. */
export function rowsFromAppData(data, hid) {
  const rows = Object.fromEntries(Object.keys(TABLES).map((t) => [t, new Map()]));
  const put = (table, row) => rows[table].set(TABLES[table].key(row), row);
  const personIds = new Map();

  (data.people || []).forEach((p) => {
    const id = toUuid(p.id, hid);
    personIds.set(p.id, id);
    put('hh_people', { id, household_id: hid, name: p.name, avatar: p.avatar || null });
  });

  Object.entries(data.periods || {}).forEach(([period, pd]) => {
    (pd.expenses || []).forEach((e) => {
      put('hh_expenses', {
        id: toUuid(e.id, hid),
        household_id: hid,
        period,
        name: e.name,
        amount: Math.round(Number(e.amount) || 0),
        category: e.category || 'Otros',
        date: e.date || null,
        paid: Boolean(e.paid),
        is_fixed: Boolean(e.isFixed),
        is_default: Boolean(e.isDefault),
        due_day: e.dueDay || null,
        paid_by: e.paidBy && personIds.has(e.paidBy) ? personIds.get(e.paidBy) : null,
        split: e.split || 'income',
        receipt_path: e.receiptPath || null,
        // Las claves del reparto son ids de persona: se traducen igual que paid_by.
        shares:
          e.split === 'custom' && e.shares
            ? Object.fromEntries(
                Object.entries(e.shares).map(([pid, pct]) => [personIds.get(pid) || pid, pct])
              )
            : null,
      });
    });
    Object.entries(pd.contributions || {}).forEach(([personId, c]) => {
      if (!personIds.has(personId)) return;
      put('hh_contributions', {
        household_id: hid,
        person_id: personIds.get(personId),
        period,
        salary: Math.round(Number(c.salary) || 0),
        other: Math.round(Number(c.other) || 0),
      });
    });
  });

  Object.entries(data.budgets || {}).forEach(([category, amount]) => {
    if (Number(amount) > 0) put('hh_budgets', { household_id: hid, category, amount: Math.round(Number(amount)) });
  });

  (data.debts || []).forEach((d) => {
    const id = toUuid(d.id, hid);
    put('hh_debts', {
      id,
      household_id: hid,
      name: d.name,
      type: d.type,
      balance: d.balance,
      installment: d.installment,
      due_day: d.dueDay || null,
    });
    (d.payments || []).forEach((p) => {
      put('hh_debt_payments', {
        id: toUuid(`${id}|${p.period}`, hid), // a partir del UUID de la cuenta: estable tras recargar
        household_id: hid,
        debt_id: id,
        period: p.period,
        amount: p.amount,
      });
    });
  });

  return rows;
}

/** Filas de Supabase → datos de la app (validados y normalizados como cualquier importación). */
export function appDataFromRows(rows) {
  const periods = {};
  const period = (key) => (periods[key] ||= { expenses: [], contributions: {} });

  (rows.hh_expenses || []).forEach((r) => {
    period(r.period).expenses.push({
      id: r.id,
      name: r.name,
      amount: Number(r.amount),
      category: r.category,
      date: r.date || undefined,
      paid: r.paid,
      isFixed: r.is_fixed,
      isDefault: r.is_default,
      ...(r.due_day ? { dueDay: r.due_day } : {}),
      ...(r.paid_by ? { paidBy: r.paid_by } : {}),
      ...(r.receipt_path ? { receiptPath: r.receipt_path } : {}),
      ...(r.split && r.split !== 'income' ? { split: r.split } : {}),
      ...(r.split === 'custom' && r.shares ? { shares: r.shares } : {}),
    });
  });
  (rows.hh_contributions || []).forEach((r) => {
    period(r.period).contributions[r.person_id] = { salary: Number(r.salary), other: Number(r.other) };
  });

  const paymentsByDebt = {};
  (rows.hh_debt_payments || []).forEach((r) => {
    (paymentsByDebt[r.debt_id] ||= []).push({ period: r.period, amount: Number(r.amount) });
  });

  return validateAppData({
    people: (rows.hh_people || []).map((r) => ({ id: r.id, name: r.name, avatar: r.avatar || undefined })),
    periods,
    budgets: Object.fromEntries((rows.hh_budgets || []).map((r) => [r.category, Number(r.amount)])),
    debts: (rows.hh_debts || []).map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      balance: Number(r.balance),
      installment: Number(r.installment),
      dueDay: r.due_day || undefined,
      payments: paymentsByDebt[r.id] || [],
    })),
  });
}

/** Diferencia entre dos estados de filas: qué insertar/actualizar y qué borrar, por tabla. */
export function diffRows(prev, next) {
  const upserts = {};
  const deletes = {};
  let count = 0;
  Object.keys(TABLES).forEach((table) => {
    const before = prev[table];
    const after = next[table];
    const up = [];
    const del = [];
    after.forEach((row, key) => {
      if (!before.has(key) || JSON.stringify(before.get(key)) !== JSON.stringify(row)) up.push(row);
    });
    before.forEach((row, key) => {
      if (!after.has(key)) del.push(row);
    });
    if (up.length) upserts[table] = up;
    if (del.length) deletes[table] = del;
    count += up.length + del.length;
  });
  return { upserts, deletes, count };
}

export const emptyRows = () => rowsFromAppData({}, 'x');
