import { test, expect } from '@playwright/test';

test('landing carga y navega a crear', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Empecemos por lo que/i })).toBeVisible();

  // Hay dos CTAs hacia /crear; usamos el del hero.
  await page.locator('.hero-actions').getByRole('link', { name: /Empezar con la guía/i }).click();
  await expect(page).toHaveURL(/\/crear\/?$/);
  await expect(page.getByRole('heading', { name: /Empecemos por conocerte/i })).toBeVisible();
});

test('crear permite iniciar editor y persistir datos', async ({ page }) => {
  await page.goto('/crear');

  await page.getByRole('button', { name: /Busco mi primer empleo/i }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page).toHaveURL(/\/editor\/?$/);

  // "Datos personales" aparece en sidebar/drawer/barra; el encabezado de sección es único.
  const main = page.locator('#contenido-editor');
  await expect(main.getByRole('heading', { name: 'Datos personales', level: 1, exact: true })).toBeVisible();

  const nombres = page.getByLabel('Nombres', { exact: true });
  const apellidos = page.getByLabel('Apellidos', { exact: true });
  await nombres.fill('Ana');
  await apellidos.fill('Prueba');

  // Esperar confirmación real de autoguardado (debounce 800ms + escritura IDB).
  const saveStatus = page.getByRole('banner').getByText('Guardado en este dispositivo', { exact: false });
  await expect(saveStatus).toBeVisible({ timeout: 5000 });

  await page.getByRole('link', { name: 'Ir al inicio de Flexi CV' }).click();
  await page.locator('.hero-actions').getByRole('link', { name: /Empezar con la guía/i }).click();
  await page.getByRole('button', { name: 'Continuar mi currículum' }).click();
  await expect(nombres).toHaveValue('Ana');
  await page.locator('.ed-sidebar').getByText('Educación').click();
  await expect(main.getByRole('heading', {name:'Educación',level:1})).toBeVisible();
  await expect(saveStatus).toBeVisible();
  await page.reload();
  await expect(saveStatus).toBeVisible();

  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Ana');
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('Prueba');

  // Confirmar que no se creó un perfil duplicado.
  const profileCount = await page.evaluate(async () => {
    const req = indexedDB.open('flexicv_db');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const count = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readonly');
      const store = tx.objectStore('profiles');
      const r = store.count();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return count;
  });
  expect(profileCount).toBe(1);
});

test('landing no carga chunks del editor', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const editorChunks = requests.filter((u) =>
    u.includes('EditorApp') || u.includes('AssistantWizard') || u.includes('backup-service') || u.includes('OnboardingApp'),
  );
  expect(editorChunks).toEqual([]);
});

test('enlace Nexbytes del pie tiene área táctil de 44 px en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const link = page.locator('.footer-brand p a', { hasText: 'Nexbytes' });
  const box = await link.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
});
