# Progreso

## Estado actual

Fase 6.9B (preparación para producción en Firebase Hosting, sin despliegue) ejecutada. Ver [PRODUCTION.md](PRODUCTION.md). La fase 6.9A (rescate de respaldo parcial) queda verificada por código/pruebas y por el control `verificar-rescate.mjs` (6.8 falla como esperado; evidencia 6.9A pasa para chromium/firefox/webkit).

## Fase 6.9B — Preparación para producción (sin despliegue)

**Completado (2026-12-19)**
- Auditoría de dependencias (`npm audit` / `--omit=dev`): 11 vulnerabilidades transitivas (toolchain Astro/Vitest), sin fix compatible sin salto mayor; se documentó impacto real (sitio estático, sin SSR). Actualización compatible aplicada: `react-hook-form` 7.93.0→7.94.0. Se revirtió prueba de bump de `@playwright/test` (requería binario no presente). Sin `--force`.
- Privacidad verificada: sin envío de datos del CV; fetches solo a assets locales y catálogo público opcional (config de build, sin credenciales/datos personales). Política actualizada (fecha de revisión 19/12/2026).
- `firebase.json`: `dist` público, sin rewrite SPA, `cleanUrls`, MIME explícito para `.mjs`, caché immutable para assets versionados, no-cache para HTML/manifest, cabeceras de seguridad compatibles con PDF.js/workers/blob. Probado con emulador de Hosting (200 /, 200 /crear, 404 ruta inexistente, mjs `text/javascript`).
- Rendimiento: landing ~102.8 KB gzip inicial (bajo 300 KB). PDF.js/pdfmake siguen bajo demanda.
- Integridad: detectadas eliminaciones tracked de `resources/FlexiCV-Banco-v2/` (runtime usa copia integrada) y activos públicos sin seguimiento; `dist` limpio. Sin cambios de identidad visual.
- Validación: `check`/`lint`/`test` (102) / `build` OK. E2E Chromium 54 passed (2 fallos son lanzamientos firefox/webkit por binario/deps del host; Firefox pasa con `PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers`; WebKit bloqueado por dependencias de sistema). Auditoría visual ejecutada (ver reporte).

**Pendiente/decisión**
- Definir restauración/versionado de `resources/FlexiCV-Banco-v2/` y seguimiento de assets públicos.
- Planificar salto mayor Astro/Vitest en fase separada.

## Fase 6.7 — Depuración de visor PDF, inspector ATS y recorridos reales

### Verificación independiente del 18 de diciembre de 2026

**Incidente P0 con causa original sin confirmar.** Las capturas históricas llamadas «antes» ya muestran lectura correcta. Falta la primera excepción del entorno afectado. En `HEAD` el visor verificaba el MIME. La validación actual del cuerpo del worker está en `PdfReview.tsx`. Las variantes legacy y la huella alternativa ya estaban en el árbol al comenzar esta verificación.

- El worker con respuesta HTML ya no produce «0 de 0», un hallazgo ni once filas sin evaluar. Se libera la tarea de extracción independiente y su API se carga bajo demanda. La descarga se conserva al fallar el visor. En Chromium y Firefox se recuperó el mismo archivo sin navegar.
- Se corrigieron la exportación durante el autoguardado, el alta parcial cuando falla la versión inicial, la visibilidad móvil del estado temporal y el año que se agregaba al elegir solo un mes. Los dos respaldos de prueba recuperaron los datos exactos tras importar y recargar en contextos limpios.
- Pasaron `check`, `lint`, 98 pruebas de Vitest, el build estático de cuatro rutas y 52 E2E de Chromium sin reintentos. Incluyen 28 casos de `pdf.spec.ts` y las pruebas ATS. La auditoría produjo 183 capturas en 11 tamaños sin hallazgos ni fallos de recursos. Las comprobaciones específicas de PDF y ATS están en Playwright.
- El paquete `test-results/FlexiCV-Estabilidad-6.7.zip` reúne el informe, la matriz U01–U12, los resultados y las evidencias sintéticas. Se conserva la carpeta anterior `test-results/estabilidad/`.

### Antecedentes de la implementación inicial

