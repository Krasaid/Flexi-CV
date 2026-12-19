import { test, expect, type Page, type Locator, type Browser } from '@playwright/test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { backupPayloadSchema } from '@/domain/schemas/backup.schema';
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
  const sha256 = createHash('sha256')
    .update(readFileSync(path + '.pdf'))
    .digest('hex');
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

const workerPattern = /\/pdf\.worker\.[A-Za-z0-9_-]+\.mjs(?:\?|$)/;
const modulePattern = /\/pdf\.[A-Za-z0-9_-]+\.mjs(?:\?|$)/;
const fontPattern = /\/LiberationSerif-Regular\.[A-Za-z0-9_-]+\.ttf(?:\?|$)/;
const panelFor = (page: Page) => dialog(page).getByRole('region', { name: 'Revisión ATS local' });
const capture = (page: Page, name: string) => page.screenshot({ path: out + '/' + name + '.png' });

async function checkSheet(page: Page, expected: string) {
  const sheet = dialog(page).locator('.pdf-sheet[data-ready=true]');
  await expect(sheet).toBeVisible({ timeout: 15000 });
  await expect(sheet.locator('.pdf-text')).toContainText(expected);
  // Contar píxeles de tinta en la zona de la frase, no solo spans transparentes.
  const ink = await sheet.evaluate((el, expected) => {
    const canvas = el.querySelector('canvas')!;
    const box = canvas.getBoundingClientRect();
    const sx = canvas.width / box.width,
      sy = canvas.height / box.height;
    const line = Array.from(el.querySelectorAll('.pdf-text span'))
      .find((span) => span.textContent?.includes(expected))!
      .getBoundingClientRect();
    const { data } = canvas
      .getContext('2d')!
      .getImageData(
        (line.left - box.left) * sx,
        (line.top - box.top) * sy,
        line.width * sx,
        line.height * sy,
      );
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 210 && data[i + 3]) dark++;
    return dark;
  }, expected);
  expect(ink).toBeGreaterThan(10);
  return ink;
}

