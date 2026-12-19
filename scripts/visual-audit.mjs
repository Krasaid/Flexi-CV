import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { execSync, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'test-results', 'visual-audit');
const BEFORE = path.join(OUT, 'before');
const AFTER = path.join(OUT, 'after');
const REVIEW = path.join(OUT, 'review');
const REPORTS = path.join(OUT, 'reports');

const PORT = 4331;
const BASE_URL = `http://127.0.0.1:${PORT}`;
let previewProc = null;

const RESOLUTIONS = {
  mobile: [
    { name: 'mobile', width: 320, height: 568, isMobile: true },
    { name: 'mobile', width: 360, height: 800, isMobile: true },
    { name: 'mobile', width: 375, height: 812, isMobile: true },
    { name: 'mobile', width: 390, height: 844, isMobile: true },
    { name: 'mobile', width: 430, height: 932, isMobile: true },
  ],
  tablet: [
    { name: 'tablet', width: 768, height: 1024, isMobile: true },
    { name: 'tablet', width: 1024, height: 768, isMobile: false },
  ],
  desktop: [
    { name: 'desktop', width: 1280, height: 720, isMobile: false },
    { name: 'desktop', width: 1366, height: 768, isMobile: false },
    { name: 'desktop', width: 1440, height: 900, isMobile: false },
    { name: 'desktop', width: 1920, height: 1080, isMobile: false },
  ],
};

const ALL_RESOLUTIONS = [...RESOLUTIONS.mobile, ...RESOLUTIONS.tablet, ...RESOLUTIONS.desktop];

// Variables de módulo compartidas entre main y captureAt
const results = [];
const allIssues = [];

function safeName(name) {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

function escapeHtml(text) {
  return String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

async function waitForServer(url, retries = 30, delay = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* servidor aún no listo */
    }
    await new Promise((r) => setTimeout(r, delay));
  }
  return false;
}

