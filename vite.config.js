import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Recorre una carpeta y devuelve las rutas de todos sus archivos. */
function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

/**
 * Genera dist/sw.js a partir de sw/sw.template.js con la lista real de archivos compilados.
 * La versión es un hash de su contenido: si algo cambia, el navegador instala el nuevo
 * service worker y descarta la caché anterior.
 */
function offlineServiceWorker() {
  let outDir = 'dist';
  return {
    name: 'offline-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = listFiles(outDir)
        .map((file) => '/' + path.relative(outDir, file).split(path.sep).join('/'))
        .filter((url) => url !== '/sw.js')
        .sort();
      const hash = crypto.createHash('sha256');
      files.forEach((url) => hash.update(url).update(fs.readFileSync(path.join(outDir, url))));
      const version = hash.digest('hex').slice(0, 12);

      const template = fs.readFileSync(path.resolve('sw/sw.template.js'), 'utf8');
      const build = { version, files: ['/', ...files] };
      const injected = template.replace(
        /^const BUILD = .*; \/\/ @inject-build$/m,
        `const BUILD = ${JSON.stringify(build)};`
      );
      if (injected === template) throw new Error('sw.template.js: no se encontró la línea @inject-build');
      fs.writeFileSync(path.join(outDir, 'sw.js'), injected);
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineServiceWorker()],
  build: {
    rollupOptions: {
      output: {
        // Librerías aparte: cambian poco, así el navegador las reutiliza entre versiones.
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
});