- Se incorporaron PDF.js legacy y el respaldo de SHA-256 en `src/utils/sha256.ts` para entornos sin `crypto.subtle`. La atribución del incidente a una expresión regular que rechazaba la licencia no se pudo corroborar.
- Hallazgo P1 de U10 corregido: si IndexedDB falla al crear el currículum, el store conserva el perfil en memoria (sesión temporal), el editor muestra «Sesión temporal» sin declarar guardado falso y «Exportar respaldo» genera el JSON desde memoria.
- Prueba de regresión en `tests/integration/persistence.test.ts`; patrón de la prueba E2E de PDF actualizado al nombre real del módulo legacy (`pdf.<hash>.mjs`).
- Evidencias antes/después e informe de hallazgos por severidad en `test-results/estabilidad/` (`INFORME.md`, `antes-*.png`, `despues/`).

**Archivos modificados**
- `src/domain/services/pdf-extractor.ts`, `src/features/pdf/PdfReview.tsx`, `src/utils/sha256.ts` (nuevo), `src/stores/resume-store.ts`, `src/features/editor/EditorApp.tsx`, `src/infrastructure/storage/backup-service.ts`.
- `tests/e2e/pdf.spec.ts`, `tests/integration/persistence.test.ts`, `docs/PROGRESS.md`.

**Resultados informados antes de la verificación independiente**
- `npm run check`: 0 errores.
- `npm run lint`: sin errores.
- `npm run build`: correcto.
- `npm run test`: 96/96.
- `npm run test:e2e`: 42/42.

## Fase 6.6 — Consolidación de identidad visual

**Completado**
- Recursos copiados desde `resources/FlexiCV-Identidad-Web/public/` a `public/`: `favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `brand/` (`simbolo.svg`, `flexicv.svg`, `flexicv-nav.svg`, `flexicv-nav-claro.svg`, `flexicv-con-lema.svg`, `documento.svg`, `flexicv-social.png`) e `icons/` (`favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`).
- Componentes de integración `src/components/shared/Iconos.astro` y `src/components/shared/Marca.astro` usados en `BaseLayout.astro` y en las páginas Astro; `theme-color` actualizado a `#EEF7EE` y manifest con los tres iconos nuevos (`any` 192/512 y `maskable` 512).
- Metadatos sociales en `BaseLayout.astro`: Open Graph y Twitter Card con `og:image` `brand/flexicv-social.png` (1200×630) resuelta con `Astro.site`, más URL canónica y descripción.
- Navegación con marca sin lema en portada (cabecera y pie), privacidad, onboarding y editor; en el editor se reemplazó la inicial «F» por `brand/simbolo.svg` a 36×36; se eliminaron las iniciales y estilos asociados. Los enlaces conservan su `aria-label` y las imágenes llevan `alt=""` para no duplicar el nombre accesible.
- No se modificó la exportación ni las plantillas del currículum: no se agregaron logotipos ni marcas de agua al PDF (la prueba E2E de PDF sigue verificando que el texto exportado no contenga «Nexbytes» ni «Flexi CV»).
- Capturas antes/después en `test-results/identidad/antes/` y `test-results/identidad/despues/` (portada, onboarding, editor y privacidad a 390×844 y 1440×900; además `favicon-claro.png` y `favicon-oscuro.png`).

**Archivos modificados**
- `src/layouts/BaseLayout.astro`, `src/pages/index.astro`, `src/pages/privacidad.astro`, `src/features/onboarding/OnboardingApp.tsx`, `src/features/editor/EditorApp.tsx`.
- `public/favicon.svg`, `public/manifest.webmanifest`; nuevos recursos en `public/brand/`, `public/icons/`, `public/favicon.ico` y `public/apple-touch-icon.png`. Los SVG horizontales `public/brand/flexicv.svg` y `public/brand/flexicv-con-lema.svg` incorporan `max-width:100%;height:auto` para renderizarse completos sin desbordar en pantallas de 1000 px.
- Nuevos `src/components/shared/Iconos.astro` y `src/components/shared/Marca.astro`.
- Documentación: `docs/PROGRESS.md` y `docs/UI_AUDIT.md`.

**Validación**
- `npm run check`: 0 errores, 0 advertencias, 0 sugerencias.
- `npm run lint`: sin errores.
- Vitest: 95/95. E2E: 41/41. PDF: 18/18. `npm run build`: 4 páginas estáticas.
- `npm run audit:visual`: 183 capturas, 0 hallazgos, 0 fallos de recursos.
- Medición en navegador a 390 y 1440 px: sin desborde horizontal, imágenes de marca cargadas y enlaces de marca con área táctil de 44 px o más; favicon legible sobre fondo claro y oscuro.