async function checkText(page: Page, expected: string) {
  await button(dialog(page), 'Texto extraído').click();
  const panel = panelFor(page);
  await expect(panel.locator('.pdf-text-pre')).toContainText(expected);
  await expect(panel.locator('[data-check="lectura"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('[data-check="integridad"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.getByRole('status').first()).toContainText(/Se le(yeron|yó)/);
}

const confirmed = ['Respondí consultas en el mostrador.', 'Conté las existencias de productos.'];
async function firstJob(page: Page) {
  await page.goto('/');
  await page
    .locator('.hero-actions')
    .getByRole('link', { name: /Empezar con la guía/ })
    .click();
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
  await expect(wizard.getByRole('checkbox')).toHaveCount(3);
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
  await expect(page.getByLabel('Logro 1', { exact: true })).toHaveValue(confirmed[0]);
}

for (const width of [375, 1366]) {
  test(
    'primer empleo desde ' + width + ' px, bytes revisados, propuestas y edición inmediata',
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      const suffix = width === 375 ? '' : '-1366';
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
      await firstJob(page);
      await expect(page.locator('.ed-save')).toContainText('Guardado en este dispositivo');
      await review(page);
      await capture(page, width === 375 ? 'primer-empleo-mobile' : 'primer-empleo-1366');
      const pixels = await Promise.all(confirmed.map((text) => checkSheet(page, text)));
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
      await checkText(page, confirmed[0]);
      const extracted = panelFor(page).locator('.pdf-text-pre');
      await extracted.scrollIntoViewIfNeeded();
      for (const text of confirmed)
        expect((await extracted.innerText()).split(text)).toHaveLength(2);
      await expect(extracted).not.toContainText('MARCADOR-PENDIENTE');
      await capture(page, 'extraido-' + width);
      const doc = await save(page, 'primer-empleo' + suffix, 'letter', true);
      const workerHash = await page.locator('html').getAttribute('data-review-hash');
      expect(doc.hash).toBe(workerHash);
      writeFileSync(
        out + '/identidad' + suffix + '.json',
        JSON.stringify({ workerHash, downloadHash: doc.hash, pixels }, null, 2),
      );
      expect(doc.text.split('Experiencia laboral')[1]).toBe(
        ' Tienda Las Flores • Respondí consultas en el mostrador. • Conté las existencias de productos.',
      );
      expect(doc.text).not.toMatch(/Registré las ventas|MARCADOR-PENDIENTE|Atendí consultas/);
      expect(doc.text.match(/•/gu)).toHaveLength(2);
      await button(dialog(page), 'Volver a editar').click();
      const updated = page.getByLabel('Empresa o lugar');
      await updated.fill('Tienda El Maíz');
      await page.evaluate(() => {
        const root = document.documentElement;
        document.querySelector('.pdf-actions .primary')!.addEventListener(
          'click',
          () => {
            root.dataset.saveAtClick = document.querySelector('.ed-save')?.textContent ?? '';
          },
          { once: true },
        );
      });
      const phrase = page.getByLabel('Logro 1', { exact: true });
      await phrase.fill('Respondí consultas en español.');
      const next = await save(page, 'inmediato' + suffix);
      await expect(page.locator('html')).toHaveAttribute('data-save-at-click', 'Guardando…');
      expect(next.text).toContain('Respondí consultas en español.');
      expect(next.text).not.toContain(confirmed[0]);
      await review(page);
      await checkSheet(page, 'Respondí consultas en español.');
      await checkText(page, 'Respondí consultas en español.');
      await expect(dialog(page).locator('.pdf-sheet')).toHaveAttribute('data-blob-hash', next.hash);
      await expect(page.locator('html')).toHaveAttribute('data-review-hash', next.hash);
      await capture(page, 'inmediato-' + width);
      writeFileSync(
        out + '/inmediato-identidad-' + width + '.json',
        JSON.stringify(
          {
            workerHash: await page.locator('html').getAttribute('data-review-hash'),
            fileHash: await dialog(page).locator('.pdf-sheet').getAttribute('data-blob-hash'),
            downloadHash: next.hash,
            statusAtClick: await page.locator('html').getAttribute('data-save-at-click'),
          },
          null,
          2,
        ),
      );
      expect(next.text).toContain('Tienda El Maíz');
      expect(next.text).not.toContain('Tienda Las Flores');
      expect(next.hash).not.toEqual(doc.hash);
    },
  );
}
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
  expect(doc.pages).toHaveLength(3);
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

test('fallo de fuente a 320 px, reintento de generación', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page);
  let hits = 0;
  await page.route(fontPattern, (route) => {
    hits++;
    return route.abort();
  });
  await button(page, 'Ver PDF final').click();
  await expect(page.getByRole('alert')).toContainText('Tus datos siguen aquí');
  expect(hits).toBeGreaterThan(0);
  await expect(dialog(page)).toHaveCount(0);
  await capture(page, 'fuente-error');
  await page.unroute(fontPattern);
  const restored = page.waitForResponse(fontPattern);
  await button(page, 'Reintentar').click();
  const response = await restored;
  expect(response.ok()).toBe(true);
  writeFileSync(
    out + '/fuente.json',
    JSON.stringify(
      { aborted: hits, resource: new URL(response.url()).pathname, status: response.status() },
      null,
      2,
    ),
  );
  await checkSheet(page, 'Ana Sofía Muñoz');
  await checkText(page, 'Ana Sofía Muñoz');
  await capture(page, 'fuente-recuperada');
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
  await page.getByRole('checkbox', { name: 'Idiomas' }).uncheck();
  const changed = await save(page, 'cambio', 'a4');
  expect(changed.text).toContain('Ana Sofía');
  expect(changed.text).not.toContain('Portugués');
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
  // Esperar la escritura de los cambios usados en la descarga directa.
  await expect(page.locator('.ed-save')).toContainText('Guardado en este dispositivo');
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
  await expect(panel.getByRole('status')).toContainText(/Se leyó 1 de 1 página/);
  await expect(panel.locator('[data-check="integridad"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('[data-check="contacto"]')).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('[data-check="duplicados"]')).toHaveAttribute('data-status', 'issue');
  await expect(panel.locator('[data-check="duplicados"]')).toContainText(
    'Viñeta repetida en el editor',
  );
  await expect(panel.locator('[data-check="redaccion"]')).toHaveAttribute(
    'data-status',
    'suggestion',
  );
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
    'Coordiné',
    'la',
    'organización',
    'logística',
    'completa',
    'del',
    'intercambio',
    'de',
    'libros',
    'usados',
    'entre',
    'las',
    'secciones',
    'comunitarias',
    'durante',
    'todo',
    'el',
    'año',
    'escolar',
    'anterior',
    'junto',
    'al',
    'equipo',
    'voluntario',
    'local',
    'con',
    'apoyo',
    'de',
    'familias',
    'y',
    'docentes',
    'en',
    'cada',
    'jornada',
    'semanal',
    'registrada',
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
  await unobscured(campo);
  await capture(page, 'ats-campo-36');
  const valor = await campo.inputValue();
  expect(valor.trim().split(/\s+/u)).toHaveLength(36);
  await campo.fill(corregida);
  expect((await campo.inputValue()).trim().split(/\s+/u)).toHaveLength(35);

  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel).not.toContainText('Viñeta con 36 palabras');
  await expect(panel).not.toContainText(larga);
  await expect(panel.locator('.pdf-text-pre')).toContainText(corregida);
  const file = await save(page, 'ats-35', 'letter', true);
  expect(file.text).toContain(corregida);
  expect(file.text).not.toContain(larga);
  await expect(dialog(page).locator('.pdf-sheet')).toHaveAttribute('data-blob-hash', file.hash);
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
  await unobscured(vinieta);
  await page.screenshot({ path: atsOut + '/ats-375-campo-enfocado.png', fullPage: false });
  await vinieta.fill('Coordiné la caja diaria.');

  // Volver a analizar inmediatamente: la sugerencia desaparece.
  await review(page);
  await button(dialog(page), 'Texto extraído').click();
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel.getByRole('status').last()).toContainText('0 hallazgos, 1 sugerencia');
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
  await expect(panel.getByRole('status')).toContainText(/0 hallazgos/);
  expect(await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
    1,
  );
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

// Incidente 6.7: en contextos sin TLS (http://192.168.x.x) crypto.subtle no
// existe; la huella del PDF fallaba y con ella la identidad del archivo y el
// panel ATS. La app debe funcionar igual con la huella de respaldo.
test('huella y revisor ATS funcionan sin crypto.subtle (ausencia simulada)', async ({ page }) => {
  await page.addInitScript(() => {
    const proto = Object.getPrototypeOf(window.crypto);
    const target = 'subtle' in proto ? proto : window.crypto;
    Object.defineProperty(target, 'subtle', {
      get: () => {
        document.documentElement.dataset.sinSubtle = 'true';
        return undefined;
      },
      configurable: true,
    });
  });
  await seed(page);
  await review(page);
  await expect(page.locator('html')).toHaveAttribute('data-sin-subtle', 'true');
  expect(await page.evaluate(() => crypto.subtle === undefined)).toBe(true);
  const file = await save(page, 'sha-alternativa', 'letter', true);
  const sheet = dialog(page).locator('.pdf-sheet');
  await expect(sheet).toHaveAttribute('data-blob-hash', file.hash);
  const hash = await sheet.getAttribute('data-blob-hash');
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  writeFileSync(
    out + '/sha-identidad.json',
    JSON.stringify(
      {
        ...(await page.evaluate(() => ({
          secureContext: isSecureContext,
          origin: location.origin,
          subtle: typeof crypto.subtle,
        }))),
        blobHash: hash,
        nodeHash: file.hash,
        bytes: file.bytes,
      },
      null,
      2,
    ),
  );
  await button(dialog(page), 'Texto extraído').click();
  const panel = dialog(page).getByRole('region', { name: 'Revisión ATS local' });
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel.getByRole('status').first()).toContainText(/Se le(yeron|yó)/);
});

