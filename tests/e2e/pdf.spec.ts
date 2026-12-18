import { test, expect, type Page, type Locator } from '@playwright/test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  createDefaultResumeBundle,
  createWorkExperience,
  createProject,
  createVolunteerExperience,
  createEducation,
  createLanguage,
  createSkill,
  createCertification,
  createReference,
} from '@/domain/models/resume-factory';
import type { PageSize, TemplateId } from '@/domain/schemas/resume-version.schema';

const out = 'test-results/pdf-review';
mkdirSync(out, { recursive: true });
test.setTimeout(65000);
const button = (p: Page | Locator, name: string) => p.getByRole('button', { name, exact: true });
const dialog = (p: Page) => p.getByRole('dialog', { name: 'PDF final' });
const normalize = (text: string) => text.normalize('NFC').replace(/\s+/gu, ' ').trim();
function fixture(templateId: TemplateId = 'harvard-classic', pageSize: PageSize = 'letter') {
  const { profile: p, version: v } = createDefaultResumeBundle();
  Object.assign(p.personalInfo, {
    firstName: 'Ana Sofía',
    lastName: 'Muñoz',
    email: 'ana.munoz@example.test',
    phone: '+503 7000 0142',
    professionalTitle: 'Asistente de proyectos comunitarios',
    city: 'Santa Ana',
    portfolio: 'https://example.test/ana-munoz',
  });
  p.professionalSummary = 'ORIGINAL-PRIVADO';
  p.workExperience = [
    createWorkExperience({
      position: 'Apoyo en tienda familiar',
      company: 'Tienda Güija',
      startDate: { year: 2024 },
      current: true,
      description: 'Atención al público durante el año escolar.',
      achievements: ['Registré las ventas del día.', 'Organicé los pedidos por zona.'],
    }),
  ];
  p.projects = [
    createProject({
      name: 'Biblioteca de intercambio',
      role: 'Proyecto académico',
      description: '¿Qué mejoré? El orden de los libros.',
      achievements: ['Clasifiqué los títulos por tema.'],
      url: 'https://example.test/proyectos/libros',
    }),
  ];
  p.education = [
    createEducation({
      degree: 'Bachillerato general',
      institution: 'Instituto del Lago',
      startDate: { year: 2022 },
      endDate: { year: 2023 },
    }),
  ];
  p.volunteerExperience = [
    createVolunteerExperience({
      organization: 'Red Vecinal',
      role: 'Voluntaria',
      description: 'Organicé una jornada de lectura.',
      achievements: ['Preparé la guía ¡Listo! para las familias.'],
    }),
  ];
  p.languages = [createLanguage('Español', 'nativo'), createLanguage('Portugués', 'basico')];
  p.skills = [
    createSkill('Organización'),
    createSkill('Comunicación escrita'),
    createSkill('NO-SELECCIONADA'),
  ];
  p.references = [createReference({ name: 'MARCADOR-OCULTO' })];
  p.certifications = [
    createCertification({
      name: 'Taller de mediación lectora',
      issuer: 'Centro Cultural',
      date: { year: 2025 },
    }),
  ];
  p.additionalInformation = [
    { id: 'extra', title: 'Disponibilidad', items: ['Horario de mañana.'] },
  ];
  v.templateId = templateId;
  v.pageSize = pageSize;
  v.summaryOverride =
    'Me interesa la gestión de proyectos culturales. Participé en un intercambio con São Paulo.';
  v.hiddenSections = ['references'];
  v.selectedItems.skills = p.skills.slice(0, 2).map((x) => x.id);
  v.sectionOrder = [
    'personalInfo',
    'professionalSummary',
    'projects',
    'education',
    'workExperience',
    'volunteerExperience',
    'skills',
    'languages',
    'certifications',
    'references',
    'additionalInformation',
  ];
  return { profile: p, version: v };
}
async function seed(page: Page, data = fixture(), photo = false) {
  await page.goto('/crear');
  await page
    .getByRole('button', { name: /Busco mi primer empleo|Continuar mi currículum/ })
    .first()
    .waitFor();
  await page.evaluate(
    async ({ data, photo }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('flexicv_db');
        r.onsuccess = () => resolve(r.result);
        r.onerror = reject;
      });
      const tx = db.transaction(['profiles', 'resumeVersions', 'settings', 'assets'], 'readwrite');
      tx.objectStore('profiles').put(data.profile);
      tx.objectStore('resumeVersions').put(data.version);
      tx.objectStore('settings').put({
        id: 'app',
        lastOpenedProfileId: data.profile.id,
        updatedAt: new Date().toISOString(),
      });
      if (photo) {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffc349';
        ctx.fillRect(0, 0, 32, 32);
        const png = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (c) =>
          c.charCodeAt(0),
        );
        tx.objectStore('assets').put({
          id: data.profile.personalInfo.photoId,
          kind: 'photo',
          profileId: data.profile.id,
          blob: new Blob([png], { type: 'image/png' }),
        });
      }
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = reject;
      });
      db.close();
    },
    { data, photo },
  );
  await page.goto('/editor');
  await button(page, 'Ver PDF final').waitFor();
}
async function inspect(file: string, size: PageSize) {
  const bytes = readFileSync(file);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, useWasm: false });
  const pdf = await task.promise;
  const pages = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const sheet = await pdf.getPage(i);
      const { width, height } = sheet.getViewport({ scale: 1 });
      expect(Math.abs(width - (size === 'a4' ? 595.28 : 612))).toBeLessThan(1);
      expect(Math.abs(height - (size === 'a4' ? 841.89 : 792))).toBeLessThan(1);
      const { items } = await sheet.getTextContent();
      const parts = items.filter((x) => 'str' in x);
      const text = parts
        .map((x) => x.str + (x.hasEOL ? '\n' : ''))
        .join('')
        .normalize('NFC');
      expect(text.trim()).not.toBe('');
      expect(text).not.toContain('�');
      expect(text).not.toContain(String.fromCharCode(0));
      const ink = parts.filter((x) => x.str.trim());
      for (let j = 1; j < ink.length; j++) {
        const prev = ink[j - 1],
          now = ink[j];
        const dy = prev.transform[5] - now.transform[5];
        if (Math.abs(dy) < 0.5)
          expect(now.transform[4]).toBeGreaterThanOrEqual(prev.transform[4] + prev.width - 1);
        else expect(dy).toBeGreaterThan(Math.min(prev.height, now.height) * 0.8);
      }
      const bounds = {
        left: Math.min(...ink.map((x) => x.transform[4])),
        right: width - Math.max(...ink.map((x) => x.transform[4] + x.width)),
        top: height - Math.max(...ink.map((x) => x.transform[5] + x.height)),
        bottom: Math.min(...ink.map((x) => x.transform[5])),
      };
      expect(Math.min(...Object.values(bounds))).toBeGreaterThan(43);
      const links = (await sheet.getAnnotations()).map((a) => a.url as string).filter(Boolean);
      const images = (await sheet.getOperatorList()).fnArray.filter(
        (n) => n === OPS.paintImageXObject || n === OPS.paintInlineImageXObject,
      ).length;
      pages.push({ width, height, bounds, text, links, images });
    }
  } finally {
    await task.destroy();
  }
  const text = normalize(pages.map((p) => p.text).join('\n'));
  return { bytes: bytes.length, hash, text, pages };
}
async function save(page: Page, name: string, size: PageSize = 'letter', fromDialog = false) {
  const pending = page.waitForEvent('download', { timeout: 15000 });
  await button(fromDialog ? dialog(page) : page, 'Descargar PDF').click();
  const download = await pending;
  const path = out + '/' + name;
  await download.saveAs(path + '.pdf');
  const report = await inspect(path + '.pdf', size);
  const sha256 = createHash('sha256').update(readFileSync(path + '.pdf')).digest('hex');
  writeFileSync(path + '.txt', report.pages.map((p) => p.text).join('\n\f\n'));
  writeFileSync(
    path + '.json',
    JSON.stringify({ ...report, name: download.suggestedFilename(), sha256 }, null, 2),
  );
  return { ...report, sha256 };
}
async function review(page: Page) {
  await button(page, 'Ver PDF final').click();
  await expect(dialog(page).locator('.pdf-sheet[data-ready=true]')).toBeVisible({ timeout: 15000 });
  await expect(dialog(page).locator('.pdf-text span').first()).toBeVisible();
}
for (const template of ['harvard-classic', 'minimal'] as const) {
  for (const size of ['letter', 'a4'] as const) {
    test('descarga real ' + template + ' ' + size, async ({ page }) => {
      const data = fixture(template, size);
      await seed(page, data);
      const name = template + '-' + size;
      const result = await save(page, name, size);
      const expected = [
        'Ana Sofía Muñoz',
        'ana.munoz@example.test',
        'https://example.test/ana-munoz',
        'Perfil profesional',
        'São Paulo',
        'Proyectos',
        'Proyecto académico',
        '¿Qué mejoré?',
        '• Clasifiqué los títulos por tema.',
        'Educación',
        'Instituto del Lago',
        'Experiencia laboral',
        'Tienda Güija',
        '2024 – Actualidad',
        'año escolar',
        '• Registré las ventas del día.',
        'Voluntariado',
        '¡Listo!',
        'Habilidades',
        'Idiomas',
        'Certificaciones',
        'Disponibilidad',
      ];
      let index = -1;
      for (const label of expected) {
        const pos = result.text.indexOf(label);
        expect(pos, label + ' en ' + result.text).toBeGreaterThan(index);
        index = pos;
      }
      expect(result.text).not.toMatch(
        /MARCADOR-OCULTO|ORIGINAL-PRIVADO|NO-SELECCIONADA|Nexbytes|Flexi CV/,
      );
      expect(result.pages.flatMap((p) => p.links)).toContain('https://example.test/ana-munoz');
      const other = spawnSync('pdftotext', [out + '/' + name + '.pdf', '-'], { encoding: 'utf8' });
      if (!other.error) {
        expect(other.status).toBe(0);
        for (const label of expected) expect(normalize(other.stdout)).toContain(label);
        writeFileSync(out + '/' + name + '.poppler.txt', other.stdout);
      }
      if (size === 'a4') {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await review(page);
        await page.screenshot({ path: out + '/' + name + '-desktop.png' });
      }
    });
  }
}

