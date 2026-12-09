export const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const MONTH_SHORT = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export const EXPENSE_CATEGORIES = [
  'Servicios Básicos',
  'Vivienda',
  'Alimentación',
  'Transporte',
  'Salud',
  'Educación',
  'Ocio',
  'Otros',
];

export const CATEGORY_COLORS = {
  // Variables CSS (definidas por tema en index.css): ≥3:1 contra el fondo en claro y oscuro.
  'Servicios Básicos': 'var(--cat-servicios)',
  Vivienda: 'var(--cat-vivienda)',
  Alimentación: 'var(--cat-alimentacion)',
  Transporte: 'var(--cat-transporte)',
  Salud: 'var(--cat-salud)',
  Educación: 'var(--cat-educacion)',
  Ocio: 'var(--cat-ocio)',
  Otros: 'var(--cat-otros)',
};

const CATEGORY_KEYWORDS = [
  ['Vivienda', ['arriendo', 'dividendo', 'hipoteca', 'gastos comunes', 'contribucion', 'seguro hogar', 'mantencion']],
  ['Servicios Básicos', ['luz', 'agua', 'gas', 'internet', 'wifi', 'telefono', 'celular', 'electric', 'basura']],
  ['Alimentación', ['super', 'jumbo', 'lider', 'unimarc', 'feria', 'verdura', 'carne', 'panaderia', 'almuerzo', 'comida', 'mercado', 'restaurant', 'delivery']],
  ['Transporte', ['bencina', 'combustible', 'metro', 'bus', 'uber', 'cabify', 'peaje', 'tag', 'estacionamiento', 'pasaje', 'auto', 'revision tecnica']],
  ['Salud', ['farmacia', 'doctor', 'medico', 'dentista', 'isapre', 'fonasa', 'examen', 'clinica', 'remedio', 'kinesi']],
  ['Educación', ['colegio', 'universidad', 'matricula', 'curso', 'jardin', 'util escolar', 'libro']],
  ['Ocio', ['cine', 'netflix', 'spotify', 'disney', 'streaming', 'salida', 'viaje', 'juego', 'gimnasio', 'suscripcion']],
];

const stripAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Sugiere una categoría a partir del nombre del gasto ("Supermercado" → Alimentación).
 * Devuelve null si no reconoce nada, para no pisar la elección del usuario.
 */
export function guessCategory(name) {
  const text = stripAccents(String(name || ''));
  if (!text.trim()) return null;
  const tokens = text.split(/[^a-z0-9]+/);
  for (const [category, words] of CATEGORY_KEYWORDS) {
    if (words.some((w) => (w.length <= 3 ? tokens.includes(w) : text.includes(w)))) return category;
  }
  return null;
}

/**
 * Entero con separador de miles chileno: 1250000 → "1.250.000".
 */
export function formatThousands(value) {
  const num = Math.abs(Math.round(Number(value) || 0));
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formatea un monto en pesos chilenos ($ con separador de miles, sin decimales).
 */
export function formatCLP(value) {
  const num = Math.round(Number(value) || 0);
  return num < 0 ? `-$${formatThousands(num)}` : `$${formatThousands(num)}`;
}

export const MAX_MONEY_DIGITS = 12;

/**
 * Convierte lo que el usuario escribió ("1.250.000", "$ 1250000", "12a3") en un entero.
 * Solo cuentan los dígitos; se limita el largo para no salir del rango seguro de Number.
 */
export function parseMoney(text) {
  const digits = String(text ?? '')
    .replace(/\D/g, '')
    .slice(0, MAX_MONEY_DIGITS);
  return digits ? Number(digits) : 0;
}

export function getPeriodKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getPreviousPeriod(year, month) {
  if (month === 1) {
    return { year: year - 1, month: 12 };
  }
  return { year, month: month - 1 };
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function getDefaultDateForPeriod(year, month) {
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

export function formatShortDate(isoDate) {
  if (!isoDate || !isoDate.includes('-')) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}