## Fase 6.5 — Rediseño visual Guía Cercana

**Completado**
- Sistema visual y tipografías: paleta verde tinta `#145546`, verde menta `#EEF7EE`/`#D8EFE5`, acento durazno `#FFB687`, radios ampliados y sombras suaves; fuentes locales DM Sans (400/700) y Fraunces itálica, preloader y licencias OFL en `public/licenses/` (se eliminó la dependencia de Google Fonts).
- Portada (`src/pages/index.astro`): hero Guía Cercana con demostración interactiva sin React (casillas, tarea personalizada y frase generada localmente), menú móvil, secciones de beneficios, pasos, plantillas ampliables, privacidad, FAQ y CTA final.
- Onboarding (`OnboardingApp.tsx`): layout a dos columnas, barra de progreso, tarjetas de objetivo con selección accesible y estado guardado con la misma piel.
- Editor (`EditorApp.tsx`): navegación lateral verde, barra móvil, botones pill, visor con fondo menta y progreso con token primario; se preservan guardado, zoom, asistente y PDF.
- Asistente y PDF: `wizard.css`, `entry.css` y `pdf.css` adaptados a los tokens (diálogos redondeados, estados de éxito/problema/sugerencia en verde, rojo y durazno) sin cambios de comportamiento.
- Privacidad (`privacidad.astro`) reescrita con la misma identidad visual y tarjetas numeradas.
- Accesibilidad y rendimiento: portada de 9,1 KB gzip en JS/CSS referenciados, fuentes locales verificadas con `document.fonts`, objetivos táctiles ≥44 px y `prefers-reduced-motion` respetado.
- Auditoría visual rectificada el 18 de diciembre de 2026: la corrida previa había dejado 57 hallazgos automáticos (32 desbordes decorativos de `sol.svg`/`fondo.svg` y 17 `legend.sr-only` clasificados como falsos positivos con mediciones, más 7 mediciones del enlace «Nexbytes» del pie de 55×17 px). Se corrigió el área táctil del enlace a 44 px, se ajustó el auditor para no marcar desbordes decorativos ni `sr-only` y la corrida final quedó en 183 capturas, 0 hallazgos y 0 fallos de recursos.
- Pruebas y auditoría ejecutadas sobre el resultado final: Vitest 95/95, E2E 41/41 (incluye la nueva regresión del área táctil del pie), PDF 18/18, `npm run check`, `npm run lint`, `npm run build` y `npm run audit:visual` con 0 hallazgos.
- Capturas comparativas antes/después en `test-results/ux-6.5/` (10 por estado: portada, onboarding, editor, asistente y PDF en escritorio y móvil) y paquete final `test-results/FlexiCV-UX-Review-V1.tar.gz`.

**Decisiones**
- La demo de portada se mantiene en HTML/TypeScript plano (sin React) para no cargar el editor en la portada.
- Se conservaron los nombres accesibles usados por las pruebas E2E existentes; solo cambió el CTA de la portada y se actualizó `tests/e2e/smoke.spec.ts`.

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

## Fase 3 — Interfaz inicial (implementada)

**Completado**
- Landing real en `/` (Astro estático, sin hidratación React). Secciones: navbar, hero, beneficios, cómo funciona, primer empleo (ejemplo orientativo), plantillas, privacidad, FAQ, CTA final, footer.
- Modal de ejemplo (datos ficticios) y modal de vista previa de plantillas en landing (JS inline mínimo).
- Onboarding `/crear` (React island): 4 opciones (primer empleo, experiencia, cambio de profesión, importar respaldo), detección de borrador existente, continuar/crear nuevo/importar, orden de secciones sugerido por perfil, creación solo al confirmar.
- Editor `/editor` (React island): barra superior, sidebar desktop, navegación móvil (drawer + barra inferior), secciones editables conectadas a store, vista previa HTML real (Harvard/Minimal, Carta/A4), personalización (plantilla/formato/secciones visibles/foto toggle), configuración (export/import JSON, persistencia local, eliminar actual/todo).
- Formularios conectados al store para: datos personales, perfil profesional, experiencia, educación, proyectos, habilidades, idiomas, certificaciones, voluntariado, referencias, información adicional.
- Autosave: flush inmediato (`flushPendingSave`) + listeners `visibilitychange`/`pagehide` + flush al navegar entre secciones/enlaces internos.
- Página `/privacidad` con comportamiento real.
- Estilos globales actualizados a paleta solicitada; estilos de preview CV (Harvard/Minimal).