async function startPreviewServer() {
  console.log('🚀 Iniciando servidor preview en', BASE_URL);
  if (await waitForServer(BASE_URL, 1, 0))
    throw new Error('El puerto de auditoría ya está ocupado');
  previewProc = spawn(
    process.execPath,
    ['node_modules/astro/astro.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT)],
    {
      cwd: ROOT,
      stdio: 'pipe',
      detached: false,
    },
  );
  previewProc.stdout?.on('data', (d) => process.stdout.write(`[preview] ${d}`));
  previewProc.stderr?.on('data', (d) => process.stderr.write(`[preview] ${d}`));
  const ready = await waitForServer(BASE_URL);
  if (!ready) throw new Error(`El servidor preview no respondió en ${BASE_URL}`);
  console.log('✅ Servidor preview listo');
}

async function stopPreviewServer() {
  if (previewProc) {
    try {
      previewProc.kill('SIGTERM');
    } catch {
      /* ignore */
    }
    previewProc = null;
  }
}

// Toda la medición se realiza en píxeles CSS de la misma ventana.
function measurePage(isMobile) {
  const issues = [];
  const internalScroll = [];
  const root = document.documentElement;
  const box = (el) => el.getBoundingClientRect().toJSON();
  const selector = (el) => {
    if (el.id) return '#' + CSS.escape(el.id);
    const label = el.getAttribute('aria-label');
    const target = el.localName + (label ? '[aria-label="' + CSS.escape(label) + '"]' : '');
    if (document.querySelectorAll(target).length === 1) return target;
    const index = Array.from(el.parentElement.children).indexOf(el) + 1;
    return selector(el.parentElement) + ' > ' + el.localName + ':nth-child(' + index + ')';
  };
  function report(el, type, severity, description, dimensions) {
    issues.push({
      type,
      severity,
      selector: selector(el),
      description,
      dimensions,
      element: el.getAttribute('aria-label') || el.className || el.localName,
    });
  }
  if (root.scrollWidth > root.clientWidth + 1) {
    report(root, 'horizontal-overflow', 'P1', 'La página supera la ventana', {
      available: root.clientWidth,
      actual: root.scrollWidth,
    });
  }

  const docs = Array.from(document.querySelectorAll('.ed-preview-doc')).filter((el) =>
    el.checkVisibility(),
  );
  const geometry = docs.map((el) => {
    const wrap = el.parentElement;
    const viewer = wrap.parentElement;
    const style = getComputedStyle(viewer);
    const outer = box(viewer);
    const bounds = {
      left: outer.left + parseFloat(style.paddingLeft),
      right: outer.left + viewer.clientWidth - parseFloat(style.paddingRight),
      top: outer.top + parseFloat(style.paddingTop),
      bottom: outer.top + viewer.clientHeight - parseFloat(style.paddingBottom),
    };
    const sheet = box(el);
    const wrapper = box(wrap);
    const inside = (r) =>
      sheet.left >= r.left - 1 &&
      sheet.right <= r.right + 1 &&
      sheet.top >= r.top - 1 &&
      sheet.bottom <= r.bottom + 1;
    const fits =
      inside(bounds) &&
      inside(wrapper) &&
      viewer.scrollWidth <= viewer.clientWidth + 1 &&
      viewer.scrollHeight <= viewer.clientHeight + 1;
    if (!fits)
      report(el, 'sheet-overflow', 'P1', 'Hoja fuera del visor o del envoltorio', {
        available: bounds.right - bounds.left,
        actual: sheet.width,
        bounds,
        sheet,
        wrapper,
      });
    return {
      fits,
      bounds,
      sheet,
      wrapper,
      availableWidth: bounds.right - bounds.left,
      availableHeight: bounds.bottom - bounds.top,
      scrollWidth: viewer.scrollWidth,
      clientWidth: viewer.clientWidth,
      scrollHeight: viewer.scrollHeight,
      clientHeight: viewer.clientHeight,
    };
  });
  let assistantGeometry;
  const modal = document.querySelector('.as-dialog[open]');
  if (modal) {
    const area = box(modal);
    const header = box(modal.querySelector('header'));
    const body = box(modal.querySelector('.as-body'));
    const footer = box(modal.querySelector('footer'));
    assistantGeometry = {
      area,
      header,
      body,
      footer,
      clientWidth: modal.clientWidth,
      scrollWidth: modal.scrollWidth,
    };
    if (
      area.left < -1 ||
      area.right > innerWidth + 1 ||
      modal.scrollWidth > modal.clientWidth + 1 ||
      area.top < -1 ||
      area.bottom > innerHeight + 1 ||
      body.height <= 0 ||
      header.bottom > body.top + 1 ||
      footer.top < body.bottom - 1 ||
      footer.bottom > area.bottom + 1
    )
      report(
        modal,
        'assistant-clipping',
        'P1',
        'El contenido o la navegación quedaron recortados',
        { area, header, body, footer },
      );
  }
  const editing = document.querySelector('.ed-section-card');
  const expected = document.querySelector('.ed-root') && (!editing || innerWidth >= 1280) ? 1 : 0;
  if (docs.length !== expected)
    report(root, 'preview-count', 'P1', 'Cantidad de documentos incorrecta', {
      expected,
      actual: docs.length,
    });

  for (const el of document.querySelectorAll('body *')) {
    if (!(el instanceof HTMLElement) || !el.checkVisibility({ visibilityProperty: true })) continue;
    const r = box(el);
    if (!r.width || !r.height) continue;
    // El enlace de salto se comprueba al recibir foco en las pruebas E2E.
    if (el.matches('.skip-link:not(:focus)') && r.right < 0) continue;
    const scrolls = el.scrollWidth > el.clientWidth + 1;
    // Un texto sr-only mide 1×1 px y se recorta con clip: no es contenido visible recortado.
    const srOnlyHidden = el.matches('.sr-only') && el.clientWidth <= 1 && el.clientHeight <= 1;
    // Las imágenes decorativas aria-hidden (sol y fondo de la demostración) sangran
    // a propósito sobre su tarjeta sin desbordar la página ni ocultar contenido.
    // El desborde horizontal (scrollWidth) lo produce el borde derecho en LTR;
    // la tarjeta desplazada a la izquierda por diseño no contribuye a él.
    const decorativeOnly =
      scrolls &&
      Array.from(el.querySelectorAll('img[aria-hidden="true"][alt=""]')).some((img) => {
        const ir = box(img);
        const er = box(el);
        return ir.width > 0 && ir.right > er.right + 1;
      }) &&
      Array.from(el.querySelectorAll('*')).every((child) => {
        if (child.matches('img[aria-hidden="true"][alt=""]')) return true;
        const cr = box(child);
        const er = box(el);
        return !cr.width || cr.right <= er.right + 1;
      });
    const field = el.matches('input,textarea,select');
    const outside = r.right > root.clientWidth + 1 || r.left < -1;
    const dimensions = { available: el.clientWidth, actual: el.scrollWidth, rect: r };
    // Un input de línea única desplaza su valor. La caja aún debe caber en el formulario.
    const nativeText =
      el instanceof HTMLInputElement && ['text', 'email', 'url', 'tel', 'search'].includes(el.type);
    const parent = box(el.parentElement);
    const contained = r.left >= parent.left - 1 && r.right <= parent.right + 1;
    const textScroll = nativeText && contained && scrolls;
    if (textScroll) internalScroll.push({ selector: selector(el), ...dimensions, parent });
    const sheet = el.closest('.ed-preview-doc');
    const exceedsSheet = sheet && (r.left < box(sheet).left - 1 || r.right > box(sheet).right + 1);
    if (outside || exceedsSheet || (field && !contained) || (scrolls && !textScroll && !srOnlyHidden && !decorativeOnly)) {
      report(el, 'visible-overflow', 'P1', 'Desbordamiento horizontal', dimensions);
    }
    if (
      field &&
      !el.getAttribute('aria-label') &&
      !el.getAttribute('aria-labelledby') &&
      !Array.from(el.labels ?? []).some((l) => l.innerText.trim())
    ) {
      report(el, 'unlabeled-input', 'P2', 'Campo sin etiqueta', dimensions);
    }
    if (isMobile && el.matches('button, a[href], input, select, textarea, [role=button]')) {
      const target = el.matches('input[type=checkbox]') && el.labels?.length ? el.labels[0] : el;
      const rect = box(target);
      if (rect.width < 44 || rect.height < 44) {
        report(target, 'small-touch-target', 'P2', 'Área táctil inferior a 44 px', {
          available: target.parentElement.clientWidth,
          actual: rect.width,
          height: rect.height,
        });
      }
    }
  }
  return {
    issues,
    geometry,
    assistantGeometry,
    internalScroll,
    pageWidth: root.scrollWidth,
    viewportWidth: root.clientWidth,
  };
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true }).last();
async function section(page, label) {
  if (page.viewportSize().width < 980) await button(page, 'Abrir secciones').click();
  await page.locator('.ed-nav:visible').getByText(label, { exact: true }).click();
  await page.getByRole('heading', { name: label, level: 1, exact: true }).waitFor();
}

