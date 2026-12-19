# Producción (fase 6.9B)

Preparación para Firebase Hosting **sin despliegue**. Fecha de revisión: 2026-12-19.

## 1. Dependencias

Comandos ejecutados:
- `npm audit --omit=dev`
- `npm audit`
- `npm audit fix --dry-run` (sin `--force`)
- `npm outdated`

Resultado (tras actualización compatible): **11 vulnerabilidades** (1 low, 4 moderate, 3 high, 3 critical). `npm audit fix --dry-run` no propone correcciones compatibles; las correcciones ofrecidas requieren `--force` y saltos mayores (Astro 7 / Vitest 5).

| Paquete (vía) | Sev. | Impacto real en este proyecto | Estado |
|---|---|---|---|
| `astro@5.18.2` (XSS/slot/script, image endpoint, base-path bypass) | high/moderate | Sitio **estático** (`output: static`), sin `@astrojs/node`, sin SSR ni endpoint de imagen en producción. Riesgo explotable principalmente en SSR/dev; no hay servidor Astro en Hosting. | Sin fix compatible en 5.x (ya en 5.18.2, última 5.x). |
| `esbuild <=0.28.0` (lectura arbitraria en dev server, Windows) | moderate | Afecta servidor de desarrollo en Windows. Build/prod estático no expuesto. | Transitivo (astro/vite); sin fix compatible sin salto. |
| `sharp <=0.35.5-rc.1` (libvips/libheif/librsvg) | high | Usado por toolchain de optimización de imágenes en build. No procesa entrada de usuario en runtime. | Transitivo de astro; sin fix compatible. |
| `svgo` / `css-select` / `css-what` | moderate | Toolchain de build (optimización SVG). Sin entrada remota en runtime. | Transitivo de astro. |
| `zod@3.25.76` dentro de `astro` / `zod-to-ts` | high | Zod vulnerable es interno de Astro. La app usa `zod@4.6.7` (no afectada por GHSA-mrhx <4.6.6). | Transitivo; sin fix compatible. |
| `tinypool <=2.1.1` (prototype pollution/RCE) | critical | Dependencia de **Vitest** (solo dev/test local). No se empaqueta ni se despliega. | Sin fix en vitest 3.x (3.2.7 última 3.x). |

Actualizaciones compatibles aplicadas (verificadas): `react-hook-form` 7.93.0 → 7.94.0 (patch/minor dentro de rango). Se probó actualizar `@playwright/test` a 1.66.1, pero exigía binario de navegador no presente en el entorno; se revirtió a `@playwright/test@1.66.0` para mantener compatibilidad operativa. No se usó `npm audit fix --force`.

## 2. Privacidad

- **Datos del CV:** se guardan en IndexedDB/localStorage del navegador; no hay backend. Búsqueda en `src/`/`public/`: no hay `sendBeacon`, WebSocket, analytics, gtag, Sentry ni fuentes remotas.
- **Fetches reales (sin datos personales):**
  - `src/domain/services/pdf-extractor.ts`: carga el worker local de PDF.js (`/ _astro/*.mjs`, mismo origen, `credentials: omit`).
  - `src/infrastructure/pdf/fonts.ts`: carga fuentes TTF locales empaquetadas (`credentials: omit`).
  - `src/infrastructure/database/asset-repository.ts`: `fetch(dataUrl)` para convertir `data:` a Blob (local, sin red).
  - `src/infrastructure/catalog/catalogo.ts`: solo si `PUBLIC_R2_BASE_URL` está configurada en build descarga catálogo público JSON (sin datos del usuario, `credentials: omit`, timeout). Por defecto usa copia local.
- **Enlaces externos** (`nexbytes1.web.app`, licencia MIT) son clics del usuario, no exfiltración.
- **Política de privacidad** (`src/pages/privacidad.astro`): coincide con el comportamiento real (local-first, sin cuenta/seguimiento, respaldo JSON manual, borrado local, catálogo público opcional sin datos personales). Fecha de revisión actualizada a 2026-12-19.

## 3. Firebase Hosting