test('primer empleo desde 375 px, bytes revisados, propuestas y edición inmediata', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (
      message,
      options?: StructuredSerializeOptions | Transferable[],
    ) {
      if (message.action === 'GetDocRequest') {
        const copy = message.data.data.slice();
        void crypto.subtle.digest('SHA-256', copy).then((hash) => {
          document.documentElement.dataset.reviewHash = Array.from(new Uint8Array(hash), (b) =>
            b.toString(16).padStart(2, '0'),
          ).join('');
        });
      }
      return Reflect.apply(post, this, [message, options]);
    };
  });
  await page.goto('/crear');
  await page.getByRole('button', { name: /Busco mi primer empleo/ }).click();
  await button(page, 'Continuar').click();
  for (const [label, value] of [
    ['Nombres', 'Ana Sofía'],
    ['Apellidos', 'Muñoz'],
    ['Teléfono', '+503 7000 0001'],
    ['Correo electrónico', 'ana@example.test'],
  ]) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  await button(page, 'Ayudarme a redactar').click();
  const wizard = page.getByRole('dialog', { name: 'Asistente de redacción' });
  const go = (name: string) => button(wizard, name).first().click();
  await wizard.getByRole('button', { name: /tienda familiar/ }).click();
  await go('Continuar');
  for (const box of await wizard.getByRole('checkbox').all()) await box.check();
  await go('Continuar');
  await wizard.getByLabel('¿Cómo lo hacías?').last().fill('MARCADOR-PENDIENTE');
  await go('Ver propuestas');
  await go('Editar');
  await wizard.getByLabel('Propuesta profesional').fill('Respondí consultas en el mostrador.');
  await go('Confirmar');
  await go('Confirmar');
  await go('Continuar');
  await wizard.getByLabel('Nombre del negocio').fill('Tienda Las Flores');
  await go('Continuar');
  await go('Ver resumen');
  await go('Agregar a mi currículum');
  await expect(wizard).toHaveCount(0);
  await review(page);
  await page.screenshot({ path: out + '/primer-empleo-mobile.png' });
  expect(
    await dialog(page)
      .locator('.pdf-text')
      .evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const selection = window.getSelection()!;
        selection.removeAllRanges();
        selection.addRange(range);
        const value = selection.toString();
        selection.removeAllRanges();
        return value;
      }),
  ).toContain('Respondí consultas en el mostrador.');
  const doc = await save(page, 'primer-empleo', 'letter', true);
  const workerHash = await page.locator('html').getAttribute('data-review-hash');
  expect(doc.hash).toBe(workerHash);
  writeFileSync(
    out + '/identidad.json',
    JSON.stringify({ workerHash, downloadHash: doc.hash }, null, 2),
  );
  expect(doc.text.split('Experiencia laboral')[1]).toBe(
    ' Tienda Las Flores • Respondí consultas en el mostrador. • Conté las existencias de productos.',
  );
  expect(doc.text).not.toMatch(/Registré las ventas|MARCADOR-PENDIENTE|Atendí consultas/);
  expect(doc.text.match(/•/gu)).toHaveLength(2);
  await button(dialog(page), 'Volver a editar').click();
  const updated = page.getByLabel('Empresa o lugar');
  await updated.fill('Tienda El Maíz');
  const next = await save(page, 'inmediato');
  expect(next.text).toContain('Tienda El Maíz');
  expect(next.text).not.toContain('Tienda Las Flores');
  expect(next.hash).not.toEqual(doc.hash);
});
test('documento extenso y navegación por páginas a 768 px', async ({ page }) => {
  const d = fixture('minimal', 'a4');
  const paragraphs = Array.from(
    { length: 80 },
    (_, i) =>
      'Registro ' +
      (i + 1) +
      '. Preparé material de lectura y acompañé a estudiantes durante la jornada de intercambio.',
  );
  d.profile.workExperience[0].description = paragraphs.join('\n');
  d.profile.personalInfo.website = 'https://example.test/' + 'abcdefghijklmnop'.repeat(11);
  d.profile.professionalSummary = 'Sin usar';
  d.profile.projects[0].achievements.push('Código ' + 'AbCdEfGh'.repeat(22));
  await page.setViewportSize({ width: 768, height: 1024 });
  await seed(page, d);
  await review(page);
  const doc = await save(page, 'multipagina', 'a4', true);
  expect(doc.pages.length).toBeGreaterThanOrEqual(2);
  expect(doc.text).toContain(paragraphs.join(' '));
  const withoutLineBreaks = doc.pages
    .map((p) => p.text)
    .join('')
    .replaceAll('\n', '');
  expect(withoutLineBreaks).toContain(d.profile.personalInfo.website);
  expect(withoutLineBreaks).toContain('AbCdEfGh'.repeat(22));
  for (const [index, p] of doc.pages.entries()) {
    expect(p.text.trim()).not.toMatch(
      /(?:Experiencia laboral|Tienda Güija|Educación|Voluntariado|Certificaciones|Disponibilidad)$/,
    );
    await expect(dialog(page)).toContainText('Página ' + (index + 1) + ' de ' + doc.pages.length);
    await expect(dialog(page).locator('.pdf-text')).toContainText(p.text.trim().split(/\s+/u)[0]);
    await expect(dialog(page).locator('.pdf-sheet[data-ready=true]')).toBeVisible();
    await expect(page.locator('.pdf-sheet canvas')).toHaveCount(1);
    await page.screenshot({ path: out + '/tablet-' + (index + 1) + '.png' });
    if (index + 1 < doc.pages.length) await button(dialog(page), 'Página siguiente').click();
  }
  await button(dialog(page), 'Página anterior').click();
  await button(dialog(page), 'Ampliar PDF').click();
  await expect
    .poll(() => page.locator('.pdf-area').evaluate((el) => el.scrollWidth > el.clientWidth))
    .toBe(true);
  await button(dialog(page), 'Ajustar al ancho').click();
  await expect
    .poll(() => page.locator('.pdf-area').evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1);
});