for (const [kind, pattern, width] of [
  ['worker', workerPattern, 390],
  ['módulo', modulePattern, 320],
] as const) {
  test(
    kind + ' PDF.js indisponible, descarga y reintento sin navegar a ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 640 });
      await seed(page);
      await page.getByLabel('Abrir ajustes').click();
      await page.getByLabel('Guardar datos localmente en este dispositivo').uncheck();
      await button(page, 'Abrir secciones').click();
      await page.getByRole('dialog').getByText('Datos personales', { exact: true }).click();
      const name = page.getByLabel('Nombres', { exact: true });
      const url = page.url();
      const events: string[] = [];
      const errors: string[] = [];
      let navigations = 0;
      page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) navigations++;
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', (response) => {
        if (/\/pdf(?:\.worker)?\.[\w-]+\.(?:mjs|js)(?:\?|$)/.test(response.url()))
          events.push(
            [
              response.status(),
              response.headers()['content-type'],
              new URL(response.url()).pathname + new URL(response.url()).search,
            ].join(' '),
          );
      });
      let hits = 0;
      await page.context().route(pattern, (route) => {
        hits++;
        if (kind === 'módulo') {
          events.push(
            'abort ' +
              new URL(route.request().url()).pathname +
              new URL(route.request().url()).search,
          );
          return route.abort();
        }
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html>inhabilitado</html>',
        });
      });

      await button(page, 'Ver PDF final').click();
      const alert = dialog(page).getByRole('alert');
      await expect(alert).toContainText('El visor no pudo abrir el PDF');
      await expect(alert).toContainText('Reintentar');
      expect(hits).toBeGreaterThan(0);
      await expect(dialog(page).locator('.pdf-sheet[data-ready=true]')).toHaveCount(0);
      const original = await save(page, 'fallido-' + width, 'letter', true);
      expect(original.text).toContain('Ana Sofía Muñoz');
      await button(dialog(page), 'Volver a editar').click();
      await expect(name).toHaveValue('Ana Sofía');
      await name.fill('Ana Temporal');
      const firstHits = hits;
      await button(page, 'Ver PDF final').click();
      await expect(alert).toContainText('El visor no pudo abrir el PDF');
      expect(hits).toBeGreaterThan(firstHits);
      const beforeExtraction = hits;
      await button(dialog(page), 'Texto extraído').click();
      const panel = panelFor(page);
      await expect(panel).toBeVisible({ timeout: 20000 });
      await capture(page, 'error-' + width);
      if (kind === 'worker') {
        expect(hits).toBeGreaterThan(beforeExtraction);
        await expect(panel.getByRole('status').first()).not.toContainText(/0 de 0|PDF vacío/);
        expect(await panel.innerText()).not.toMatch(
          /0 de 0|PDF vacío|No hay texto recuperable|hallazgo|Sin evaluar/i,
        );
        await expect(panel.locator('[data-check]')).toHaveCount(0);
        await expect(panel.getByRole('status')).toContainText('No pudimos mostrar ni revisar');
        await panel.getByText('Detalle técnico').click();
        await expect(panel).toContainText('No se pudo iniciar el lector de PDF');
        await capture(page, 'detalle-' + width);
      } else {
        await expect(panel.locator('.pdf-text-pre')).toContainText('Ana Temporal');
      }
      expect(
        await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      const file = await save(page, 'vigente-' + width, 'letter', true);
      expect(file.text).toContain('Ana Temporal Muñoz');
      expect(file.text).not.toContain('Ana Sofía');
      expect(file.hash).not.toBe(original.hash);
      const sheet = dialog(page).locator('.pdf-sheet');
      await expect(sheet).toHaveAttribute('data-blob-hash', file.hash);
      const beforeRetry = events.length;
      await page.context().unroute(pattern);
      const response = page.waitForResponse(pattern);
      await button(dialog(page), 'Reintentar').click();
      const restored = await response;
      expect(restored.status()).toBe(200);
      expect(restored.headers()['content-type']).toContain('javascript');
      const ink = await checkSheet(page, 'Ana Temporal Muñoz');
      await expect(dialog(page).getByRole('alert')).toHaveCount(0);
      await expect(dialog(page)).not.toContainText(/0 de 0|No se pudo iniciar/);
      await expect(sheet).toHaveAttribute('data-blob-hash', file.hash);
      await capture(page, 'reintento-' + width);
      const recoveredHash = await sheet.getAttribute('data-blob-hash');
      await checkText(page, 'Ana Temporal Muñoz');
      await panel.locator('.pdf-text-pre').scrollIntoViewIfNeeded();
      await capture(page, 'lectura-' + width);
      expect(
        await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toHaveCount(0);
      await expect(name).toHaveValue('Ana Temporal');
      await expect(page.locator('.ed-save-text')).toBeVisible();
      await expect(page.locator('.ed-save-text')).toHaveText('Sesión temporal');
      expect(JSON.stringify(await storedRecords(page, 'profiles'))).not.toContain('Ana Temporal');
      expect(page.url()).toBe(url);
      expect(navigations).toBe(0);
      expect(errors).toEqual([]);
      await expect.poll(() => page.workers().length).toBe(0);
      writeFileSync(
        out + '/reintento-' + width + '.json',
        JSON.stringify(
          {
            kind,
            hits,
            beforeRetry,
            events,
            ink,
            navigations,
            errors,
            workersAfterClose: page.workers().length,
            hashBefore: file.hash,
            hashAfter: recoveredHash,
          },
          null,
          2,
        ),
      );
    },
  );
}

