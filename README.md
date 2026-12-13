# Gastos del Hogar

Control de gastos del hogar en pesos chilenos (CLP): gastos del mes, ingresos de cada persona, reparto de los gastos, cuentas por pagar, presupuestos por categoría y gráficos. Funciona como app instalable (PWA) y también sin conexión.

Producción: https://gastos-del-hogar-theta.vercel.app

## Dos formas de usarla

- **Sin cuenta (local):** «Probar sin cuenta». Todo se guarda en el propio navegador (`localStorage`). No hay servidor: si se limpia el navegador o se cambia de equipo, los datos se pierden, así que conviene exportar respaldos.
- **Con cuenta (nube):** inicio de sesión con Google o con correo y contraseña (con recuperación de contraseña por correo). Los datos viven en Supabase en **hogares** compartidos con otras personas mediante un link de invitación, con tres roles:
  - **admin:** administra el hogar, invita y es el único que puede borrar.
  - **member:** agrega y edita.
  - **viewer:** solo ve.

  Los roles se aplican en la interfaz y también en el servidor (seguridad por fila de Supabase).

Un hogar puede ser **familiar** o **de una persona** (modo simple: ingresos en vez de personas, sin cuentas por pagar). Sin cuenta, el modo simple es una preferencia local.

## Uso rápido

```bash
npm install
npm run dev       # desarrollo en http://localhost:5173 (si el puerto está ocupado, Vite elige otro)
npm run build     # versión de producción en dist/
npm run preview   # sirve dist/ para probarla
```

No hacen falta variables de entorno: la URL y la clave **pública** (`sb_publishable_…`) de Supabase están en `src/config.js` y están pensadas para ir en la app. Lo que protege los datos son las reglas de seguridad por fila de `supabase/hh_schema.sql`. Nunca pongas en el código la clave `secret` ni `service_role`.

## Qué incluye

- **Gastos del mes:** montos editables en la fila, pagado/pendiente, gastos fijos, copiar los fijos del mes anterior, búsqueda (nombre, categoría o monto), filtros y 6 órdenes. Foto de la boleta (reducida en el celular y guardada en un bucket privado).
- **Ingresos y reparto:** sueldo e ingresos de cada persona; cada gasto se reparte según el ingreso, a partes iguales o con porcentajes propios (método del mayor resto: las partes suman exacto). Balance de quién le debe a quién.
- **Cuentas por pagar y calendario:** deudas, cuotas y vencimientos con avisos.
- **Presupuestos por categoría:** un tope mensual, con aviso desde el 80 % y al excederse.
- **Gráficos:** gastos por categoría y comparativa anual de ingresos vs. gastos, con tabla alternativa.
- **Compartir resumen** del mes por WhatsApp.
- **Respaldo:** exportar e importar JSON (se valida y se pide confirmación antes de reemplazar). «Empezar de cero» descarga un respaldo antes de borrar y deja un Deshacer. Los datos dañados se guardan aparte en vez de borrarse.
- **Sin conexión:** tras la primera visita la app se abre y funciona sin internet (service worker). Se puede instalar desde el navegador.
- **Tema claro/oscuro**, que sigue al sistema hasta que se elige uno.

## Accesibilidad y móvil

Diseñado para WCAG 2.2 AA: navegación por teclado, foco gestionado tras cerrar o eliminar, roles y etiquetas para lector de pantalla, contraste revisado en ambos temas, áreas de toque de 44 px y respeto de `prefers-reduced-motion`. En móvil no hay scroll horizontal, el encabezado es compacto y los campos usan 16 px para evitar el zoom de iOS.

## Pruebas

```bash
npm run lint      # ESLint 9 (react, react-hooks, jsx-a11y)
npm test          # unitarias (Vitest)
npm run build     # compila
npm run e2e       # recorrido real en Edge/Chrome + axe (5-8 min)
```

