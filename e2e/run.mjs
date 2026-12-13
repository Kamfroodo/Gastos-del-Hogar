/**
 * Pruebas de extremo a extremo en un navegador real (Edge o Chrome) con playwright-core.
 *
 *   npm run e2e
 *
 * Qué hace: compila la app, la sirve con `vite preview` (el bundle real, sin HMR),
 * recorre los flujos principales en escritorio y móvil, pasa axe (WCAG 2.2 AA) en tema
 * claro y oscuro, y guarda capturas en e2e/artifacts/.
 *
 * Navegador: usa Edge y, si no está, Chrome. Para forzar uno:
 *   E2E_CHANNEL=chrome npm run e2e            (msedge | chrome | chrome-beta ...)
 *   E2E_BROWSER_PATH="C:\ruta\a\navegador.exe" npm run e2e
 * Para ver el navegador: E2E_HEADED=1 npm run e2e
 */
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');

const shots = path.join(here, 'artifacts');
fs.mkdirSync(shots, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gastos-e2e-'));
const distDir = path.join(tmp, 'dist');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

async function launchBrowser() {
  const headless = !process.env.E2E_HEADED;
  if (process.env.E2E_BROWSER_PATH) {
    return chromium.launch({ executablePath: process.env.E2E_BROWSER_PATH, headless });
  }
  const channels = process.env.E2E_CHANNEL ? [process.env.E2E_CHANNEL] : ['msedge', 'chrome'];
  const errors = [];
  for (const channel of channels) {
    try {
      return await chromium.launch({ channel, headless });
    } catch (e) {
      errors.push(`${channel}: ${String(e.message).split('\n')[0]}`);
    }
  }
  throw new Error(
    'No se encontró Microsoft Edge ni Google Chrome para las pruebas E2E.\n' +
      '  Instala uno, o define E2E_CHANNEL / E2E_BROWSER_PATH.\n  ' +
      errors.join('\n  ')
  );
}

// Se prueba el bundle de producción, no el servidor de desarrollo.
await build({ root: projectRoot, logLevel: 'error', build: { outDir: distDir, emptyOutDir: true } });
const server = await preview({
  root: projectRoot,
  logLevel: 'error',
  build: { outDir: distDir },
  preview: { port: 0, open: false },
});
const baseUrl = server.resolvedUrls.local[0];

// Limpieza también si el script se cae a mitad de camino.
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const results = [];
const check = async (name, fn) => {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
  } catch (e) {
    results.push({ name, ok: false, detail: String(e.message || e).split('\n')[0] });
  }
};
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// Un paso inesperado fuera de un check (p. ej. un clic que nunca encuentra su botón porque
// un check anterior falló) no debe tumbar el informe: se registra y sigue el siguiente escenario.
const scenario = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    results.push({
      name: `${name}: escenario interrumpido`,
      ok: false,
      detail: String(e.message || e).split('\n')[0],
    });
  }
};

const browser = await launchBrowser().catch(async (e) => {
  await server.close();
  console.error(e.message);
  process.exit(2);
});

async function newPage(opts = {}) {
  const rest = { ...opts };
  delete rest.welcome;
  delete rest.fresh;
  delete rest.tabs;
  delete rest.empty;
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
    locale: 'es-CL',
    ...rest,
  });
  // Las pruebas parten en «modo sin cuenta»; solo la pantalla de acceso arranca sin esa marca.
  if (!opts.fresh) {
    await ctx.addInitScript(() => localStorage.setItem('gastos_hogar_mode', 'local'));
  }
  // La bienvenida solo sale en la primera visita; las demás pruebas parten ya vistas.
  if (!opts.welcome) {
    await ctx.addInitScript(() => localStorage.setItem('gastos_hogar_welcome_seen', '1'));
  }
  // La plataforma parte sin gastos. Para no reescribir cada prueba, salvo en las que parten de cero
  // (bienvenida, acceso, `empty: true`) se siembran los 5 gastos fijos que antes venían de fábrica.
  if (!opts.fresh && !opts.welcome && !opts.empty) {
    await ctx.addInitScript(() => {
      if (localStorage.getItem('gastos_hogar_v1')) return;
      const now = new Date();
      const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const tpl = [['Luz', 45000, 'Servicios Básicos'], ['Agua', 15000, 'Servicios Básicos'], ['Gas', 20000, 'Servicios Básicos'], ['Internet', 25000, 'Servicios Básicos'], ['Arriendo/Dividendo', 400000, 'Vivienda']];
      const expenses = tpl.map(([name, amount, category], i) => ({
        id: `exp-def${i}~${key}`, name, amount, category, date: `${key}-01`, paid: false, isFixed: true, isDefault: true,
      }));
      localStorage.setItem('gastos_hogar_v1', JSON.stringify({ version: 1, people: [], periods: { [key]: { expenses, contributions: {} } }, budgets: {}, debts: [] }));
    });
  }
  // Los escenarios que no prueban la navegación ven todas las secciones a la vez (como antes de
  // las pestañas); solo el escenario «Pestañas» usa la navegación real.
  if (!opts.tabs) {
    await ctx.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = '.tab-panel[hidden]{display:block !important}';
        document.head.appendChild(style);
      });
    });
  }
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') page.errors.push('console: ' + m.text());
  });
  return { ctx, page };
}

async function runAxe(page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      sample: v.nodes[0]?.target?.join(' '),
      msg: v.nodes[0]?.failureSummary?.split('\n').slice(0, 2).join(' | '),
    }));
  });
}

/** Nombre accesible (o id) del elemento con foco: sirve para comprobar a dónde fue el foco. */
const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el?.getAttribute('aria-label') || el?.id || el?.tagName;
  });

const storage = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('gastos_hogar_v1') || 'null'));

