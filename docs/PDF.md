# Exportación PDF en Flexi CV

## Uso

En el editor, **Ver PDF final** prepara y abre el documento paginado. **Descargar PDF** permite guardarlo directamente, incluso si falla el visor. En Personalización se puede elegir Harvard Classic o Minimal y Carta o A4. La vista HTML responde al escribir. Para comprobar saltos de página y ajustes tipográficos usá la revisión del archivo final.

El esquema de exportación requiere nombre, apellido, correo válido, teléfono y contenido. No exige experiencia laboral, foto, un número determinado de páginas ni título profesional. Un documento sin secciones visibles explica cómo activar una o agregar contenido. Si queda una habilidad sin añadir, confirmala con Enter o borrá el texto pendiente antes de continuar. Revisar la extensión, la ortografía y los datos de contacto es una recomendación editorial.

## Fuente de contenido

`src/domain/services/visible-resume.ts` expone dos funciones puras. `projectResume(profile, version)` permite edición incompleta en HTML. `forExport(profile, version)` usa la misma proyección y exige además el esquema de exportación y contenido visible. Ambas reciben los objetos del estado activo de Zustand. No esperan el autoguardado de 800 ms ni vuelven a consultar el perfil en IndexedDB.

El resultado es una lista ordenada de bloques con títulos, entradas y líneas de nombre, contacto, título de registro, metadatos, párrafo o viñeta. Los adaptadores HTML y PDF solo se ocupan de presentarlos. Se comprueba la pertenencia de la versión al perfil. Los datos personales se muestran únicamente si la sección es visible. Se conservan años sin mes y se usa «Actualidad» para actividades vigentes.

- `sectionOrder` determina el orden. Se ignoran repeticiones y `hiddenSections` prevalece. Una sección ausente del orden no se agrega por su cuenta.
- `selectedItems[sección]` restringe las entradas por ID conservando su orden dentro del perfil. Si falta la clave se muestran todas. Un arreglo vacío desactiva todas las entradas de esa sección.
- `summaryOverride` prevalece sobre `contentOverrides.professionalSummary`. Se respeta una cadena vacía. La convención para otros textos es `personalInfo.campo` o `sección.id.campo`. Para una lista se añade el índice desde cero, como en `projects.p1.achievements.0`. Una clave igual al ID del registro reemplaza su descripción si no hay una clave más específica. Estas claves son una convención de esta fase para el mapa de cadenas existente.
- Las viñetas provienen de `achievements` de cada registro, incluidas las editadas a mano. El exportador no consulta borradores ni el Banco v2. Los ejemplos escritos deliberadamente por la persona se conservan como cualquier otro texto.

## Maquetación y fuentes

`src/infrastructure/pdf/layout.ts` convierte los bloques a la definición de pdfmake. Cada plantilla especifica familia, alineación, jerarquía y espaciado. Ambas usan una columna, tinta negra, márgenes de 48 pt (16,9 mm) y texto real. El color decorativo del editor no cambia la tinta. Harvard Classic centra el nombre, usa Liberation Serif de 11 pt y separa secciones con líneas finas. Minimal alinea el nombre a la izquierda y usa Liberation Sans de 10,75 pt. La hoja Carta mide 612 × 792 pt y A4 mide 595,28 × 841,89 pt.

Las fechas y logros permanecen en el flujo de lectura. `pageBreakBefore` comprueba si un encabezado conserva contenido a continuación en la misma página. Las entradas largas se pueden dividir. Los términos largos se parten por caracteres según el ancho medido por pdfmake, sin insertar espacios invisibles.

Las cuatro fuentes TrueType originales de Liberation, regular y negrita de cada familia, viven en `src/infrastructure/pdf/fonts/`. Se distribuyen con [SIL Open Font License 1.1](../public/licenses/Liberation-OFL.txt). Vite publica archivos con hash. `fonts.ts` obtiene solo las dos variantes de la plantilla activa y las registra en el sistema virtual de archivos de pdfmake. No se incluye el paquete Roboto. El alcance tipográfico comprobado es el texto latino de los casos de prueba. No hay sustitución automática para emoji ni para alfabetos sin cobertura.