// Generar el perfil con la interfaz y reutilizar únicamente su estado persistido.
// Las capturas no comparten mutaciones, plantilla ni tamaño de página.
async function prepareProfiles(browser) {
  const context = await browser.newContext();
  const p = await context.newPage();
  p.on('response', async (response) => {
    if (!fontUrl.test(response.url()) || !response.ok()) return;
    const body = await response.body().catch(() => null);
    if (!body) return;
    const headers = response.headers();
    delete headers['content-encoding'];
    delete headers['content-length'];
    fonts.set(response.url(), { body, headers });
  });
  await p.goto(BASE_URL + '/crear');
  await p.getByRole('button', { name: /Ya tengo experiencia/ }).click();
  await button(p, 'Continuar').click();
  const fill = async (values) => {
    for (const [label, value] of Object.entries(values)) await field(p, label).fill(value);
  };
  await fill({
    Nombres: 'Ana Sofía',
    Apellidos: 'Martínez',
    'Título profesional': 'Analista de inventarios',
    'Correo electrónico': 'ana.sofia.martinez@example.com',
    Teléfono: '+503 7000 0000',
    País: 'El Salvador',
    Departamento: 'La Libertad',
    'Ciudad / municipio': 'Santa Tecla',
  });
  const snapshot = async () => {
    await p.locator('.ed-save-text').filter({ hasText: 'Guardado en este dispositivo' }).waitFor();
    return context.storageState({ indexedDB: true });
  };
  await fill({ 'Título profesional': 'Estudiante de Bachillerato Técnico Vocacional' });
  const personal = await snapshot();
  await fill({ 'Título profesional': 'Analista de inventarios' });
  await section(p, 'Perfil profesional');
  await fill({
    'Resumen profesional':
      'Analista con cinco años de experiencia en distribución. Diseño controles de inventario y reportes para coordinar compras, bodega y ventas.',
  });
  await section(p, 'Experiencia laboral');
  await button(p, '+ Agregar experiencia').click();
  await fill({
    'Cargo o rol': 'Analista de inventarios',
    'Empresa o lugar': 'Suministros Ceiba',
    Ubicación: 'Santa Tecla',
    'Tipo de experiencia': 'Tiempo completo',
    'Fecha de inicio año': '2024',
    'Descripción breve':
      'Organicé conteos semanales para tres bodegas y reduje las diferencias de stock en un 18 %.',
  });
  await p.getByLabel('Actualmente aquí').check();
  await button(p, '+ Agregar experiencia').click();
  await fill({
    'Cargo o rol': 'Auxiliar de compras',
    'Empresa o lugar': 'Distribuidora Níspero',
    Ubicación: 'Antiguo Cuscatlán',
    'Tipo de experiencia': 'Tiempo completo',
    'Fecha de inicio año': '2021',
    'Fecha de fin año': '2023',
    'Descripción breve':
      'Verifiqué entregas de 25 proveedores y concilié facturas con las órdenes de compra.',
  });
  await section(p, 'Educación');
  await button(p, '+ Agregar educación').click();
  await fill({
    Institución: 'Instituto del Valle',
    'Título o estudio': 'Técnico',
    'Especialidad / área': 'Logística',
    'Fecha de inicio año': '2019',
    'Fecha de fin año': '2020',
  });
  await section(p, 'Proyectos');
  await button(p, '+ Agregar proyecto').click();
  await fill({
    'Nombre del proyecto': 'Alerta de reposición',
    'Tu participación': 'Coordinadora',
    'Tecnologías o herramientas': 'Excel, Power Query',
    'Fecha de inicio año': '2025',
    'Fecha de fin año': '2025',
    Descripción: 'Automaticé el seguimiento de existencias mínimas de 400 productos.',
  });
  await section(p, 'Habilidades');
  for (const skill of ['Control de inventarios', 'Excel avanzado', 'SQL', 'Análisis de datos']) {
    await p.locator('#skillInput').fill(skill);
    await p.locator('#skillInput').press('Enter');
  }
  await section(p, 'Idiomas');
  for (const [name, level] of [
    ['Español', 'nativo'],
    ['Inglés', 'intermedio'],
  ]) {
    await button(p, '+ Agregar idioma').click();
    await field(p, 'Idioma').fill(name);
    await field(p, 'Nivel').selectOption(level);
  }
  const complete = await snapshot();
  await context.close();
  return { personal, complete };
}