// ───────────────────────── Escenario principal (escritorio, claro)
await scenario('Escritorio (tema claro)', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');

  await check('Carga sin errores de consola y tema claro por defecto', async () => {
    expect(page.errors.length === 0, 'errores: ' + page.errors.join(' || '));
    const t = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(t === 'light', 'tema=' + t);
  });

  await check('Fuente Inter cargada', async () => {
    const ok = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((f) => f.family.includes('Inter') && f.status === 'loaded');
    });
    expect(ok, 'Inter Variable no cargó');
  });

  await check('[B2/B4] Mirar un mes sin tocarlo NO lo guarda (solo queda el mes sembrado)', async () => {
    const s = await storage(page);
    const months = s ? Object.keys(s.periods).length : 0;
    expect(months <= 1, 'meses guardados al cargar: ' + months);
  });

  // Personas
  await page.getByLabel('Nombre de la nueva persona').fill('Ana');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await page.getByLabel('Nombre de la nueva persona').fill('Beto');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();

  await check('[B4] MoneyInput: formatea miles al escribir sueldo', async () => {
    const sal = page.getByLabel('Sueldo (CLP)').first();
    await sal.click();
    await page.keyboard.type('1000000');
    const shown = await sal.inputValue();
    expect(shown === '1.000.000', 'mostrado: ' + shown);
    const s = await storage(page);
    const p = Object.values(s.periods)[0];
    const id = s.people[0].id;
    expect(p.contributions[id].salary === 1000000, 'guardado: ' + JSON.stringify(p.contributions));
  });

  await check('[B4] MoneyInput: letras ignoradas y cursor se mantiene al editar en medio', async () => {
    const sal = page.getByLabel('Sueldo (CLP)').nth(1);
    await sal.click();
    await page.keyboard.type('5a0b0c');
    expect((await sal.inputValue()) === '500', 'letras no ignoradas: ' + (await sal.inputValue()));
    await page.keyboard.type('000');
    expect((await sal.inputValue()) === '500.000', 'miles: ' + (await sal.inputValue()));
    // mover cursor tras el primer dígito y teclear un 1 → 5.100.000? => "51" + "00.000" = 5.100.000
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('1');
    const v = await sal.inputValue();
    expect(v === '5.100.000', 'inserción en medio: ' + v);
    // el cursor debe quedar justo después del 1 (posición 3 en "5.100.000" → tras "5.1")
    const caret = await sal.evaluate((el) => el.selectionStart);
    expect(caret === 3, 'cursor en ' + caret + ' (esperado 3)');
    // volver a 500.000
    await sal.fill('');
    await page.keyboard.type('500000');
  });

  await check('[B2] Reparto proporcional: Luz $100 → 67 / 33 y suman 100', async () => {
    await zeroDefaultAmounts(page);
    const luz = page.getByLabel('Monto de Luz en pesos');
    await luz.fill('100');
    const parts = await page.locator('.person-split dd').allInnerTexts();
    // por persona: [parte, falta pagar, queda libre]
    expect(parts[0] === '$67' && parts[3] === '$33', 'partes: ' + parts.join(','));
  });

  await check('[B3] Check de pagado: role checkbox, aria-checked y nombre', async () => {
    const cb = page.getByRole('checkbox', { name: 'Pagado: Luz' });
    expect((await cb.getAttribute('aria-checked')) === 'false', 'inicial');
    await cb.click();
    expect((await cb.getAttribute('aria-checked')) === 'true', 'tras clic');
    await page.getByRole('button', { name: /^Pagados/ }).click();
    const rows = await page.locator('.expense-item').count();
    expect(rows === 1, 'filtro Pagados: ' + rows);
    expect((await page.getByRole('button', { name: /^Pagados/ }).getAttribute('aria-pressed')) === 'true', 'aria-pressed');
    await page.getByRole('button', { name: /^Todos/ }).click();
  });

  await check('[B2] Persistencia: solo 1 mes guardado tras editar', async () => {
    const s = await storage(page);
    expect(Object.keys(s.periods).length === 1, 'meses: ' + Object.keys(s.periods).join(','));
  });

  await check('[B2] Navegación ‹ › : cruza de año y NO guarda meses nuevos', async () => {
    const before = Object.keys((await storage(page)).periods).length;
    const hoy = page.getByRole('button', { name: 'Hoy', exact: true });
    expect(await hoy.isDisabled(), '"Hoy" debería estar deshabilitado en el mes actual');
    for (let i = 0; i < 14; i += 1) await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
    const after = Object.keys((await storage(page)).periods).length;
    expect(after === before, `meses antes=${before} después=${after}`);
    expect(!(await hoy.isDisabled()), '"Hoy" debería habilitarse');
    await hoy.click();
    expect(await hoy.isDisabled(), '"Hoy" no volvió');
  });

  await check('[B2] Mes siguiente vacío: copiar aportes trae sueldos', async () => {
    await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
    await page.getByRole('button', { name: /Copiar aportes del mes anterior/ }).click();
    const sal = await page.getByLabel('Sueldo (CLP)').first().inputValue();
    expect(sal === '1.000.000', 'sueldo copiado: ' + sal);
    await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  });

  await check('[B1] Eliminar gasto → toast con Deshacer restaura en su sitio', async () => {
    const names = async () => page.locator('.expense-name > span:first-child').allInnerTexts();
    const before = await names();
    await page.getByRole('button', { name: 'Eliminar Agua' }).click();
    expect(!(await names()).includes('Agua'), 'no se eliminó');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    const after = await names();
    expect(JSON.stringify(before) === JSON.stringify(after), 'orden distinto: ' + after.join(','));
  });

  await check('[Foco] Eliminar gasto: va al siguiente; si era el último, al anterior; Deshacer vuelve al gasto', async () => {
    // Gastos: Luz, Agua, Gas, Internet, Arriendo/Dividendo
    await page.getByRole('button', { name: 'Eliminar Agua' }).click();
    let f = await focused(page);
    expect(f === 'Eliminar Gas', 'tras eliminar Agua el foco fue a: ' + f);

    await page.getByRole('button', { name: 'Deshacer' }).click();
    f = await focused(page);
    expect(f === 'Pagado: Agua', 'tras Deshacer el foco fue a: ' + f);

    await page.getByRole('button', { name: 'Eliminar Arriendo/Dividendo' }).click();
    f = await focused(page);
    expect(f === 'Eliminar Internet', 'tras eliminar el último el foco fue a: ' + f);
    await page.getByRole('button', { name: 'Deshacer' }).click();
  });

  await check('[Foco] Con un filtro activo, el foco va a un gasto que se vea', async () => {
    // Marcar Gas como pagado y filtrar por Pagados: quedan Luz (pagado) y Gas
    await page.getByRole('checkbox', { name: 'Pagado: Gas' }).click();
    await page.getByRole('button', { name: /^Pagados/ }).click();
    await page.getByRole('button', { name: 'Eliminar Luz' }).click();
    const f = await focused(page);
    expect(f === 'Eliminar Gas', 'con filtro Pagados el foco fue a: ' + f);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await page.getByRole('checkbox', { name: 'Pagado: Gas' }).click(); // desmarcar
    await page.getByRole('button', { name: /^Todos/ }).click();
  });

  await check('[Foco] Solo con teclado: Enter elimina, el foco sigue en la lista; Deshacer con Enter vuelve al gasto', async () => {
    await page.getByRole('button', { name: 'Eliminar Internet' }).focus();
    await page.keyboard.press('Enter');
    let f = await focused(page);
    expect(f === 'Eliminar Arriendo/Dividendo', 'foco tras Enter: ' + f);
    // El aviso con "Deshacer" aparece en el DOM antes que la lista (Tab hacia atrás no hace falta):
    await page.getByRole('button', { name: 'Deshacer' }).focus();
    await page.keyboard.press('Enter');
    f = await focused(page);
    expect(f === 'Pagado: Internet', 'foco tras Deshacer con Enter: ' + f);
  });

  await check('[B1] Eliminar persona → diálogo de confirmación; Esc cancela; confirmar + Deshacer restaura', async () => {
    await page.getByRole('button', { name: 'Eliminar Ana' }).click();
    const dlg = page.getByRole('alertdialog');
    await dlg.waitFor();
    await page.keyboard.press('Escape');
    expect(!(await dlg.isVisible().catch(() => false)), 'Esc no cerró');
    expect(await page.getByText('Ana', { exact: true }).first().isVisible(), 'Ana desapareció con Esc');
    await page.getByRole('button', { name: 'Eliminar Ana' }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    expect((await page.getByText('Ana', { exact: true }).count()) === 0, 'Ana sigue');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    const sal = await page.getByLabel('Sueldo (CLP)').first().inputValue();
    expect(sal === '1.000.000', 'sueldo restaurado: ' + sal);
  });

  await check('[Foco] Eliminar persona: tras confirmar va a la siguiente; si era la última, a la anterior; Deshacer vuelve a ella', async () => {
    // Personas: Ana, Beto
    await page.getByRole('button', { name: 'Eliminar Ana' }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    let f = await focused(page);
    expect(f === 'Eliminar Beto', 'tras eliminar a Ana el foco fue a: ' + f);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    f = await focused(page);
    expect(f === 'Editar Ana', 'tras Deshacer el foco fue a: ' + f);

    await page.getByRole('button', { name: 'Eliminar Beto' }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    f = await focused(page);
    expect(f === 'Eliminar Ana', 'tras eliminar a la última el foco fue a: ' + f);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    f = await focused(page);
    expect(f === 'Editar Beto', 'tras Deshacer el foco fue a: ' + f);
  });

  await check('[Foco] Cancelar el diálogo de eliminar persona devuelve el foco a su botón', async () => {
    await page.getByRole('button', { name: 'Eliminar Ana' }).click();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    const f = await focused(page);
    expect(f === 'Eliminar Ana', 'foco tras Cancelar: ' + f);
  });

  await check('[B3] Modal de gasto: foco inicial, trampa de Tab, Esc y retorno del foco', async () => {
    const trigger = page.getByRole('button', { name: 'Agregar gasto' });
    await trigger.focus();
    await trigger.click();
    const dlg = page.getByRole('dialog');
    await dlg.waitFor();
    const focusedId = await page.evaluate(() => document.activeElement?.id);
    expect(focusedId === 'exp-name', 'foco inicial en: ' + focusedId);
    // Tab 30 veces: el foco nunca sale del diálogo
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
      expect(inside, 'el foco escapó del modal en Tab #' + (i + 1));
    }
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('Shift+Tab');
      const inside = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
      expect(inside, 'el foco escapó con Shift+Tab');
    }
    await page.keyboard.press('Escape');
    expect(!(await dlg.isVisible().catch(() => false)), 'Esc no cerró el modal');
    const back = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(/Agregar gasto/.test(back || ''), 'foco volvió a: ' + back);
  });

  await check('[B3/B4] Modal: validación de nombre vacío + monto con formato + guardar', async () => {
    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    await page.getByRole('button', { name: 'Agregar gasto' }).last().click(); // submit vacío
    const err = await page.getByRole('alert').filter({ hasText: 'Escribe un nombre' }).count();
    expect(err === 1, 'sin mensaje de error');
    await page.getByLabel('Nombre del gasto').fill('Supermercado');
    await page.getByLabel('Monto (CLP)').fill('');
    await page.getByLabel('Monto (CLP)').click();
    await page.keyboard.type('85990');
    expect((await page.getByLabel('Monto (CLP)').inputValue()) === '85.990', 'formato en modal');
    await page.getByRole('button', { name: 'Agregar gasto' }).last().click();
    const s = await storage(page);
    const exp = Object.values(s.periods)[0].expenses.find((e) => e.name === 'Supermercado');
    expect(exp && exp.amount === 85990, 'no se guardó 85990: ' + JSON.stringify(exp));
  });

  await check('[B4] Menú Datos: abre, Esc cierra y devuelve foco, clic fuera cierra', async () => {
    const btn = page.getByRole('button', { name: 'Datos', exact: true });
    await btn.click();
    expect((await btn.getAttribute('aria-expanded')) === 'true', 'no expandió');
    await page.keyboard.press('Escape');
    expect((await btn.getAttribute('aria-expanded')) === 'false', 'Esc no cerró');
    const f = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(/Datos/.test(f || ''), 'foco en: ' + f);
    await btn.click();
    await page.mouse.click(5, 400);
    expect((await btn.getAttribute('aria-expanded')) === 'false', 'clic fuera no cerró');
  });

  let exportedPath;
  await check('[B1/B4] Exportar descarga un JSON válido', async () => {
    await page.getByRole('button', { name: 'Datos', exact: true }).click();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Exportar datos/ }).click(),
    ]);
    exportedPath = path.join(tmp, 'export.json');
    await dl.saveAs(exportedPath);
    const j = JSON.parse(fs.readFileSync(exportedPath, 'utf8'));
    expect(j.app === 'Gastos del Hogar' && j.data.people.length === 2, 'contenido inesperado');
    const f = await focused(page);
    expect(/Datos/.test(await page.evaluate(() => document.activeElement?.textContent || '')), 'tras Exportar el foco fue a: ' + f);
    return dl.suggestedFilename();
  });

  await check('[B1] Importar JSON inválido → error visible y datos intactos', async () => {
    const bad = path.join(tmp, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify({ people: [], periods: { '2026-01': {} } }));
    const before = JSON.stringify(await storage(page));
    await page.locator('input[type=file][accept*=json]').setInputFiles(bad);
    await page.getByRole('alert').filter({ hasText: /lista de gastos/ }).waitFor({ timeout: 3000 });
    expect(JSON.stringify(await storage(page)) === before, 'los datos cambiaron');
    await page.getByRole('button', { name: 'Cerrar notificación' }).click();
  });

  await check('[B1] Importar JSON válido → confirmación; Cancelar no cambia; Confirmar reemplaza', async () => {
    // Estado distinto al exportado: quitar a Beto, luego importar el respaldo (2 personas)
    await page.getByRole('button', { name: 'Eliminar Beto' }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    expect((await storage(page)).people.length === 1, 'setup');
    await page.locator('input[type=file][accept*=json]').setInputFiles(exportedPath);
    const dlg = page.getByRole('alertdialog');
    await dlg.waitFor();
    expect(/2 personas/.test(await dlg.innerText()), 'resumen: ' + (await dlg.innerText()).slice(0, 120));
    await page.getByRole('button', { name: 'Cancelar' }).click();
    expect((await storage(page)).people.length === 1, 'Cancelar cambió datos');
    await page.locator('input[type=file][accept*=json]').setInputFiles(exportedPath);
    await page.getByRole('button', { name: /Reemplazar con el respaldo/ }).click();
    expect((await storage(page)).people.length === 2, 'no reemplazó');
  });

  await check('[Foco] Importar desde el menú: el diálogo toma el foco y al cerrarlo (Cancelar, Esc o Reemplazar) vuelve a «Datos»', async () => {
    const datos = page.getByRole('button', { name: 'Datos', exact: true });
    const openImportDialog = async () => {
      await datos.click();
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('button', { name: /Importar datos/ }).click(),
      ]);
      await chooser.setFiles(exportedPath);
      const dlg = page.getByRole('alertdialog');
      await dlg.waitFor();
      return dlg;
    };
    const focusInside = (dlg) => dlg.evaluate((el) => el.contains(document.activeElement));
    const focusOnDatos = () =>
      page.evaluate(() => document.activeElement?.textContent?.trim().startsWith('Datos') ?? false);

    // 1) Cancelar
    let dlg = await openImportDialog();
    expect(await focusInside(dlg), 'al abrir, el foco no quedó dentro del diálogo');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await focusInside(dlg), 'Tab sacó el foco del diálogo');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    expect(await focusOnDatos(), 'tras Cancelar el foco fue a: ' + (await focused(page)));

    // 2) Esc
    dlg = await openImportDialog();
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    expect(await focusOnDatos(), 'tras Esc el foco fue a: ' + (await focused(page)));

    // 3) Reemplazar
    dlg = await openImportDialog();
    await page.getByRole('button', { name: /Reemplazar con el respaldo/ }).click();
    await dlg.waitFor({ state: 'hidden' });
    expect(await focusOnDatos(), 'tras Reemplazar el foco fue a: ' + (await focused(page)));
  });

  await check('[B4] Tema: alternar, persistir y aplicar antes del primer pintado', async () => {
    await page.getByRole('button', { name: 'Cambiar a tema oscuro' }).click();
    expect((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'no cambió');
    expect((await page.evaluate(() => localStorage.getItem('gastos_hogar_theme'))) === 'dark', 'no persistió');
    const meta = await page.evaluate(() => document.querySelector('meta[name=theme-color]').content);
    expect(meta === '#0f172a', 'theme-color: ' + meta);
    // En recarga, el tema debe estar puesto en cuanto existe el documento (antes de React)
    await page.reload({ waitUntil: 'commit' });
    await page.waitForFunction(() => document.documentElement.dataset.theme);
    const early = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(early === 'dark', 'tema temprano: ' + early);
  });

  await page.waitForSelector('h1');

  await check('[B3] Escritorio: todos los botones de icono miden ≥44×44 px', async () => {
    await page.getByRole('button', { name: 'Eliminar Agua' }).click(); // deja visible el aviso con su botón de cerrar
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('.btn-icon')]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5))
        .map(({ el, r }) => `${el.getAttribute('aria-label')} ${Math.round(r.width)}x${Math.round(r.height)}`)
    );
    const total = await page.locator('.btn-icon').count();
    expect(small.length === 0, small.length + ' pequeños: ' + small.slice(0, 5).join(' ; '));
    expect(total >= 10, 'solo se midieron ' + total + ' botones');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    return total + ' botones medidos';
  });

  await check('[B3] Escritorio: todos los controles (botones, campos, selectores, menú) miden ≥44 px', async () => {
    await page.getByRole('button', { name: 'Datos', exact: true }).click(); // deja visibles los ítems del menú
    await page.waitForTimeout(300);
    const small = await page.evaluate(() => {
      const out = [];
      const els = document.querySelectorAll(
        'button, select, input:not([type=file]):not([type=checkbox]), summary, [role=menuitem]'
      );
      els.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || el.closest('.sr-only') || el.classList.contains('skip-link')) return;
        const extra = el.classList.contains('paid-toggle') ? 20 : 0; // zona ampliada con ::after
        if (r.width + extra < 43.5 || r.height + extra < 43.5) {
          out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      });
      return out;
    });
    await page.keyboard.press('Escape');
    expect(small.length === 0, small.length + ' pequeños: ' + small.slice(0, 6).join(' ; '));
    return (await page.locator('button, select, input, summary').count()) + ' controles revisados';
  });

  await page.screenshot({ path: path.join(shots, 'desktop-dark.png'), fullPage: true });
  await check('[B3/B4] axe (WCAG 2.2 AA) en tema OSCURO', async () => {
    const v = await runAxe(page);
    expect(v.length === 0, JSON.stringify(v).slice(0, 1500));
  });

  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await page.screenshot({ path: path.join(shots, 'desktop-light.png'), fullPage: true });
  await check('[B3/B4] axe (WCAG 2.2 AA) en tema CLARO', async () => {
    const v = await runAxe(page);
    expect(v.length === 0, JSON.stringify(v).slice(0, 1500));
  });

  await check('Sin errores de consola durante todo el recorrido', async () => {
    expect(page.errors.length === 0, page.errors.slice(0, 3).join(' || '));
  });
  await ctx.close();
});