test('fallo de fuentes y visor a 320 px, reintento y descarga independiente', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page);
  await page.route(/LiberationSerif-Regular.*ttf$/, (r) => r.abort(), { times: 1 });
  await button(page, 'Ver PDF final').click();
  await expect(page.getByRole('alert')).toContainText('Tus datos siguen aquí');
  await page.route(/pdf\.min\..*mjs$/, (r) => r.abort(), { times: 1 });
  await button(page, 'Reintentar').click();
  await expect(dialog(page).getByRole('alert')).toContainText('El visor');
  expect((await save(page, 'visor-fallido', 'letter', true)).text).toContain('Ana Sofía Muñoz');
  await button(dialog(page), 'Reintentar').click();
  await expect(dialog(page).locator('.pdf-sheet[data-ready=true]')).toBeVisible();
  expect(await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
    1,
  );
  await page.screenshot({ path: out + '/visor-320.png' });
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Ana Sofía');
});
test('cambio de papel, plantilla y perfil descarta la revisión anterior', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await seed(page);
  await review(page);
  await page.keyboard.press('Escape');
  await page.locator('.ed-sidebar').getByText('Personalización').click();
  await button(page, 'Minimal').click();
  await button(page, 'A4').click();
  const changed = await save(page, 'cambio', 'a4');
  expect(changed.text).toContain('Ana Sofía');
  expect(readFileSync(out + '/cambio.pdf', 'latin1')).toContain('LiberationSans');
  const other = fixture();
  other.profile.personalInfo.firstName = 'Jorge';
  other.profile.personalInfo.lastName = 'Rivas';
  other.profile.personalInfo.email = 'jorge@example.test';
  other.profile.personalInfo.portfolio = 'https://example.test/jorge-rivas';
  other.version.sectionOrder = ['personalInfo', 'skills', 'education'];
  await seed(page, other);
  const second = await save(page, 'perfil2');
  expect(second.text).toContain('Jorge Rivas');
  expect(second.text.indexOf('Habilidades')).toBeLessThan(second.text.indexOf('Educación'));
  expect(second.text).not.toMatch(/Muñoz|ana.munoz|Güija/);
});
test('descarta la generación tardía y limita el doble clic en modo temporal', async ({ page }) => {
  await seed(page);
  await page.getByLabel('Abrir ajustes').click();
  await page.getByLabel('Guardar datos localmente en este dispositivo').uncheck();
  await page.locator('.ed-sidebar').getByText('Datos personales').click();
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  let intercepted!: () => void;
  const started = new Promise<void>((resolve) => {
    intercepted = resolve;
  });
  await page.route(
    /LiberationSerif-Bold.*ttf$/,
    async (r) => {
      intercepted();
      await waiting;
      await r.continue();
    },
    { times: 1 },
  );
  let downloads = 0;
  page.on('download', () => downloads++);
  await button(page, 'Descargar PDF').click();
  await started;
  await page.getByLabel('Nombres', { exact: true }).fill('Temporal7331');
  const received = page.waitForResponse(/LiberationSerif-Bold.*ttf$/);
  release();
  await received;
  const pending = page.waitForEvent('download');
  await button(page, 'Descargar PDF').dblclick();
  const downloaded = await pending;
  await downloaded.saveAs(out + '/temporal.pdf');
  const result = await inspect(out + '/temporal.pdf', 'letter');
  expect(result.text).toContain('Temporal7331');
  expect(result.text).not.toContain('Ana Sofía');
  const state = await page.context().storageState({ indexedDB: true });
  expect(JSON.stringify(state.origins)).not.toContain('Temporal7331');
  expect(downloads).toBe(1);
});
test('foto del perfil, omisión explícita si falta y foto desactivada', async ({ page }) => {
  const d = fixture();
  d.profile.personalInfo.photoId = 'foto-local';
  d.version.appearance.showPhoto = true;
  await seed(page, d, true);
  expect((await save(page, 'foto')).pages[0].images).toBeGreaterThan(0);
  d.profile.personalInfo.photoId = 'faltante';
  await seed(page, d);
  await button(page, 'Ver PDF final').click();
  await expect(page.getByRole('alert')).toContainText('fotografía');
  await button(page, 'Continuar sin foto').click();
  await expect(dialog(page).locator('.pdf-sheet[data-ready=true]')).toBeVisible();
  expect((await save(page, 'sin-foto', 'letter', true)).pages[0].images).toBe(0);
  d.version.appearance.showPhoto = false;
  d.profile.personalInfo.photoId = 'foto-local';
  await seed(page, d, true);
  expect((await save(page, 'apagada')).pages[0].images).toBe(0);
});

