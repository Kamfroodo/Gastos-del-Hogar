/**
 * Fotos de perfil: se recortan al centro en un cuadrado de 128 px y se guardan como JPEG
 * (unos 5–10 KB), para no llenar el localStorage (≈5 MB).
 */
export const AVATAR_SIZE = 128;
export const MAX_AVATAR_CHARS = 60000;
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const DATA_URL_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

/** Solo se aceptan JPEG propios y de tamaño razonable: nunca otras URL ni SVG. */
export function isValidAvatar(value) {
  return typeof value === 'string' && value.length <= MAX_AVATAR_CHARS && DATA_URL_RE.test(value);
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
      reject(new Error('No se pudo leer la imagen.'));
    };
    img.src = url;
  });
}

export async function fileToAvatar(file) {
  if (!file || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Elige una foto (JPG, PNG o WebP).');
  }
  if (file.size > MAX_SOURCE_BYTES) throw new Error('La foto pesa demasiado (máximo 15 MB).');

  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (!side) throw new Error('No se pudo leer la imagen.');

  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // PNG con transparencia → fondo blanco en JPEG
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

  for (const quality of [0.85, 0.7, 0.55]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (isValidAvatar(url)) return url;
  }
  throw new Error('No se pudo reducir la foto lo suficiente.');
}