Archivo: `firebase.json` (revisado/ajustado).
- `public`: `dist` ✅
- Sin `rewrites` (evita rewrite SPA global) ✅. Rutas Astro servidas como estáticas (`/`, `/crear`, `/editor`, `/privacidad`, 404 real).
- `cleanUrls: true`, `trailingSlash: false` ✅ (compatible con salida Astro).
- `.mjs`: regla explícita `Content-Type: text/javascript; charset=utf-8` + `Cache-Control: public, max-age=31536000, immutable` ✅.
- Caché: assets versionados (`js/css/woff2/woff/ttf/otf/png/jpg/jpeg/webp/avif/svg/ico/mjs`) immutable 1 año; `html/json/webmanifest/xml/txt` `max-age=0, must-revalidate`; `sw.js` no-cache (preparado).
- Seguridad: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`. Sin CSP que bloquee `blob:`/workers de PDF.js.
- **Prueba con emulador** (`firebase emulators:start --only hosting --project demo-flexicv`): `GET /` 200 HTML + headers; `GET /_astro/pdf.worker.*.mjs` 200 `text/javascript; charset=utf-8` + immutable; `GET /crear` 200; `GET /ruta-que-no-existe` 404 (sin rewrite SPA). OK.

## 4. Rendimiento

Medición sobre `dist/` (gzip de bytes):
- Landing (`/index.html` + CSS referenciado + 3 woff2 + nav/svg/img/favicons/manifest): **~102.8 KB gzip** total (HTML 6.7 KB). Muy por debajo de 300 KB.
- PDF.js/pdfmake diferidos (no cargan en landing): `pdf.worker.*.mjs` 523.7 KB gzip, `generate.*.js` (pdfmake) 321.5 KB gzip, `pdf.*.mjs` 226.2 KB gzip, cargados bajo demanda por el flujo de PDF.
- Fuentes locales woff2 (DM Sans 400/700, Fraunces italic). Imágenes de landing livianas (`fondo.svg` 191 B, `sol.svg` 271 B gzip). `favicon.ico` 15 KB raw (multi-size); iconos PNG razonables.

## 5. Integridad del repositorio

- `resources/FlexiCV-Banco-v2/` aparece como **eliminado en el árbol de trabajo** (deletions tracked, `git status` muestra `D ...`). El runtime usa la copia integrada (`src/data/banco-cv-es-SV.v2.json`, `src/infrastructure/catalog/*`), pero AGENTS.md pide conservar ese módulo; **no se restauró ni se hizo commit**. Requiere decisión del mantenedor.
- Archivos sin seguimiento necesarios para el producto: `public/apple-touch-icon.png`, `public/brand/`, `public/favicon.ico`, `public/fonts/`, iconos `public/icons/*`, `public/img/`, `public/licenses/DM-Sans-OFL.txt|Fraunces-OFL.txt` (y otros cambios de identidad ya en árbol). `resources/FlexiCV-Guia-Cercana/` es material de trabajo/evidencia, no runtime.
- `.gitignore`: ignora `dist/`, `test-results/`, `playwright-report/`, `.firebase/`, navegadores Playwright, paquetes de evidencia. OK.
- `dist/`: sin JSON de respaldo, sin `test-results`, sin `.map`, sin archivos de evidencia. El único `*backup*` es el chunk compilado `backup-service.*.js` (código de app). OK.
- No se modificó la identidad visual aprobada.

## 6. Validación

Ejecutado tras los cambios de 6.9B (firebase.json, actualización de privacidad, lockfile por update compatible de react-hook-form y reversión de playwright):
- `npm run check` ✅ (0 errores/0 warnings/0 hints)
- `npm run lint` ✅
- `npm run test` ✅ (10 archivos, 102 pruebas)
- `npm run build` ✅ (4 páginas estáticas)
- `npm run test:e2e` (Chromium, Playwright 1.66.0) ✅ **54 passed / 2 failed** — los 2 fallos son de `tests/e2e/b2.spec.ts` (casos `firefox`/`webkit` lanzados como motores). Con `PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers` Firefox **pasa** (2/2 de ese archivo salvo webkit) y WebKit falla por **dependencias de sistema faltantes** en el host (no por la app). Chromium completo en verde.
- `npm run audit:visual` ✅ **183 capturas, 0 hallazgos** (reporte: `test-results/visual-audit/reports/summary.json`).

### Repetición de pendientes 6.9A
- `verificar-rescate.mjs` sobre evidencia 6.8: falla como se esperaba (photoId huérfano/showPhoto). ✅
- `verificar-rescate.mjs` sobre `test-results/FlexiCV-6.9A-Rescate/evidencia/respaldos`: **chromium OK / firefox OK / webkit OK**. ✅
- Recorrido de rescate re-ejecutado para **Chromium** (regeneró artefactos chromium en 6.9A). Firefox/WebKit: navegadores presentes en `.playwright-browsers/` (firefox-1586/webkit-2405) pero webkit bloqueado por dependencias del sistema; firefox verificado en b2.spec y evidencia previa válida verificada por control. Sin navegador WebKit funcional en este host.

## Riesgos/pendientes (sin bloquear despliegue estático)

- Vulnerabilidades transitivas de toolchain (astro/vitest) sin fix compatible en la línea mayor actual; riesgo de runtime en producción bajo (estático). Plan: evaluar salto mayor en fase separada con pruebas completas.
- `resources/FlexiCV-Banco-v2/` eliminado en worktree: confirmar intención.
- Activos de marca en `public/` sin seguimiento: deben incluirse en control de versiones cuando corresponda.
- WebKit E2E local bloqueado por dependencias del sistema (no es defecto de la app).