// ───────────────────────── Foco al dejar una lista vacía (app limpia)
await scenario('Foco al vaciar listas', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');

  await check('[Foco] Vaciar los gastos con Enter: avanza por la lista y termina en «Agregar gasto»', async () => {
    await page.getByRole('button', { name: 'Eliminar Luz' }).focus();
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('Enter');
      const f = await focused(page);
      if (i < 4) expect(f.startsWith('Eliminar '), `paso ${i + 1}: el foco fue a ${f}`);
    }
    const last = await focused(page);
    expect(last === 'add-expense-btn', 'con la lista vacía el foco fue a: ' + last);
    expect((await page.locator('.expense-item').count()) === 0, 'quedaron gastos');
  });

  await check('[Foco] Eliminar a la única persona: el foco va al campo «Nombre de la nueva persona»', async () => {
    await page.getByLabel('Nombre de la nueva persona').fill('Solo');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByRole('button', { name: 'Eliminar Solo' }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    const f = await focused(page);
    expect(f === 'Nombre de la nueva persona', 'foco tras eliminar a la única persona: ' + f);
  });

  await ctx.close();
});

// ───────────────────────── Búsqueda y orden de gastos
await scenario('Búsqueda y orden de gastos', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  const names = () => page.locator('.expense-item .expense-name > span:first-child').allTextContents();
  const total = (await names()).length;

  await check('[Búsqueda] Filtra por nombre sin distinguir tildes ni mayúsculas', async () => {
    await page.getByLabel('Buscar gastos por nombre, categoría o monto').fill('LUZ');
    const n = await names();
    expect(n.length >= 1 && n.every((x) => /luz/i.test(x)), 'resultado: ' + n.join(', '));
    expect((await page.locator('.filter-chip').first().textContent()).includes(`(${n.length})`), 'contador de «Todos»');
  });

  await check('[Búsqueda] Escape borra el texto y devuelve todos los gastos', async () => {
    await page.keyboard.press('Escape');
    expect((await page.locator('#expense-search').inputValue()) === '', 'el campo no se vació');
    expect((await names()).length === total, 'no volvieron todos los gastos');
  });

  await check('[Búsqueda] Sin coincidencias: mensaje y «Limpiar búsqueda y filtros» restablece', async () => {
    await page.locator('#expense-search').fill('zzzxx');
    expect(await page.getByText('Ningún gasto coincide').isVisible(), 'sin mensaje');
    await page.getByRole('button', { name: 'Limpiar búsqueda y filtros' }).click();
    expect((await names()).length === total, 'no se restablecieron');
  });

  await check('[Búsqueda] El botón «Borrar búsqueda» limpia y devuelve el foco al campo', async () => {
    await page.locator('#expense-search').fill('agua');
    await page.getByRole('button', { name: 'Borrar búsqueda' }).click();
    expect((await focused(page)) === 'expense-search', 'foco: ' + (await focused(page)));
  });

  await check('[Orden] Por nombre A–Z y por monto de mayor a menor', async () => {
    await page.locator('#expense-sort').selectOption('name');
    const n = await names();
    const sortedN = [...n].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true }));
    expect(JSON.stringify(n) === JSON.stringify(sortedN), 'no está en orden alfabético: ' + n.join(', '));
    await page.locator('#expense-sort').selectOption('amount-desc');
    const amounts = await page
      .locator('.expense-item .inline-amount-input')
      .evaluateAll((els) => els.map((el) => Number(el.value.replace(/\D/g, '')) || 0));
    expect(amounts.every((v, i) => i === 0 || amounts[i - 1] >= v), 'montos: ' + amounts.join(', '));
  });

  await check('[Orden] Editar un monto no mueve la fila ni quita el foco hasta salir del campo', async () => {
    const first = page.locator('.expense-item').last().locator('.inline-amount-input');
    const label = await first.getAttribute('aria-label');
    await first.click();
    await first.fill('99999999');
    expect((await focused(page)) === label, 'se perdió el foco al escribir');
    expect(((await page.locator('.expense-item').last().locator('.inline-amount-input').getAttribute('aria-label')) === label), 'la fila se movió mientras se editaba');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);
    const top = await page.locator('.expense-item').first().locator('.inline-amount-input').getAttribute('aria-label');
    expect(top === label, 'al salir no se reordenó; primera fila: ' + top);
  });

  await check('[Búsqueda] Eliminar con búsqueda activa lleva el foco al siguiente gasto visible', async () => {
    await page.locator('#expense-sort').selectOption('default');
    await page.locator('#expense-search').fill('a');
    const del = page.locator('.expense-item [id^="del-exp-"]');
    const count = await del.count();
    if (count >= 2) {
      const secondLabel = await del.nth(1).getAttribute('aria-label');
      await del.nth(0).click();
      const f = await focused(page);
      expect(f === secondLabel, `foco: ${f}, esperado: ${secondLabel}`);
    }
  });

  await page.waitForTimeout(600); // que termine la animación del aviso antes de medir contraste
  const axeIssues = await runAxe(page);
  await check('[A11y] axe sin violaciones con búsqueda y orden', async () => {
    expect(axeIssues.length === 0, JSON.stringify(axeIssues));
  });

  await ctx.close();
});

