# Flexi CV · Fase 6.5 · Guía cercana

Trabajá en modo Build en Flexi CV. Fernando eligió «Guía cercana» para la interfaz completa. Esta decisión reemplaza la propuesta anterior de marfil, carbón y dorado. La aplicación pertenece a Nexbytes. Implementá el rediseño en el código real, verificá el resultado y entregá evidencias en esta sesión.

## 1. Punto de partida

- Confirmá la raíz del proyecto, prevista en `/home/krasaid/Flexi-CV`. Leé AGENTS.md, docs/PROGRESS.md, docs/ASSISTANT.md, docs/PDF.md, docs/ATS.md, los scripts disponibles, los estilos y el estado de Git. Comprobá que sea el árbol con la fase 6, incluidos archivos sin seguimiento. Conservá una copia local de los archivos que vayas a editar fuera del repositorio. No descartés trabajo previo.
- Si existe un parche de UX paralelo, revisá sus diferencias y aprovechá las mejoras compatibles con esta dirección. Evitá aplicar a ciegas un parche sobre un editor más reciente. Si no existe, avanzá sobre la fase 6. No hace falta esperar a otra IA.
- Mirá las tres láminas PNG de esta carpeta. Si tu entorno admite visión, comparalas con capturas del estado inicial. Son maquetas de la interfaz. Ignorá marcos de teléfono, títulos, muestras de color, numeración y pies explicativos de las láminas. No rastericés las pantallas. Conservá todas las funciones y campos que se omitieron para simplificar el dibujo.
- No hagás commits, pushes, despliegues, cambios remotos ni fase 7. No agregués servicios externos, dependencias de interfaz, autenticación, telemetría ni cambios de esquema o almacenamiento.

## 2. Identidad y recursos incluidos

Usá `guia.css` como base adaptable. Mapeá las variables al sistema de estilos existente sin duplicarlo. Ajustá las rutas de las fuentes si movés el archivo. Los selectores de ejemplo se aplican bajo .fc-ui. Aislá los estilos de la interfaz del HTML del currículum y del PDF.

- DM Sans 400 y 700 para la interfaz. Fraunces 400 cursiva para «ya sabés hacer.» y citas breves del usuario. Las tres WOFF2 están en `fuentes/` con sus licencias OFL. Servilas localmente, evitá cargar a la vez familias de interfaz que ya no se usan y conservá intactas las fuentes de los PDF.
- Fondo menta #EEF7EE en portada, blanco en formularios, tinta #123F38, acciones #145546, selección #D8EFE5 con borde y marca visibles. Durazno #FFB687 para el sol. Mantené contraste alto y reservá los tonos suaves para fondos.
- Usá `recursos/sol.svg` como detalle decorativo en la demostración y la entrada al asistente. Usá `recursos/fondo.svg` detrás del ejemplo de escritorio. Definí dimensiones, alt vacío y pointer-events none donde corresponda. El sol nunca tapa texto y queda fuera de los PDF, avisos graves y controles de borrado. Conservá el nombre Flexi CV y el vínculo con Nexbytes.
- Botones principales de 48–54 px de alto, radio de píldora, controles de 12–14 px de radio y tarjeta de demostración de 24–28 px. Cuerpo de 16 px o más en móvil, objetivos táctiles de 44 px, foco visible y compatibilidad con movimiento reducido. Usá sombras suaves solo para superficies destacadas.

## 3. Implementación por recorrido

### Portada · 01-portada.png

En escritorio, tarjeta interactiva blanca a la izquierda sobre la forma menta. A la derecha, etiqueta «Tu primer empleo», titular «Empecemos por lo que ya sabés hacer.» y subtítulo «Respondé unas preguntas sencillas y elegí qué experiencias querés incluir en tu CV». Botón «Empezar con la guía» hacia la ruta de creación existente, acción «Ver ejemplo» y mensaje breve de privacidad. El encabezado mantiene «Crear mi CV». En móvil, primero el titular y el CTA, después el ejemplo compacto. El CTA está a la vista en 375 × 812 sin desplazamiento.

La pregunta «¿Qué hacías en la tienda?» se prueba en la propia portada con HTML accesible, CSS y JavaScript mínimo de Astro. Cada casilla seleccionada muestra su frase de ejemplo, en orden, sin duplicados. Si se desmarcan todas, invitá a elegir una tarea. La pista «Probá con un ejemplo» debe quedar clara.

