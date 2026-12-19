# Flexi CV · Fase 6.8 · Compatibilidad y recuperación en otros navegadores

Usá este documento como dos encargos separados para cuidar el límite de pasos. Si no se especifica un bloque, ejecutá solo el A. Trabajá en el repositorio local, respetá AGENTS.md, conservá los cambios previos y usá datos ficticios. Sin commits, push, despliegues, cambios de marca ni PWA.

## Punto de partida

La evidencia de 6.7 corresponde al árbol local de diciembre de 2026. Registra 98 pruebas Vitest, 52 E2E en Chromium, 12 recorridos, 183 capturas generales y 40 capturas específicas. Firefox tiene una prueba de recuperación. El incidente original carece de primera excepción. Evitá atribuirle una causa por similitud con los fallos inducidos.

Si existe test-results/FlexiCV-Estabilidad-6.7/, conservá su contenido. Las pruebas pueden limpiar test-results/. Usá una carpeta independiente para la nueva ejecución y protegé las evidencias antes de lanzar los comandos. Si el paquete histórico ya no está, continuá con el repositorio. No dependas de /tmp. No repitas las 183 capturas durante el diagnóstico.

## Bloque A · Reproducibilidad y recorrido crítico

**Objetivo.** Determinar si otra instalación puede construir el proyecto y si una persona puede crear, guardar, revisar, descargar y recuperar un CV en los motores disponibles.

1. Revisá git status --short, git ls-files y git check-ignore. Verificá src/utils/sha256.ts, src/components/shared/Marca.astro, src/components/shared/Iconos.astro y sus importaciones, fuentes, licencias, imágenes, íconos y archivos de prueba imprescindibles. Listá rutas requeridas que faltarían al clonar. Revisá qué usa realmente el proyecto. No agregues a Git todo resources/ ni test-results/. No modifiques el índice ni descartes cambios. Si probás una copia preparada con cambios locales, distinguí eso de una clonación de HEAD.
2. Identificá los scripts disponibles y armá el build estático actual. Usá un servidor y puertos propios. Registrá versión de Node, Playwright y cada navegador. Resolvé la ruta de navegadores locales si corresponde. No edites la configuración principal para acomodar un puerto. Si falta un motor, informá el motivo y continuá con los demás.
3. Reutilizá selectores y recorridos de tests/e2e. Corré primero una prueba corta en Chromium como control, luego Firefox y WebKit disponibles. Usá contextos nuevos, sin sesión personal, a 390 × 844 y 1366 × 768. No presentes WebKit de Playwright como Safari de iPhone ni una ventana móvil como dispositivo físico.
4. Desde la portada elegí primer empleo. Marcá tres actividades, editá una y confirmá dos. Verificá el aviso real de guardado. Recargá, retomá y comprobá que ambas aparecen una sola vez. Revisá que las acciones por teclado no queden tapadas.
5. Abrí el PDF final y comprobá contenido dibujado, extracción de ambas frases y lectura completa. Descargá desde la misma revisión y comprobá en disco los bytes y el texto mediante un lector independiente disponible. Editá y descargá inmediatamente. Comprobá que aparece la edición nueva. Evitá comparar como iguales dos revisiones distintas.
6. Exportá respaldo durante el guardado. En un contexto nuevo importalo por la UI, recargá y verificá el valor más reciente, la cantidad de experiencias y las actividades sin duplicados. Una descarga con un nombre correcto no acredita recuperación.
7. Si una prueba falla, registrá primera excepción, motor, paso, recurso y captura sintética. Distinguí error del producto, limitación del entorno y error del test. Si un caso ya tiene cobertura equivalente en el mismo build y motor, reutilizá la evidencia. No actualices dependencias ni reescribas el lector por conjetura.

**Entrega A.** Guardá una matriz con columnas motor, versión, ancho, creación, persistencia, PDF, ATS, descarga, restauración, resultado y evidencia. Incluí la lista de archivos esenciales sin seguimiento y un resumen para retomar el bloque B. Si falta tiempo, priorizá el recorrido móvil en los tres motores. No declares aprobado un caso que no se ejecutó.

## Bloque B · Errores recuperables y mensajes claros

Leé los resultados A. Completá las filas pendientes viables y corregí los fallos demostrados, con una regresión por causa. No repitas la investigación histórica.

- **Lector.** En contexto frío interrumpí solo el worker devolviendo HTML con HTTP 200 y verificá que realmente se interceptó. Restaurá la ruta y reintentá sin navegación ni recarga. Comprobá la hoja, el texto y la identidad del PDF vigente. Si el motor implementa otra ruta, documentá su comportamiento real. En una prueba independiente, impedí solo el dibujo y verificá que el texto siga disponible.
- **Guardado.** Probá apertura de IndexedDB bloqueada y escritura rechazada tras un guardado previo. Confirmá que el respaldo conserva la última edición e importa en un contexto limpio. Si el rescate solo contiene la versión activa, verificá qué ocurre con una foto local y otras versiones ya existentes cuando estén disponibles. Conservá el original almacenado y advertí claramente qué incluye el rescate. No inventes soporte para contenido inaccesible.
- **Mensajes visibles.** Las capturas de 6.7 muestran excepciones de prueba como SecurityError y QuotaExceededError en el aviso de guardado. Separá el texto técnico de la ayuda al usuario. Ejemplo para un fallo con cambios en memoria — «Tus últimos cambios están en esta pestaña. Descargá un respaldo antes de cerrarla». Mantené la acción Exportar respaldo accesible. Si solo falla el dibujo, indicá que el texto se pudo leer cuando sea cierto. Corregí «1 de 1 páginas» y «hallazgo(s)» mediante pluralización. Evitá exponer mensajes arbitrarios del navegador.
- **Móvil.** A 320 y 390 px, comprobá aviso, descarga, recuperación y foco al volver al campo. Si hay teléfonos físicos disponibles, probá teclado virtual, rotación, segundo plano, descarga y reapertura del PDF desde Archivos. Indicá modelo y navegador. Dejá los dispositivos que falten como pendientes externos.
- **Cierre.** Sobre el árbol final ejecutá check, lint, test, build, E2E y audit:visual según package.json. Corré otra vez la matriz afectada por cambios. Guardá los casos específicos de PDF y ATS por separado de las capturas generales. No sumes subconjuntos dos veces ni relajes aserciones.

Entregá test-results/FlexiCV-Compatibilidad-6.8.zip o .tar.gz con informe, matriz, logs saneados, capturas seleccionadas y manifiesto de integridad. Revisá que las referencias apunten a archivos reales. Separá fallos reproducidos, simulaciones y pendientes físicos. No incluyas datos reales, secretos ni el árbol completo de test-results/.