test('carga diferida, tráfico local, privacidad y reutilización sin conexión', async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  const resources: { phase: string; url: string; transferred: number; cache: boolean }[] = [];
  let phase = 'landing';
  const local = /\/(?:generate\.|pdf\.|Liberation(?:Serif|Sans))/u;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  const ids = new Map<string, (typeof resources)[number]>();
  cdp.on('Network.requestWillBeSent', (e) => {
    if (!e.request.url.startsWith('http')) return;
    const url = new URL(e.request.url);
    const item = {
      phase,
      url: url.hostname === 'localhost' ? url.pathname : url.origin + url.pathname,
      transferred: 0,
      cache: false,
    };
    ids.set(e.requestId, item);
    resources.push(item);
  });
  cdp.on('Network.requestServedFromCache', (e) => {
    const item = ids.get(e.requestId);
    if (item) item.cache = true;
  });
  cdp.on('Network.responseReceived', (e) => {
    const item = ids.get(e.requestId);
    if (item && e.response.fromDiskCache) item.cache = true;
  });
  cdp.on('Network.loadingFinished', (e) => {
    const item = ids.get(e.requestId);
    if (item) item.transferred = e.encodedDataLength;
  });
  page.on('request', (r) =>
    requests.push([r.url(), JSON.stringify(r.headers()), r.postData() ?? ''].join(' ')),
  );
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  phase = 'crear';
  await seed(page);
  await page.waitForLoadState('networkidle');
  expect(requests.some((x) => local.test(x))).toBe(false);
  await page.getByLabel('Nombres', { exact: true }).fill('Privado8573');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('privado8573@example.test');
  phase = 'descarga';
  const direct = await save(page, 'directo');
  expect(direct.text).toContain('Privado8573');
  expect(requests.some((x) => x.includes('/pdf.'))).toBe(false);
  // Esperar a que pase el antirrebote de descarga antes de abrir el visor.
  await page.waitForTimeout(600);
  phase = 'visor';
  await review(page);
  expect(requests.some((x) => x.includes('/pdf.worker.'))).toBe(true);
  const same = await save(page, 'reutilizado', 'letter', true);
  await expect(dialog(page).getByRole('status').first()).toContainText('Descarga iniciada');
  expect(direct.hash).toBe(same.hash);
  await page.keyboard.press('Escape');
  phase = 'reapertura';
  await review(page);
  await page.keyboard.press('Escape');
  expect(requests.join(' ')).not.toMatch(
    /privado8573|example\.test|Güija|Muñoz|Biblioteca|Sof%C3%ADa/iu,
  );
  expect(resources.filter((x) => x.phase === 'reapertura' && local.test(x.url))).toHaveLength(0);
  expect(
    resources
      .filter((x) => ['descarga', 'visor'].includes(x.phase))
      .every((x) => x.url.startsWith('/_astro/')),
  ).toBe(true);
  const editor = resources.findIndex((x) => x.url.startsWith('/editor'));
  resources.slice(editor).forEach((x) => {
    if (x.phase === 'crear') x.phase = 'editor';
  });
  writeFileSync(out + '/trafico.json', JSON.stringify(resources, null, 2));
  phase = 'offline';
  await context.setOffline(true);
  await page.getByLabel('Nombres', { exact: true }).fill('SinRed');
  const offline = await save(page, 'offline');
  expect(offline.text).toContain('SinRed');
  await review(page);
  await expect(dialog(page).locator('.pdf-text')).toContainText('SinRed');
});

