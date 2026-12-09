# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Gastos del Hogar: control de gastos del hogar en CLP. React 18 + Vite 6 (JavaScript, sin TypeScript), PWA offline. Dos modos: **local** (localStorage, sin cuenta) y **nube** (Supabase: login, hogares compartidos con roles). Producción: https://gastos-del-hogar-theta.vercel.app · Repo: `Kamfroodo/Gastos-del-Hogar` (el repo `gastos_hogar` es otro proyecto antiguo, no tocar). La interfaz y los comentarios están en español.

## Comandos

```bash
npm run dev                          # http://localhost:5173 (ese puerto puede estar ocupado por otro proyecto)
npm run lint                         # ESLint 9 con reglas estrictas de React Compiler (refs, set-state-in-effect, immutability)
npm test                             # Vitest (unitarias)
npx vitest run src/utils/split.test.js          # un archivo
npx vitest run -t "nombre de la prueba"         # una prueba
npm run build                        # dist/ + service worker generado
npm run e2e                          # compila, sirve con vite preview y recorre en Edge/Chrome (playwright-core + axe); ~5-8 min
```

- ESLint está fijado en 9 (`eslint-plugin-jsx-a11y` no soporta la 10). No aceptar saltos mayores (React 19, Vite 8…) sin revisión; Dependabot los ignora a propósito.
- `npm run e2e` necesita Edge o Chrome instalado (`E2E_CHANNEL`, `E2E_BROWSER_PATH`). Si un paso espera un elemento oculto, cuelga hasta el timeout: el comando puede superar 10 min cuando algo se rompe.
- Antes de dar algo por terminado: lint + `npm test` + `npm run build` + `npm run e2e` (los cuatro).
- Despliegue: cada push a `main` despliega solo en Vercel (repo conectado) y corre la CI (`.github/workflows/ci.yml`: lint, test, build; **no** corre E2E). `vercel.json` define rewrites SPA, caché y la CSP.

## Arquitectura

**Dos fuentes de datos, un solo modelo.** `src/Root.jsx` decide qué se muestra (login, invitación, crear hogar, o `App`) y pasa `cloud={...}` a `App` solo en modo nube (`cloud === null` ⇒ local). `App.jsx` (grande, concentra el estado) mantiene un único objeto `appData` `{ people, periods: { 'YYYY-MM': { expenses, contributions } }, budgets, debts }`:
- Local: `services/storage.js` lo lee/valida (`validateAppData`) y lo guarda en `gastos_hogar_v1` en cada cambio.
- Nube: `hooks/useCloudSync.js` carga las filas, las convierte con `utils/cloudMap.js` y sincroniza por **diff de filas** (`diffRows` → `services/cloud.js#pushOps`), con realtime y refresco al volver a la pestaña. Los ids de la app se traducen a UUID deterministas por hogar (`toUuid`); `shares`/`paidBy` también se traducen. Borrados rechazados por RLS se detectan (`refused`) y se revierten.
- Cualquier dato nuevo debe pasar por `cloudMap.js` (ambos sentidos), `validateAppData`, el esquema `supabase/hh_schema.sql` y sus pruebas.

**Roles** (`admin` / `member` / `viewer`): se aplican en la UI (`<fieldset disabled>` para viewer, botones condicionados) **y** en Supabase con RLS + funciones `SECURITY DEFINER` (`hh_*`). Solo admin borra y administra; member agrega/edita. El esquema ya está ejecutado en el proyecto Supabase del usuario; `hh_rollback.sql` lo revierte. La clave `sb_publishable_…` de `src/config.js` es pública por diseño; nunca usar ni pedir `service_role`/secret ni el Client Secret de Google.

**Modo simple (una persona):** en la nube lo decide el tipo de hogar (`cloud.mode === 'solo'`), sin cuenta una preferencia local. Cambia las pestañas (Ingresos en vez de Personas, sin Cuentas) y oculta deudas/calendario; la meta de ahorro vive en `budgets['Ahorro mensual']`.

**Navegación por pestañas** (`TabBar` + paneles `hidden` en `App.jsx`): todos los paneles están montados y solo cambia `hidden`. `ChartsPanel` es `lazy`. Los efectos de foco (`focusIdRef`) solo funcionan si el destino está en el panel visible.

**Boletas:** foto reducida en el cliente (`utils/receipt.js`), subida al bucket privado `hh-receipts` (carpeta = id del hogar), URL firmada de 1 h. `hooks/useReceiptCleanup.js` (solo admin, 1 vez al día, gracia de 24 h) borra las huérfanas.

**Offline/PWA:** `vite.config.js` genera `dist/sw.js` desde `sw/sw.template.js` inyectando la lista de archivos y un hash de versión; el SW ignora peticiones cross-origin. El script del tema está en `public/theme-init.js` (no en línea) porque la CSP prohíbe scripts en línea.

**Lógica pura con pruebas** en `src/utils/` (reparto `split`, vencimientos `due`, `debts`, `calendar`, `budgets`, `progress`, `report`, `mergeData`…). Preferir ponerla ahí y probarla, no en componentes.

## E2E (`e2e/run.mjs`)

- Un solo script largo con `scenario()`/`check()` que acumula resultados; imprime `N/N pasan`.
- Por defecto `newPage()` siembra los 5 gastos fijos de antes (la plataforma real parte **sin** gastos) y fuerza `.tab-panel[hidden]` visible para no navegar pestañas; usar `{ empty: true }` para partir de cero y `{ tabs: true }` para la navegación real. `{ fresh }`/`{ welcome }` parten sin datos ni marca de modo local.
- Cada prueba nueva debe pasar axe en tema claro y oscuro; el contraste del fondo con imagen no lo valida axe, revisarlo a ojo.

## Convenciones a respetar

- Accesibilidad WCAG 2.2 AA es requisito: objetivos táctiles ≥44 px, campos ≥16 px, `prefers-reduced-motion`, foco gestionado tras eliminar/cerrar.
- Animaciones: solo `transform`/`opacity`, curvas fuertes (`cubic-bezier(0.23,1,0.32,1)` entradas, `(0.77,0,0.175,1)` movimiento), breves; nada en acciones de teclado frecuentes.
- La plataforma ya no trae gastos predeterminados (`DEFAULT_EXPENSE_TEMPLATES` vacío); el menú Datos tiene «Empezar de cero» con respaldo automático y Deshacer.
- Windows: el repo está en OneDrive; Git avisa de LF→CRLF (inofensivo).

## Pendiente conocido

Activar protección de rama en GitHub (requiere el usuario); reporte mensual automático por WhatsApp (API de pago); límite de 3 días del modo invitado.