const desktop = RESOLUTIONS.desktop[2];
const mobile = RESOLUTIONS.mobile[2];
const review = {};
const resourceFailures = new Set();

// Compartir los bytes originales de las fuentes de esta corrida sin compartir IndexedDB.
// Cada contexto nuevo volvería a descargar las mismas fuentes externas.
const fonts = new Map();
const fontUrl = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
async function serveFont(route) {
  const original = fonts.get(route.request().url());
  if (original) await route.fulfill(original);
  else await route.continue();
}

async function captureAt(browser, name, route, res, options = {}) {
  const { action, storageState, fullPage = route !== '/editor', reviewName } = options;
  const { width, height, name: category, isMobile } = res;
  const resolution = width + 'x' + height;
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile,
    hasTouch: isMobile,
    storageState,
  });
  try {
    const p = await context.newPage();
    await p.route(fontUrl, serveFont);
    p.setDefaultTimeout(15000);
    p.setDefaultNavigationTimeout(30000);
    const errors = [];
    p.on('pageerror', (e) =>
      errors.push({ type: 'page-error', severity: 'P1', description: e.message }),
    );
    p.on('requestfailed', (req) =>
      resourceFailures.add(req.url() + ' ' + req.failure()?.errorText),
    );
    await p.goto(BASE_URL + route);
    if (route === '/editor' && storageState) await p.locator('.ed-section-card').waitFor();
    if (route === '/crear' || (route === '/editor' && !storageState)) {
      await p
        .getByRole('button', {
          name: storageState ? /Continuar mi currículum/ : /Busco mi primer empleo/,
        })
        .waitFor();
    }
    async function record(name) {
      const part = name.startsWith('assistant-');
      await p.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const dir = path.join(part ? path.join(OUT, 'assistant') : BEFORE, category);
      ensureDir(dir);
      const file = path.join(
        dir,
        safeName(name) + '-' + resolution + (fullPage ? '-full' : '') + '.png',
      );
      await p.screenshot({ path: file, fullPage, animations: 'disabled' });
      const rel = path.relative(ROOT, file);
      const { issues, ...measurements } = await p.evaluate(measurePage, isMobile);
      const actualRoute = new URL(p.url()).pathname;
      results.push({
        name,
        route: actualRoute,
        resolution,
        category,
        path: rel,
        fullPage,
        ...measurements,
      });
      for (const issue of [...errors, ...issues]) {
        allIssues.push({
          ...issue,
          page: name,
          route: actualRoute,
          resolution,
          category,
          screenshot: rel,
        });
      }
      if (part) assistantReview[path.basename(file)] = rel;
      if (reviewName) {
        const dst = reviewName + '.png';
        fs.copyFileSync(file, path.join(REVIEW, dst));
        review[dst] = rel;
      }
    }
    if (action)
      await action(p, async (slug) => {
        const focused = {
          '04-detalles': '¿Cómo lo hacías?',
          '05-resultados': '¿Qué resultado pudiste comprobar?',
          '08-edicion': 'Propuesta profesional',
          '10-destino': 'Nombre del negocio',
        }[slug];
        if (focused && p.viewportSize().width < 768)
          await p
            .getByRole('dialog')
            .getByLabel(focused)
            .first()
            .evaluate((el) => el.scrollIntoView({ block: 'center' }));
        else
          await p.locator('.as-body').evaluateAll((els) => els.forEach((el) => (el.scrollTop = 0)));
        await record('assistant-' + slug);
      });
    await record(name);
  } finally {
    await context.close();
  }
}

const assistantReview = {};
const assistantResolutions = ALL_RESOLUTIONS.filter((r) =>
  [320, 375, 390, 768, 1366, 1440, 1920].includes(r.width),
);

