# Flexi CV · 6.9A · Respaldo de emergencia antes de la beta

Trabajá desde la raíz del proyecto. Leé AGENTS.md y REVISION.md. Conservá los cambios existentes, el índice y los ZIP. No hagás commits, push, despliegues, cambios en Firebase ni fase 7. Usá solo datos sintéticos. Protegé las evidencias fuera de la carpeta de salida que Playwright pueda limpiar. Los scripts de 6.8 escriben en rutas fijas. Trabajá con copias en otra ruta y dirigí sus salidas a un directorio nuevo.

## 1. Comprobación inicial breve

Identificá los dos checks que el entorno marcó fallidos. Registrá nombres, comandos, códigos de salida y si corresponden al árbol vigente. Si no hay historial, decilo. No presupongas que fallaron por una edición de documentación. Revisá git status --short, git diff y el contenido real de pdf-extractor.ts, PdfReview.tsx y backup-service.ts, aunque sean archivos sin seguimiento. Confirmá si el visor y el extractor comparten la validación del worker y si se preparan las fotos antes de abrir la transacción. Evitá rehacer arreglos presentes.

## 2. Corregí el rescate parcial

1. Reproducí el fallo de escritura posterior a un guardado válido con dos versiones y una foto. Confirmá el último cambio en memoria. Localizá el botón del aviso y la exportación desde Ajustes, incluido el modo temporal. Determiná qué camino genera un archivo completo y cuál solo rescata la versión actual.
2. Antes de descargar un rescate parcial, mostrá el alcance en texto visible y accesible, también a 320 y 390 px. Usá por ejemplo «Tus cambios siguen en esta pestaña. Descargá la copia de emergencia antes de cerrarla. Incluye la versión actual, sin foto ni otras versiones». Conservá una acción directa. Evitá prometer que se guardó en el dispositivo. El respaldo completo debe seguir incluyendo sus fotos y versiones.
3. En la copia serializada de emergencia, cuando se omitan las fotos, quitá personalInfo.photoId según el esquema y fijá appearance.showPhoto en false en la versión exportada. Conservá IDs válidos y última edición. Evitá mutar el perfil, las versiones, la foto, el store y los datos persistidos. No desactives la foto del documento original.
4. Comprobá la importación de un rescate 6.8 antiguo con photoId huérfano. Normalizá el caso identificable en la copia a importar o informá la ausencia con claridad y ofrecé recuperar el texto. Conservá la validación de respaldos inválidos. No borres datos de un perfil existente sin consentimiento informado. Si la importación sustituye una versión completa, advertí de lo que se perdería antes de confirmar. Cancelar debe dejar intacto el original.
5. Conservá la regla ATS registro-incompleto. El caso se resuelve al completar el puesto.

## 3. Regresión y evidencia

- Integrá en la suite habitual permitida una prueba de exportación e importación con dos versiones y foto. Verificá la relación de la foto, los bytes, la asociación de versiones, la recarga y la cancelación. Sumá el rescate por fallo de escritura sin foto huérfana, con última edición vigente y sin modificar el original. Si el entorno restringe tests/, respetalo y dejá el caso ejecutable aparte explicando la limitación.
- En la copia del recorrido de respaldos reemplazá la expectativa antigua que exige conservar la referencia rota. Comprobá que el aviso real, antes del clic, mencione la versión actual y las exclusiones. No construyas el resultado desde una frase constante. Probá también restaurar en contexto limpio, recargar y descargar un PDF sin foto. Para la fotografía real en WebKit usá contexto persistente y aislado.
- Ejecutá el control incluido con las descargas originales y nuevas del mismo recorrido sintético. El primer conjunto debe fallar y el nuevo pasar. No edites los JSON descargados para aprobar la prueba.
- En la prueba de recuperación del worker, contá píxeles oscuros en la zona de texto o reutilizá checkInk de matriz-evidencia.ts. Demostrá que el control rechaza una hoja opaca totalmente blanca. Conservá las verificaciones del PDF y la excepción de página.
- Ejecutá los checks antes fallidos y las pruebas afectadas después del último cambio. Si modificás la aplicación, ejecutá check, lint, test, build y E2E, más las capturas de los estados modificados. Guardá comandos, salidas y capturas en un directorio nuevo. No vuelvas a generar el paquete 6.8. Separá fallos activos, históricos y verificaciones no ejecutadas.

## Comando del control
Desde la raíz, reemplazá la ruta final por el directorio que contiene los archivos de respaldo de los tres motores.

```bash
node resources/FlexiCV-6.9A-Rescate/verificar-rescate.mjs test-results/FlexiCV-6.8-Cierre/evidencia/respaldos
```

El script solo lee los archivos sintéticos descargados. Requiere los nombres, versión B, imagen PNG de 48 × 48 y correo del caso 6.8. No valida la interfaz ni sustituye una importación real.
