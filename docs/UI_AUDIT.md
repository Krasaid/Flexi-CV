# Flexi CV · Auditoría visual

## Fase 6.6 — Consolidación de identidad visual

La auditoría visual final del 18 de diciembre de 2026 sobre el código de la fase 6.6 produjo **183 capturas en 11 resoluciones, 0 hallazgos y 0 fallos de recursos**. La comprobación adicional en Chromium a 390×844 y 1440×900 no detectó desborde horizontal en `/`, `/crear`, `/privacidad` ni `/editor`; todas las imágenes de marca cargaron y los enlaces de marca midieron al menos 44 px de alto.

Capturas comparativas en `test-results/identidad/`:
- `antes/` y `despues/`: `01-portada`, `02-onboarding`, `03-editor`, `04-privacidad` en `desktop` (1440×900) y `mobile` (390×844).
- `despues/favicon-claro.png` y `despues/favicon-oscuro.png`: favicon SVG, PNG de 32 px, apple-touch-icon y maskable sobre fondo claro y oscuro.

Verificación funcional sobre el resultado final: `check` sin diagnósticos, `lint` sin errores, 95/95 Vitest, 41/41 E2E, 18/18 PDF (incluida la comprobación de que el texto exportado no contiene «Nexbytes» ni «Flexi CV», por lo que no se añadieron logotipos ni marcas de agua) y build de 4 páginas. El favicon y la marca visual mantienen la dirección Guía Cercana y no se alteró el comportamiento existente.

## Fase 6.5 — Rediseño Guía Cercana (auditoría final)

La ejecución definitiva del 18 de diciembre de 2026 sobre el rediseño Guía Cercana produjo **183 capturas en 11 resoluciones (320x568 a 1920x1080), 0 hallazgos, 0 fallos de recursos**, con las 77 mediciones de hoja transformada y los 70 registros de geometría del asistente aprobados. El JSON vigente está en `test-results/visual-audit/reports/summary.json`.

### Diagnóstico de los 57 hallazgos previos

La ejecución anterior del 18 de diciembre de 2026 (`2026-12-18T17:50:54.346Z`) registró 57 hallazgos que se agrupan en tres problemas únicos:

| Tipo | Cantidad | Componente / selector | Causa raíz | Severidad | Clasificación |
|---|---:|---|---|---|---|
| `visible-overflow` | 17 | `.demo-card` (portada y estados interactivos) | `img.demo-sun` decorativa (`aria-hidden`, `alt=""`) rotada 8° con `right:-0.5rem`: su caja sobresale 12,6 px de la tarjeta | — | FP demostrado |
| `visible-overflow` | 16 | `.demo-stage` (portada y estados interactivos) | `img.demo-blob` decorativa (`aria-hidden`, `alt=""`) rotada -8° al 108 %: sobresale 13–24 px del escenario; la tarjeta se desplaza 8 px a la izquierda por diseño | — | FP demostrado |
| `visible-overflow` | 17 | `legend.sr-only` (portada y estados interactivos) | Texto para lectores de pantalla recortado a 1×1 px con `clip`; `scrollWidth` (223 px) supera `clientWidth` (1 px) | — | FP demostrado |
| `small-touch-target` | 7 | `footer-brand p a` («Nexbytes») en portada | Enlace en línea de 55×17 px, por debajo de 44 px de alto | P2 | Corregido |

Evidencia de los falsos positivos: en 320x568 el ancho de página (`documentElement.scrollWidth`) equivale al ancho de ventana (sin desplazamiento horizontal), los únicos hijos que sobresalen de `.demo-card` y `.demo-stage` son las dos imágenes decorativas `aria-hidden` que la referencia `resources/FlexiCV-Guia-Cercana/01-portada.png` muestra sangrando sobre la tarjeta, y `legend.sr-only` mide 1×1 px con recorte visual. Recortar el sol o el fondo habría reducido la fidelidad con la referencia aprobada.

Corrección real: `.footer-brand p a` pasó a `display:inline-flex; align-items:center; min-height:44px` con margen vertical compensado para conservar la línea; la prueba `enlace Nexbytes del pie tiene área táctil de 44 px en móvil` en `tests/e2e/smoke.spec.ts` fija el área de 44 px.