async function unobscured(field: Locator) {
  await expect
    .poll(() =>
      field.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const bottom =
          document.querySelector('.ed-mobile-bar')!.getBoundingClientRect().top || innerHeight;
        return (
          box.top >= document.querySelector('.ed-top')!.getBoundingClientRect().bottom &&
          box.bottom <= bottom &&
          document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el
        );
      }),
    )
    .toBe(true);
}

async function storedRecords(page: Page, table: string) {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('flexicv_db');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(name).objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  }, table);
}

async function exportJson(page: Page, name: string) {
  const path = out + '/' + name + '.json';
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar respaldo' }).first().click();
  await (await pending).saveAs(path);
  return { path, data: backupPayloadSchema.parse(JSON.parse(readFileSync(path, 'utf8'))) };
}

async function restore(
  browser: Browser,
  path: string,
  email: string,
  phrases: string[],
  tag: string,
) {
  const clean = await browser.newContext();
  try {
    const page = await clean.newPage();
    await page.goto('/crear');
    const chooser = page.waitForEvent('filechooser');
    await button(page, 'Importar respaldo JSON').click();
    page.once('dialog', (d) => d.accept());
    await (await chooser).setFiles(path);
    await expect(page).toHaveURL(/\/editor\/?$/);
    for (const round of ['importado', 'recargado']) {
      if (round === 'recargado') await page.reload();
      for (const [label, value] of [
        ['Nombres', 'Ana Sofía'],
        ['Apellidos', 'Muñoz'],
        ['Correo electrónico', email],
        ['Teléfono', '+503 7000 0001'],
      ])
        await expect(page.getByLabel(label, { exact: true })).toHaveValue(value);
      await page.locator('.ed-sidebar').getByText('Experiencia laboral').click();
      await expect(page.getByLabel('Empresa o lugar')).toHaveValue('Tienda Las Flores');
      await expect(page.locator('[aria-label^="Logro "]')).toHaveCount(phrases.length);
      for (const [index, phrase] of phrases.entries()) {
        await expect(page.getByLabel('Logro ' + (index + 1), { exact: true })).toHaveValue(phrase);
      }
      await expect(page.locator('.ed-preview-doc li')).toHaveText(phrases);
      await capture(page, tag + '-' + round);
    }
  } finally {
    await clean.close();
  }
}

