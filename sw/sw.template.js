/* Service worker de Gastos del Hogar (permite abrir y usar la app sin conexión).
 *
 * No se sirve tal cual: el plugin de vite.config.js lo copia a dist/sw.js al compilar,
 * reemplazando la línea BUILD de abajo con la versión y la lista real de archivos
 * (los nombres con hash cambian en cada compilación).
 *
 * Estrategia: todos los archivos de la app se guardan en una caché con el nombre de la
 * versión. Las cargas posteriores salen de la caché (instantáneo y sin red); cuando hay una
 * versión nueva, su sw.js se instala en segundo plano y se usa desde la siguiente apertura.
 * Los datos del usuario no pasan por aquí: viven en localStorage.
 */
const BUILD = { version: 'dev', files: ['/'] }; // @inject-build

const CACHE_PREFIX = 'gastos-hogar-';
const CACHE_NAME = CACHE_PREFIX + BUILD.version;
// Los servidores suelen responder con «Vary: Origin»; sin esto una petición con cabeceras
// distintas a las de la precarga (p. ej. un módulo JS) no encontraría su copia guardada.
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(BUILD.files))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // Navegación (abrir o recargar la página): siempre la misma página de la app.
      if (request.mode === 'navigate') {
        const page = (await cache.match('/', MATCH)) || (await cache.match('/index.html', MATCH));
        if (page) return page;
        return fetch(request);
      }

      const cached = await cache.match(request, MATCH);
      if (cached) return cached;

      // Lo que no se precargó (p. ej. una fuente nueva): red y, si va bien, se guarda.
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    })()
  );
});