Ajuste justificado del auditor (`scripts/visual-audit.mjs`): se omite el desborde de un elemento que es `.sr-only` de 1×1 px y se ignora `scrollWidth` cuando el borde derecho lo produce exclusivamente una `img[aria-hidden="true"][alt=""]` decorativa y ningún otro hijo sobresale por la derecha. La regla sigue marcando cualquier desborde de contenido real o de controles. No se añadió `overflow-x:hidden` global ni se redujeron fuentes.

### Validación final

| Comprobación | Resultado |
|---|---|
| `npm run check` | 0 errores, 0 advertencias, 0 sugerencias |
| `npm run lint` | Sin errores |
| `npm run test` | 95/95 Vitest |
| `npm run build` | 4 páginas estáticas |
| `npm run test:e2e` | 41/41 (40 anteriores + regresión del pie) |
| `npm run test:pdf` | 18/18 |
| `npm run audit:visual` | 183 capturas, 0 hallazgos, 0 fallos de recursos |

Rendimiento de la portada (build final): 8 solicitudes iniciales, 89,3 KB gzip en total (79,7 KB fuentes woff2, 9,2 KB JS+CSS referenciados, 0,7 KB imágenes/ícono), LCP 108 ms en escritorio 1440x900 y 80 ms en móvil 390x844 (servidor local), CLS 0. La comprobación del entorno que fallaba era `PLAYWRIGHT_BROWSERS_PATH`: apuntaba a un directorio sin `chromium_headless_shell-1259`; el proyecto lo tiene en `.playwright-browsers`, por lo que las ejecuciones Playwright se hicieron con `PLAYWRIGHT_BROWSERS_PATH=$PWD/.playwright-browsers`.

El paquete de revisión es `test-results/FlexiCV-UX-Review-V1.tar.gz` (18 capturas WebP, `summary.json`, informe de los 57 hallazgos, comparación antes/después, mediciones de rendimiento y este documento).

## Auditoría histórica de la fase 5

La ejecución del 17 de diciembre de 2026 a las 23:49:44 en El Salvador (`2026-12-18T05:49:44.364Z`) mantuvo los 183 escenarios en las 11 resoluciones de la fase 4. No hubo hallazgos automáticos ni recursos fallidos. Las 77 mediciones de hoja transformada y los 70 registros de geometría del asistente pasaron los controles. El JSON vigente está en `test-results/visual-audit/reports/summary.json`.

La revisión PDF se ejecutó por separado en Playwright. Se inspeccionaron las capturas de Chromium a 320, 375, 768 y 1440 px y las páginas renderizadas de las cuatro combinaciones y la muestra de tres páginas. Se ajustó la reserva de espacio tras los títulos para evitar el salto innecesario del último bloque en el perfil de muestra. El desglose de pruebas, tráfico y límites está en `test-results/pdf-review/INFORME.md` y en `test-results/FlexiCV-PDF-Review-V1.tar.gz`. Las siguientes secciones describen ejecuciones anteriores.

## Histórico de la fase 4

El 17 de diciembre de 2026 se ejecutó `npm run audit:visual` sobre la compilación estática final con Playwright y Chromium 160.0.8195.19. El informe de la ejecución lleva la marca UTC `2026-12-18T04:41:54.119Z`.

**183 capturas en 11 resoluciones, 0 hallazgos, 0 fallos de recursos.** Se conservaron los 92 escenarios anteriores y se añadieron 91 capturas del asistente. Los arreglos `issues` y `resourceFailures` están vacíos. No quedaron incidencias pendientes de clasificación.

## Recorrido del asistente

En cada tamaño se creó un CV de primer empleo con datos ficticios. Se eligieron dos actividades de tienda, se completaron detalles y resultado, se guardó y recuperó el borrador tras recargar y se editó una propuesta. Se confirmaron ambas, se revisó el destino, se seleccionó una habilidad y se comprobó el resultado en la hoja.

Los trece estados son entrada, perfiles, selección múltiple, detalles, resultados, recuperación, revisión, edición, confirmaciones, destino, habilidades, resumen e incorporación. Las imágenes muestran el área visible. En pantallas pequeñas algunas se tomaron con el campo activo centrado dentro de la zona desplazable.

