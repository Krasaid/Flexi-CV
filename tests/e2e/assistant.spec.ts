import { test, expect, type Page } from '@playwright/test';
const wizard = (page: Page) => page.getByRole('dialog', { name: 'Asistente de redacción' });
const button = (page: Page, name: string) =>
  wizard(page).getByRole('button', { name, exact: true });
const next = (page: Page) => button(page, 'Continuar').click();
const cv = (page: Page) => page.locator('.ed-preview-doc article');

async function start(page: Page) {
  await page.goto('/crear');
  await page.getByRole('button', { name: /Busco mi primer empleo/ }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByLabel('Nombres', { exact: true }).fill('Sara');
  const wizardLoaded = () =>
    page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some((r) => r.name.includes('AssistantWizard') && r.name.endsWith('.js')),
    );
  expect(await wizardLoaded()).toBe(false);
  await page.getByRole('button', { name: 'Ayudarme a redactar' }).click();
  await expect(wizard(page)).toBeVisible();
  expect(await wizardLoaded()).toBe(true);
}
async function select(page: Page, profile = /tienda familiar/, n = 1) {
  await wizard(page).getByRole('button', { name: profile }).click();
  await next(page);
  for (let i = 0; i < n; i++) await wizard(page).getByRole('checkbox').nth(i).check();
  await next(page);
}
async function review(page: Page) {
  await button(page, 'Ver propuestas').click();
  await wizard(page).getByRole('button', { name: 'Confirmar', exact: true }).first().click();
}
async function destination(page: Page) {
  await next(page);
  await wizard(page).getByLabel('Nombre del negocio').fill('Tienda Las Palmas');
  await next(page);
  await button(page, 'Ver resumen').click();
}
async function submit(page: Page, double = false) {
  const add = button(page, 'Agregar a mi currículum');
  if (double) await add.dblclick();
  else await add.click();
  await expect(wizard(page)).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: /Agregamos/ })).toBeVisible();
}

