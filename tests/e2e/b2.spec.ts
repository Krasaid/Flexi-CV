import { test, expect, chromium, firefox, webkit, type BrowserType, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const OUT = 'test-results/FlexiCV-6.8-B2';
const engines: Array<[string, BrowserType]> = [
  ['chromium', chromium],
  ['firefox', firefox],
  ['webkit', webkit],
];
const WIDTHS = [320, 390, 420, 421];
const backupPath = resolve('test-results/FlexiCV-6.8-B1/evidencia/chromium-390/respaldo.json');

async function openEditor(page: Page) {
  await page.goto('/crear');
  await page.getByRole('button', { name: 'Importar respaldo JSON' }).waitFor();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Importar respaldo JSON' }).click(),
  ]);
  page.once('dialog', (d) => d.accept());
  await chooser.setFiles(backupPath);
  await expect(page).toHaveURL(/\/editor\/?$/);
}

for (const [name, type] of engines) {
  test(`guardado visible ${name} a 320, 390, 420 y 421 px`, async ({ baseURL }) => {
    test.setTimeout(120000);
    const browser = await type.launch();
    try {
      for (const width of WIDTHS) {
        const context = await browser.newContext({ baseURL, viewport: { width, height: 720 }, locale: 'es-SV' });
        const page = await context.newPage();
        await openEditor(page);
        const text = page.locator('.ed-save-text');
        await expect(text).toBeVisible();
        const box = await text.boundingBox();
        expect(box && box.width).toBeGreaterThan(0);
        mkdirSync(OUT, { recursive: true });
        await page.screenshot({ path: `${OUT}/guardado-${name}-${width}.png` });
        writeFileSync(
          `${OUT}/guardado-${name}-${width}.json`,
          JSON.stringify({ engine: name, width, visible: true, textWidth: box?.width }, null, 2),
        );
        await context.close();
      }
    } finally {
      await browser.close();
    }
  });
}
