# Revisor ATS local de Flexi CV

## Fuente de cada comprobación

| Comprobación | Origen | Evidencia | Límite |
|---|---|---|---|
| PDF legible | `src/domain/services/pdf-extractor.ts` — extracción con PDF.js `getTextContent()` | Texto real por página, preservando orden. Si falla el worker vs. texto vacío. | No confundir error del worker con PDF sin texto. |
| Integridad del texto | Compara nombre, contactos visibles, encabezados y frases identificables entre versión activa y PDF extraído. | Avisa de omisiones, alteraciones o repeticiones inesperadas. | No mostrar datos ocultos en diagnóstico. |
| Orden de lectura | `src/domain/services/visible-resume.ts` — `blocksFor()` respeta `sectionOrder` y `selectedItems[sección]`. | Tolerar títulos partidos en líneas y registros que continúan en otra página. | No penalizar omitir experiencia formal u otras secciones opcionales. |
| Caracteres | PDF.js devuelve `str` normalizado con NFC. | Detectar U+FFFD y pérdidas comprobables. | Un acento, ñ, guion largo o viñeta válidos no son problemas. |
| Nombre | Representación visible del nombre. | No exigir dos apellidos ni cantidad fija de palabras. | — |
| Contacto | Diferenciar ausencia de vías de contacto de un correo mal formado o número no recuperado. | Reutilizar validadores existentes. Aceptar formatos locales e internacionales, espacios y guiones. | No exigir +503 a todos. No duplicar el mismo aviso por cada regla dependiente. |
| Fechas | Tratamiento `PartialDate` y lógica de rangos ambiguos. | Solo marcar contradicción si el fin es inequívocamente anterior al inicio. | Admitir trabajos actuales y actividades simultáneas. |
| Secciones | Avísar de registros visibles comenzados pero incompletos cuando haya algo concreto que corregir. | No penalizar omitir experiencia formal, fotografía, referencias, LinkedIn, cursos, idiomas u otras secciones opcionales. | — |
| Extensión | Cantidad de páginas reales. En primer empleo, si el contexto está explícito, sugerir revisar extensión al superar una página. | Un CV multipágina no es un fallo de lectura. | — |
| Viñetas | Criterio editorial configurable: sugerir acortar viñetas de más de 35 palabras. | Indicá el recuento y el registro correspondiente. | No presentarlo como regla universal de ATS. |
| Duplicados | Detectar viñetas completas repetidas dentro del mismo registro con comparación conservadora. | Diferenciar repetición ya presente en editor de duplicación introducida durante generación. | No contar comprobaciones omitidas como satisfactorias. |
| Redacción | Si se incluyen recomendaciones de verbos, usar patrones concretos como "Responsable de..." y "Encargado de...". | Mostrar como sugerencias opcionales y editables. | No inventar resultados ni clasificar como error un verbo desconocido. |

## Criterios y límites editoriales

- **Priorizar problemas de lectura y acciones concretas.** Evitar encadenar hallazgos derivados si una causa ya explica los demás. No modificar automáticamente el CV ni bloquear una descarga válida por estas recomendaciones.
- **No prometer cobertura de alfabetos** que el generador no soporte.
- **No inventar página ni diagnóstico.** Si la posición es ambigua, invitar a comprobarla o marcarla como no evaluable.
- **Cada hallazgo debe tener:** gravedad, origen, título breve, explicación, acción útil y destino si existe.
- **Diferenciar controles ejecutados, omitidos y no evaluables.** No contar omisiones como satisfactorias.

## Tratamiento de datos

- **PDF:** Se extrae texto con `extractPdfText(blob)` usando PDF.js. Se conserva hash SHA-256 del blob para identidad.
- **Texto extraído:** No se guarda en IndexedDB, localStorage, URL, logs o reportes automáticos. El usuario decide si copia su texto.
- **Identidad del PDF:** Cada revisión associa resultados al archivo exacto y al perfil activo. Un cambio relevante de contenido, versión, plantilla, papel, foto, selección u orden invalida el informe. El zoom y navegación de páginas no lo invalidan.
- **Modificación:** Si la persona cambia algo, indicar "El currículum cambió. Volvé a revisarlo". Evitar mostrar el resultado anterior como vigente.
- **Cambio de perfil:** Eliminar de inmediato el texto y los hallazgos del perfil anterior.
- **Análisis bajo demanda:** Ejecutar extracción cuando el usuario lo solicita. No regenerar PDF en cada pulsación.
- **Privacidad:** Liberar recursos propios al terminar. No guardar bytes, texto extraído, huellas ni diagnósticos personales en IndexedDB, localStorage, URL, logs o analíticas.

## Estados de error

| Estado | Comportamiento |
|---|---|
| PDF legible | Si la lectura terminó y no hay texto utilizable, mostrar problema de lectura. Si el worker falló, ofrecer reintentar. No confundir los dos casos. |
| Worker no disponible | Ofrecer reintentar la carga del worker. |
| Error de una página | Indicar cuál página y qué comprobaciones quedaron sin evaluar. |
| Extracción parcial | Mostrar cuántas páginas pudieron leerse y avisar que algunas no fueron evaluadas. |
| PDF sin texto | Mostrar mensaje de problema de lectura. La descarga sigue disponible cuando el PDF existe y solo falla la revisión. |

## Verificación con documentos de control

La carpeta `tests/fixtures/FlexiCV-ATS-Control/` contiene cinco PDF de control
(A–E), una referencia independiente (`referencia.json`) y un verificador
(`verificar.mjs`) que no depende del proyecto. El verificador comprueba los
SHA-256 y el texto esperado con PDF.js y pdftotext:

```bash
node tests/fixtures/FlexiCV-ATS-Control/verificar.mjs --poppler
```

Los cinco casos se ejecutan contra el extractor (`pdf-extractor.ts`) y el motor
(`ats-diagnostic.ts`) de producción en `tests/integration/ats-review.test.ts`:

- **A**: CV correcto; sin hallazgos y todas las comprobaciones satisfactorias.
- **B**: una viñeta no recuperable; integridad reporta el texto faltante.
- **C**: correo truncado; el contacto parcial no cuenta como recuperado.
- **D**: secciones reordenadas; alerta de orden que desaparece si el usuario
  eligió ese orden deliberadamente.
- **E**: viñeta duplicada; se marca el duplicado y el problema sube al resumen.

El E2E del revisor guarda el SHA-256 de la descarga junto al informe en
`test-results/ats-review/` y lo contrasta con el archivo en disco. El paquete
de evidencias verificadas queda en `test-results/FlexiCV-ATS-Review-V1.tar.gz`.

## Guía de ampliación

Las siguientes comprobaciones quedan fuera del alcance actual pero están previstas para futuras ampliaciones:

- Análisis de archivos de terceros
- Comparación con vacantes específicas
- Integración de IA
- Cargador de fotos
- PWA definitiva
- Cuentas de usuario
- Backend y sincronización
- Cambios de hosting

Para añadir una nueva comprobación:

1. Agregar una entrada en la tabla "Fuente de cada comprobación".
2. Implementar la regla en `src/domain/services/` como función pura.
3. Integrar la llamada en `src/features/pdf/PdfReview.tsx` bajo la acción "Texto extraído".
4. Actualizar `docs/ATS.md` con el origen, criterios y límites.
5. Agregar pruebas aisladas en `tests/` que no degrden al generador de producción.