test('E2E-A01 · solo dos de tres actividades llegan al CV', async ({ page }) => {
  await start(page);
  await select(page, /tienda familiar/, 3);
  await review(page);
  await wizard(page).getByRole('button', { name: 'Confirmar', exact: true }).first().click();
  await expect(wizard(page)).toContainText('2 de 3 propuestas confirmadas');
  await destination(page);
  await submit(page);
  await expect(cv(page).locator('li')).toHaveText([
    'Atendí consultas sobre productos.',
    'Conté las existencias de productos.',
  ]);
  await expect(cv(page)).not.toContainText('Registré las ventas');
  await expect(cv(page)).not.toContainText('Atención al cliente');
  await page.reload();
  await expect(cv(page).locator('li')).toHaveCount(2);
  await expect(page.getByText('Tenés una experiencia sin terminar.')).toHaveCount(0);
});
test('E2E-A02 · proyecto académico con texto revisado', async ({ page }) => {
  await start(page);
  await select(page, /bachillerato/);
  await wizard(page).getByLabel('¿Cómo lo hacías?').fill('en un mapa');
  await button(page, 'Ver propuestas').click();
  await expect(wizard(page)).toContainText('Organicé los datos del proyecto en un mapa.');
  await button(page, 'Editar').click();
  await wizard(page)
    .getByLabel('Propuesta profesional')
    .fill('Organicé los datos en un mapa escolar.');
  await button(page, 'Confirmar').click();
  await next(page);
  await wizard(page).getByLabel('Nombre del proyecto').fill('Ríos de mi comunidad');
  await next(page);
  await submit(page);
  await expect(cv(page)).toContainText('Ríos de mi comunidad');
  await expect(cv(page).locator('li')).toHaveText(['Organicé los datos en un mapa escolar.']);
  await expect(page.getByLabel('Actividad 1', { exact: true })).toHaveValue(
    'Organicé los datos en un mapa escolar.',
  );
});
test('E2E-A03 · reanuda el paso y los detalles de cada respuesta', async ({ page }) => {
  await start(page);
  await select(page, /tienda familiar/, 2);
  await wizard(page).getByLabel('¿Cómo lo hacías?').last().fill('cada sábado');
  await button(page, 'Cerrar asistente').click();
  await button(page, 'Guardar y continuar después').click();
  await expect(page.getByText('Tenés una experiencia sin terminar.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(wizard(page).getByLabel('¿Cómo lo hacías?').last()).toHaveValue('cada sábado');
  await expect(wizard(page).getByLabel('¿Cómo lo hacías?').first()).toHaveValue('');
});
test('E2E-A04 · editar exige volver a confirmar', async ({ page }) => {
  await start(page);
  await select(page);
  await review(page);
  await button(page, 'Editar').click();
  await wizard(page).getByLabel('Propuesta profesional').fill('Atendí consultas en persona.');
  await next(page);
  await expect(wizard(page).getByRole('alert')).toContainText('Confirmá al menos una');
  await expect(wizard(page)).toContainText('0 de 1');
  await button(page, 'Confirmar').click();
  await next(page);
  await expect(wizard(page).getByLabel('Sección de destino')).toBeVisible();
});
test('E2E-A05 · amplía un registro existente sin sobrescribir logros ni descripción', async ({
  page,
}) => {
  await start(page);
  await select(page);
  await review(page);
  await destination(page);
  await submit(page);
  await page.getByLabel('Descripción breve').fill('Colaboración en vacaciones.');
  await page.getByRole('button', { name: 'Ayudarme a redactar' }).click();
  await select(page, /tienda familiar/, 2);
  await review(page);
  await button(page, 'Confirmar').click();
  await next(page);
  await wizard(page)
    .getByRole('combobox', { name: 'Registro', exact: true })
    .selectOption({ index: 1 });
  await next(page);
  await button(page, 'Ver resumen').click();
  await expect(wizard(page)).toContainText('coincidencias');
  await submit(page);
  await expect(cv(page)).toContainText('Colaboración en vacaciones.');
  await expect(cv(page).locator('li')).toHaveText([
    'Atendí consultas sobre productos.',
    'Conté las existencias de productos.',
  ]);
  await expect(page.getByLabel('Empresa o lugar')).toHaveCount(1);
});
test('E2E-A06 · doble clic produce una sola inserción', async ({ page }) => {
  await start(page);
  await select(page);
  await review(page);
  await destination(page);
  await submit(page, true);
  await page.reload();
  await expect(cv(page).locator('li')).toHaveCount(1);
  await expect(cv(page).getByText(/Tienda Las Palmas/)).toHaveCount(1);
});
test('E2E-A07 · descartar cancela el autoguardado', async ({ page }) => {
  await start(page);
  await select(page);
  await wizard(page).getByLabel('¿Cómo lo hacías?').fill('en el mostrador');
  await button(page, 'Cerrar asistente').click();
  await button(page, 'Descartar borrador').click();
  await expect(wizard(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ayudarme a redactar' })).toBeVisible();
  await expect(page.getByText('Tenés una experiencia sin terminar.')).toHaveCount(0);
});
test('E2E-A08 · voluntariado y habilidad explícita desde 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await start(page);
  await select(page, /Horas sociales/);
  await review(page);
  await next(page);
  await wizard(page).getByLabel('Nombre de la institución').fill('Centro Comunitario');
  await next(page);
  await wizard(page).getByRole('checkbox', { name: 'Registro de datos' }).check();
  await button(page, 'Ver resumen').click();
  await submit(page);
  await page.getByLabel('Ver vista previa').click();
  await expect(cv(page)).toContainText('Registré la asistencia de participantes.');
  await expect(cv(page)).toContainText('Registro de datos');
});
test('E2E-A09 · completa el recorrido sin red tras cargar el módulo', async ({ page, context }) => {
  await context.route(/^https:/, (route) => route.abort());
  await start(page);
  await context.setOffline(true);
  await select(page);
  await review(page);
  await destination(page);
  await submit(page);
  await expect(cv(page).locator('li')).toHaveText(['Atendí consultas sobre productos.']);
});
test('E2E-A10 · las respuestas no salen en URL, cabeceras ni cuerpo', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) =>
    requests.push([r.url(), JSON.stringify(r.headers()), r.postData() ?? ''].join(' ')),
  );
  await start(page);
  await button(page, 'Cerrar asistente').click();
  await page.getByLabel('Nombres', { exact: true }).fill('Privado6381');
  await page.getByLabel('Correo electrónico').fill('privado6381@example.com');
  await page.getByRole('button', { name: 'Ayudarme a redactar' }).click();
  await wizard(page)
    .getByRole('button', { name: /Otra experiencia/ })
    .click();
  await next(page);
  await button(page, 'Agregar otra actividad').click();
  await wizard(page).getByLabel('Otra actividad').fill('Preparé el taller privado6381');
  await next(page);
  await wizard(page).getByLabel('¿Cómo lo hacías?').fill('con material privado6381');
  await wizard(page).getByLabel('¿Qué resultado pudiste comprobar?').fill('Resultado privado6381');
  await review(page);
  await next(page);
  await wizard(page).getByLabel('Nombre del negocio').fill('Taller privado6381');
  await next(page);
  await submit(page);
  await expect(cv(page)).toContainText('Preparé el taller privado6381');
  expect(requests.join(' ')).not.toMatch(/privado6381/i);
});