// Los gastos fijos traen montos predeterminados; las pruebas que calculan sobre montos exactos
// parten de $0 para no depender de ellos.
async function zeroDefaultAmounts(page) {
  for (const name of ['Luz', 'Agua', 'Gas', 'Internet', 'Arriendo/Dividendo']) {
    await page.getByLabel(`Monto de ${name} en pesos`).fill('0');
  }
}

// ───────────────────────── Foto de las personas
await scenario('Foto de las personas', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  await page.getByRole('button', { name: 'Agregar', exact: true }).waitFor();
  await page.getByPlaceholder('Nombre de la persona...').fill('Ana');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();

  await check('[Foto] Subir una imagen la guarda como JPEG pequeño y la muestra', async () => {
    await page.locator('.avatar-button input[type=file]').first().setInputFiles({
      name: 'ana.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await page.locator('.avatar-circle img').first().waitFor();
    const s = await storage(page);
    const av = s.people[0].avatar;
    expect(typeof av === 'string' && av.startsWith('data:image/jpeg;base64,'), 'formato');
    expect(av.length < 60000, 'tamaño ' + av.length);
  });

  await check('[Foto] La foto sobrevive al recargar y se puede quitar', async () => {
    await page.reload();
    await page.waitForSelector('h1');
    expect((await page.locator('.avatar-circle img').count()) === 1, 'no persistió');
    await page.getByRole('button', { name: 'Quitar foto de Ana' }).click();
    expect((await page.locator('.avatar-circle img').count()) === 0, 'no se quitó');
    expect(!('avatar' in (await storage(page)).people[0]), 'sigue guardada');
  });

  await check('[Foto] Un archivo que no es imagen muestra un error', async () => {
    await page.locator('.avatar-button input[type=file]').first().setInputFiles({
      name: 'nota.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hola'),
    });
    await page.getByRole('alert').filter({ hasText: 'Elige una foto' }).waitFor({ timeout: 3000 });
  });

  await ctx.close();
});

// ───────────────────────── Gastos fijos que se repiten y vencimientos
await scenario('Gastos fijos y vencimientos', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  const today = await page.evaluate(() => new Date().getDate());

  await check('[Fijos] Un gasto fijo con vencimiento hoy muestra la alerta', async () => {
    await page.locator('#add-expense-btn').click();
    await page.getByLabel('Nombre del gasto').fill('Colegio');
    await page.getByLabel('Monto (CLP)').fill('30000');
    await page.getByLabel('Día de vencimiento (opcional)').selectOption(String(today));
    await page.getByLabel(/Gasto fijo mensual/).check();
    await page.locator('.modal-actions').getByRole('button', { name: 'Agregar gasto' }).click();
    const t = await page.locator('section[aria-label="Vencimientos"]').innerText();
    expect(t.includes('Colegio vence hoy: $30.000'), t);
    expect(await page.getByText(`Vence el ${today}`).first().isVisible(), 'sin «Vence el N» en la fila');
  });

  await check('[Fijos] Pagarlo quita la alerta', async () => {
    await page.getByRole('checkbox', { name: 'Pagado: Colegio' }).click();
    expect((await page.locator('section[aria-label="Vencimientos"]').count()) === 0, 'sigue la alerta');
    await page.getByRole('checkbox', { name: 'Pagado: Colegio' }).click();
  });

  await check('[Fijos] El mes siguiente carga solo los fijos, con monto y sin pagar', async () => {
    await page.getByRole('checkbox', { name: 'Pagado: Colegio' }).click();
    await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
    const monto = page.getByLabel('Monto de Colegio en pesos');
    expect((await monto.inputValue()) === '30.000', 'monto ' + (await monto.inputValue()));
    expect((await page.getByRole('checkbox', { name: 'Pagado: Colegio' }).getAttribute('aria-checked')) === 'false', 'pagado');
    expect((await page.locator('section[aria-label="Vencimientos"]').count()) === 0, 'alerta en otro mes');
    expect((await page.getByLabel('Monto de Luz en pesos').inputValue()) === '45.000', 'Luz');
  });

  await check('[Fijos] El gasto variable no se arrastra y sin errores de consola', async () => {
    await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
    await page.locator('#add-expense-btn').click();
    await page.getByLabel('Nombre del gasto').fill('Farmacia');
    await page.locator('.modal-actions').getByRole('button', { name: 'Agregar gasto' }).click();
    await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
    expect((await page.getByLabel('Monto de Farmacia en pesos').count()) === 0, 'se arrastró');
    expect(page.errors.length === 0, page.errors.join('|'));
  });

  await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
  await page.waitForTimeout(500);
  await check('[Fijos] axe sin violaciones con alertas de vencimiento', async () => {
    await page.getByRole('checkbox', { name: 'Pagado: Colegio' }).click();
    await page.waitForTimeout(500);
    const issues = await runAxe(page);
    expect(issues.length === 0, JSON.stringify(issues).slice(0, 400));
  });

  await ctx.close();
});

// ───────────────────────── Cuentas por pagar y calendario
await scenario('Cuentas por pagar y calendario', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  const today = await page.evaluate(() => new Date().getDate());
  const debts = page.locator('section[aria-label="Cuentas por pagar"]');

  await check('[Deudas] Sin cuentas: estado vacío', async () => {
    expect((await debts.innerText()).includes('Aún no hay cuentas por pagar'), 'sin vacío');
  });

  await check('[Deudas] Agregar una tarjeta con saldo, cuota y vencimiento', async () => {
    await page.locator('#add-debt-btn').click();
    await page.getByLabel('Nombre', { exact: true }).fill('Visa');
    await page.getByLabel('Saldo que debes (CLP)').fill('300000');
    await page.getByLabel('Cuota mensual (CLP)').fill('100000');
    await page.getByLabel('Día de vencimiento', { exact: true }).selectOption(String(today));
    await page.locator('.modal-actions').getByRole('button', { name: 'Agregar cuenta' }).click();
    const t = await debts.innerText();
    expect(t.includes('Deuda total: $300.000') && t.includes('Cuotas por pagar este mes: $100.000'), t);
    expect(t.includes('3 cuotas por pagar'), t);
  });

  await check('[Deudas] La cuota que vence hoy aparece en alertas y calendario', async () => {
    const a = await page.locator('section[aria-label="Vencimientos"]').innerText();
    expect(a.includes('Cuota Visa vence hoy: $100.000'), a);
    const c = await page.locator('section[aria-label="Calendario de vencimientos"] .cal-list').innerText();
    expect(c.includes('Cuota Visa') && c.includes('Pendiente'), c);
  });

  await check('[Deudas] Registrar el pago descuenta el saldo y quita la alerta; se puede deshacer', async () => {
    await page.getByRole('button', { name: /Registrar pago de la cuota/ }).click();
    let t = await debts.innerText();
    expect(t.includes('Saldo: $200.000') && t.includes('Cuota de este mes pagada'), t);
    expect((await page.locator('section[aria-label="Vencimientos"]').count()) === 0, 'alerta sigue');
    await page.getByRole('button', { name: /Deshacer/ }).click();
    t = await debts.innerText();
    expect(t.includes('Saldo: $300.000'), t);
    await page.getByRole('button', { name: /Registrar pago de la cuota/ }).click();
  });

  await check('[Deudas] Persisten al recargar y el mes siguiente pide la nueva cuota', async () => {
    await page.reload();
    await page.waitForSelector('h1');
    expect((await debts.innerText()).includes('Saldo: $200.000'), 'no persistió');
    await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
    const t = await debts.innerText();
    expect(t.includes('Registrar pago de la cuota') || (await debts.getByRole('button', { name: /Registrar pago/ }).count()) === 1, t);
    await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
  });

  await check('[Deudas] Eliminar ofrece deshacer', async () => {
    await page.getByRole('button', { name: 'Eliminar Visa' }).click();
    expect((await debts.innerText()).includes('Aún no hay cuentas'), 'no se eliminó');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    expect((await debts.innerText()).includes('Visa'), 'no se restauró');
  });

  await check('[Deudas] Sin errores de consola y axe sin violaciones', async () => {
    await page.waitForTimeout(600);
    const issues = await runAxe(page);
    expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
    expect(page.errors.length === 0, page.errors.join('|'));
  });

  await ctx.close();
});

