# Flexi CV · Fase 6.8 B · Dos sesiones cortas

Trabajá desde la raíz del proyecto en la sesión indicada. Leé AGENTS.md. Evitá commits, cambios al índice, despliegues, PWA y cambios de marca. Conservá el árbol de trabajo y las evidencias originales. Usá perfiles descartables y datos ficticios. Si falta un archivo histórico, avanzá con las pruebas que existan.

## Resultado A comprobado

- Chromium 160, Firefox 162 y WebKit WPE 27.2 en 390 × 844 y 1366 × 768. Tres filas de escritorio completas y tres de 390 px parciales. En móvil el texto de guardado queda con display none. Los datos sí sobrevivieron en todas las filas.
- Los 12 PDF, seis respaldos y seis recorridos de retorno tienen evidencia. Los 50 archivos del build local tienen las mismas huellas que en 6.7. HEAD produce la versión anterior de 27 archivos. El inventario local tiene 24 modificaciones seguidas y 25 rutas adicionales en src y public. No confirmes que se reproduce desde Git hasta comprobar la revisión que se va a compartir.
- Las seis filas registraron un hallazgo ATS, 11 comprobaciones correctas y una página leída. La causa del hallazgo no quedó identificada en el resumen. No presupongas un error del lector ni ocultes el hallazgo para obtener cero.

## Sesión B1 · Confirmación visible y textos del inspector

1. Protegé el paquete A y su recorrido.mjs antes de ejecutar Playwright, que puede limpiar test-results. Si está disponible, usá una copia de trabajo dentro del repositorio fuera de la salida de Playwright. Conservá intactos los resultados originales. Revisá la lógica real de EditorApp.tsx asociada a .ed-save-text, .ed-save-warning y el ancho máximo de 420 px.
2. Reproducí el defecto a 390 px. Agregá una prueba de regresión que falle si hay texto en el DOM pero está oculto. Verificá espacio, contraste, foco y ausencia de solapes a 320, 390, 420, 421 y 1366 px. Usá nombre largo del documento. La acción de descarga debe permanecer accesible.
3. En móvil usá «Guardado» con contexto accesible «Guardado en este dispositivo». Mantené «Guardando…», «Cambios pendientes», «Sesión temporal» y «Error al guardar» ligados al estado real. Un punto de color no basta. Conservá un único anuncio accesible de estado y evitá anunciar cada pulsación. No toqués el debounce. Mostrá «Guardado» solo tras completar la escritura correcta de la revisión vigente.
4. En el mismo CV de tienda, capturá el código, la categoría y la evidencia del hallazgo ATS antes de desplazar la vista hacia el texto extraído. Si es legítimo, conservalo y probá su resolución por la UI. Si es falso, reproducilo con una prueba y corregí la causa. La lectura de una página y las recomendaciones editoriales son estados independientes.
5. Corregí los plurales y los ceros superfluos. Por ejemplo, «1 página leída · 1 hallazgo · 11 comprobaciones correctas». Conservá los estados sin evaluar y omitidos cuando existan. No muestres un total desconocido como 0 de 0.
6. Actualizá las pruebas que dependen de la frase literal «Se leyeron 1 de 1» o del texto largo de guardado. Verificá datos reales de páginas, estado de lectura e integridad, frases y visibilidad del texto compacto. En la salida de la copia de recorrido.mjs, conservá save.text, save.visible, save.display, directStatus y exportStatus. Registrá texto visible, no el texto concatenado de variantes ocultas. Documentá qué aserción sustituye a cada anterior.
7. Ejecutá las pruebas focalizadas y verificá el build corregido en los tres motores a 390 y 1366 px, incluidos los recorridos --retomar. Usá una carpeta nueva y común en FLEXICV_OUT para las dos pasadas. No repitas las 183 capturas en esta sesión. Si faltan motores, informá la limitación. Guardá el resultado y un breve resumen para B2.

## Sesión B2 · Recuperación y cierre

1. Usá los resultados B1. Probá por separado el worker real con HTTP 200 HTML y un fallo exclusivo del dibujo. Verificá intercepción efectiva, descarga vigente, recuperación al reintentar sin navegar, contenido legible y huella de la misma revisión. Si solo falla el dibujo, conservá la lectura e indicá que se pudo extraer el texto. Registrá diferencias por motor.
2. Probá apertura de IndexedDB bloqueada y fallo de escritura después de guardar. El aviso debe traducir las excepciones a lenguaje claro. Propuesta — «Tus últimos cambios están en esta pestaña. Descargá un respaldo antes de cerrarla». Mantené visible Exportar respaldo. Verificá la importación en otro contexto, recarga y última edición sin duplicados. Probá foto y versiones adicionales con datos sintéticos si el modelo lo admite. Si el rescate omite información, explicá el alcance antes de descargar y protegé el original al importar.
3. Comprobá a 320 y 390 px los errores, foco al volver al campo y recuperación. Dejá separados los resultados de teléfonos reales. WebKit WPE en Linux no acredita Safari en iOS. Si un motor está bloqueado por el entorno, no declares éxito para ese caso.
4. Sobre el árbol definitivo ejecutá check, lint, test, build, E2E y después audit:visual. Repetí las filas afectadas de la matriz y la comprobación de sus evidencias. Guardá las pruebas inducidas en otra carpeta para no confundir errores esperados con fallos del recorrido normal. No sumes otra vez subconjuntos de las suites.
5. Revisá git status --short y el inventario ARCHIVOS.md del bloque A. Listá código, componentes, recursos y licencias necesarios. Excluí del inventario publicable los ZIP de resultados, test-results/ y archivos de trabajo. No hagas git add ni commits.
6. Empaquetá únicamente informe, matriz, registros saneados, pruebas mínimas reproducibles, capturas, controles sintéticos y manifiesto verificado en test-results/FlexiCV-Compatibilidad-6.8.zip. Indicá lo aprobado, lo parcial y lo que no se ejecutó.

## Verificador incluido

Requiere Node y Poppler (pdfinfo y pdftotext). Se ejecuta desde el proyecto, sobre la carpeta con los seis subdirectorios chromium-390, firefox-390, webkit-390, chromium-1366, firefox-1366 y webkit-1366. Deben existir tanto la pasada normal como la pasada --retomar del mismo conjunto. Conservá los datos ficticios y nombres de archivo del bloque A.

~~~bash
node resources/FlexiCV-6.8-B/verificar-matriz.mjs "$FLEXICV_OUT"
~~~

Lee los registros existentes y contrasta los PDF y los respaldos. No arranca navegadores, no modifica archivos ni acredita por sí solo la accesibilidad o el origen de una alerta ATS. Salida 0 para seis filas completas, 1 por incidencias o archivos faltantes y 2 por invocación incorrecta o herramientas ausentes. Aplicado al bloque A original debe devolver 1 por las tres filas móviles. Los avisos de consola se revisan por separado.
