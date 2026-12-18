# Flexi CV · Verificación del inspector ATS con cinco PDF

Trabajá en modo Build en el proyecto principal. Completá la fase 6 con pruebas ejecutadas. El informe anterior registró 73 pruebas y un panel de texto extraído. Conservá lo que ya funciona. Leé AGENTS.md y los documentos de arquitectura, progreso, PDF, pruebas y ATS. Revisá git status, git diff, archivos sin seguimiento, package.json y las llamadas reales entre el visor, el extractor y el motor. Identificá qué función llama a runAllDiagnostics en producción y dónde se muestran las observaciones. Si hay una desconexión, probala y corregila. No sobrescribás trabajo ajeno.

## 1. Probá el recorrido completo de los datos

Usá esta carpeta dentro de tests/fixtures/ del proyecto. Los PDF son documentos sintéticos independientes de Flexi CV. La referencia se escribió por separado. No la importés como respaldo de usuario. No publiques estos archivos en la aplicación.

Desde la raíz del repositorio podés verificar el material con Node y el pdfjs-dist ya instalado. Usá la opción --poppler si tenés pdftotext.

```bash
node tests/fixtures/FlexiCV-ATS-Control/verificar.mjs
```

Este comando verifica únicamente los archivos. El resultado 5/5 no cuenta como prueba de la aplicación.

Agregá o ejecutá primero una prueba de integración parametrizada. Leé cada PDF binario en un Blob, pasalo por extractPdfText de producción con PDF.js real y ejecutá el diagnóstico real con la misma referencia para los cinco casos. Si Node no admite el worker del proyecto, ejecutá ese recorrido en un navegador de prueba con Playwright y Vite. Mantené los datos de prueba fuera del build de producción.

Adaptá referencia.json una sola vez al tipo real de contenido visible esperado. Conservá la misma referencia para todos los casos, sin inferirla de los PDF ni del comparador. Solo las aserciones de prueba pueden conocer la variante. No utilicés el código de verificar.mjs en la aplicación o en las aserciones del inspector. No sustituyás el extractor, las reglas ni los resultados por simulaciones. Verificá el texto y los hallazgos por separado.

| Caso | Texto que debe leer el extractor | Resultado esperado del inspector |
|---|---|---|
| A | Las dos viñetas de la experiencia, una vez cada una y en orden | Sin alertas de omisión, alteración, orden ni duplicación. |
| B | Solo «Registré pedidos en el mostrador.» dentro de la experiencia | Detecta la ausencia de «Conté las existencias de productos.» en Experiencia laboral. La frase faltante nunca aparece en el texto copiable. |
| C | ana.munoz@example.co | Detecta diferencia frente a ana.munoz@example.com. Ambos tienen sintaxis válida. Comprobá el correo completo para evitar coincidencias parciales. |
| D | Educación antes de Experiencia laboral | Detecta la inversión respecto del orden elegido. Ambas secciones siguen presentes. |
| E | La segunda viñeta aparece dos veces en el mismo registro | Detecta una repetición inesperada aunque la referencia contenga una sola copia. Conservá ambas en el texto leído. |

Registrá el resultado inicial de cada prueba. Si alguna falla, corregí la causa en producción y repetí. Si ya pasa, identificá el código que la resuelve. No introduzcás fallos artificiales. Probá también que D deje de alertar cuando el usuario elige deliberadamente ese orden en una prueba aparte.

Comprobá las 11 verificaciones documentadas individualmente. Relacioná cada una con el código y una prueba positiva y negativa aplicable. Distinguí utilidades, reglas y funciones de coordinación. El informe debe indicar qué llegó al usuario. Para el recorrido móvil usá el generador del proyecto y una viñeta de 36 palabras. Seguí el enlace de corrección, reducí la viñeta a 35 palabras, volvé a revisar antes de los 800 ms y comprobá que la sugerencia desaparece y que el PDF descargado contiene la edición.

## 2. Implementá las piezas pendientes

### Lectura y comparación

- Reutilizá la revisión PDF de fase 5 y la proyección de contenido visible de esa misma revisión. El texto copiable proviene únicamente del PDF. El contenido esperado proviene del editor. No mezcles las fuentes para rellenar omisiones.
- Comprobá que extraer el texto respeta fragmentos de palabras, espacios, saltos y páginas. Concatenar indiscriminadamente los campos str o separarlos siempre con un espacio puede partir un correo o unir palabras. Probá tildes, ñ, viñetas y enlaces divididos. La normalización para comparar debe preservar diferencias significativas.
- Implementá reglas puras y testeables separadas de PDF.js y React. Cada observación necesita código estable, gravedad, origen, explicación y destino comprobable cuando corresponda. Separá resultados correctos, omitidos y no evaluables.
- Compará campos de contacto, anclas de secciones y viñetas visibles en orden y contexto. Detectá texto perdido o alterado, U+FFFD, duplicación inesperada y orden incorrecto. Respetá cambios de orden, elementos ocultos, selecciones, contenido manual y actividades confirmadas. Evitá revelar campos ocultos o señalar como error la misma frase en dos trabajos distintos.
- Reutilizá validadores existentes de nombre, medios de contacto, correo, teléfono y fechas parciales. Solo señalá rangos inequívocamente inválidos. Considerá los registros visibles iniciados pero incompletos. No penalicés la falta de empleo formal, foto o secciones opcionales. Si el esquema impide generar un PDF, indicá qué campo corregir antes de intentar extraerlo.
- Separá sugerencias de redacción de los problemas técnicos. Más de 35 palabras en una viñeta es un umbral editorial configurable. Mostrá una sugerencia por longitud del documento solo cuando corresponda al perfil de primer empleo identificado explícitamente. Nunca bloqueés una descarga válida por sugerencias.
- Diferenciá lector fallido, documento sin texto, página ilegible y revisión completa. Si falla una página, indicá cuál, conservá el texto disponible y dejá sin evaluar los resultados que dependan de la información perdida. No generés alertas en cascada.

