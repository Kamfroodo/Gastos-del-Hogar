/**
 * Búsqueda y orden de la lista de gastos (lógica pura, sin React).
 */

export const SORT_OPTIONS = [
  { value: 'default', label: 'Orden de ingreso' },
  { value: 'name', label: 'Nombre (A–Z)' },
  { value: 'amount-desc', label: 'Monto: mayor a menor' },
  { value: 'amount-asc', label: 'Monto: menor a mayor' },
  { value: 'date-desc', label: 'Fecha: más reciente' },
  { value: 'date-asc', label: 'Fecha: más antigua' },
];

/** Minúsculas y sin tildes: "Alimentación" y "alimentacion" se consideran iguales. */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * ¿El gasto coincide con la búsqueda?
 * - Cada palabra escrita debe aparecer (AND) en el nombre o la categoría: "luz servicios".
 * - Una palabra numérica de 2 o más dígitos también busca en el monto: "45000" o "45.000".
 * - Una búsqueda vacía coincide con todo.
 */
export function matchesQuery(expense, query) {
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;

  const haystack = normalizeText(`${expense.name} ${expense.category}`);
  const amountDigits = String(Math.round(Number(expense.amount) || 0));

  return terms.every((term) => {
    if (haystack.includes(term)) return true;
    const digits = term.replace(/\D/g, '');
    return /^[\d.$]+$/.test(term) && digits.length >= 2 && amountDigits.includes(digits);
  });
}

const byDate = (a, b, direction) => {
  // Los gastos sin fecha van siempre al final, sea cual sea la dirección.
  if (!a.date && !b.date) return 0;
  if (!a.date) return 1;
  if (!b.date) return -1;
  return direction * a.date.localeCompare(b.date);
};

const COMPARATORS = {
  name: (a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true }),
  'amount-desc': (a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0),
  'amount-asc': (a, b) => (Number(a.amount) || 0) - (Number(b.amount) || 0),
  'date-desc': (a, b) => byDate(a, b, -1),
  'date-asc': (a, b) => byDate(a, b, 1),
};

/**
 * Devuelve una copia ordenada. Es estable: ante un empate se conserva el orden de ingreso.
 * Con "default" (o un modo desconocido) devuelve la lista en su orden original.
 */
export function sortExpenses(expenses, mode) {
  const compare = COMPARATORS[mode];
  if (!compare) return [...expenses];
  return expenses
    .map((expense, index) => ({ expense, index }))
    .sort((a, b) => compare(a.expense, b.expense) || a.index - b.index)
    .map(({ expense }) => expense);
}