Antes de dar un cambio por terminado conviene correr los cuatro. `npm run e2e` compila la app, la sirve con `vite preview` y la recorre con playwright-core en el Edge o Chrome instalados (se puede forzar con `E2E_CHANNEL` o `E2E_BROWSER_PATH`). Revisa escritorio y móvil en ambos temas, foco, importar/exportar, hogares, acceso y recuperación de contraseña (con Supabase simulado), tamaños táctiles y accesibilidad con axe. Deja capturas en `e2e/artifacts/`.

> ESLint está fijado en la versión 9 porque `eslint-plugin-jsx-a11y` aún no es compatible con la 10. Tampoco se aceptan saltos mayores (React 19, Vite 8…) sin revisión; Dependabot los ignora a propósito.

## Estructura

```
src/
  Root.jsx                decide qué se muestra: acceso, invitación, crear hogar, recuperar contraseña o la app
  App.jsx                 estado de los datos, acciones, avisos y foco
  components/             pestañas y secciones (Header, TabBar, HomeOverview, ExpensesSection, …)
    auth/                 LoginScreen, ForgotPassword, ResetPasswordScreen, HouseholdSetup, InviteScreen
  hooks/                  useAuth, useCloudSync, useReceiptCleanup, useDialog, useTheme, …
  services/               storage.js (local + validación del esquema), cloud.js y supabase.js (nube)
  utils/                  lógica pura con pruebas: reparto, vencimientos, deudas, calendario, presupuestos, cloudMap…
supabase/hh_schema.sql    tablas, reglas de seguridad por fila y funciones (hh_rollback.sql lo revierte)
sw/sw.template.js         service worker; vite.config.js lo copia a dist/sw.js con la lista de archivos y una versión (hash)
e2e/run.mjs               recorrido E2E
```

## Datos

La app maneja un único objeto `{ people, periods: { 'AAAA-MM': { expenses, contributions } }, budgets, debts }`.

- **Local:** se guarda en `localStorage` bajo la clave `gastos_hogar_v1`, a través de `services/storage.js`.
- **Nube:** `hooks/useCloudSync.js` lo convierte en filas (`utils/cloudMap.js`) y sincroniza solo las diferencias, con actualización en vivo. Los ids de la app se traducen a UUID por hogar.
- Cualquier dato nuevo debe pasar por `cloudMap.js` (en los dos sentidos), `validateAppData`, el esquema SQL y sus pruebas.
- Un hogar nuevo parte sin gastos. Se pueden subir los datos locales al crear o unirse a un hogar.

## Sin conexión: cómo funciona

Al compilar, el plugin de `vite.config.js` genera `dist/sw.js` con todos los archivos de la app. El navegador los guarda en una caché con nombre de versión; las aperturas siguientes salen de ahí. Cuando se publica una versión nueva, se instala en segundo plano y se usa desde la siguiente apertura. El service worker solo se registra en la versión compilada y no intercepta peticiones a otros dominios (Supabase).

## Publicar en Vercel

El repositorio (`Kamfroodo/Gastos-del-Hogar`) está conectado a Vercel: cada `git push` a `main` publica en producción y las ramas y pull requests generan una vista previa (que usa la misma base de datos de Supabase). GitHub Actions (`.github/workflows/ci.yml`) corre lint, pruebas y build en cada push; el E2E no corre en la CI. `vercel.json` define build, rutas SPA, caché y cabeceras de seguridad (CSP incluida).

Para un dominio nuevo (por ejemplo `https://tu-app.vercel.app`):

1. Supabase → Authentication → URL Configuration: **Site URL** = esa URL y agregarla en **Redirect URLs** (con `/**`). Sin esto fallan el login con Google y el enlace de recuperación de contraseña.
2. Google Cloud → Credenciales → **Authorized JavaScript origins**: agregar esa URL. (El redirect URI de Google sigue siendo el de `…supabase.co/auth/v1/callback`.)
3. Los links de invitación por WhatsApp usan el dominio desde el que se generan, así que conviene crearlos desde la URL de producción.

Los correos de Supabase (confirmación, recuperación) usan por defecto el servicio gratuito de Supabase, que tiene límite de envíos y plantillas en inglés; para cambiarlo hay que configurar un SMTP propio en Supabase → Authentication.