**Validaciones Fase 3**
- `npm run test` ✅ 32/32 tests existentes pasan.
- `npm run lint` ✅
- `npm run check` ✅ (0 errores)
- `npm run build` ✅ (4 páginas: `/`, `/crear`, `/editor`, `/privacidad`)
- `npm run test:e2e` (Playwright/Chromium) ✅ 3/3 aprobadas (`tests/e2e/smoke.spec.ts`): landing→crear, crear→editor+persistencia real tras recarga (verifica valor y conteo de perfiles en IndexedDB=1), y landing sin chunks del editor/onboarding.

**Problemas conocidos / pendientes**
- El editor concentra mucha lógica en `EditorApp.tsx` (funcional, pero conviene modularizar en Fase 4).
- La foto tiene toggle y campo en modelo, pero no hay flujo completo de carga/preview de imagen en UI (queda para mejora posterior).
- No hay PWA/service worker final, no hay PDF/ATS (fases siguientes).
- Chunks del editor/onboarding son pesados (incluyen React/Zod/Dexie) pero no se cargan en la landing.
- `npm audit` muestra vulnerabilidades transitivas (sin `--force`).
## Fase 3.6 — Validación definitiva

- Se corrigieron la vista dividida y completa, el ajuste de la hoja, el zoom, el menú de secciones, la navegación móvil y los desbordes confirmados. Se comprobó la conservación de los datos al editar y al recargar.
- Pasaron `check`, `lint`, 32 pruebas unitarias y de integración, el build de 4 rutas y 10 pruebas E2E en Chromium.
- La auditoría final cubrió 92 capturas en 11 resoluciones sin hallazgos abiertos. Las medidas del visor y el análisis de los 13 P1 anteriores están en [UI_AUDIT.md](UI_AUDIT.md) y `test-results/visual-audit/reports/summary.json`.
- El paquete `FlexiCV-Visual-Review-V3.tar.gz` reúne 15 capturas y ambos informes.

## Fase 4 — Redacción guiada

Al inicio se verificaron las cuatro rutas estáticas, las 32 pruebas de Vitest y las 10 de Chromium. La auditoría de referencia generó 92 capturas en 11 resoluciones sin hallazgos. Se mantuvo el trabajo local previo, incluido el paquete V3.

El asistente combina preguntas del Banco v2 con actividades libres. Permite editar y confirmar cada frase, retomar varios borradores por perfil, elegir habilidades y crear o ampliar registros conservando el contenido anterior. Protege el CV ante doble clic, revisiones desactualizadas, fallos de escritura y eliminación del perfil. El modo temporal mantiene el editor en memoria al salir del onboarding.

### Archivos de la fase

- Creado en `src/features/assistant/` — `AssistantWizard.tsx`, `wizard.css`, `components/AssistantEntryCard.tsx`, `components/entry.css`, `hooks/useAssistantDraft.ts`, `steps/Activities.tsx`, `steps/Review.tsx`, `steps/Destination.tsx`, `services/assistant-service.ts`, `services/assistant-mapping.ts` y `services/assistant-draft-service.ts`.
- Integración en `src/features/editor/EditorApp.tsx`, `src/features/editor/ResumePreview.tsx` y `src/features/onboarding/OnboardingApp.tsx`.
- Cambios en `src/domain/schemas/assistant-draft.schema.ts`, `src/domain/schemas/resume-version.schema.ts`, `src/infrastructure/catalog/banco.ts`, `src/infrastructure/database/assistant-draft-repository.ts` y `src/stores/resume-store.ts`.
- Nuevas pruebas en `tests/unit/assistant.test.ts`, `tests/integration/assistant.test.ts` y `tests/e2e/assistant.spec.ts`. Ampliados `tests/e2e/smoke.spec.ts` y `scripts/visual-audit.mjs`.
- Nuevo manual en `docs/ASSISTANT.md`. Actualizados `AGENTS.md`, `README.md`, `ROADMAP.md` y los documentos de arquitectura, datos, pruebas, progreso y auditoría visual.