// ───────────────────────── Hogar compartido: quién pagó y balance
await scenario('Hogar compartido', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  const balance = () => page.locator('[aria-label="Balance entre personas"]').innerText();
  const addExpense = async (fn) => {
    await page.locator('#add-expense-btn').click();
    await fn();
  };

  for (const [name, sal] of [['Ana', '1000000'], ['Beto', '500000']]) {
    await page.getByLabel('Nombre de la nueva persona').fill(name);
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.getByLabel('Sueldo (CLP)').last().fill(sal);
  }

  await check('[Hogar] Sin «quién pagó» el balance invita a indicarlo', async () => {
    expect((await balance()).includes('Indica quién pagó'), await balance());
  });

  await check('[Hogar] Gasto pagado por Ana y repartido a medias: Beto le debe la mitad', async () => {
    await addExpense(async () => {
      await page.getByLabel('Nombre del gasto').fill('Cena');
      await page.getByLabel('Monto (CLP)').fill('120000');
      await page.getByLabel('¿Quién pagó? (opcional)').selectOption({ label: 'Ana' });
      await page.getByLabel('Cómo se reparte').selectOption('equal');
      await page.locator('.modal-actions').getByRole('button', { name: 'Agregar gasto' }).click();
    });
    const t = await balance();
    expect(t.includes('Beto le debe $60.000 a Ana'), t);
    expect(await page.getByText('Pagó Ana').isVisible(), 'sin «Pagó Ana» en la fila');
  });

  await check('[Hogar] Porcentajes personalizados 60/40 cambian el balance', async () => {
    await page.getByRole('button', { name: 'Editar Cena' }).click();
    await page.getByLabel('Cómo se reparte').selectOption('custom');
    await page.getByLabel('Ana', { exact: true }).fill('60');
    await page.getByLabel('Beto', { exact: true }).fill('40');
    await page.locator('.modal-actions').getByRole('button', { name: 'Guardar cambios' }).click();
    const t = await balance();
    expect(t.includes('Beto le debe $48.000 a Ana'), t);
  });

  await check('[Hogar] Porcentajes que no suman 100 muestran error y no guardan', async () => {
    await page.getByRole('button', { name: 'Editar Cena' }).click();
    await page.getByLabel('Ana', { exact: true }).fill('70');
    await page.locator('.modal-actions').getByRole('button', { name: 'Guardar cambios' }).click();
    expect(await page.getByRole('alert').filter({ hasText: 'deben sumar 100' }).isVisible(), 'sin error');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    expect((await balance()).includes('$48.000'), 'cambió sin guardar');
  });

  await check('[Hogar] La parte de cada persona respeta el reparto (60/40 de $120.000)', async () => {
    const parts = await page.locator('.person-split dd').allInnerTexts();
    expect(parts[0] === '$408.667' && parts[3] === '$216.333', parts.join(',')); // $505.000 de fijos por sueldo + $120.000 en 60/40
  });

  await check('[Hogar] Persiste, sin errores de consola y axe sin violaciones', async () => {
    await page.reload();
    await page.waitForSelector('h1');
    expect((await balance()).includes('Beto le debe $48.000 a Ana'), 'no persistió');
    await page.waitForTimeout(600);
    const issues = await runAxe(page);
    expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
    expect(page.errors.length === 0, page.errors.join('|'));
  });

  await ctx.close();
});

// ───────────────────────── Compartir resumen
await scenario('Compartir resumen', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  await check('[Compartir] El enlace de WhatsApp lleva el resumen del mes', async () => {
    const link = page.getByRole('link', { name: /Compartir resumen por WhatsApp/ });
    const href = await link.getAttribute('href');
    expect(href.startsWith('https://wa.me/?text='), href);
    const text = decodeURIComponent(href.split('text=')[1]);
    expect(text.includes('Gastos del Hogar') && text.includes('Gastos: $505.000'), text);
    expect((await link.getAttribute('rel')).includes('noopener'), 'sin noopener');
  });
  await check('[Compartir] axe sin violaciones', async () => {
    await page.waitForTimeout(700); // que termine la animación de entrada
    const issues = await runAxe(page);
    expect(issues.length === 0, JSON.stringify(issues).slice(0, 400));
  });
  await ctx.close();
});

// ───────────────────────── Pantalla de acceso
await scenario('Pantalla de acceso', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light', fresh: true, welcome: true });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');

  await check('[Acceso] Una visita nueva ve Google, correo y «Probar sin cuenta»', async () => {
    expect(await page.getByRole('button', { name: /Continuar con Google/ }).isVisible(), 'sin Google');
    expect(await page.getByLabel('Correo').isVisible() && (await page.getByLabel('Contraseña').isVisible()), 'sin correo');
    expect(await page.getByRole('button', { name: /Probar sin cuenta/ }).isVisible(), 'sin invitado');
  });

  await check('[Acceso] Alterna entre entrar y crear cuenta', async () => {
    await page.getByRole('button', { name: /Primera vez/ }).click();
    expect(await page.getByRole('button', { name: 'Crear cuenta' }).isVisible(), 'sin crear cuenta');
    await page.getByRole('button', { name: /Ya tengo cuenta/ }).click();
    expect(await page.getByRole('button', { name: 'Entrar' }).isVisible(), 'sin entrar');
  });

  await check('[Acceso] Axe sin violaciones en la pantalla de acceso', async () => {
    const issues = await runAxe(page);
    expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
  });

  await check('[Acceso] «Probar sin cuenta» abre la app local y recuerda la elección', async () => {
    await page.getByRole('button', { name: /Probar sin cuenta/ }).click();
    await page.getByRole('heading', { name: /Bienvenido/ }).waitFor();
    expect(await page.getByRole('button', { name: /Iniciar sesión/ }).isVisible(), 'sin «Iniciar sesión»');
    await page.reload();
    await page.waitForSelector('h1');
    expect(await page.getByRole('button', { name: /Iniciar sesión/ }).isVisible(), 'no recordó el modo');
  });

  await check('[Acceso] «Iniciar sesión» abre el acceso y se puede volver', async () => {
    await page.getByRole('button', { name: /Iniciar sesión/ }).click();
    expect(await page.getByRole('button', { name: /Continuar con Google/ }).isVisible(), 'sin acceso');
    expect((await page.getByRole('button', { name: /Probar sin cuenta/ }).count()) === 0, 'invitado repetido');
    await page.getByRole('button', { name: /Volver a mis datos locales/ }).click();
    expect(await page.getByRole('button', { name: /Iniciar sesión/ }).isVisible(), 'no volvió');
  });

  await check('[Acceso] Un link de invitación pide entrar primero', async () => {
    await page.goto(baseUrl + '?invite=abc123');
    await page.waitForSelector('h1');
    expect((await page.locator('body').innerText()).includes('Te invitaron a un hogar'), 'sin aviso');
    expect(!page.url().includes('invite='), 'el token sigue en la dirección: ' + page.url());
  });

  await ctx.close();
});

// ───────────────────────── Recuperar contraseña (Supabase simulado con page.route)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const mockAuthApi = async (ctx, seen) => {
  const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'ana@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  await ctx.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const json = (body) => route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (url.pathname.endsWith('/auth/v1/recover')) {
      seen.recover = { body: req.postData(), redirect: url.searchParams.get('redirect_to') };
      return json({});
    }
    if (url.pathname.endsWith('/auth/v1/token')) {
      return json({ access_token: 'e2e.access.token', refresh_token: 'e2e-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user });
    }
    if (url.pathname.endsWith('/auth/v1/user')) {
      if (req.method() === 'PUT') seen.update = req.postData();
      return json(user);
    }
    return json([]);
  });
};