test('sin recursos en la primera visita conserva la edición y permite reintentar', async ({
  page,
  context,
}) => {
  await seed(page);
  await context.setOffline(true);
  await page.getByLabel('Nombres', { exact: true }).fill('Pendiente local');
  await button(page, 'Descargar PDF').click();
  await expect(page.getByRole('alert')).toContainText('conexión');
  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Pendiente local');
  await context.setOffline(false);
  const file = page.waitForEvent('download', { timeout: 9000 });
  await button(page, 'Reintentar').click();
  const download = await file;
  await download.saveAs(out + '/reintento.pdf');
  expect((await inspect(out + '/reintento.pdf', 'letter')).text).toContain('Pendiente local');
});
test('nombre y contacto largos conservan todos los caracteres y los márgenes', async ({ page }) => {
  const d = fixture();
  const name = 'María'.repeat(16);
  const mail = 'ana'.repeat(20) + '@' + 'centro'.repeat(9) + '.example.test';
  d.profile.personalInfo.firstName = name;
  d.profile.personalInfo.email = mail;
  await seed(page, d);
  const result = await save(page, 'contacto-extenso');
  const content = result.pages
    .map((p) => p.text)
    .join('')
    .replaceAll('\n', '');
  expect(content).toContain(name);
  expect(content).toContain(mail);
});
test('sin contenido visible y habilidad por confirmar orientan antes de descargar', async ({
  page,
}) => {
  const d = fixture();
  d.version.sectionOrder = ['personalInfo', 'skills'];
  d.profile.skills = [];
  delete d.version.selectedItems.skills;
  await seed(page, d);
  await button(page, 'Ver PDF final').click();
  await expect(page.getByRole('alert')).toContainText(/Agregá contenido/);
  await button(page, 'Cerrar aviso').click();
  await page.locator('.ed-sidebar').getByText('Habilidades').click();
  const input = page.getByLabel('Nueva habilidad');
  await input.fill('Comunicación');
  await button(page, 'Descargar PDF').click();
  await expect(page.getByRole('alert')).toContainText('Enter');
  await input.press('Enter');
  expect((await save(page, 'habilidad')).text).toContain('Comunicación');
});