### Validación

Se completaron el chequeo de 51 archivos y ESLint sin diagnósticos, 50 pruebas de Vitest y 22 recorridos de Playwright. El build conserva las cuatro páginas. La portada incluye un único script de 999 bytes con gzip. Vite informó 14,08 kB para el asistente bajo demanda, 19,89 kB para el módulo principal del editor, 3,45 kB para onboarding, 66,06 kB para el cliente React y 67,45 kB para el módulo compartido de respaldo, todos con gzip. Rollup retiró anotaciones de pureza de Zod durante el build.

### Próxima fase

Las actividades confirmadas ya usan `achievements` en los tres tipos de registros. Para la fase 5 habrá que conservar este mismo contenido, orden y visibilidad al paginar ambas plantillas en Carta y A4. El visor actual sigue siendo HTML. No se agregaron dependencias de PDF, ATS ni PWA.

## Evidencia final de la fase 4

La auditoría produjo 183 capturas en 11 resoluciones sin hallazgos ni fallos de recursos. Las 91 nuevas están en `FlexiCV-Assistant-Review-V1.tar.gz` junto al informe completo. Las medidas y el alcance se documentan en [UI_AUDIT.md](UI_AUDIT.md).

## Fase 5 — Revisión y descarga de PDF

La línea base se verificó antes de integrar la exportación. Pasaron 50 pruebas de Vitest, 22 de Playwright y las cuatro rutas estáticas. La auditoría produjo 183 capturas en 11 resoluciones sin hallazgos. Se conservaron los cambios locales previos, Astro 5.18.2 y la arquitectura estática.

- Se agregó `src/domain/services/visible-resume.ts` para ordenar y filtrar el contenido de HTML y PDF. El modelo aplica la selección por ID, textos de la versión, visibilidad, fechas parciales y viñetas manuales o confirmadas.
- `src/infrastructure/pdf/` contiene la maquetación de Harvard Classic y Minimal, las fuentes, la resolución de fotos locales, la generación y la descarga. Se instalaron pdfmake 0.3.16, pdfjs-dist 6.5.438 y los tipos de pdfmake 0.3.6. Se publicó la licencia local de Liberation y se incluyó la extensión mjs en la configuración de caché estática de Hosting.
- `src/features/pdf/` ofrece acciones directas, navegación, zoom y selección de texto. La descarga reutiliza el Blob revisado. El cambio de contenido, versión o modo lo invalida. Se corrigió la reapertura sin red mediante la reutilización del código del worker en memoria.
- Se adaptaron `EditorApp.tsx` y `ResumePreview.tsx`. Se conserva la escala del visor HTML. El repositorio ya admitía fotografías de respaldos, pero carecía de cargador. La exportación resuelve la imagen asociada o solicita autorización para omitirla si falla.
- Las pruebas de `tests/unit/pdf.test.ts`, `tests/integration/pdf.test.ts` y `tests/e2e/pdf.spec.ts` incluyen extracción desde disco, selección, concurrencia y fallos. El comando `npm run test:pdf` ejecuta el subconjunto de Playwright.

### Resultado sobre el código definitivo

Pasaron `check` (63 archivos), `lint`, 59 pruebas de Vitest y 36 E2E, incluidas las 14 del PDF. El build estático generó cuatro rutas. El caso de primer empleo a 375 px conservó las dos actividades confirmadas, incluida la editada, exactamente una vez. Coincidieron los SHA-256 del mensaje al worker y la descarga. Se abrieron con PDF.js los documentos descargados y se contrastaron con pdftotext las cuatro combinaciones. La inspección de las páginas renderizadas verificó continuidad en el documento de tres páginas.

El JavaScript de la landing sigue en 999 bytes con gzip. El módulo principal del editor pasó de 19,89 a 23,16 kB con gzip. El generador bajo demanda mide 868,39 kB en disco y 323,04 kB con gzip. Vite advierte de ese tamaño y se mantienen las dos advertencias previas de Rollup sobre Zod. El recorrido local transfirió 189.654 bytes en la portada con sus fuentes de interfaz, 149.774 en la creación, 27.568 al abrir el editor con recursos compartidos ya cargados, 1.087.862 en la primera descarga Harvard y 517.257 adicionales al revisar. La reapertura en la misma pestaña no requirió solicitudes HTTP.

