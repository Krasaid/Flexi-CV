# Pruebas

## Comandos

```bash
npm run test         # Vitest (unit + integración)
npm run check        # Astro check + TypeScript
npm run lint         # ESLint
npm run build        # Build estático
npm run test:e2e     # Playwright (cuando haya E2E y build)
```

## Cobertura actual (fase 2)

- **Unitarias**: esquema de CV (fechas parciales, Unicode, validación borrador/exportación, URLs seguras), esquema de versión, banco v2 integrado.
- **Integración**: persistencia Dexie con `fake-indexeddb` (guardar/recuperar, protección out-of-order, settings, export/import JSON, rechazo de backups inválidos).

## E2E

Playwright está configurado (`playwright.config.ts`) para pruebas en `tests/e2e/`. Se implementarán en fases posteriores (flujo editor/PDF/ATS).

## Convenciones

- No deshabilitar pruebas para "pasar".
- Probar validaciones Zod con casos válidos e inválidos.
- Para cambios de persistencia, incluir prueba de integración.
