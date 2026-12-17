# Progreso

## Estado actual

Fases 0, 1 y 2 implementadas. Base técnica verificada (tests, lint, check y build pasan).

## Fase 0 — Auditoría inicial

**Completado**
- Inspección del directorio: repo vacío (`/home/krasaid/Flexi-CV`, solo `.git`), sin commits previos.
- Entorno verificado: Node `v24.22.3`, npm `11.19.1`, Git `2.56.1`, Linux openSUSE Tumbleweed.
- Módulo `FlexiCV-Banco-v2` localizado en `~/Descargas/FlexiCV-Banco-v2/flexicv-banco/` y copiado a `resources/FlexiCV-Banco-v2/` (original preservado).
- Pruebas del módulo original ejecutadas antes de integrar: **12/12 pasan** (`npm test` en el módulo).
- Dependencias del módulo: `zod@4.6.7`, `typescript@5.9.3`.

## Fase 1 — Fundación del proyecto

**Completado**
- Proyecto Astro 5 (static) + React 19 + TypeScript strict inicializado manualmente.
- Tailwind CSS 4 configurado vía `@tailwindcss/vite`.
- ESLint (flat config) + Prettier + eslint-plugin-astro configurados.
- Vitest + Testing Library + jsdom + fake-indexeddb configurados.
- Playwright configurado (`playwright.config.ts`, E2E pendiente de implementar en fase 7).
- Estructura modular creada (`components/`, `features/`, `domain/`, `infrastructure/`, `stores/`, etc.).
- Sistema de diseño base: tokens CSS Nexbytes, estilos globales, layout base, favicon/manifest/robots.
- `.env.example`, `firebase.json` (hosting estático, headers de cache/seguridad), `.gitignore`.
- Banco v2 integrado en runtime: `src/data/banco-cv-es-SV.v2.json`, `src/infrastructure/catalog/banco.ts`, `src/infrastructure/catalog/catalogo.ts`.
- Página mínima de verificación (`/`) con isla React que prueba Astro+React+Tailwind+persistencia+Banco.
- Documentación base creada (README, AGENTS, CONTRIBUTING, ROADMAP, docs/*).

**Decisiones**
- Se usó **Zod 4** en el proyecto (en lugar de Zod 3) para mantener compatibilidad directa con el módulo Banco v2 original.
- Se agregó `@types/node` para tipado de configs (vitest/playwright/astro).
- `z.iso.datetime()` (API Zod 4) en lugar de `z.string().datetime()` deprecado.

## Fase 2 — Dominio y persistencia

**Completado**
- `src/domain/schemas/resume.schema.ts`: modelo completo (PersonalInfo, WorkExperience, Education, Project, Skill, Language, Certification, VolunteerExperience, Reference, AdditionalSection, ResumeProfile) + validación de exportación + fechas parciales + comparación de rangos permisiva.
- `src/domain/schemas/resume-version.schema.ts`: ResumeVersion (plantilla, tamaño, orden/secciones ocultas, overrides, apariencia).
- `src/domain/schemas/settings.schema.ts`, `assistant-draft.schema.ts`, `backup.schema.ts`.
- `src/domain/models/resume-factory.ts`: factories (perfil vacío, bundle, secciones, muestra ficticia).
- Dexie `flexicv_db` con tablas: `profiles`, `resumeVersions`, `settings`, `assets`, `assistantDrafts`, `snapshots`.
- Repositorios: perfiles, versiones, settings, borradores asistente, assets.
- Servicio de backup JSON: exportar/validar/importar (Zod) + tamaño máximo + manejo de File.text/FileReader.
- Store Zustand con hidratación, autosave debounce (800ms), protección out-of-order en repositorio (`updatedAt`), modo sin persistencia, borrado total local.
- Pruebas: 32 tests pasando (4 archivos) cubriendo esquema, versión, banco integrado y persistencia/backup.

## Validaciones ejecutadas

Ejecutadas el 2026-12-17 en este entorno:

- `npm run test` ✅ 4 archivos, 32 tests aprobados.
- `npm run lint` ✅ sin errores.
- `npm run check` ✅ `astro check` + `tsc --noEmit` (0 errores, 0 warnings).
- `npm run build` ✅ build estático correcto (1 página).

## Problemas conocidos / limitaciones

- La página `/` es una **pantalla de verificación técnica**, no la landing final.
- El bundle de la demo carga store+Dexie+Zod+banco en cliente (~70 KB gzip del chunk de demo + 67 KB gzip de React client). La landing real de fase 3 debe ser mayormente estática y separar el editor.
- Warnings de Rollup por comentarios `@__PURE__` dentro de Zod (dependencia externa); no afectan el build.
- No se instaló `pdfmake`/`pdfjs-dist` (planificado para fases 5-6).
- Playwright configurado pero sin pruebas E2E aún.
- No hay service worker/PWA real aún (solo manifest).
- Hay avisos de `npm audit` por dependencias transitivas; no se aplicó `audit fix --force` para evitar cambios rompientes.

## Siguientes tareas (Fase 3)

- Construir landing page real (`/`) según especificación.
- Crear onboarding (`/crear`) con las 4 opciones y manejo de borrador existente.
- Crear editor (`/editor`) con layout 3 paneles (desktop) y flujo por pasos (móvil).
- Implementar componentes UI base (Button, Input, Textarea, Select, Modal, Toast, etc.).
- Conectar formularios del editor al store/autosave.
- Agregar navegación entre secciones y estado de guardado visible.
