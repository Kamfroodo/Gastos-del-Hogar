import { toUuid } from './cloudMap';

const norm = (s) => String(s || '').trim().toLocaleLowerCase('es');

/** ¿Hay algo que subir? (personas, gastos, deudas o presupuestos). */
export function hasLocalContent(data) {
  if (!data) return false;
  const expenses = Object.values(data.periods || {}).reduce((n, p) => n + (p.expenses?.length || 0), 0);
  return (
    (data.people?.length || 0) + expenses + (data.debts?.length || 0) + Object.keys(data.budgets || {}).length > 0
  );
}

/**
 * Suma los datos de este dispositivo a los de un hogar sin borrar ni pisar nada:
 *  - personas: si ya existe una con el mismo nombre se reutiliza, si no se agrega;
 *  - gastos y cuentas: se agregan salvo que el hogar ya los tenga (así subir dos veces no duplica);
 *  - aportes y presupuestos: solo se completan los que faltan.
 * Devuelve { data, added } con cuántas cosas se agregaron.
 */
export function mergeLocalData(cloud, local, hid) {
  const added = { people: 0, expenses: 0, debts: 0 };
  const people = [...cloud.people];
  const personMap = new Map();

  (local.people || []).forEach((p) => {
    const same = people.find((q) => norm(q.name) === norm(p.name));
    if (same) {
      personMap.set(p.id, same.id);
    } else {
      people.push(p);
      personMap.set(p.id, p.id);
      added.people += 1;
    }
  });
  const mapId = (id) => personMap.get(id) || id;

  const existingIds = new Set();
  Object.values(cloud.periods || {}).forEach((p) =>
    (p.expenses || []).forEach((e) => existingIds.add(String(e.id).toLowerCase()))
  );
  const has = (id) => existingIds.has(String(id).toLowerCase()) || existingIds.has(toUuid(id, hid));

  const periods = { ...cloud.periods };
  Object.entries(local.periods || {}).forEach(([key, lp]) => {
    const target = periods[key] || { expenses: [], contributions: {} };
    const expenses = [...(target.expenses || [])];
    (lp.expenses || []).forEach((e) => {
      if (has(e.id)) return;
      const next = { ...e };
      if (e.paidBy) next.paidBy = mapId(e.paidBy);
      if (e.shares) next.shares = Object.fromEntries(Object.entries(e.shares).map(([pid, v]) => [mapId(pid), v]));
      delete next.receiptPath; // las fotos viven en la nube de cada hogar
      expenses.push(next);
      added.expenses += 1;
    });
    const contributions = { ...(target.contributions || {}) };
    Object.entries(lp.contributions || {}).forEach(([pid, c]) => {
      const id = mapId(pid);
      if (!contributions[id]) contributions[id] = c;
    });
    periods[key] = { ...target, expenses, contributions };
  });

  const budgets = { ...(local.budgets || {}), ...(cloud.budgets || {}) };

  const debtIds = new Set((cloud.debts || []).map((d) => String(d.id).toLowerCase()));
  const debts = [...(cloud.debts || [])];
  (local.debts || []).forEach((d) => {
    if (debtIds.has(String(d.id).toLowerCase()) || debtIds.has(toUuid(d.id, hid))) return;
    debts.push(d);
    added.debts += 1;
  });

  return { data: { ...cloud, people, periods, budgets, debts }, added };
}