## Geometría de la ejecución final

Las 77 mediciones de la hoja transformada mediante `getBoundingClientRect()` cumplieron el ajuste. Las 70 capturas con el asistente abierto incluyen `assistantGeometry` con rectángulos del diálogo, encabezado, contenido y pie, y anchos de cliente y de desplazamiento. No hubo solapes del pie o encabezado con el área de preguntas ni exceso de ancho en las páginas. Se mantuvieron las comprobaciones del documento, también cuando quedó detrás del diálogo.

Las siguientes medidas corresponden a la vista completa tras incorporar las actividades. Se expresan en píxeles CSS y se redondean a dos decimales. El ajuste automático limita la escala por el ancho y el alto para mostrar la hoja entera.

| Ventana | Espacio disponible | Hoja transformada |
|---|---|---|
| 320x568 | 272 × 167 | 129.05 × 167.00 |
| 375x812 | 327 × 411 | 317.59 × 411.00 |
| 390x844 | 342 × 464 | 342.00 × 442.59 |
| 768x1024 | 720 × 707 | 546.32 × 707.00 |
| 1366x768 | 1318 × 538 | 415.73 × 538.00 |
| 1440x900 | 1392 × 670 | 517.73 × 670.00 |
| 1920x1080 | 1872 × 850 | 656.82 × 850.00 |

El informe conserva 26 observaciones de desplazamiento interno de texto. Catorce proceden de los escenarios anteriores. En las doce adicionales se repite el mismo campo de correo del editor en segundo plano o bajo la tarjeta, a 320 × 568. El texto ocupa 212 px con 183 px interiores. Tanto el campo como su contenedor van de x=54 a x=266. El campo queda dentro de la columna y el texto se desplaza dentro del control nativo. Ninguna de estas observaciones corresponde a un recorte de la página.

## Evidencia y alcance

El archivo `FlexiCV-Assistant-Review-V1.tar.gz` incluye las 91 capturas de la fase, un índice navegable, este documento, el manual y el `summary.json` completo de las 183 capturas. Las rutas de `assistantReview` se conservan dentro del paquete. Para consultar todas las imágenes de la auditoría en el repositorio, abrí `test-results/visual-audit/index.html`.

La comprobación se hizo en Chromium con ventanas simuladas y emulación táctil. El teclado virtual del sistema, los dispositivos físicos y otros motores no se probaron. Las notas que siguen corresponden al paquete histórico V3 y a su ejecución de la fase 3.6.

---

## Histórico de la fase 3.6

Ejecución histórica del 17 de diciembre de 2026, hora de El Salvador. El campo `generatedAt` de `summary.json` usa UTC (2026-12-18T03:49:14.041Z). Se usó Node 24.22.3, npm 11.19.1 y Chromium 160.0.8195.19 con Playwright sobre la compilación estática servida por Astro en 127.0.0.1.

### Resultado de la fase 3.6

**0 hallazgos abiertos**. El arreglo `issues` está vacío. No quedaron casos P0, P1, P2 ni P3 pendientes de clasificación. La tabla histórica identifica por separado los 13 P1 del informe anterior.

| Validación | Resultado |
|---|---|
| `npm run check` | 39 archivos, 0 errores, 0 advertencias, 0 sugerencias. Incluye TypeScript. |
| `npm run lint` | ESLint terminó sin diagnósticos. |
| `npm run test` | 32 de 32 pruebas aprobadas en 4 archivos. |
| `npm run build` | 4 páginas estáticas. El único script de la portada se incluye en el HTML y ocupa 999 bytes al comprimirlo con gzip. |
| `npm run test:e2e` | 10 de 10 pruebas aprobadas. |
| `npm run audit:visual` | 92 capturas, 11 resoluciones y 34 mediciones de la hoja. |

Rollup avisó que retiró dos anotaciones de comentarios de Zod. Los procesos de Playwright avisaron que la variable `FORCE_COLOR` prevalece sobre `NO_COLOR`. Los avisos no afectaron los resultados. No hubo solicitudes fallidas en el registro de red.