- «Anotaba las ventas en un cuaderno» → «Registré las ventas en un cuaderno.»
- «Atendía consultas» → «Atendí consultas de clientes.»

No inventés métricas ni habilidades. Nunca transfirás la demostración al perfil. Con JavaScript desactivado dejá un ejemplo estático útil y la navegación operativa. Mantené plantillas, privacidad, FAQ, enlaces y acceso de personas con experiencia. La portada conserva su salida estática sin importar React, el banco, Dexie, editor, PDF.js, worker ni pdfmake.

### Inicio, editor y asistente · 02-editor.png

Mantené las tres situaciones laborales, importar respaldo, continuar borrador y modo temporal. La persona decide si empieza por la guía o edita directamente. Abrir la portada o seleccionar una opción del inicio nunca debe crear un perfil.

Usá navegación lateral discreta, formulario blanco, visor sobre gris verdoso y una sola hoja. En Experiencia destacá «Contanos qué hacías» y el acceso «Abrir la guía». El guardado refleja el estado real. En secciones con listas largas agrupá sin esconder controles. Conservá personalización, orden, campos de fechas, inputs adicionales, proyectos, voluntariado, borradores, importación y borrado.

El asistente conserva los tres pasos, selección múltiple, detalles, edición, confirmación individual, descarte y elección de destino. Solo las propuestas confirmadas e incorporadas aparecen en el CV. Conservá Banco v2, repositorios y transacciones. Si el diseño difiere del ejemplo por un flujo real, priorizá el comportamiento y documentá la adaptación.

### Móvil e inspector · 03-movil.png

En 320–390 px conservá una única acción principal por paso. Evitá duplicar acciones entre encabezado, barra del editor y pie del diálogo. Respetá el área segura y el teclado virtual. En «Ir al campo», desplegá el registro correcto, conservá el foco y dejá aproximadamente 24 px entre el campo y la barra inferior una vez concluido el desplazamiento. Probá también con movimiento reducido.

Mantené «Revisar mi CV», «Texto extraído», «Ir al campo» y «Descargar PDF». Diferenciá fallos de lectura, sugerencias y estados no evaluables. Mostrá «1 página» en singular. Los mensajes positivos deben salir de comprobaciones reales. Conservá el texto extraído por página, su copia, zoom y descarga. Las sugerencias nunca bloquean un PDF válido. Evitá puntuaciones ATS y garantías de contratación.

## 4. Qué comprobar antes de entregar

1. Medí antes y después con builds equivalentes. Registrá solicitudes y bytes transferidos en frío en la portada y el editor. El presupuesto de referencia inicial de la portada es 300 KB. Verificá que el inspector y el generador sigan cargándose bajo demanda. Explicá cualquier aumento relevante.
2. Probá el ejemplo de portada con cero, una y dos selecciones. Verificá que no persiste datos. Si cambian textos de botones, actualizá los selectores semánticos afectados y mantené todas las aserciones de comportamiento.
3. Ejecutá el recorrido móvil de primer empleo con dos de tres actividades aprobadas, guardado y recarga, corrección ATS de 36 a 35 palabras, reanálisis inmediato y descarga del mismo archivo. Conservá las pruebas de modo temporal y PDF. Verificá edición directa y retorno al formulario.
4. Revisá 320 × 568, 375 × 812, 390 × 844, 768 × 1024, 1366 × 768 y 1440 × 900. Comprobá teclado, foco, contraste, textos largos, diálogo, selector de secciones, zoom y scroll confinado. No ocultés desbordamientos globalmente. Compará las capturas con las láminas. Indicá qué imágenes viste y cuáles solo mediste.
5. Ejecutá sobre el estado final los equivalentes reales de check, lint, test, build, E2E y audit:visual. Como referencia histórica la fase 6 reportó 95 Vitest y 40 E2E, incluidos PDF y ATS. Evitá repetir suites completas para sumar conteos. Si 4321 está ocupado, usá un puerto libre con configuración temporal y verificá el servidor que consulta cada prueba. Usá PLAYWRIGHT_BROWSERS_PATH solo si coincide con la instalación local. No mates procesos ajenos. Si falta test:ats, usá los tests unitarios, de integración y Playwright existentes.
6. Entregá un informe breve de cambios, archivos, pruebas, rendimiento, capturas antes/después y limitaciones. Guardá las evidencias con datos ficticios en test-results/ux-6.5/. El paquete de referencia y las capturas deben quedar fuera de los recursos publicados. Integrá en la aplicación solo los recursos necesarios y sus licencias.