for (const blocked of [true, false]) {
  const tag = blocked ? 'temporal' : 'posterior';
  test(
    'rescate con IndexedDB ' +
      (blocked ? 'bloqueada desde el inicio' : 'en fallo de escritura posterior'),
    async ({ page, browser }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.setViewportSize({ width: blocked ? 390 : 1366, height: 900 });
      if (blocked)
        await page.addInitScript(() => {
          const open = IDBFactory.prototype.open;
          IDBFactory.prototype.open = function (db, version) {
            if (db !== 'flexicv_db') return open.call(this, db, version);
            document.documentElement.dataset.blocked = 'true';
            throw new DOMException('Bloqueo de prueba', 'SecurityError');
          };
        });
      await firstJob(page);
      const status = page.locator('.ed-save');
      const email = blocked ? 'ana@example.test' : 'reciente@example.test';
      const phrases = [...confirmed];
      if (blocked) {
        await expect(page.locator('html')).toHaveAttribute('data-blocked', 'true');
        await expect(status).toContainText('Sesión temporal');
        await capture(page, 'sesion-temporal');
        await expect(status.locator('.ed-save-text')).toBeVisible();
        expect(await page.evaluate(() => indexedDB.databases())).toHaveLength(0);
      } else {
        await expect(status).toContainText('Guardado en este dispositivo');
        const stored = () => storedRecords(page, 'profiles');
        const initial = await stored();
        expect(initial).toHaveLength(1);
        expect(JSON.stringify(initial)).toContain(confirmed[0]);
        await page.evaluate(() => {
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (value, key) {
            if (this.name === 'profiles' && this.transaction.db.name === 'flexicv_db') {
              const data = document.documentElement.dataset;
              data.puts = String(Number(data.puts ?? 0) + 1);
              throw new DOMException('Cuota agotada de prueba', 'QuotaExceededError');
            }
            return put.call(this, value, key);
          };
        });
        phrases[0] = 'Respondí consultas y preparé pedidos.';
        await page.getByLabel('Logro 1', { exact: true }).fill(phrases[0]);
        await page.locator('.ed-sidebar').getByText('Datos personales').click();
        await page.getByLabel('Correo electrónico', { exact: true }).fill(email);
        await expect(status).toContainText('Error al guardar');
        await page.locator('.ed-sidebar').getByText('Experiencia laboral').click();
        await expect(page.getByLabel('Logro 1', { exact: true })).toHaveValue(phrases[0]);
        await expect
          .poll(async () => Number(await page.locator('html').getAttribute('data-puts')))
          .toBeGreaterThanOrEqual(3);
        expect(await stored()).toEqual(initial);
        await capture(page, 'sesion-posterior');
      }
      await expect(status).not.toContainText('Guardado en este dispositivo');
      const { data, path } = await exportJson(page, tag);
      expect(data.profile.personalInfo.email).toBe(email);
      expect(data.profile.personalInfo.firstName).toBe('Ana Sofía');
      expect(data.profile.workExperience).toHaveLength(1);
      expect(data.profile.workExperience[0].achievements).toEqual(phrases);
      expect(data.versions.length).toBeGreaterThan(0);
      const pdf = await save(page, 'rescate-' + tag);
      for (const phrase of phrases) expect(pdf.text.split(phrase)).toHaveLength(2);
      expect(pdf.text).toContain(email);
      await restore(browser, path, email, phrases, tag);
      writeFileSync(
        out + '/rescate-estado-' + tag + '.json',
        JSON.stringify(
          {
            blocked,
            failedPuts: Number((await page.locator('html').getAttribute('data-puts')) ?? 0),
            status: await status.innerText(),
            activities: phrases,
            email,
            checkedAfterImportAndReload: true,
            errors,
          },
          null,
          2,
        ),
      );
      expect(errors).toEqual([]);
    },
  );
}

