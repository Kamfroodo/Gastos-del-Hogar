/**
 * Fotos de boleta: se reducen en el dispositivo (lado largo ≤ 1280 px, JPEG) antes de subirlas.
 * Una boleta legible pesa unos 150–300 KB; el bucket acepta hasta 2 MB.
 */
export const MAX_SIDE = 1280;
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const PATH_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[A-Za-z0-9._-]{1,120}$/;

/** Ruta válida dentro del bucket: «<id_del_hogar>/<archivo>». */
export const isValidReceiptPath = (v) => typeof v === 'string' && v.length <= 200 && PATH_RE.test(v);

/** Tamaño final manteniendo la proporción y sin agrandar. */
export function fitWithin(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo leer la foto.'));
    };
    img.src = url;
  });
}

/** Devuelve un Blob JPEG reducido. Lanza Error con un mensaje legible si no sirve. */
export async function compressReceipt(file) {
  if (!file || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Elige una foto (JPG, PNG o WebP).');
  }
  if (file.size > MAX_SOURCE_BYTES) throw new Error('La foto pesa demasiado (máximo 25 MB).');

  const img = await loadImage(file);
  const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 1.8 * 1024 * 1024) return blob;
  }
  throw new Error('No se pudo reducir la foto lo suficiente.');
}

/** Una foto recién subida puede no estar aún en ningún gasto (guardado pendiente o «Deshacer»). */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;
export const MAX_ORPHANS_PER_RUN = 100;

/** Todas las rutas de boleta que usan los gastos de todos los meses. */
export function usedReceiptPaths(periods) {
  const used = new Set();
  Object.values(periods || {}).forEach((p) =>
    (p.expenses || []).forEach((e) => e.receiptPath && used.add(e.receiptPath))
  );
  return used;
}

/**
 * Fotos del hogar que ningún gasto usa y llevan más de un día guardadas.
 * `files`: [{ name, created_at }] de la carpeta del hogar. Devuelve las rutas «<hogar>/<archivo>».
 * Si no hay ningún gasto con boleta en los datos cargados pero sí fotos, no se borra nada: lo más
 * probable es que los datos aún no estén completos, y borrar fotos no se puede deshacer.
 */
export function findOrphanReceipts(hid, files, used, now = Date.now(), graceMs = ORPHAN_GRACE_MS) {
  if (used.size === 0 && files.length > 0) return [];
  return files
    .filter((f) => {
      const created = Date.parse(f.created_at);
      return Number.isFinite(created) && now - created > graceMs;
    })
    .map((f) => `${hid}/${f.name}`)
    .filter((path) => isValidReceiptPath(path) && !used.has(path))
    .slice(0, MAX_ORPHANS_PER_RUN);
}