for (const scheme of ['light', 'dark']) {
  await scenario(`Recuperar contraseña (${scheme})`, async () => {
    const seen = {};
    const { ctx, page } = await newPage({ colorScheme: scheme, fresh: true, welcome: true });
    await mockAuthApi(ctx, seen);
    await page.goto(baseUrl);
    await page.waitForSelector('h1');

    await check('[Recuperar] El acceso ofrece «¿Olvidaste tu contraseña?» solo al entrar', async () => {
      expect(await page.getByRole('button', { name: /Olvidaste tu contraseña/ }).isVisible(), 'sin enlace');
      await page.getByRole('button', { name: /Primera vez/ }).click();
      expect((await page.getByRole('button', { name: /Olvidaste tu contraseña/ }).count()) === 0, 'visible al crear cuenta');
      await page.getByRole('button', { name: /Ya tengo cuenta/ }).click();
    });

    await check('[Recuperar] Abre el formulario con el correo ya escrito y pasa axe', async () => {
      await page.getByLabel('Correo').fill('ana@example.com');
      await page.getByRole('button', { name: /Olvidaste tu contraseña/ }).click();
      await page.getByRole('heading', { name: 'Recupera tu contraseña' }).waitFor();
      expect((await page.getByLabel('Correo').inputValue()) === 'ana@example.com', 'no conservó el correo');
      const issues = await runAxe(page);
      expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
    });

    await check('[Recuperar] Envía el enlace y avisa sin revelar si el correo existe', async () => {
      await page.getByRole('button', { name: 'Enviar enlace' }).click();
      await page.getByRole('status').filter({ hasText: 'Si ese correo tiene una cuenta' }).waitFor();
      expect(seen.recover?.body?.includes('ana@example.com'), JSON.stringify(seen.recover));
      expect(seen.recover?.redirect === baseUrl.replace(/\/?$/, '/'), 'redirect_to: ' + seen.recover?.redirect);
      const issues = await runAxe(page);
      expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
    });

    await check('[Recuperar] «Volver a entrar» regresa al acceso', async () => {
      await page.getByRole('button', { name: 'Volver a entrar' }).click();
      expect(await page.getByRole('button', { name: 'Entrar' }).isVisible(), 'sin acceso');
    });
    await ctx.close();

    // Llegada desde el enlace del correo: código PKCE guardado con la marca «recovery» (como lo hace supabase-js, en JSON).
    const rec = await newPage({ colorScheme: scheme, fresh: true, welcome: true });
    await mockAuthApi(rec.ctx, seen);
    await rec.ctx.addInitScript(() => {
      localStorage.setItem('sb-swsxzunqpxoplkvgmfye-auth-token-code-verifier', JSON.stringify('e2e-verifier/recovery'));
    });
    await rec.page.goto(baseUrl + '?code=e2e-code');
    await rec.page.getByRole('heading', { name: 'Elige una contraseña nueva' }).waitFor();

    await check('[Recuperar] El enlace del correo pide la contraseña nueva (y pasa axe)', async () => {
      expect(!rec.page.url().includes('code='), 'el código sigue en la dirección: ' + rec.page.url());
      const issues = await runAxe(rec.page);
      expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
    });

    await check('[Recuperar] Exige 8 caracteres y que ambas coincidan', async () => {
      const save = rec.page.getByRole('button', { name: 'Guardar contraseña' });
      await rec.page.getByLabel('Contraseña nueva').fill('corta');
      await rec.page.getByLabel('Repite la contraseña').fill('corta');
      expect(await save.isDisabled(), 'permite menos de 8');
      await rec.page.getByLabel('Contraseña nueva').fill('clave-larga-1');
      await rec.page.getByLabel('Repite la contraseña').fill('clave-larga-2');
      expect(await rec.page.getByText('Las contraseñas no coinciden.').isVisible(), 'sin aviso de no coincidencia');
      expect(await save.isDisabled(), 'permite distintas');
    });

    await check('[Recuperar] Guarda la contraseña nueva y continúa a la app', async () => {
      await rec.page.getByLabel('Repite la contraseña').fill('clave-larga-1');
      await rec.page.getByRole('button', { name: 'Guardar contraseña' }).click();
      await rec.page.getByRole('heading', { name: 'Crea tu hogar' }).waitFor();
      expect(seen.update?.includes('clave-larga-1'), 'no envió la contraseña nueva: ' + seen.update);
    });
    await rec.ctx.close();
  });
}

// ───────────────────────── Foto de boleta (en modo local)
await scenario('Foto de boleta', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  await check('[Boleta] Sin cuenta se explica que hay que iniciar sesión (no hay selector de foto)', async () => {
    await page.locator('#add-expense-btn').click();
    expect(await page.getByText('Inicia sesión para adjuntar la foto de la boleta.').isVisible(), 'sin aviso');
    expect((await page.getByLabel('Foto de la boleta (opcional)').count()) === 0, 'selector visible sin cuenta');
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });
  await check('[Boleta] Sin cuenta no hay botón de ver boleta y axe pasa con el modal', async () => {
    expect((await page.getByRole('button', { name: /Ver boleta/ }).count()) === 0, 'botón visible');
    await page.locator('#add-expense-btn').click();
    await page.waitForTimeout(400);
    const issues = await runAxe(page);
    expect(issues.length === 0, JSON.stringify(issues).slice(0, 400));
  });
  await ctx.close();
});

// ───────────────────────── Vista simple (una sola persona)
for (const scheme of ['light', 'dark']) {
  await scenario(`Vista simple (${scheme})`, async () => {
    const { ctx, page } = await newPage({ colorScheme: scheme });
    await page.goto(baseUrl);
    await page.waitForSelector('h1');
    const simpleBtn = page.getByRole('button', { name: 'Vista simple', exact: true });
    const msgs = () => page.locator('.progress-messages').innerText().catch(() => '');

    await check(`[Simple] La vista simple oculta personas, deudas y calendario (${scheme})`, async () => {
      expect((await page.getByRole('region', { name: 'Personas que aportan' }).count()) === 1, 'personas en vista completa');
      await simpleBtn.click();
      expect((await simpleBtn.getAttribute('aria-pressed')) === 'true', 'aria-pressed');
      expect((await page.locator('section[aria-label="Personas que aportan"]').count()) === 0, 'personas visibles');
      expect((await page.locator('section[aria-label="Cuentas por pagar"]').count()) === 0, 'deudas visibles');
      expect((await page.locator('section[aria-label="Calendario de vencimientos"]').count()) === 0, 'calendario visible');
      expect(await page.locator('section[aria-label="Mis ingresos y mi meta"]').isVisible(), 'sin tarjeta de ingresos');
    });

    await check('[Simple] Mis ingresos y mi meta: calcula el saldo y avisa lo que falta', async () => {
      await page.getByLabel('Mi sueldo (CLP)').fill('1000000');
      await page.getByLabel('Meta de ahorro mensual (CLP)').fill('600000');
      const t = await msgs();
      expect(t.includes('te faltan $105.000'), t); // 1.000.000 − 505.000 = 495.000
      const card = await page.locator('section[aria-label="Mis ingresos y mi meta"]').innerText();
      expect(card.includes('Ahorro de este mes: $495.000 de $600.000'), card);
    });

    await check('[Simple] Meta cumplida', async () => {
      await page.getByLabel('Meta de ahorro mensual (CLP)').fill('300000');
      expect((await msgs()).includes('Meta de ahorro cumplida'), await msgs());
      expect((await page.locator('section[aria-label="Mis ingresos y mi meta"]').innerText()).includes('¡Meta cumplida!'), 'sin ¡Meta cumplida!');
    });

    await check('[Simple] El formulario de gasto no pide «quién pagó» ni reparto', async () => {
      await page.locator('#add-expense-btn').click();
      expect((await page.getByLabel('¿Quién pagó? (opcional)').count()) === 0, 'quién pagó visible');
      expect((await page.getByLabel('Cómo se reparte').count()) === 0, 'reparto visible');
      await page.getByRole('button', { name: 'Cancelar' }).click();
    });

    await check(`[Simple] Axe sin violaciones (${scheme})`, async () => {
      await page.waitForTimeout(700);
      const issues = await runAxe(page);
      expect(issues.length === 0, JSON.stringify(issues).slice(0, 500));
    });

    await check('[Simple] Recuerda la elección al recargar y se puede volver a la vista completa', async () => {
      await page.reload();
      await page.waitForSelector('h1');
      expect((await page.getByRole('button', { name: 'Vista simple', exact: true }).getAttribute('aria-pressed')) === 'true', 'no recordó');
      await page.getByRole('button', { name: 'Vista simple', exact: true }).click();
      expect(await page.locator('section[aria-label="Personas que aportan"]').isVisible(), 'sin personas');
      expect(await page.locator('section[aria-label="Cuentas por pagar"]').isVisible(), 'sin deudas');
      // el ingreso cargado queda como la persona «Yo»
      expect((await page.getByLabel('Sueldo (CLP)').first().inputValue()) === '1.000.000', 'ingreso perdido');
    });

    await check('[Simple] Sin errores de consola', async () => {
      expect(page.errors.length === 0, page.errors.join('|'));
    });
    await ctx.close();
  });
}

await scenario('Vista simple desde la bienvenida', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light', welcome: true });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  await check('[Simple] «La usaré yo solo/a» deja la vista simple con el foco en el sueldo', async () => {
    await page.getByLabel(/La usaré yo solo/).check();
    await page.getByRole('button', { name: /^Empezar/ }).click();
    expect((await page.locator('section[aria-label="Personas que aportan"]').count()) === 0, 'personas visibles');
    await page.waitForSelector('#simple-salary');
    expect((await page.evaluate(() => document.activeElement?.id)) === 'simple-salary', 'foco');
  });
  await ctx.close();
});

// ───────────────────────── Bienvenida
for (const scheme of ['light', 'dark']) {
  await scenario(`Bienvenida (${scheme})`, async () => {
    const { ctx, page } = await newPage({ colorScheme: scheme, welcome: true });
    await page.goto(baseUrl);
    await page.waitForSelector('h1');

    await check(`[Bienvenida] Primera visita: se muestra con 3 pasos (${scheme})`, async () => {
      expect(await page.getByRole('heading', { name: /Bienvenido/ }).isVisible(), 'no visible');
      expect((await page.locator('.welcome-steps li').count()) === 3, 'pasos');
    });

    await check(`[Bienvenida] Sin violaciones axe (${scheme})`, async () => {
      await page.waitForTimeout(700);
      const issues = await runAxe(page);
      expect(issues.length === 0, JSON.stringify(issues).slice(0, 400));
    });

    await check('[Bienvenida] Empezar la oculta, enfoca «nueva persona» y no vuelve', async () => {
      await page.getByRole('button', { name: /^Empezar/ }).click();
      expect((await page.locator('.welcome').count()) === 0, 'sigue visible');
      expect(await page.evaluate(() => document.activeElement?.id) === 'new-person-input', 'foco');
      await page.reload();
      await page.waitForSelector('h1');
      expect((await page.locator('.welcome').count()) === 0, 'volvió a salir');
    });

    await check('[Bienvenida] «?bienvenida» la fuerza de nuevo', async () => {
      await page.goto(baseUrl + '?bienvenida');
      await page.waitForSelector('h1');
      expect((await page.locator('.welcome').count()) === 1, 'no apareció');
    });

    await check('[Orden] Gastos y personas van antes que los gráficos', async () => {
      const y = async (sel) => (await page.locator(sel).first().boundingBox()).y;
      const gastos = await y('section[aria-label="Gastos del mes"]');
      const graf = await y('.charts-grid');
      expect(gastos < graf, `gastos ${gastos} vs gráficos ${graf}`);
    });

    await ctx.close();
  });
}