test('solo falla el dibujo, la lectura sigue operativa', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof get>
    ) {
      if (this.closest('.pdf-sheet')) {
        HTMLCanvasElement.prototype.getContext = get;
        document.documentElement.dataset.paintError = 'true';
        throw new Error('Dibujo interrumpido');
      }
      return Reflect.apply(get, this, args);
    } as typeof get;
  });
  await button(page, 'Ver PDF final').click();
  await expect(dialog(page).getByRole('alert')).toContainText('El visor no pudo dibujar');
  await expect(page.locator('html')).toHaveAttribute('data-paint-error', 'true');
  await checkText(page, 'Ana Sofía Muñoz');
  const file = await save(page, 'dibujo', 'letter', true);
  await capture(page, 'dibujo-error');
  await button(dialog(page), 'Reintentar').click();
  await checkSheet(page, 'Ana Sofía Muñoz');
  await expect(dialog(page).locator('.pdf-sheet')).toHaveAttribute('data-blob-hash', file.hash);
  await expect(panelFor(page).locator('.pdf-text-pre')).toContainText('Ana Sofía Muñoz');
});

test('cierre durante carga y diez revisiones de texto sin resultados viejos', async ({ page }) => {
  await seed(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const received = page.waitForRequest(workerPattern);
  const done = page.waitForResponse(workerPattern);
  await page.route(
    workerPattern,
    async (route) => {
      await blocked;
      await route.continue();
    },
    { times: 1 },
  );
  await button(page, 'Ver PDF final').click();
  await received;
  await button(dialog(page), 'Volver a editar').click();
  await page.getByLabel('Nombres', { exact: true }).fill('Ana Actual');
  release();
  await done;
  for (let i = 0; i < 10; i++) {
    await review(page);
    await checkSheet(page, 'Ana Actual Muñoz');
    await checkText(page, 'Ana Actual Muñoz');
    await expect(dialog(page)).not.toContainText('Ana Sofía');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
  }
  await expect.poll(() => page.workers().length).toBe(0);
  expect(errors).toEqual([]);
});

test('datos incompletos, correo inválido y fechas sin inventar el año', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await seed(page);
  const error = page.locator('.pdf-notice');
  const email = page.getByLabel('Correo electrónico', { exact: true });
  await email.fill('');
  await button(page, 'Ver PDF final').click();
  await expect(error).toContainText('correo es obligatorio');
  await email.fill('invalido');
  await button(page, 'Ver PDF final').click();
  await expect(error).toContainText('correo válido');
  await email.focus();
  await unobscured(email);
  await email.fill('ana@example.test');
  await page.locator('.ed-sidebar').getByText('Experiencia laboral').click();
  await page.getByLabel('Actualmente aquí').uncheck();
  const end = page.getByLabel('Fecha de fin año');
  await page.getByLabel('Fecha de fin mes').selectOption('9');
  await capture(page, 'fecha-incompleta');
  expect(await end.inputValue()).toBe('');
  await expect(page.getByText('Ingresá el año para guardar el mes.')).toBeVisible();
  await end.fill('2023');
  await expect(page.getByLabel('Fecha de fin mes')).toHaveValue('9');
  await button(page, 'Ver PDF final').click();
  await expect(error).toContainText('La fecha final no puede ser anterior');
  await end.fill('2025');
  await page.getByLabel('Fecha de fin mes').selectOption('');
  const file = await save(page, 'fechas');
  expect(file.text).toContain('2024 – 2025');
  expect(file.text).toContain('Ana Sofía Muñoz');
});

