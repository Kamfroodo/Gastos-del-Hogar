# Gastos del Hogar

Control mensual de gastos del hogar en pesos chilenos (CLP): gastos del mes, aportes de cada persona, reparto proporcional al ingreso, presupuestos por categoría y gráficos. Funciona en el navegador y guarda todo en el propio equipo (localStorage); no hay servidor ni cuenta.

## Uso rápido

```bash
npm install
npm run dev       # desarrollo en http://localhost:5173
npm run build     # versión de producción en dist/
npm run preview   # sirve dist/ para probarla
```

## Qué incluye

- **Gastos del mes:** montos editables en la propia fila, pagado/pendiente, gastos fijos que se cargan solos cada mes, copiar los fijos del mes anterior, búsqueda (nombre, categoría o monto), filtros y 6 órdenes.
- **Personas y aportes:** sueldo e ingresos de cada integrante; cada gasto se reparte según lo que aporta cada uno (método del mayor resto, las partes suman exacto).
- **Presupuestos por categoría:** un tope mensual por categoría, válido para todos los meses; avisa desde el 80 % y al excederse.
- **Gráficos:** gastos por categoría y comparativa anual de ingresos vs. gastos, con tabla de datos alternativa.
- **Respaldo:** exportar e importar JSON (se valida y se pide confirmación antes de reemplazar). Los datos dañados se guardan aparte en vez de borrarse.
- **Sin conexión:** tras la primera visita la app se abre y funciona sin internet (service worker); aparece un aviso mientras no hay red. Se puede instalar como app desde el navegador.
- **Tema claro/oscuro**, que sigue al sistema hasta que se elige uno.
- **Deshacer** al eliminar gastos o personas.

## Accesibilidad y móvil

Diseñado para WCAG 2.2 AA: navegación completa por teclado, foco gestionado tras eliminar o cerrar diálogos, roles y etiquetas para lector de pantalla, contraste verificado en ambos temas y áreas de toque de 44 px. En móvil no hay scroll horizontal y los campos usan 16 px para evitar el zoom de iOS.

## Pruebas

```bash
npm test          # unitarias (Vitest)
npm run lint      # ESLint (react, react-hooks, jsx-a11y)
npm run e2e       # recorrido real en Edge/Chrome + axe
```

`npm run e2e` compila la app, la sirve con `vite preview` y la recorre con playwright-core en el Edge o Chrome instalados (se puede forzar con `E2E_CHANNEL` o `E2E_BROWSER_PATH`). Revisa escritorio y móvil en ambos temas, foco, importar/exportar, búsqueda y orden, presupuestos, tamaños táctiles y accesibilidad con axe. Deja capturas en `e2e/artifacts/`.

> ESLint está fijado en la versión 9: `eslint-plugin-jsx-a11y` aún no es compatible con la 10.

## Estructura

```
src/
  App.jsx                 estado global, acciones, avisos y foco
  components/             Header, SummaryCards, ChartsPanel, BudgetsSection,
                          ExpensesSection, PeopleSection, ExpenseModal, ConfirmDialog, MoneyInput
  hooks/                  useDialog (foco/Esc/scroll), useTheme
  services/storage.js     única capa de persistencia + validación del esquema + reparto
  utils/                  format (CLP, fechas, categorías), expenses (búsqueda/orden), budgets
sw/sw.template.js         service worker; vite.config.js lo copia a dist/sw.js con la lista de archivos y una versión (hash)
e2e/run.mjs               recorrido E2E
```

Toda lectura y escritura pasa por `services/storage.js`, así que cambiar localStorage por una API o Supabase solo toca ese archivo.

## Datos

Se guardan bajo la clave `gastos_hogar_v1` con la forma `{ version, people, periods: { 'AAAA-MM': { expenses, contributions } }, budgets }`. Un mes que nunca se ha tocado se muestra con los gastos predeterminados pero no se guarda hasta que se modifica. Los respaldos antiguos sin `budgets` se importan sin problema.

## Sin conexión: cómo funciona

Al compilar, el plugin de `vite.config.js` genera `dist/sw.js` con todos los archivos de la app. El navegador los guarda en una caché con nombre de versión; las aperturas siguientes salen de ahí. Cuando se publica una versión nueva, se instala en segundo plano y se usa desde la siguiente apertura (la caché vieja se borra). El service worker solo se registra en la versión compilada, no en `npm run dev`. Los datos del usuario no pasan por la caché: viven en localStorage.

## Publicar en Vercel

1. `npx vercel login` y luego `npx vercel` (preview) o `npx vercel --prod` (producción). `vercel.json` ya define build, rutas SPA, caché y cabeceras de seguridad (CSP incluida).
2. Con la URL de producción (p. ej. `https://tu-app.vercel.app`):
   - Supabase → Authentication → URL Configuration: **Site URL** = esa URL y agregarla en **Redirect URLs** (con `/**`).
   - Google Cloud → Credenciales → **Authorized JavaScript origins**: agregar esa URL. (El redirect URI de Google sigue siendo el de `…supabase.co/auth/v1/callback`.)
3. Los links de invitación por WhatsApp usan el dominio desde el que se genera, así que conviene crearlos desde la URL de producción.
4. Si cambias de dominio, repite el paso 2.

### Despliegue automático
El repositorio de GitHub (`Kamfroodo/Gastos-del-Hogar`) está conectado a Vercel: cada `git push` a `main` publica en producción y las ramas y pull requests generan una vista previa. GitHub Actions (`.github/workflows/ci.yml`) corre lint, pruebas y build en cada push.
