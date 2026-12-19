# Revisión independiente de Flexi CV 6.8 B2

Archivo recibido · FlexiCV-Compatibilidad-6.8-Cierre.zip  
SHA-256 calculado · 36c0bd20b0d6203c06b45a7ec94af6f085ca1ee21c17a6498c96a8afcf80f7a0

El ZIP contiene 456 archivos, incluido el manifiesto. Pasaron el CRC, la comprobación de los 455 archivos y la comparación con los 94 originales heredados. No recibí por separado la huella del remitente para contrastar el ZIP completo.

| Alcance | Evidencia comprobada |
|---|---|
| Uso normal | 6/6 filas aprobadas por verificar-matriz.mjs. Texto y huellas de 12 PDF comprobados contra los registros. |
| ATS | En 390 y 1366 px falta el puesto. A 1366, agregar solo la fecha mantiene el aviso. Después de agregar el puesto quedan 12 comprobaciones correctas. |
| PDF.js | En los tres motores se registraron dos fallos inducidos por motor, con intercepción y con servidor local. Las seis recuperaciones coinciden con los PDF vigentes en bytes, texto y huella del visor. Sin errores de página en esos registros. La zona de texto de cada captura recuperada coincide píxel a píxel con el control del mismo motor. |
| Respaldo completo | Dos versiones y una imagen PNG de 48 × 48 asociada al perfil. Los registros tras recargar mantienen esas relaciones. WebKit usó un contexto persistente para la foto. |
| Rescate | Los tres archivos conservan el último correo de prueba y una versión. Ninguno contiene fotos. Chromium y Firefox conservan un photoId sin archivo asociado, incluso en el registro posterior a la recarga. En los tres, showPhoto queda en true. |

## Hallazgo que afecta a usuarios

La alerta visible antes de descargar indica que se exporte el respaldo para evitar perder los datos. No dice que faltarán otras versiones y fotos. La prueba de respaldos comprueba ese mensaje genérico en las líneas 408–415 y exige conservar el photoId sin archivo en la línea 422. El caso WebKit de rescate se inició sin foto. No se demostró pérdida del original ni fallo de descarga. El riesgo aparece si se confía en esa copia parcial como si fuera completa.

## Limitación de la medición de dibujo

En recuperacion-evidencia.ts, canvasInfo cuenta alfa mayor que cero. Los 407 286 píxeles equivalen al área total de 561 × 726. Una hoja blanca opaca también pasaría esa condición. La comparación independiente del área de texto de las capturas sí respalda la recuperación de estos seis casos.

## Alcance de esta revisión

Se inspeccionaron archivos, scripts, capturas y resultados. El ZIP no aporta las tres fuentes modificadas del proyecto ni el historial de los dos checks fallidos del entorno. Las 98 pruebas unitarias, 55 E2E y 183 capturas globales son cifras del informe. No se ejecutaron de nuevo aquí.

El control incluido detectó las inconsistencias en las descargas recibidas y pasó en tres copias de prueba normalizadas por separado. Ese control positivo prueba el verificador. La aplicación queda pendiente de corregir y probar.