test('revisor ATS local ejecuta diagnóstico, conserva el resultado al ampliar la vista y se invalida al cambiar el perfil', async ({
  page,
}) => {
  const atsOut = 'test-results/ats-review';
  mkdirSync(atsOut, { recursive: true });
  await page.setViewportSize({ width: 1366, height: 900 });
  const d = fixture();
  d.profile.workExperience[0].achievements = [
    'Registré las ventas del día.',
    'Registré las ventas del día.',
    'Responsable de la caja y de los cierres diarios del local.',
  ];
  await seed(page, d);
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  const panel = dialog(page).getByRole('region', { name: 'Revisión ATS local' });
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel.getByRole('status')).toContainText(/Se leyeron 1 de 1 páginas/);
  await expect(panel.locator('[data-check="integridad"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('[data-check="contacto"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('[data-check="duplicados"]')).toHaveAttribute('data-status', 'issue');
  await expect(panel.locator('[data-check="duplicados"]')).toContainText('Viñeta repetida en el editor');
  await expect(panel.locator('[data-check="redaccion"]')).toHaveAttribute('data-status', 'suggestion');
  await expect(panel.locator('[data-check="redaccion"]')).toContainText('Sugerencia');
  await expect(panel.getByRole('region', { name: 'Texto extraído del PDF' })).toContainText(
    'Tienda Güija',
  );
  await page.screenshot({ path: atsOut + '/ats-desktop.png', fullPage: false });
  await panel.locator('[data-check="duplicados"]').scrollIntoViewIfNeeded();
  await expect(panel.locator('[data-check="redaccion"]')).toContainText('Responsable de');
  await page.screenshot({ path: atsOut + '/ats-desktop-hallazgos.png', fullPage: false });
  await panel.scrollIntoViewIfNeeded();
  await panel.evaluate((el) => el.scrollTo(0, 0));
  await button(dialog(page), 'Ampliar PDF').click();
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-check="integridad"]')).toHaveAttribute('data-status', 'ok');
  await button(dialog(page), 'Ajustar al ancho').click();
  await expect(panel).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await page.getByLabel('Nombres', { exact: true }).fill('Ana María');
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel.getByRole('region', { name: 'Texto extraído del PDF' })).toContainText(
    'Ana María',
  );
  await expect(panel.getByRole('region', { name: 'Texto extraído del PDF' })).not.toContainText(
    'Ana Sofía',
  );
  await page.keyboard.press('Escape');
  const downloaded = await save(page, 'ats-revision');
  const onDisk = createHash('sha256')
    .update(readFileSync(out + '/ats-revision.pdf'))
    .digest('hex');
  expect(downloaded.sha256).toBe(onDisk);
  const savedReport = JSON.parse(readFileSync(out + '/ats-revision.json', 'utf8'));
  expect(savedReport.sha256).toBe(onDisk);
});