test('un fallo de IndexedDB mantiene el resumen y permite reintentar sin duplicados', async ({
  page,
}) => {
  await start(page);
  await select(page);
  await review(page);
  await destination(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function (key) {
      if (this.name === 'assistantDrafts') {
        IDBObjectStore.prototype.delete = original;
        throw new DOMException('Error simulado', 'QuotaExceededError');
      }
      return original.call(this, key);
    };
  });
  await button(page, 'Agregar a mi currículum').click();
  await expect(wizard(page).getByRole('alert')).toContainText('Conservamos tus respuestas');
  await expect(cv(page).locator('li')).toHaveCount(0);
  await submit(page);
  await page.reload();
  await expect(cv(page).locator('li')).toHaveCount(1);
  await expect(page.getByText('Tenés una experiencia sin terminar.')).toHaveCount(0);
});

test('la sesión temporal permite crear, retomar y aplicar sin persistir las respuestas', async ({
  page,
}) => {
  await start(page);
  await button(page, 'Cerrar asistente').click();
  await page.getByLabel('Abrir ajustes').click();
  await page.getByLabel('Guardar datos localmente en este dispositivo').uncheck();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const req = indexedDB.open('flexicv_db');
          req.onsuccess = () => resolve(req.result);
        });
        const req = db.transaction('settings').objectStore('settings').get('app');
        db.close();
        return new Promise<boolean>((resolve) => {
          req.onsuccess = () => resolve(req.result.persistenceEnabled);
        });
      }),
    )
    .toBe(false);
  await page.goto('/crear');
  await page.getByText('Crear uno nuevo').click();
  await page.getByRole('button', { name: /Busco mi primer empleo/ }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Ayudarme a redactar' }).click();
  await expect(wizard(page)).toContainText('Sesión temporal');
  await select(page);
  await wizard(page).getByLabel('¿Cómo lo hacías?').fill('desde casa');
  await button(page, 'Cerrar asistente').click();
  await button(page, 'Guardar y continuar después').click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(wizard(page).getByLabel('¿Cómo lo hacías?')).toHaveValue('desde casa');
  await review(page);
  await destination(page);
  await submit(page);
  await expect(cv(page)).toContainText('desde casa');
  const data = await page.context().storageState({ indexedDB: true });
  expect(JSON.stringify(data.origins)).not.toContain('desde casa');
  expect(JSON.stringify(data.origins)).not.toContain('Tienda Las Palmas');
});

test('vuelve, guarda durante la edición y confirma la propuesta recuperada una vez', async ({
  page,
}) => {
  await start(page);
  await select(page, /tienda familiar/, 2);
  const step = async (title: string) => {
    await expect(wizard(page).getByRole('heading', { level: 2 })).toHaveText(title);
    await expect(wizard(page).locator('.as-body')).toBeFocused();
  };
  await step('Contanos cómo lo hiciste.');
  await button(page, 'Ver propuestas').click();
  await step('Así podría verse tu experiencia.');
  await button(page, 'Atrás').click();
  await step('Contanos cómo lo hiciste.');
  await button(page, 'Ver propuestas').click();
  await button(page, 'Descartar').last().click();
  await button(page, 'Editar').click();
  const phrase = 'Respondí consultas en español.';
  await wizard(page).getByLabel('Propuesta profesional').fill(phrase);
  await button(page, 'Cerrar asistente').click();
  await step('¿Querés continuar después?');
  await button(page, 'Guardar y continuar después').click();
  await expect(wizard(page)).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await step('Así podría verse tu experiencia.');
  await expect(wizard(page)).toContainText(phrase);
  await button(page, 'Confirmar').click();
  await next(page);
  await step('¿Dónde querés agregar esta información?');
  await wizard(page).getByLabel('Nombre del negocio').fill('Tienda Las Palmas');
  await next(page);
  await step('Revisá lo que vas a agregar.');
  await submit(page);
  await expect(cv(page).locator('li')).toHaveText([phrase]);
});