## Ciclo de vida y privacidad

1. `PdfActions` valida los datos actuales cuando se solicita una acción. La versión, el perfil y el modo son objetos o valores del estado inmutable del editor. Cambiarlos descarta la revisión y anula solicitudes anteriores mediante un contador. Se bloquean acciones simultáneas.
2. La opción de foto y el campo `photoId` ya existían, junto con el repositorio de imágenes y su importación en respaldos. El editor no tiene cargador de retratos. Si hay una referencia activa se comprueban propietario, formato y tamaño. Se decodifica localmente y se mantiene en el flujo principal sin una columna lateral. Ante una referencia dañada o ausente se puede reintentar o consentir la omisión. Sin ID asociado no se pide foto. Los cambios del recurso se observan con Dexie.
3. La importación dinámica de `generate.ts` carga pdfmake y las fuentes a demanda. Se deshabilita el acceso de pdfmake a recursos externos. Solo se crean anotaciones de enlaces HTTP o HTTPS sin credenciales y con texto visible. Escribir un enlace no descarga su contenido.
4. El Blob resultante se comparte entre las dos acciones mientras siga vigente la revisión. El archivo no se escribe en IndexedDB. `download.ts` crea un enlace local con nombre saneado y conserva su URL durante 60 segundos para permitir que el navegador complete la operación. Sin nombre visible se usa `CV.pdf`.
5. Solo al revisar se importa PDF.js y se obtiene su worker local de la misma versión. Se conserva el código estático del worker en memoria para reaperturas sin red. Se crea una instancia por revisión, se entrega una copia de los bytes y se destruye la tarea al salir. El visor dibuja la página actual y su capa de selección. Al cambiar página o escala se cancelan las tareas anteriores.
6. El modo temporal usa la misma generación en memoria. Si faltan recursos, la interfaz permite reintentar con conexión. La primera apertura de otra plantilla puede requerir sus fuentes. La disponibilidad sin conexión se limita a recursos cargados en la pestaña. No se implementó una PWA.

El exportador no envía currículums, nombres ni binarios. Las fuentes de interfaz preexistentes de la web se solicitan a Google Fonts. Las de los PDF se sirven desde el origen de la aplicación. El CV descargado puede contener datos personales y debe compartirse con cuidado.

## API para la fase siguiente

El punto reutilizable es `generatePdf(visible, { templateId, pageSize }, photo?)`, que devuelve `Promise<Blob>`. Para inspeccionar la revisión en uso, consumí el mismo `Result.file` de `PdfActions`. La llamada `new Uint8Array(await file.arrayBuffer())` entrega bytes independientes a `getDocument`. Recorré las páginas en orden, obtené `getTextContent()` y destruí la tarea al terminar. `tests/e2e/pdf.spec.ts` ejemplifica esa lectura desde disco. No se añadieron puntuaciones ni interfaz ATS.

## Cómo añadir una plantilla

1. Agregá el identificador a `templateIdSchema` y a las opciones de Personalización. Conservá los anteriores para respaldos existentes.
2. Definí sus estilos en el adaptador HTML y en `layout.ts`. Mantené las reglas de contenido comunes y la secuencia de lectura. Si requiere otra fuente, verificá el permiso de distribución e incrustación, incluí la licencia y registrá únicamente las variantes utilizadas.
3. Ampliá la matriz de `tests/e2e/pdf.spec.ts` para ambos papeles. Revisá texto extraído, enlaces, márgenes, fotos, paginación, bytes y tráfico. Compará las páginas renderizadas y repetí las [validaciones](TESTING.md).

## Reproducción

Con Node 24, dependencias y Chromium de Playwright instalados, ejecutá `npm run build` y después `npm run test:pdf`. El comando deja archivos ficticios en `test-results/pdf-review/`. PDF.js abre las descargas reales desde disco. Cuando existe `pdftotext`, se contrasta la extracción de las cuatro combinaciones. Para inspeccionar visualmente cada página se puede usar `pdftoppm -png -scale-to 1400 archivo.pdf pagina`. Las mediciones de red dependen de la caché, el navegador y la compresión del servidor.