### Experiencia de corrección

- Integrá “Revisar mi CV” dentro del flujo actual con resumen, observaciones y texto extraído por página. Permití copiar el texto sin rótulos añadidos por la interfaz y seleccionar manualmente si se deniega el portapapeles. Sin notas arbitrarias, porcentajes de contratación ni garantías universales.
- Permití ir al campo correspondiente por ID estable, desplegar el registro, enfocarlo y volver a revisar. Si el problema es de extracción, ofrecé revisar la página o reintentar. Si se resuelve, quitá la observación.
- Invalidá resultados al cambiar contenido, perfil, versión, formato, visibilidad o plantilla. No regenerés por zoom. Incluí las ediciones aún dentro de los 800 ms de autoguardado. Impedí que un análisis anterior termine sustituyendo uno actual. No muestres resultados de un perfil anterior.
- Conservá la descarga directa si el lector falla. No guardés texto, hash ni hallazgos privados en almacenamiento, URL, consola, analíticas o servidores. Verificá el funcionamiento temporal y la carga bajo demanda de PDF.js y su worker. Liberá los recursos propios sin destruir el documento de otro consumidor.

La IA de UX trabaja en paralelo. Limitá tus cambios a la funcionalidad ATS, sus puntos de entrada, anclas de corrección, pruebas, scripts y documentación necesarios. Usá CSS acotado al inspector. Evitá rediseñar landing, onboarding o asistente e integrar el parche UX en esta sesión. No hagás commits, push, despliegues ni cambios remotos. No inicies la PWA.

## 3. Verificación funcional y evidencias

Creá o comprobá npm run test:ats. Tiene que seleccionar pruebas reales del inspector, fallar si no encuentra casos y propagar fallos. Además del control A/B, cubrí los siguientes recorridos.

1. En Playwright a 375 px, confirmá dos de tres actividades, revisá el PDF, corregí un campo o una recomendación, analizá de inmediato y descargá. Verificá que el aviso desaparece, que cada frase confirmada aparece una vez y que la descartada queda fuera.
2. Compará el SHA-256 de los bytes que recibió el inspector con el calculado por separado leyendo el archivo que Playwright descargó en disco. No compares dos valores obtenidos del mismo objeto en memoria. Verificá también que el texto mostrado corresponde a la descarga.
3. Probá Harvard y Minimal, Carta y A4, documento de tres páginas, orden modificado, sección oculta, Unicode y registros similares. Añadí un caso con correo alterado y otro con secciones invertidas.
4. Probá límites de 35 y 36 palabras, empleo actual, fechas parciales ambiguas, estudiante sin empleo y sección opcional vacía. Un error del worker y una página fallida deben producir estados distintos de un PDF realmente vacío.
5. Probá edición rápida, cambios de perfil, resultados tardíos, reintento, modo temporal, foco en registro reordenado y colapsado, error del portapapeles y ausencia de transferencias de datos privados. Usá datos ficticios.
6. Ampliá la auditoría visual a resultados completos e incompletos, observaciones, texto multipágina, aviso desactualizado y foco tras corregir. Incluí 320 px, 375 px, tablet y escritorio. Diferenciá capturas generadas de revisión visual efectiva.

Ejecutá sobre el código definitivo, registrando resultados y bloqueos por separado:

```bash
npm run check
npm run lint
npm run test
npm run build
npm run test:pdf
npm run test:ats
npm run test:e2e
npm run audit:visual
```

No sumes suites solapadas. Si un comando falla, diagnosticá y corregí dentro del alcance. Repetí las validaciones afectadas tras el último cambio. No desactives pruebas ni filtres observaciones reales para conseguir un resultado favorable.

Actualizá docs/ATS.md, docs/PROGRESS.md, pruebas, arquitectura y README según lo realmente implementado. Medí el costo de la primera revisión y la reapertura. Prepará y verificá test-results/FlexiCV-ATS-Review-V1.tar.gz con muestras ficticias A y B, texto extraído, diagnósticos, capturas, hashes comparados e informe de ejecución. No empaquetés datos personales ni secretos.

## 4. Un único informe final

Entregá una tabla con columnas Requisito, Archivo y función, Prueba ejecutada, Resultado y Evidencia. Separá implementación, verificación y documentación. Indicá qué pasó con A y B, el resultado de corregir y volver a analizar, la identidad del archivo descargado, los errores parciales y las regresiones. Identificá lo que quedó bloqueado y la ruta real del paquete.

Si solo podés demostrar extracción y visualización, informá “Fase 6 parcial”. Para declarar el cierre, mostrá evidencia de los requisitos obligatorios del prompt original, incluidos el control negativo, la ausencia de alertas falsas en los controles, la corrección guiada, la comparación de hashes y las pruebas específicas. No sustituyas una ejecución faltante por un resumen de documentación.