## Cómo se verificó la vista previa

El auditor recorre los elementos HTML visibles, incluidos la hoja, el artículo, sus descendientes y el envoltorio. Compara los cuatro lados de `.ed-preview-doc` con `.ed-preview-scale-wrap` y con el área interior de `.ed-preview-viewport`, descontando el relleno. Usa `getBoundingClientRect()` y una tolerancia de 1 px CSS para redondeo. También mide `scrollWidth` y `scrollHeight` del visor. Las coordenadas completas están en `results[].geometry`.

El ajuste automático conserva las proporciones y toma el menor límite entre ancho, alto y tamaño natural. Así se ve la hoja entera aun en pantallas bajas. El zoom manual permite ampliarla. La tabla muestra el CV completo Harvard en Carta, en modo de vista previa completa. Todas las medidas corresponden a píxeles CSS.

| Ventana | Área útil del visor | Hoja transformada | Cabe completa |
|---|---:|---:|---|
| 320 × 568 | 272 × 251 | 193,95 × 251 | Sí |
| 360 × 800 | 312 × 483 | 312 × 403,76 | Sí |
| 375 × 812 | 327 × 495 | 327 × 423,18 | Sí |
| 390 × 844 | 342 × 527 | 342 × 442,59 | Sí |
| 430 × 932 | 382 × 604 | 382 × 494,35 | Sí |
| 768 × 1024 | 720 × 769 | 594,23 × 769 | Sí |
| 1024 × 768 | 976 × 601 | 464,41 × 601 | Sí |
| 1280 × 720 | 1232 × 553 | 427,32 × 553 | Sí |
| 1366 × 768 | 1318 × 601 | 464,41 × 601 | Sí |
| 1440 × 900 | 1392 × 733 | 566,41 × 733 | Sí |
| 1920 × 1080 | 1872 × 913 | 705,5 × 913 | Sí |

En escritorio se conservó el umbral de 1280 px para la edición dividida. A 1440 × 900 el visor pasó de 585 a 1392 px de ancho útil y la hoja de 554,05 a 566,41 px. Al activar la vista completa se desmontó el formulario y se retiraron las columnas laterales. Al volver se recuperaron la distribución, la sección y los valores. Una prueba adicional recargó el editor y confirmó un único perfil guardado.

Las pruebas de interacción cubrieron los siguientes casos.

- Se contó una sola hoja en edición dividida y en vista completa. En edición móvil la hoja está ausente. Se comprobó el texto exacto del botón, el título único de la sección y la aparición única de los datos de control del CV.
- A 320, 375 y 768 px se abrió el menú de secciones, se cerró por botón y Escape, se comprobó el retorno de foco y se navegó a Experiencia laboral. Se midieron las posiciones de marca, título y acciones de la cabecera.
- Cada control del formulario de experiencia se llevó al centro del panel. Se verificaron sus límites entre la cabecera y la barra inferior y se comprobó con `elementFromPoint()` que recibía la interacción. La barra tiene su propio espacio en la distribución.
- A 320, 375, 1280 y 1440 px se amplió el documento, se desplazó el visor, se midieron los ancestros y se restableció el ajuste. Hubo desplazamiento vertical interno y también horizontal en los dos móviles, sin desbordamiento externo.
- Se probó un CV más alto que Carta con una ubicación larga. Se eliminó el ajuste CSS que forzaba toda la ubicación a una sola línea y provocaba 8 px de exceso. Se verificó de nuevo el contenido y la altura dinámica.

## Reconciliación de los 13 P1 anteriores

La ejecución original se interrumpió al reiniciarse el entorno. Se conservó su build y se repitió el detector original en un servidor estático local separado, con esperas más cortas. Se obtuvieron 70 capturas, **10 grupos P1 y 37 P2**. Los tres grupos restantes del informe anterior procedían del interior de la hoja, que el detector encontrado al inicio omitía. Esa exclusión se eliminó. El informe definitivo se generó con `npm run audit:visual` sobre un build nuevo.