// ───────────────────────── Mensajes de progreso
for (const scheme of ['light', 'dark']) {
  await scenario(`Mensajes de progreso (${scheme})`, async () => {
    const { ctx, page } = await newPage({ colorScheme: scheme });
    await page.goto(baseUrl);
    await page.waitForSelector('h1');
    const msgs = () => page.locator('.progress-messages').innerText().catch(() => '');

    await check('[Progreso] Gastos sin ingresos: no avisa de déficit', async () => {
      expect(!(await msgs()).includes('superan a los ingresos'), await msgs());
    });

    await check('[Progreso] Tarjeta de saldo: neutra y explicativa sin ingresos', async () => {
      const card = page.locator('.kpi-card', { hasText: 'Saldo disponible' });
      const cls = await card.getAttribute('class');
      expect(!cls.includes('negative') && !cls.includes('positive'), cls);
      expect((await card.innerText()).includes('Agrega ingresos para ver tu saldo real'), 'sin texto');
      expect((await card.locator('.text-red').count()) === 0, 'sigue en rojo');
    });

    await check('[Progreso] Con ingresos menores que los gastos: avisa el déficit', async () => {
      await page.getByLabel('Nombre de la nueva persona').fill('Ana');
      await page.getByRole('button', { name: 'Agregar', exact: true }).click();
      await page.getByLabel('Sueldo (CLP)').first().fill('100000');
      expect((await msgs()).includes('superan a los ingresos por $405.000'), await msgs());
      const card = page.locator('.kpi-card', { hasText: 'Saldo disponible' });
      expect((await card.innerText()).includes('Déficit del período'), 'debe volver al déficit real');
      await page.getByLabel('Sueldo (CLP)').first().fill('0');
    });

    await check('[Progreso] Tope excedido: nombra la categoría y cuánto se pasó', async () => {
      await page.getByLabel('Presupuesto mensual de Servicios Básicos en pesos').fill('10000');
      const t = await msgs();
      expect(t.includes('Servicios Básicos se pasó de su tope por $95.000'), t);
    });

    await check('[Progreso] Todo pagado: mensaje de felicitación', async () => {
      for (const b of await page.getByRole('checkbox', { name: /^Pagado:/ }).all()) await b.click();
      expect((await msgs()).includes('Todo pagado'), await msgs());
    });

    await check(`[Progreso] Máximo 3 mensajes y sin violaciones axe (${scheme})`, async () => {
      expect((await page.locator('.progress-msg').count()) <= 3, 'más de 3');
      await page.waitForTimeout(600);
      const issues = await runAxe(page);
      expect(issues.length === 0, JSON.stringify(issues).slice(0, 400));
    });

    await ctx.close();
  });
}

// ───────────────────────── Presupuestos por categoría
await scenario('Presupuestos por categoría', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  const budget = (cat) => page.getByLabel(`Presupuesto mensual de ${cat} en pesos`);
  const summary = () => page.locator('.budget-summary').innerText();

  await check('[Presupuestos] Sin topes definidos: invita a definir uno', async () => {
    expect((await summary()).includes('Define un tope'), await summary());
  });

  await check('[Presupuestos] Gasto bajo el 80 %: «Todo dentro del presupuesto» con barra', async () => {
    await zeroDefaultAmounts(page);
    await page.getByLabel('Monto de Luz en pesos').fill('10000');
    await budget('Servicios Básicos').fill('100000');
    expect((await summary()).includes('Todo dentro del presupuesto'), await summary());
    const bar = page.getByRole('progressbar', { name: /Gasto de Servicios Básicos/ });
    expect((await bar.getAttribute('aria-valuenow')) === '10', 'valuenow ' + (await bar.getAttribute('aria-valuenow')));
    expect(await page.getByText('Te quedan $90.000 de $100.000').isVisible(), 'sin «te quedan … de …»');
  });

  await check('[Presupuestos] Desde el 80 %: aviso «cerca del límite»', async () => {
    await page.getByLabel('Monto de Luz en pesos').fill('85000');
    const s = await summary();
    expect(s.includes('cerca del límite') && s.includes('Servicios Básicos'), s);
    expect(await page.getByText('Cerca del límite: te quedan $15.000 de $100.000').isVisible(), 'sin detalle de lo que queda');
  });

  await check('[Presupuestos] Sobre el tope: «excedida» con el monto excedido', async () => {
    await page.getByLabel('Monto de Luz en pesos').fill('120000');
    const s = await summary();
    expect(s.includes('1 categoría excedida'), s);
    expect(await page.getByText('Excedido por $20.000').isVisible(), 'sin monto excedido');
  });

  await check('[Presupuestos] Los topes persisten al recargar y se aplican a otro mes', async () => {
    await page.reload();
    await page.waitForSelector('h1');
    expect((await budget('Servicios Básicos').inputValue()) === '100.000', 'tope no persistió');
    await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
    expect((await budget('Servicios Básicos').inputValue()) === '100.000', 'tope no aplica a otro mes');
    await page.getByRole('button', { name: 'Mes anterior', exact: true }).click();
  });

  await check('[Presupuestos] Vaciar el tope lo quita y se guarda sin él', async () => {
    await budget('Servicios Básicos').fill('');
    expect((await summary()).includes('Define un tope'), await summary());
    const data = await storage(page);
    expect(!('Servicios Básicos' in (data.budgets || {})), JSON.stringify(data.budgets));
  });

  await page.waitForTimeout(600);
  const issues = await runAxe(page);
  await check('[A11y] axe sin violaciones con presupuestos', async () => {
    expect(issues.length === 0, JSON.stringify(issues));
  });

  await ctx.close();
});

// ───────────────────────── Sin conexión (service worker)
await scenario('Sin conexión', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'light' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');

  await check('[Offline] El service worker se instala, toma el control y guarda la app', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 5000 });
    const cached = await page.evaluate(async () => {
      const keys = (await caches.keys()).filter((k) => k.startsWith('gastos-hogar-'));
      const cache = await caches.open(keys[0]);
      return { caches: keys.length, urls: (await cache.keys()).map((r) => new URL(r.url).pathname) };
    });
    expect(cached.caches === 1, 'cachés: ' + cached.caches);
    expect(cached.urls.some((u) => u.endsWith('.js')) && cached.urls.some((u) => u.endsWith('.css')), 'faltan JS/CSS: ' + cached.urls.join(','));
    expect(cached.urls.some((u) => u.endsWith('.woff2')), 'faltan las fuentes');
    return cached.urls.length + ' archivos en caché';
  });

  await check('[Offline] Sin red: la página recarga, conserva los datos y muestra el aviso', async () => {
    await page.getByLabel('Nombre de la nueva persona').fill('Offline');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('h1');
    expect(await page.getByText('Offline', { exact: true }).first().isVisible(), 'no están los datos guardados');
    expect(await page.getByText(/Sin conexión: todo sigue funcionando/).isVisible(), 'sin aviso de modo sin conexión');
    const styled = await page.evaluate(() => getComputedStyle(document.body).fontFamily.includes('Inter'));
    expect(styled, 'la página volvió sin estilos/fuentes');
  });

  await check('[Offline] Sin red se puede seguir trabajando (agregar gasto) y se guarda', async () => {
    await page.getByRole('button', { name: 'Agregar gasto' }).click();
    await page.getByLabel('Nombre del gasto').fill('Pan sin red');
    await page.getByRole('dialog').getByRole('button', { name: 'Agregar gasto' }).click();
    await page.getByText('Pan sin red').waitFor();
    const data = await storage(page);
    const names = Object.values(data.periods).flatMap((p) => p.expenses.map((e) => e.name));
    expect(names.includes('Pan sin red'), 'no se guardó');
  });

  await check('[A11y] axe sin violaciones con el aviso sin conexión', async () => {
    const v = await runAxe(page);
    expect(v.length === 0, JSON.stringify(v));
  });

  await check('[Offline] Al volver la conexión desaparece el aviso', async () => {
    await ctx.setOffline(false);
    await page.getByText(/Sin conexión: todo sigue funcionando/).waitFor({ state: 'hidden', timeout: 3000 });
  });

  await check('[Offline] Sin errores de consola', async () => {
    expect(page.errors.length === 0, page.errors.join(' | ').slice(0, 300));
  });

  await ctx.close();
});

// ───────────────────────── Sigue al sistema cuando no hay preferencia guardada
await scenario('Tema según el sistema', async () => {
  const { ctx, page } = await newPage({ colorScheme: 'dark' });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  await check('[B4] Sin preferencia guardada sigue al sistema (oscuro)', async () => {
    const t = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(t === 'dark', 'tema=' + t);
  });
  await ctx.close();
});