test('revisor ATS: navegación al campo, corrección de viñeta de 36 a 35 palabras y reanálisis inmediato', async ({
  page,
}) => {
  const atsOut = 'test-results/ats-review';
  mkdirSync(atsOut, { recursive: true });
  await page.setViewportSize({ width: 1366, height: 900 });
  const d = fixture();
  const palabras = [
    'Coordiné', 'la', 'organización', 'logística', 'completa', 'del', 'intercambio', 'de', 'libros',
    'usados', 'entre', 'las', 'secciones', 'comunitarias', 'durante', 'todo', 'el', 'año', 'escolar',
    'anterior', 'junto', 'al', 'equipo', 'voluntario', 'local', 'con', 'apoyo', 'de', 'familias', 'y',
    'docentes', 'en', 'cada', 'jornada', 'semanal', 'registrada',
  ];
  const larga = palabras.join(' ');
  const corregida = palabras.slice(0, 35).join(' ');
  expect(palabras).toHaveLength(36);
  expect(larga.trim().split(/\s+/u)).toHaveLength(36);
  expect(corregida.trim().split(/\s+/u)).toHaveLength(35);
  d.profile.workExperience[0].achievements = ['Registré las ventas del día.', larga];
  await seed(page, d);
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  const panel = dialog(page).getByRole('region', { name: 'Revisión ATS local' });
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel).toContainText(`Viñeta con 36 palabras (límite 35)`);

  const hallazgo = panel.locator('.pdf-ats-finding', { hasText: 'Viñeta con 36 palabras' });
  await hallazgo.scrollIntoViewIfNeeded();
  await page.screenshot({ path: atsOut + '/ats-36-desktop.png', fullPage: false });
  await hallazgo.getByRole('button', { name: 'Ir al campo' }).click();
  await expect(dialog(page)).toHaveCount(0);

  const card = page.locator('[data-record="workExperience.0"]');
  await expect(card).toBeVisible();
  const campo = card.getByRole('textbox', { name: 'Logro 2' });
  await expect(campo).toBeFocused();
  const valor = await campo.inputValue();
  expect(valor.trim().split(/\s+/u)).toHaveLength(36);
  await campo.fill(corregida);
  expect((await campo.inputValue()).trim().split(/\s+/u)).toHaveLength(35);

  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel).not.toContainText('Viñeta con 36 palabras');
  await expect(panel).not.toContainText(larga);
  await page.screenshot({ path: atsOut + '/ats-35-desktop.png', fullPage: false });
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
});