La tabla separa los grupos históricos de los resultados actuales. Para inputs se indica ancho interior disponible y ancho del valor, en ese orden. La caja externa se documenta mediante sus coordenadas horizontales. Todos los grupos tenían severidad automática P1.

| Ruta y estado | Resolución | Elemento y selector | Disponible / real | Diagnóstico y acción |
|---|---|---|---|---|
| `/` portada | 1024×768 | `.resume-paper`, `.paper-name`, `.paper-contact`, `.paper-row` | 110/128, 70/84, 70/108, 70/95 | Desborde real de la maqueta. Las tres columnas dejaban la hoja demasiado estrecha. Se aplazó la tercera columna hasta 1200 px y se permitió cortar palabras largas. |
| `/editor` editor-filled | 320×568 | T, C | 183/347, 183/256 | Falso positivo de valor interno. Cajas entre 54 y 266 px. |
| `/editor` editor-filled | 360×800 | T, C | 223/347, 223/256 | Falso positivo de valor interno. Cajas entre 54 y 306 px. |
| `/editor` editor-filled | 375×812 | T, C | 238/347, 238/256 | Falso positivo de valor interno. Cajas entre 54 y 321 px. |
| `/editor` editor-filled | 390×844 | T | 253/347 | Falso positivo de valor interno. Caja entre 54 y 336 px. |
| `/editor` editor-filled | 430×932 | T | 293/347 | Falso positivo de valor interno. Caja entre 54 y 376 px. |
| `/editor` datos personales | 375×812 | T, C | 238/347, 238/256 | Falso positivo de valor interno. Cajas entre 54 y 321 px. |
| `/editor` preview-harvard | 1440×900 | C | 174/256 | La caja quedaba entre 322 y 525 px. El problema real era que el formulario seguía ocupando espacio en vista completa. Se corrigió la distribución. |
| `/editor` barra inferior | 375×812 | T, C | 238/347, 238/256 | Falso positivo de valor interno. Cajas entre 54 y 321 px. |
| `/editor` menú abierto | 375×812 | T, C | 238/347, 238/256 | Falso positivo de valor interno en el formulario de fondo. Cajas entre 54 y 321 px. |
| `/editor` CV completo | 375×812 | D | 147/210 | Medida histórica sin reproducir en la hoja actual. Verificación de los límites de la hoja y de su contenido. |
| `/editor` Minimal móvil | 375×812 | D | 147/204 | Medida histórica sin reproducir. Se verificó Minimal explícitamente con el CV completo. |
| `/editor` vista móvil | 375×812 | D | 170/204 | Medida histórica sin reproducir. Se abrió con la barra inferior y se midió el documento transformado. |

- **T** corresponde a `input[aria-label="Título profesional"]`. **C** corresponde a `input[aria-label="Correo electrónico"]`. El detector anterior agrupaba ambos como `input.field-input`. El recorrido actual conserva sus medidas en `results[].internalScroll` cuando la caja cabe en su padre y el texto se desplaza dentro del campo. Los límites externos siguen sujetos a validación.
- **D** corresponde al artículo, la cabecera y el párrafo de contacto bajo `.ed-preview-doc article`, `.ed-preview-doc article > header` y `.ed-preview-doc article > header > p:last-child`. Los tres valores históricos son anchos de contenido previos a la transformación. Por sí solos no demuestran que la hoja saliera del visor. En la comprobación inicial a 375 px la hoja ya medía 285 × 369 px dentro de un visor de 309 px de ancho, pero el envoltorio seguía reservando 1056 px de alto. Se corrigió la altura con `ResizeObserver` y se pasó a medir la caja transformada.
- De los 37 P2 iniciales, 31 grupos correspondían a objetivos táctiles y 6 a etiquetas. Se ampliaron los objetivos pequeños reales. El enlace de salto se medía fuera de pantalla a 1 × 1 px y se comprobó al recibir foco. Las casillas estaban dentro de etiquetas nativas que el detector ignoraba. Se comprobó el área de su etiqueta y se añadieron nombres accesibles a la entrada de habilidades y al selector de archivos del editor.