async function assistantFlow(page, shot) {
  await page.getByRole('button', { name: /Busco mi primer empleo/ }).click();
  await button(page, 'Continuar').click();
  await field(page, 'Nombres').fill('Daniela');
  await field(page, 'Apellidos').fill('Rivas');
  await field(page, 'Correo electrónico').fill('daniela.rivas@example.com');
  await field(page, 'Teléfono').fill('+503 7000 0000');
  await page.locator('.ed-main').evaluate((el) => (el.scrollTop = 0));
  await shot('01-entrada');
  await button(page, 'Ayudarme a redactar').click();
  const dialog = page.getByRole('dialog', { name: 'Asistente de redacción' });
  await dialog.waitFor();
  const click = (name) => button(dialog, name).click();
  await dialog.getByRole('button', { name: /tienda familiar/ }).click();
  await shot('02-perfiles');
  await click('Continuar');
  await dialog.getByRole('checkbox').first().check();
  await dialog.getByRole('checkbox').nth(1).check();
  await shot('03-actividades');
  await click('Continuar');
  await dialog.getByLabel('¿Cómo lo hacías?').first().fill('en el mostrador y por WhatsApp');
  await shot('04-detalles');
  await dialog
    .getByLabel('¿Qué resultado pudiste comprobar?')
    .first()
    .fill('Las personas pudieron consultar la disponibilidad antes de llegar');
  await shot('05-resultados');
  await click('Cerrar asistente');
  await click('Guardar y continuar después');
  await page.getByText('Tenés una experiencia sin terminar.').waitFor();
  await page.reload();
  await page.getByText('Tenés una experiencia sin terminar.').waitFor();
  await shot('06-recuperacion');
  await button(page, 'Continuar').click();
  await click('Ver propuestas');
  await shot('07-revision');
  await button(dialog, 'Editar').first().click();
  await dialog
    .getByLabel('Propuesta profesional')
    .fill('Respondí consultas sobre disponibilidad en el mostrador y por WhatsApp.');
  await shot('08-edicion');
  await button(dialog, 'Confirmar').first().click();
  await click('Confirmar');
  await shot('09-confirmadas');
  await click('Continuar');
  await dialog.getByLabel('Nombre del negocio').fill('Tienda El Jacarandá');
  await dialog.getByRole('button', { name: /Usar sugerencia/ }).click();
  await dialog.getByLabel('Ubicación').fill('Santa Ana');
  await dialog.getByLabel('Fecha inicial año').fill('2025');
  await dialog.getByLabel('Fecha final año').fill('2026');
  await shot('10-destino');
  await click('Continuar');
  await dialog.getByRole('checkbox', { name: 'Control de inventario' }).check();
  await shot('11-habilidades');
  await click('Ver resumen');
  await shot('12-resumen');
  await click('Agregar a mi currículum');
  await page.getByText(/Agregamos 2 actividades/).waitFor();
  await button(page, 'Ver vista previa').click();
  const doc = page.locator('.ed-preview-doc');
  await doc.getByText('Conté las existencias de productos.').waitFor();
  assert.equal(await doc.locator('li').count(), 2);
}

