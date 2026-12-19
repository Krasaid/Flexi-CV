import { test, expect, type Page } from '@playwright/test';

async function openEditor(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto('/crear');
  await page.getByRole('button', { name: /Busco mi primer empleo/i }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page).toHaveURL(/\/editor\/?$/);
  await page.getByLabel('Nombres', { exact: true }).fill('Ana Sofía');
  await expect(
    page.locator('.ed-section-card').getByText('Datos personales', { exact: true }),
  ).toHaveCount(1);
}

async function checkFit(page: Page) {
  const doc = page.locator('.ed-preview-doc');
  await expect(doc).toHaveCount(1);
  await expect(doc.locator('article')).toBeVisible();
  await expect
    .poll(() =>
      doc.evaluate((el) => {
        const wrapper = el.parentElement!;
        const viewport = wrapper.parentElement!;
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          [wrapper, viewport, document.documentElement].every((container) => {
            const b = container.getBoundingClientRect();
            return (
              r.left >= b.left - 1 &&
              r.right <= b.right + 1 &&
              r.top >= b.top - 1 &&
              r.bottom <= b.bottom + 1
            );
          }) &&
          viewport.scrollWidth <= viewport.clientWidth + 1 &&
          viewport.scrollHeight <= viewport.clientHeight + 1
        );
      }),
    )
    .toBe(true);
}

test('escritorio alterna entre edición dividida y una sola vista completa sin perder datos', async ({
  page,
}) => {
  await openEditor(page, 1440, 900);
  const toggle = page.getByRole('button', { name: /Ver vista previa|Volver a editar/ });
  await expect(toggle).toHaveText('Vista previa');
  const viewer = page.locator('.ed-preview-viewport');
  await checkFit(page);
  const width = await viewer.evaluate((el) => el.clientWidth);
  const sheetWidth = () =>
    page.locator('.ed-preview-doc').evaluate((el) => el.getBoundingClientRect().width);
  const initialSheetWidth = await sheetWidth();
  await page.getByLabel('Correo electrónico', { exact: true }).fill('ana@example.com');
  await toggle.click();
  await expect(toggle).toHaveText('Editar');
  await expect(
    page.locator('.ed-section-card, .ed-sidebar:visible, .ed-preview-pane:visible'),
  ).toHaveCount(0);
  await checkFit(page);
  expect(await viewer.evaluate((el) => el.clientWidth)).toBeGreaterThan(1440 * 0.9);
  expect(await sheetWidth()).toBeGreaterThan(initialSheetWidth);
  await expect(page.locator('article')).toContainText('ana@example.com');
  await toggle.click();
  await checkFit(page);
  expect(await viewer.evaluate((el) => el.clientWidth)).toBe(width);
  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Ana Sofía');
  await expect(page.getByLabel('Correo electrónico', { exact: true })).toHaveValue(
    'ana@example.com',
  );
});

for (const [width, height] of [
  [320, 568],
  [375, 812],
  [768, 1024],
]) {
  test('navegación, cabecera y controles del editor a ' + width + ' px', async ({ page }) => {
    await openEditor(page, width, height);
    await expect(page.locator('.ed-preview-doc')).toHaveCount(0);
    const open = page.getByRole('button', { name: 'Abrir secciones' });
    await expect(open).toHaveText('Secciones');
    const dialog = page.getByRole('dialog');
    await open.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await page.getByLabel('Cerrar menú').click();
    await expect(dialog).toBeHidden();
    await open.click();
    await dialog.getByText('Experiencia laboral', { exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByText('+ Agregar experiencia').click();
    await page.getByLabel('Cargo o rol').fill('Asistente administrativa');
    await page.getByLabel('Fecha de inicio mes').selectOption('9');
    const main = page.locator('.ed-main');
    const hidden = await main.evaluate((el) => {
      const problems: string[] = [];
      const top = document.querySelector('.ed-top')!.getBoundingClientRect().bottom;
      const bottom = document.querySelector('.ed-mobile-bar')!.getBoundingClientRect().top;
      for (const c of el.querySelectorAll('input, button, textarea, select')) {
        c.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = c.getBoundingClientRect();
        const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (
          r.left < 0 ||
          r.right > innerWidth ||
          r.top < top ||
          r.bottom > bottom ||
          !c.contains(target)
        ) {
          problems.push(c.outerHTML.slice(0, 120));
        }
      }
      return problems;
    });
    expect(hidden).toEqual([]);
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const header = page.locator('.ed-brand, .ed-docname, .ed-top-actions button');
    const rects = await header.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().toJSON()),
    );
    expect(rects).toHaveLength(4);
    for (const [i, r] of rects.entries()) {
      expect(r.left).toBeGreaterThanOrEqual(i ? rects[i - 1].right : 0);
      expect(r.right).toBeLessThanOrEqual(width);
      expect(r.top).toBeLessThan(rects[0].bottom);
    }
    await page.getByRole('button', { name: 'Vista previa', exact: true }).click();
    await checkFit(page);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await expect(page.getByLabel('Cargo o rol')).toHaveValue('Asistente administrativa');
  });
}

test('zoom manual confinado al visor, reajuste y cambio de tamaño', async ({ page }) => {
  await openEditor(page, 320, 568);
  await page.getByLabel('Ver vista previa').click();
  const viewer = page.locator('.ed-preview-viewport');
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [812, 375],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await checkFit(page);
    for (let i = 0; i < 8; i++) await page.getByLabel('Aumentar zoom').click();
    const scrolled = await viewer.evaluate((el) => {
      el.scrollTo(el.scrollWidth, el.scrollHeight);
      const ancestors = [];
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)
          ancestors.push(p.className);
      }
      return { x: el.scrollLeft, y: el.scrollTop, ancestors };
    });
    expect(scrolled.ancestors).toEqual([]);
    expect(scrolled.y).toBeGreaterThan(0);
    if (width <= 375) expect(scrolled.x).toBeGreaterThan(0);
    await page.getByLabel('Ajustar al ancho').click();
    await checkFit(page);
  }
  await page.getByLabel('Volver a editar').click();
  await checkFit(page);
});

test('el enlace de salto oculto aparece con un área táctil suficiente al recibir foco', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.locator('.skip-link');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  expect((await skip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('la ubicación extensa y el contenido adicional se conservan dentro de la hoja', async ({
  page,
}) => {
  await openEditor(page, 1440, 900);
  await page.locator('.ed-sidebar').getByText('Experiencia laboral').click();
  await page.getByText('+ Agregar experiencia').click();
  await page.getByLabel('Cargo o rol').fill('Asistente');
  await page
    .getByLabel('Ubicación', { exact: true })
    .fill(
      'Centro de distribución del corredor industrial de la zona metropolitana de San Salvador, San Salvador Centro, El Salvador',
    );
  await page
    .getByLabel('Descripción breve')
    .fill('Registro de operaciones y seguimiento de inventarios. '.repeat(60));
  const sheet = page.locator('.ed-preview-doc');
  await expect(sheet.locator('article')).toContainText(
    'Registro de operaciones y seguimiento de inventarios.',
  );
  await checkFit(page);
  await expect
    .poll(() => sheet.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1);
  expect(await sheet.evaluate((el) => el.clientHeight)).toBeGreaterThan(1056);
});