La primera pasada con el detector reforzado produjo cuatro P1 en `/`, estado de preguntas frecuentes abiertas a 1440 × 900. `.faq-layout`, `.faq-list`, `.faq-item[open]` y `.faq-item[open] summary` midieron individualmente 920 px disponibles y 924 px de contenido. La rotación del SVG de 20 px extendía su caja unos 4 px a la derecha. Se rotaron los trazos dentro del SVG para conservar la apariencia y el tamaño de la caja.

## Desplazamiento interno de texto en la ejecución final

Las siguientes 14 mediciones son informativas. Cada una sería un falso positivo P1 si se compararan únicamente los anchos internos. La causa en todos los casos es un valor más largo que la zona editable de una sola línea. La caja permanece dentro de su etiqueta y del área visible en horizontal. No se requiere corrección del formulario. Los intervalos indican los bordes izquierdo y derecho en px CSS.

| Ruta y estado | Resolución | Campo y selector | Disponible | Texto | Caja | Etiqueta |
|---|---|---|---:|---:|---:|---:|
| `/editor` editor-filled | 320x568 | `input[aria-label="Título profesional"]` | 183 | 347 | 54–266 | 54–266 |
| `/editor` editor-filled | 320x568 | `input[aria-label="Correo electrónico"]` | 183 | 256 | 54–266 | 54–266 |
| `/editor` editor-filled | 360x800 | `input[aria-label="Título profesional"]` | 223 | 347 | 54–306 | 54–306 |
| `/editor` editor-filled | 360x800 | `input[aria-label="Correo electrónico"]` | 223 | 256 | 54–306 | 54–306 |
| `/editor` editor-filled | 375x812 | `input[aria-label="Título profesional"]` | 238 | 347 | 54–321 | 54–321 |
| `/editor` editor-filled | 375x812 | `input[aria-label="Correo electrónico"]` | 238 | 256 | 54–321 | 54–321 |
| `/editor` editor-filled | 390x844 | `input[aria-label="Título profesional"]` | 253 | 347 | 54–336 | 54–336 |
| `/editor` editor-filled | 390x844 | `input[aria-label="Correo electrónico"]` | 253 | 256 | 54–336 | 54–336 |
| `/editor` editor-filled | 430x932 | `input[aria-label="Título profesional"]` | 293 | 347 | 54–376 | 54–376 |
| `/editor` editor-filled | 1280x720 | `input[aria-label="Título profesional"]` | 304 | 347 | 322–654.81 | 322–654.81 |
| `/editor` editor-datos-personales-mobile | 375x812 | `input[aria-label="Correo electrónico"]` | 238 | 256 | 54–321 | 54–321 |
| `/editor` editor-datos-personales-mobile | 320x568 | `input[aria-label="Correo electrónico"]` | 183 | 256 | 54–266 | 54–266 |
| `/editor` editor-mobile-barra-inferior | 375x812 | `input[aria-label="Correo electrónico"]` | 238 | 256 | 54–321 | 54–321 |
| `/editor` editor-mobile-drawer | 375x812 | `input[aria-label="Correo electrónico"]` | 238 | 256 | 54–321 | 54–321 |

## Evidencias y límites

Para evitar descargar repetidamente las fuentes, el auditor reutiliza las respuestas originales de Google Fonts recibidas en la misma ejecución. El índice local está en `test-results/visual-audit/index.html`. El archivo de entrega `FlexiCV-Visual-Review-V3.tar.gz` contiene 15 capturas PNG, este informe y el JSON de la última ejecución. El objeto `review` vincula cada PNG con la captura de origen. Las rutas de las demás capturas son relativas al repositorio.

Las capturas del editor usan un perfil ficticio creado mediante la interfaz, guardado en IndexedDB y restaurado en contextos aislados. Incluye identidad, contacto, perfil, dos empleos, educación, proyecto, habilidades e idiomas. Las capturas 04 y 05 muestran los datos personales y las 11 y 12 muestran la experiencia. La 06 usa Harvard en A4, la 07 Minimal en Carta y las 13 y 14 Harvard en Carta.

El alcance es Chromium con ventanas simuladas y emulación táctil en los perfiles móviles. No se probaron dispositivos físicos, otros motores ni el teclado virtual del sistema. La revisión corresponde a HTML y termina en la fase 3.6.