test('respaldo pendiente, cancelación, archivo inválido y restauración sin duplicar', async ({
  page,
}) => {
  await seed(page);
  await page.getByLabel('Abrir ajustes').click();
  const title = page.getByLabel('Nombre del documento');
  await title.fill('Versión reciente');
  const backup = await exportJson(page, 'pendiente');
  expect(backup.data.versions[0].name).toBe('Versión reciente');
  await title.fill('Versión local');
  await expect(page.locator('.ed-save')).toContainText('Guardado en este dispositivo');
  const input = page.getByLabel('Importar respaldo JSON');
  const choose = async (accept: boolean) => {
    const dialog = page.waitForEvent('dialog');
    const selected = input.setInputFiles(backup.path);
    const confirm = await dialog;
    expect(confirm.type()).toBe('confirm');
    if (accept) await confirm.accept();
    else await confirm.dismiss();
    await selected;
    await expect(input).toHaveValue('');
  };
  await choose(false);
  await expect(title).toHaveValue('Versión local');
  await input.setInputFiles({
    name: 'invalido.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(page.getByText(/no tiene un formato válido/)).toBeVisible();
  await expect(title).toHaveValue('Versión local');
  await capture(page, 'importacion-invalida');
  await choose(true);
  await expect(page.getByText('Respaldo importado correctamente.')).toBeVisible();
  await expect(title).toHaveValue('Versión reciente');
  await page.reload();
  await expect(title).toHaveValue('Versión reciente');
  for (const name of ['profiles', 'resumeVersions'])
    expect(await storedRecords(page, name)).toHaveLength(1);
});

test('respaldo con dos versiones y foto, rescate sin photoId huérfano, aviso 320/390 y protección al importar', async ({
  page,
  browser,
}) => {
  await seed(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('flexicv_db');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const getAll = (store: string) =>
        new Promise<Record<string, unknown>[]>((resolve, reject) => {
          const req = db.transaction(store).objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result as Record<string, unknown>[]);
          req.onerror = () => reject(req.error);
        });
      const profile = (await getAll('profiles'))[0] as {
        id: string;
        personalInfo: Record<string, unknown>;
        updatedAt?: string;
        [key: string]: unknown;
      };
      const base = (await getAll('resumeVersions'))[0] as {
        id: string;
        appearance?: Record<string, unknown>;
        updatedAt?: string;
        [key: string]: unknown;
      };
      const now = new Date().toISOString();
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#1f6f5c';
      ctx.fillRect(0, 0, 48, 48);
      const png = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (c) =>
        c.charCodeAt(0),
      );
      const photoId = 'foto-regresion-69a';
      profile.personalInfo = { ...profile.personalInfo, photoId };
      profile.updatedAt = now;
      const versionA = {
        ...base,
        name: 'Versión A completa',
        appearance: { ...(base.appearance ?? {}), showPhoto: true },
        updatedAt: base.updatedAt ?? now,
      };
      const versionB = {
        ...base,
        id: 'version-b-regresion-69a',
        name: 'Versión B completa',
        summaryOverride: 'Resumen segunda versión.',
        appearance: { ...(base.appearance ?? {}), showPhoto: true },
        updatedAt: now,
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['profiles', 'resumeVersions', 'assets'], 'readwrite');
        tx.objectStore('profiles').put(profile);
        tx.objectStore('resumeVersions').put(versionA);
        tx.objectStore('resumeVersions').put(versionB);
        tx.objectStore('assets').put({
          id: photoId,
          profileId: profile.id,
          kind: 'photo',
          mimeType: 'image/png',
          fileName: 'foto.png',
          blob: new Blob([png], { type: 'image/png' }),
          createdAt: now,
          updatedAt: now,
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  });
  await page.reload();
  await page.getByLabel('Abrir ajustes').click();
  const full = await exportJson(page, 'completo-2v-foto');
  expect(full.data.versions).toHaveLength(2);
  expect(full.data.assets).toHaveLength(1);
  expect(full.data.profile.personalInfo.photoId).toBe('foto-regresion-69a');
  expect(full.data.assets[0].profileId).toBe(full.data.profile.id);

  // Importar completo en contexto limpio, recargar y cancelar
  const cleanCtx = await browser.newContext();
  try {
    const cleanPage = await cleanCtx.newPage();
    await cleanPage.goto('/crear');
    const chooser = cleanPage.waitForEvent('filechooser');
    cleanPage.once('dialog', (d) => d.accept());
    await button(cleanPage, 'Importar respaldo JSON').click();
    await (await chooser).setFiles(full.path);
    await expect(cleanPage).toHaveURL(/\/editor\/?$/);
    await expect(cleanPage.locator('.ed-preview-doc img').first()).toHaveJSProperty('naturalWidth', 48);
    expect(await storedRecords(cleanPage, 'resumeVersions')).toHaveLength(2);
    expect(await storedRecords(cleanPage, 'assets')).toHaveLength(1);
    await cleanPage.reload();
    expect(await storedRecords(cleanPage, 'resumeVersions')).toHaveLength(2);
    expect(await storedRecords(cleanPage, 'assets')).toHaveLength(1);

    // En modo temporal desde Ajustes debe advertir el alcance antes del clic
    await cleanPage.getByLabel('Abrir ajustes').click();
    await cleanPage.getByLabel('Guardar datos localmente en este dispositivo').uncheck();
    await expect(cleanPage.locator('.ed-save')).toContainText('Sesión temporal');
    const settingsCard = cleanPage.locator('.ed-item-card', { hasText: 'Respaldo' }).first();
    await expect(settingsCard).toContainText(/versión actual/i);
    await expect(settingsCard).toContainText(/sin foto/i);
    await expect(settingsCard).toContainText(/otras versiones/i);
    await cleanPage.getByLabel('Guardar datos localmente en este dispositivo').click();
    await expect(
      cleanPage.getByLabel('Guardar datos localmente en este dispositivo'),
    ).toBeChecked();
    await expect(cleanPage.locator('.ed-save')).toContainText('Guardado en este dispositivo');
  } finally {
    await cleanCtx.close();
  }

  // Fallo de escritura posterior tras guardado válido con 2 versiones y foto
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'profiles' && this.transaction.db.name === 'flexicv_db') {
        throw new DOMException('Cuota agotada de prueba', 'QuotaExceededError');
      }
      return put.call(this, value, key);
    };
  });
  await page.locator('.ed-sidebar').getByText('Datos personales').click();
  await page.getByLabel('Correo electrónico', { exact: true }).fill('rescate69a@example.test');
  const alert = page.getByRole('alert').filter({ hasText: 'No pudimos guardar' });
  await expect(alert).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/en esta pestaña/i);
    await expect(alert).toContainText(/versión actual/i);
    await expect(alert).toContainText(/sin foto/i);
    await expect(alert).toContainText(/otras versiones/i);
    await expect(alert).not.toContainText(/guardado en este dispositivo/i);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  const rescue = await exportJson(page, 'rescate-69a');
  expect(rescue.data.versions).toHaveLength(1);
  expect(rescue.data.assets).toHaveLength(0);
  expect(rescue.data.profile.personalInfo.photoId).toBeUndefined();
  expect(rescue.data.versions[0].appearance.showPhoto).toBe(false);
  expect(rescue.data.profile.personalInfo.email).toBe('rescate69a@example.test');

  // Original persistido y versión abierta no fueron mutados
  const persistedProfiles = (await storedRecords(page, 'profiles')) as Array<{
    personalInfo: { photoId?: string };
  }>;
  const persistedVersions = (await storedRecords(page, 'resumeVersions')) as Array<{
    appearance: { showPhoto: boolean };
  }>;
  expect(persistedProfiles[0].personalInfo.photoId).toBe('foto-regresion-69a');
  expect(persistedVersions).toHaveLength(2);
  expect(persistedVersions.every((v) => v.appearance.showPhoto === true)).toBe(true);
  expect(await storedRecords(page, 'assets')).toHaveLength(1);

  // Restaurar rescate en contexto limpio, recargar y descargar PDF sin foto
  const restoreCtx = await browser.newContext();
  try {
    const rp = await restoreCtx.newPage();
    await rp.goto('/crear');
    const chooser = rp.waitForEvent('filechooser');
    rp.once('dialog', (d) => d.accept());
    await button(rp, 'Importar respaldo JSON').click();
    await (await chooser).setFiles(rescue.path);
    await expect(rp).toHaveURL(/\/editor\/?$/);
    await expect(rp.getByLabel('Correo electrónico', { exact: true })).toHaveValue(
      'rescate69a@example.test',
    );
    await rp.reload();
    const pdf = await save(rp, 'rescate-sin-foto', 'letter', false);
    expect(pdf.pages[0].images).toBe(0);
    expect(pdf.text).toContain('rescate69a@example.test');
  } finally {
    await restoreCtx.close();
  }

  // Importar rescate 6.8 antiguo con photoId huérfano sobre perfil completo: advertencia + cancelar conserva original + aceptar normaliza
  await page.reload();
  await page.getByLabel('Abrir ajustes').click();
  const old68 = JSON.parse(readFileSync(rescue.path, 'utf8')) as {
    profile: { personalInfo: { photoId?: string } };
    versions: Array<{ appearance: { showPhoto: boolean } }>;
  };
  old68.profile.personalInfo.photoId = 'foto-huerfana-6-8';
  old68.versions[0].appearance.showPhoto = true;
  const old68Path = out + '/rescate-68-huerfano.json';
  writeFileSync(old68Path, JSON.stringify(old68, null, 2));

  const input = page.getByLabel('Importar respaldo JSON');
  const cancelDialogP = page.waitForEvent('dialog');
  const cancelSel = input.setInputFiles(old68Path);
  const cancelDialog = await cancelDialogP;
  expect(cancelDialog.message()).toMatch(/fotografía que no viene incluida/i);
  expect(cancelDialog.message()).toMatch(/fotografía guardada/i);
  expect(cancelDialog.message()).toMatch(/Versión A completa/i);
  await cancelDialog.dismiss();
  await cancelSel;
  expect(await storedRecords(page, 'resumeVersions')).toHaveLength(2);
  expect(await storedRecords(page, 'assets')).toHaveLength(1);

  const acceptDialogP = page.waitForEvent('dialog');
  const acceptSel = input.setInputFiles(old68Path);
  await (await acceptDialogP).accept();
  await acceptSel;
  await expect(page.getByText(/Respaldo importado correctamente/)).toBeVisible();
  const afterOldImport = (await storedRecords(page, 'profiles')) as Array<{
    personalInfo: { photoId?: string };
  }>;
  expect(afterOldImport[0].personalInfo.photoId).toBeUndefined();
  const pdfOld = await save(page, 'rescate-68-normalizado', 'letter', false);
  expect(pdfOld.pages[0].images).toBe(0);
});