// ───────────────────────── Móvil (375×812, táctil)
for (const scheme of ['light', 'dark']) {
  await scenario(`Móvil (${scheme})`, async () => {
  const { ctx, page } = await newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    colorScheme: scheme,
  });
  await page.goto(baseUrl);
  await page.waitForSelector('h1');
  // datos de ejemplo para ver la UI completa
  await page.getByLabel('Nombre de la nueva persona').fill('Ana María Fernández');
  await page.getByRole('button', { name: 'Agregar', exact: true }).tap();
  await page.getByLabel('Sueldo (CLP)').first().fill('1250000');
  await page.getByLabel('Monto de Luz en pesos').fill('45000');
  await page.getByLabel('Monto de Arriendo/Dividendo en pesos').fill('480000');

  await check(`[B4] Móvil ${scheme}: sin scroll horizontal`, async () => {
    const o = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(o.sw <= o.cw, `scrollWidth ${o.sw} > clientWidth ${o.cw}`);
  });

  await check(`[B3/B4] Móvil ${scheme}: objetivos táctiles ≥44px (botones y campos)`, async () => {
    const small = await page.evaluate(() => {
      const out = [];
      const els = document.querySelectorAll('button, select, input:not([type=file]):not([type=checkbox]), summary, a[href]');
      els.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || el.closest('.sr-only') || el.classList.contains('skip-link')) return;
        // el check de pagado amplía su zona con ::after (inset -10px)
        const extra = el.classList.contains('paid-toggle') ? 20 : 0;
        if (r.width + extra < 43.5 || r.height + extra < 43.5) {
          out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      });
      return out;
    });
    expect(small.length === 0, small.length + ' pequeños: ' + small.slice(0, 6).join(' ; '));
  });

  await check(`[B4] Móvil ${scheme}: campos ≥16px (sin zoom iOS)`, async () => {
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll('input:not([type=file]):not([type=checkbox]), select')]
        .filter((el) => el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => (el.getAttribute('aria-label') || el.id || el.tagName) + ' ' + getComputedStyle(el).fontSize)
    );
    expect(bad.length === 0, bad.join(' ; '));
  });

  await page.screenshot({ path: path.join(shots, `mobile-${scheme}.png`), fullPage: true });

  if (scheme === 'light') {
    await check('[B4] Móvil: menú Datos cabe en pantalla', async () => {
      await page.getByRole('button', { name: 'Datos', exact: true }).tap();
      const box = await page.locator('#data-menu').boundingBox();
      expect(box.x >= 0 && box.x + box.width <= 375, `menú en x=${Math.round(box.x)} w=${Math.round(box.width)}`);
      await page.waitForTimeout(300); // que termine la animación de entrada del menú
      await page.screenshot({ path: path.join(shots, 'mobile-menu.png') });
      await page.keyboard.press('Escape');
    });
    await check('[B3] Móvil: modal de gasto cabe y se puede usar', async () => {
      await page.getByRole('button', { name: 'Agregar gasto' }).tap();
      const box = await page.getByRole('dialog').boundingBox();
      expect(box.x >= 0 && box.x + box.width <= 375, 'modal desbordado');
      await page.screenshot({ path: path.join(shots, 'mobile-modal.png') });
      await page.keyboard.press('Escape');
    });
  }
  await check(`Móvil ${scheme}: sin errores de consola`, async () => {
    expect(page.errors.length === 0, page.errors.slice(0, 3).join(' || '));
  });
  await ctx.close();
  });
}

await scenario('Pestañas', async () => {
  for (const [label, viewport, hasTouch] of [['escritorio', { width: 1280, height: 900 }, false], ['móvil', { width: 375, height: 700 }, true]]) {
    const { ctx, page } = await newPage({ tabs: true, viewport, hasTouch });
    await page.goto(baseUrl);
    await page.getByRole('navigation', { name: 'Secciones' }).waitFor();
    const tab = (name) => page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name, exact: true });
    await check(`Pestañas ${label}: arranca en Inicio con 5 secciones`, async () => {
      expect((await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button').count()) === 5, 'no son 5 pestañas');
      expect((await tab('Inicio').getAttribute('aria-current')) === 'page', 'Inicio no activa');
      expect(await page.getByRole('region', { name: 'Indicadores del mes' }).isVisible(), 'resumen oculto');
      expect(!(await page.getByRole('button', { name: 'Agregar gasto' }).isVisible()), 'gastos visibles en Inicio');
    });
    await check(`Pestañas ${label}: Inicio muestra por pagar, categorías y últimos gastos`, async () => {
      await page.getByRole('button', { name: 'Registrar gasto' }).first().waitFor();
      for (const h of ['Por pagar', 'En qué se va', 'Últimos gastos']) {
        expect(await page.getByRole('heading', { name: h }).isVisible(), `falta «${h}»`);
      }
    });
    await check(`Pestañas ${label}: cada pestaña muestra lo suyo`, async () => {
      await tab('Gastos').click();
      expect(await page.getByRole('button', { name: 'Agregar gasto' }).isVisible(), 'sin gastos');
      expect(!(await page.getByRole('region', { name: 'Indicadores del mes' }).isVisible()), 'resumen visible en Gastos');
      await tab('Personas').click();
      expect(await page.locator('#new-person-input').isVisible(), 'sin personas');
      await tab('Cuentas').click();
      expect(await page.locator('#add-debt-btn').isVisible(), 'sin deudas');
      await tab('Análisis').click();
      expect(await page.getByText('Presupuestos', { exact: false }).first().isVisible(), 'sin presupuestos');
    });
    if (label === 'móvil') {
      await check('Pestañas móvil: barra fija abajo, sin scroll horizontal y objetivos ≥44px', async () => {
        const box = await page.locator('.tabbar').boundingBox();
        expect(Math.abs(box.y + box.height - 700) <= 1, `barra en y=${Math.round(box.y)}`);
        const btn = await tab('Inicio').boundingBox();
        expect(btn.height >= 44 && btn.width >= 44, 'objetivo táctil pequeño');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'scroll horizontal');
      });
    }
    for (const theme of ['light', 'dark']) {
      await check(`Pestañas ${label} ${theme}: accesibilidad (axe)`, async () => {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await tab('Inicio').click();
        await page.waitForTimeout(700);
        const v = await runAxe(page);
        expect(v.length === 0, JSON.stringify(v).slice(0, 300));
      });
    }
    await check(`Pestañas ${label}: sin errores de consola`, async () => {
      expect(page.errors.length === 0, page.errors.slice(0, 3).join(' || '));
    });
    await ctx.close();
  }
  const { ctx, page } = await newPage({ tabs: true });
  await page.addInitScript(() => localStorage.setItem('gastos_hogar_view', 'simple'));
  await page.goto(baseUrl);
  await check('Pestañas vista simple: 4 secciones (Ingresos en vez de Personas, sin Cuentas)', async () => {
    const nav = page.getByRole('navigation', { name: 'Secciones' });
    const names = await nav.getByRole('button').allInnerTexts();
    expect(names.join(',') === 'Inicio,Gastos,Ingresos,Análisis', names.join(','));
  });
  await ctx.close();
});

await scenario('Plataforma limpia', async () => {
  const { ctx, page } = await newPage({ empty: true });
  await page.goto(baseUrl);
  await page.getByRole('navigation', { name: 'Secciones' }).waitFor();
  await check('Sin datos: no hay gastos predeterminados y se invita a registrar el primero', async () => {
    expect(await page.getByText('Aún no hay gastos este mes').isVisible(), 'sin mensaje de primeros pasos');
    expect((await page.getByText('Arriendo/Dividendo').count()) === 0, 'aparece un gasto de fábrica');
    const s = await page.evaluate(() => localStorage.getItem('gastos_hogar_v1'));
    expect(!s || Object.keys(JSON.parse(s).periods).length === 0, 'se guardó un mes sin tocar nada');
  });
  await ctx.close();
});

await scenario('Empezar de cero', async () => {
  const { ctx, page } = await newPage();
  await page.goto(baseUrl);
  await page.getByRole('button', { name: 'Datos', exact: true }).click();
  await page.getByRole('button', { name: /Empezar de cero/ }).click();
  await check('Empezar de cero: pide confirmación con el resumen y enfoca Cancelar', async () => {
    const dialog = page.getByRole('alertdialog');
    expect(await dialog.getByText(/5 gastos/).isVisible(), 'sin resumen de gastos');
    expect(await page.getByRole('button', { name: 'Cancelar' }).evaluate((el) => el === document.activeElement), 'foco no está en Cancelar');
  });
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await check('Empezar de cero: cancelar no borra nada', async () => {
    expect(await page.getByText('Arriendo/Dividendo').first().isVisible(), 'se borró al cancelar');
  });
  await page.getByRole('button', { name: 'Datos', exact: true }).click();
  await page.getByRole('button', { name: /Empezar de cero/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sí, borrar todo' }).click();
  await check('Empezar de cero: descarga respaldo y deja la plataforma vacía', async () => {
    const d = await download;
    expect(/\.json$/.test(d.suggestedFilename()), 'el respaldo no es JSON');
    expect(await page.getByText('Aún no hay gastos este mes').isVisible(), 'no quedó vacía');
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gastos_hogar_v1') || '{"periods":{}}'));
    const n = Object.values(s.periods).reduce((a, p) => a + p.expenses.length, 0);
    expect(n === 0, 'quedaron gastos guardados: ' + n);
  });
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await check('Empezar de cero: «Deshacer» restaura los datos', async () => {
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Gastos', exact: true }).click();
    expect(await page.getByText('Arriendo/Dividendo').first().isVisible(), 'no se restauró');
  });
  await ctx.close();
});

await browser.close();
await new Promise((resolve) => server.httpServer.close(resolve));
fs.rmSync(tmp, { recursive: true, force: true });

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  → ' + r.detail : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} pasan`);
process.exitCode = failed.length ? 1 : 0;