Quedan fuera del alcance los dispositivos físicos, otros motores, la instalación sin conexión garantizada y el inspector ATS. El contrato reutilizable de generación y lectura se describe en [PDF.md](PDF.md).

La auditoría final del 17 de diciembre de 2026 a las 23:49:44 de El Salvador conservó los 183 escenarios en 11 resoluciones, con 0 hallazgos y 0 fallos de recursos. Las 77 mediciones de la hoja cumplieron el ajuste. El paquete verificado `test-results/FlexiCV-PDF-Review-V1.tar.gz` contiene 50 archivos y su informe queda también en `test-results/pdf-review/INFORME.md`.

## Fase 6 — Inspector ATS

Se implementó el inspector ATS local descrito en [ATS.md](ATS.md): `src/domain/services/ats-diagnostic.ts` (reglas puras), integración en `src/features/pdf/PdfReview.tsx` y extracción con preservación de saltos de línea en `src/domain/services/pdf-extractor.ts`.

La verificación integral usó los cinco PDF de control externos de `tests/fixtures/FlexiCV-ATS-Control/`: el verificador independiente dio 5/5 y la suite de integración ejecutó los casos A–E contra el extractor y el motor de producción (A sin hallazgos, B texto faltante, C correo truncado, D orden de secciones con excepción deliberada y E viñeta duplicada). El E2E del revisor contrasta el SHA-256 de la descarga con el archivo guardado. Pasaron `check`, `lint`, 95 pruebas de Vitest, 38 E2E (16 del PDF) y la auditoría visual con 183 capturas y 0 hallazgos. Las evidencias están en `test-results/ats-review/` y en el paquete `test-results/FlexiCV-ATS-Review-V1.tar.gz`.

Quedan para fases siguientes: PWA/lanzamiento y las ampliaciones listadas en ATS.md.

## Fase 6.8 — Cierre de compatibilidad B2

Auditoría externa del paquete B2 (`resources/FlexiCV-6.8-Cierre/REVISION.md`) y cierre focalizado (`OPENCODE.md`). ZIP original de B2 conservado (`test-results/FlexiCV-Compatibilidad-6.8.zip`); carpeta de entrega nueva `test-results/FlexiCV-6.8-Cierre/` con informe (`INFORME.md`), matriz (`MATRIZ.txt`), manifiesto (`SHA256SUMS`), evidencias y pruebas reproducibles (`pruebas/*.ts`). ZIP nuevo verificado: `test-results/FlexiCV-Compatibilidad-6.8-Cierre.zip`.

- **Guardado en móviles**: confirmado visible a 320/390/420/421 px en Chromium, Firefox y WebKit (corrección de `EditorApp.tsx` de B1 verificada sobre el build; `tests/e2e/b2.spec.ts`).
- **Hallazgo ATS**: la atribución de B2 era errónea. Es la regla legítima `registro-incompleto` (falta puesto en Experiencia laboral), no una sugerencia editorial; motor y UI coinciden. Completar el cargo elimina el hallazgo y el reanálisis coincide con el PDF descargado. Regla conservada; informe corregido.
- **Recuperación WebKit**: causa raíz era ejecutar como worker la respuesta HTML 200 del worker real. Corregido en `src/domain/services/pdf-extractor.ts` (`loadPdfWorker` valida respuesta, cachea Blob y publica Blob URL) y `src/features/pdf/PdfReview.tsx`. Recuperación verificada sin excepciones en los tres motores, con huella de descarga igual al visor y a la versión vigente.
- **Respaldos**: verificado con dos versiones y foto sintética (exportar, importar en contexto limpio, recargar, asociaciones y sin duplicados), rescate por `QuotaExceededError` (aviso claro, detalle técnico plegado, incluye última edición, omite fotos y versiones adicionales, registrado expresamente) e importación cancelada conserva el original. Bug real corregido en `src/infrastructure/storage/backup-service.ts`: la conversión del `dataUrl` dentro de la transacción Dexie invalidaba toda importación con foto; ahora se prepara antes de la transacción.
- **Verificación sobre el código definitivo**: check 0/0/0, lint limpio, 98/98 Vitest, build completo, 55/55 E2E, audit:visual 183 capturas y 0 hallazgos, verificador oficial 6/6 filas APROBADAS (1 hallazgo ATS informativo por fila).