test('revisor ATS a 375 px: recorrido completo, sugerencias no bloquean y bytes del inspector = archivo', async ({
  page,
}) => {
  const atsOut = 'test-results/ats-review';
  mkdirSync(atsOut, { recursive: true });
  await page.setViewportSize({ width: 375, height: 812 });
  const d = fixture();
  d.profile.workExperience[0].achievements = [
    'Responsable de la caja diaria.',
    'Encargado de abrir el local.',
  ];
  await seed(page, d);
  await review(page);

  await button(dialog(page), 'Texto extraído').click();
  const panel = dialog(page).getByRole('region', { name: 'Revisión ATS local' });
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel).toContainText('Sugerencia de redacción');
  await page.screenshot({ path: atsOut + '/ats-375-hallazgos.png', fullPage: false });

  // Las sugerencias editoriales son informativas: no bloquean la descarga.
  const pendiente = page.waitForEvent('download', { timeout: 15000 });
  await button(dialog(page), 'Descargar PDF').click();
  const descargaSugerencias = await pendiente;
  await descargaSugerencias.saveAs(atsOut + '/ats-375-con-sugerencias.pdf');
  await expect(dialog(page).getByRole('status').first()).toContainText('Descarga iniciada');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  // Navegar desde una sugerencia real (viñeta) al campo del editor.
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  await expect(panel).toBeVisible({ timeout: 20000 });
  const observacion = panel
    .locator('.pdf-ats-finding', { hasText: 'describe una función más que un logro' })
    .first();
  await observacion.getByRole('button', { name: 'Ir al campo' }).click();
  await expect(dialog(page)).toHaveCount(0);
  const vinieta = page.getByRole('textbox', { name: 'Logro 1', exact: true });
  await expect(vinieta).toBeFocused();
  await page.screenshot({ path: atsOut + '/ats-375-campo-enfocado.png', fullPage: false });
  await vinieta.fill('Coordiné la caja diaria.');

  // Volver a analizar inmediatamente: la sugerencia desaparece.
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel.getByRole('status').last()).toContainText('0 hallazgo(s), 1 sugerencia(s)');
  await page.screenshot({ path: atsOut + '/ats-375-reanalisis.png', fullPage: false });

  // Hash de los bytes que revisó el inspector (data-blob-hash) vs. archivo en disco.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  const pendienteFinal = page.waitForEvent('download', { timeout: 15000 });
  await button(page, 'Descargar PDF').click();
  const descarga = await pendienteFinal;
  const rutaPdf = atsOut + '/ats-375-final.pdf';
  await descarga.saveAs(rutaPdf);
  const hashDisco = createHash('sha256').update(readFileSync(rutaPdf)).digest('hex');

  await review(page);
  const hoja = dialog(page).locator('.pdf-sheet[data-ready=true]');
  await expect(hoja).toBeVisible({ timeout: 15000 });
  await expect(hoja).toHaveAttribute('data-blob-hash', /^[0-9a-f]{64}$/);
  const blobHash = await hoja.getAttribute('data-blob-hash');
  expect(blobHash).toBe(hashDisco);
  await page.screenshot({ path: atsOut + '/ats-375-final.png', fullPage: false });
});

test('revisor ATS móvil: muestra el diagnóstico sin desbordamiento y permite copiar solo a pedido', async ({
  page,
  context,
}) => {
  const atsOut = 'test-results/ats-review';
  mkdirSync(atsOut, { recursive: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  const panel = dialog(page).getByRole('region', { name: 'Revisión ATS local' });
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel.locator('[data-check="integridad"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('[data-check="lectura"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.getByRole('status')).toContainText(/0 hallazgo\(s\)/);
  expect(
    await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: atsOut + '/ats-mobile.png', fullPage: false });
  await panel.getByRole('region', { name: 'Texto extraído del PDF' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: atsOut + '/ats-mobile-texto.png', fullPage: false });
  await button(panel, 'Copiar texto').click();
  await expect(button(panel, 'Texto copiado')).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain('Ana Sofía Muñoz');
  expect(clipboard.split('\n').length).toBeGreaterThan(8);
  expect(clipboard).toMatch(/Ana Sofía Muñoz\s*\n\s*Asistente/);
});