async function main() {
  execSync('npm run build', { stdio: 'inherit', cwd: ROOT });
  await startPreviewServer();
  for (const dir of [OUT, BEFORE, AFTER, REVIEW, REPORTS]) ensureDir(dir);
  const browser = await chromium.launch();
  const version = browser.version();
  const capture = async (name, route, res, options) => {
    console.log('Captura', results.length + 1, name, res.width);
    await captureAt(browser, name, route, res, options);
  };
  try {
    console.log('Preparando los perfiles ficticios');
    const { personal, complete } = await prepareProfiles(browser);
    const editor = (name, res, action, reviewName, storageState = complete) =>
      capture(name, '/editor', res, { action, reviewName, storageState });
    const preview = async (p) => {
      await button(p, 'Ver vista previa').click();
      await button(p, 'Volver a editar').waitFor();
      const doc = p.locator('.ed-preview-doc article');
      const text = await doc.textContent();
      for (const token of [
        'Ana Sofía Martínez',
        'Perfil profesional',
        'Suministros Ceiba',
        'Distribuidora Níspero',
        'Instituto del Valle',
        'Alerta de reposición',
        'Excel avanzado',
        'Inglés',
        'Español',
      ]) {
        assert.equal(text.split(token).length, 2, 'Dato ausente o duplicado en el CV: ' + token);
      }
    };
    console.log('Landing y onboarding');
    for (const res of ALL_RESOLUTIONS) {
      await capture('landing', '/', res, {
        reviewName:
          res === desktop ? '01-landing-desktop' : res === mobile ? '02-landing-mobile' : undefined,
      });
    }
    await capture('landing-hero', '/', desktop, { fullPage: false, reviewName: '10-hero-desktop' });
    await capture('landing-navbar', '/', desktop, { fullPage: false });
    await capture('landing-menu-mobile', '/', mobile, {
      action: (p) => p.locator('#menuToggle').click(),
    });
    await capture('landing-modal-ejemplo', '/', desktop, {
      action: (p) => p.locator('.task-option').last().click(),
    });
    await capture('landing-modal-plantilla', '/', desktop, {
      action: (p) => p.locator('[data-template-preview="harvard"]').click(),
    });
    await capture('landing-faq', '/', desktop, {
      action: (p) =>
        p
          .locator('details.faq-item')
          .first()
          .evaluate((el) => (el.open = true)),
    });
    for (const res of [desktop, mobile]) {
      await capture('landing-privacidad' + (res.isMobile ? '-mobile' : ''), '/privacidad', res);
      await capture('onboarding-seleccion-inicial', '/crear', res, {
        reviewName: res === desktop ? '03-onboarding-desktop' : undefined,
      });
      await capture(res.isMobile ? 'editor-empty' : 'editor-empty-clear', '/editor', res);
    }
    await capture('onboarding-primer-empleo-seleccionado', '/crear', desktop, {
      action: (p) => p.getByRole('button', { name: /Busco mi primer empleo/ }).click(),
    });
    await capture('onboarding-experiencia-seleccionada', '/crear', desktop, {
      action: (p) => p.getByRole('button', { name: /Ya tengo experiencia/ }).click(),
    });
    await capture('onboarding-recuperacion', '/crear', desktop, { storageState: personal });
    await capture('onboarding-importar', '/crear', desktop, {
      action: (p) => button(p, 'Importar respaldo JSON').click(),
    });

    console.log('Editor y vista previa');
    for (const res of ALL_RESOLUTIONS) {
      await editor('editor-filled', res, undefined, undefined, personal);
      const full =
        res === desktop
          ? '13-preview-completa-desktop'
          : res === mobile
            ? '14-preview-completa-mobile'
            : undefined;
      await editor('editor-cv-completo-preview', res, preview, full);
    }
    const sections = {
      'datos-personales': 'Datos personales',
      'perfil-profesional': 'Perfil profesional',
      experiencia: 'Experiencia laboral',
      educacion: 'Educación',
      proyectos: 'Proyectos',
      habilidades: 'Habilidades',
      idiomas: 'Idiomas',
      certificaciones: 'Certificaciones',
      personalizacion: 'Personalización',
      configuracion: 'Configuración',
    };
    for (const res of [desktop, mobile, RESOLUTIONS.mobile[0]]) {
      const suffix = res.isMobile ? '-mobile' : '';
      for (const [key, label] of Object.entries(sections)) {
        const id =
          key === 'configuracion' && res === desktop
            ? '09-settings-desktop'
            : key !== 'datos-personales'
              ? undefined
              : res.width === 320
                ? '15-editor-320px'
                : res === desktop
                  ? '04-editor-desktop'
                  : '05-editor-mobile';
        await editor('editor-' + key + suffix, res, (p) => section(p, label), id);
      }
      if (res !== RESOLUTIONS.mobile[0]) {
        await editor(
          'editor-cv-completo',
          res,
          (p) => section(p, 'Experiencia laboral'),
          res === desktop ? '11-editor-cv-completo-desktop' : '12-editor-cv-completo-mobile',
        );
      }
    }
    for (const [name, res, option, id] of [
      ['preview-harvard', desktop, 'Harvard Classic', '06-preview-harvard'],
      ['preview-minimal-mobile', mobile, 'Minimal', '07-preview-minimal'],
      ['documento-carta', desktop, 'Carta'],
      ['documento-a4', desktop, 'A4'],
      ['documento-a4', RESOLUTIONS.mobile[0], 'A4'],
    ]) {
      await editor(
        name,
        res,
        async (p) => {
          await section(p, 'Personalización');
          await button(p, option).click();
          if (name === 'preview-harvard') await button(p, 'A4').click();
          await preview(p);
        },
        id,
      );
    }
    await editor('editor-mobile-barra-inferior', mobile);
    await editor(
      'editor-mobile-drawer',
      mobile,
      (p) => button(p, 'Abrir secciones').click(),
      '08-editor-mobile-drawer',
    );
    await editor('editor-mobile-form-experiencia', mobile, (p) =>
      section(p, 'Experiencia laboral'),
    );
    await editor('editor-mobile-preview', mobile, async (p) => {
      await button(p, 'Vista previa').click();
      await button(p, 'Volver a editar').waitFor();
    });
    await editor('editor-estado-error', desktop, async (p) => {
      const email = field(p, 'Correo electrónico');
      await email.fill('correo-invalido');
      await email.blur();
    });
    await editor('editor-modal-confirmacion', desktop, async (p) => {
      await button(p, 'Abrir ajustes').click();
      await p.getByRole('button', { name: /Borrar todos los datos locales/ }).click();
      await button(p, 'Sí, borrar todo').waitFor();
    });
    for (const res of assistantResolutions) {
      await capture('assistant-13-incorporado', '/crear', res, {
        fullPage: false,
        action: assistantFlow,
      });
    }
  } finally {
    await browser.close();
    await stopPreviewServer();
  }
  assert.equal(Object.keys(review).length, 15);
  assert.equal(Object.keys(assistantReview).length, 13 * assistantResolutions.length);
  const summary = {
    assistantReview,
    generatedAt: new Date().toISOString(),
    chromium: version,
    totalCaptures: results.length,
    resolutions: ALL_RESOLUTIONS.map((r) => r.width + 'x' + r.height),
    issues: allIssues,
    resourceFailures: [...resourceFailures],
    review,
    results,
  };
  fs.writeFileSync(path.join(REPORTS, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(OUT, 'index.html'), generateIndexHtml(results, allIssues));
  console.log('Capturas:', results.length, 'Hallazgos:', allIssues.length, 'Informe:', REPORTS);
  if (allIssues.some((i) => i.severity === 'P1' || i.severity === 'P0')) process.exitCode = 1;
}

function generateIndexHtml(results, issues) {
  const byCategory = {};
  for (const r of results) {
    if (!byCategory[r.category]) byCategory[r.category] = [];
    byCategory[r.category].push(r);
  }
  const issuesByPage = {};
  for (const i of issues) {
    if (!issuesByPage[i.page]) issuesByPage[i.page] = [];
    issuesByPage[i.page].push(i);
  }

  const categoriesOrder = ['mobile', 'tablet', 'desktop'];
  const categoryLabels = { mobile: 'Móvil', tablet: 'Tablet', desktop: 'Escritorio' };

  let categorySections = '';
  for (const cat of categoriesOrder) {
    const items = byCategory[cat] || [];
    if (items.length === 0) continue;
    let itemsHtml = '';
    for (const item of items) {
      const pageIssues = (issuesByPage[item.name] || []).filter(
        (i) => i.resolution === item.resolution,
      );
      const issuesHtml =
        pageIssues.length > 0
          ? `<div class="issues"><strong>Hallazgos:</strong> <ul>${pageIssues.map((i) => `<li><span class="sev sev-${i.severity}">${i.severity}</span> ${escapeHtml(i.type)}: ${escapeHtml(i.description)}</li>`).join('')}</ul></div>`
          : '<div class="issues none">Sin hallazgos automáticos</div>';
      itemsHtml += `
        <div class="capture-item">
          <img src="${escapeHtml(path.relative(OUT, item.path))}" alt="${escapeHtml(item.name)}" loading="lazy" />
          <div class="capture-info">
            <div class="capture-name">${escapeHtml(item.name)}</div>
            <div class="capture-meta">${escapeHtml(item.resolution)} · ${item.category} · ${item.fullPage ? 'Página completa' : 'Viewport'}</div>
          </div>
          ${issuesHtml}
        </div>
      `;
    }
    categorySections += `
      <section class="category-section" id="cat-${cat}">
        <h2>${categoryLabels[cat]} (${items.length})</h2>
        <div class="capture-grid">${itemsHtml}</div>
      </section>
    `;
  }

  let issuesHtml = '';
  if (issues.length > 0) {
    const sevOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
    const sorted = [...issues].sort(
      (a, b) => (sevOrder[a.severity] || 99) - (sevOrder[b.severity] || 99),
    );
    issuesHtml = `
      <section class="issues-section">
        <h2>Hallazgos automáticos (${issues.length})</h2>
        <table>
          <thead><tr><th>Severidad</th><th>Página</th><th>Resolución</th><th>Tipo</th><th>Descripción</th><th>Captura</th></tr></thead>
          <tbody>
          ${sorted
            .map(
              (i) => `
            <tr>
              <td><span class="sev sev-${i.severity}">${i.severity}</span></td>
              <td>${escapeHtml(i.page)}</td>
              <td>${escapeHtml(i.resolution)}</td>
              <td>${escapeHtml(i.type)}</td>
              <td>${escapeHtml(i.description)}</td>
              <td>${i.screenshot ? `<a href="${path.relative(OUT, i.screenshot)}">ver</a>` : '-'}</td>
            </tr>
          `,
            )
            .join('')}
          </tbody>
        </table>
      </section>
    `;
  }

  return `<!DOCTYPE html>
<html lang="es-SV">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flexi CV - Auditoría Visual</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 2rem; background: #f7f7f5; color: #171717; line-height: 1.5; }
  .container { max-width: 1200px; margin: 0 auto; }
  header { border-bottom: 1px solid #e5e5e5; padding-bottom: 1rem; margin-bottom: 2rem; }
  h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }
  h2 { font-size: 1.25rem; margin: 2rem 0 1rem; border-bottom: 2px solid #d4af37; padding-bottom: 0.25rem; }
  .badge { display: inline-block; padding: 0.1rem 0.5rem; border-radius: 999px; font-size: 0.75rem; font-weight: 600; margin-left: 0.5rem; }
  .badge-mobile { background: #e1c76a; color: #3a2e00; }
  .badge-tablet { background: #8a8a86; color: #fff; }
  .badge-desktop { background: #171717; color: #fff; }
  .capture-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.5rem; margin-bottom: 2rem; }
  .capture-item { background: #fff; border: 1px solid #e5e5e5; border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; }
  .capture-item img { width: 100%; height: 200px; object-fit: cover; display: block; cursor: pointer; transition: transform 0.2s; }
  .capture-item img:hover { transform: scale(1.02); }
  .capture-info { padding: 0.75rem; flex: 1; display: flex; flex-direction: column; gap: 0.25rem; }
  .capture-name { font-weight: 600; font-size: 0.9rem; }
  .capture-meta { font-size: 0.75rem; color: #65656f; }
  .issues { margin-top: 0.5rem; padding: 0.5rem; background: #fdf7f7; border: 1px solid #f1d2d2; border-radius: 8px; font-size: 0.8rem; }
  .issues.none { background: #f4f8f2; border-color: #d9e6d4; color: #3e5c35; }
  .issues ul { margin: 0.25rem 0 0; padding-left: 1rem; }
  .issues li { margin-bottom: 0.2rem; }
  .sev { padding: 0.1rem 0.4rem; border-radius: 4px; font-size: 0.7rem; font-weight: 700; }
  .sev-P0 { background: #b91c1c; color: #fff; }
  .sev-P1 { background: #b45309; color: #fff; }
  .sev-P2 { background: #d4af37; color: #3a2e00; }
  .sev-P3 { background: #1d4ed8; color: #fff; }
  table { width: 100%; border-collapse: collapse; font-size: 0.8rem; margin-top: 1rem; }
  th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #e5e5e5; }
  th { background: #f2f2ef; font-weight: 600; }
  .summary { display: flex; gap: 1rem; margin-bottom: 2rem; flex-wrap: wrap; }
  .summary-card { background: #fff; border: 1px solid #e5e5e5; border-radius: 10px; padding: 1rem; flex: 1; min-width: 180px; }
  .summary-card .big { font-size: 1.75rem; font-weight: 700; display: block; }
  .summary-card .label { font-size: 0.8rem; color: #65656f; }
  .modal { display: none; position: fixed; inset: 0; background: rgba(23,23,23,0.8); z-index: 1000; justify-content: center; align-items: center; padding: 1rem; }
  .modal.open { display: flex; }
  .modal img { max-width: 90vw; max-height: 90vh; box-shadow: 0 8px 24px rgba(0,0,0,0.5); }
  .modal-close { position: absolute; top: 1rem; right: 1rem; background: #171717; color: #fff; border: none; width: 40px; height: 40px; border-radius: 10px; cursor: pointer; font-size: 1.5rem; }
  .filters { margin-bottom: 1rem; display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .filter-btn { padding: 0.4rem 0.8rem; border: 1px solid #d4d4d4; background: #fff; border-radius: 10px; cursor: pointer; font-size: 0.85rem; }
  .filter-btn.active { background: #171717; color: #fff; border-color: #171717; }
</style>
</head>
<body>
<div class="container">
  <header>
    <h1>Flexi CV · Auditoría Visual <span class="badge badge-mobile">Móvil</span><span class="badge badge-tablet">Tablet</span><span class="badge badge-desktop">Desktop</span></h1>
    <p>Generado: ${new Date().toLocaleString('es-SV')} · Total capturas: ${results.length} · Hallazgos: ${issues.length}</p>
  </header>

  <div class="summary">
    <div class="summary-card"><span class="big">${results.length}</span><span class="label">Capturas generadas</span></div>
    <div class="summary-card"><span class="big">${issues.filter((i) => i.severity === 'P0').length}</span><span class="label">Críticos (P0)</span></div>
    <div class="summary-card"><span class="big">${issues.filter((i) => i.severity === 'P1').length}</span><span class="label">Altos (P1)</span></div>
    <div class="summary-card"><span class="big">${issues.filter((i) => i.severity === 'P2').length}</span><span class="label">Medios (P2)</span></div>
    <div class="summary-card"><span class="big">${issues.filter((i) => i.severity === 'P3').length}</span><span class="label">Bajos (P3)</span></div>
  </div>

  <div class="filters">
    <button class="filter-btn active" onclick="filterCategory('all')">Todas</button>
    <button class="filter-btn" onclick="filterCategory('mobile')">Móvil</button>
    <button class="filter-btn" onclick="filterCategory('tablet')">Tablet</button>
    <button class="filter-btn" onclick="filterCategory('desktop')">Escritorio</button>
  </div>

  ${categorySections}
  ${issuesHtml}
</div>

<div class="modal" id="imageModal">
  <button class="modal-close" onclick="closeModal()">✕</button>
  <img id="modalImg" src="" alt="Vista ampliada">
</div>

<script>
  let assistantGeometry;
  const modal = document.getElementById('imageModal');
  const modalImg = document.getElementById('modalImg');
  document.querySelectorAll('.capture-item img').forEach(img => {
    img.addEventListener('click', () => {
      modalImg.src = img.src;
      modal.classList.add('open');
    });
  });
  function closeModal() { modal.classList.remove('open'); }
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  function filterCategory(cat) {
    document.querySelectorAll('.category-section').forEach(sec => {
      sec.style.display = cat === 'all' ? 'block' : (sec.id === 'cat-' + cat ? 'block' : 'none');
    });
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.classList.toggle('active', btn.textContent.toLowerCase().includes(cat === 'all' ? 'todas' : cat));
    });
  }
</script>
</body>
</html>`;
}

main().catch(async (err) => {
  console.error('❌ Error en auditoría visual:', err);
  await stopPreviewServer();
  process.exit(1);
});
