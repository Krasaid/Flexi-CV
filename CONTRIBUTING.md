# Contribuir a Flexi CV

Gracias por tu interés en contribuir.

## Cómo empezar

1. Haz fork del repositorio.
2. Crea una rama descriptiva.
3. Instala dependencias: `npm install`.
4. Ejecuta el proyecto: `npm run dev`.
5. Antes de abrir un PR, ejecuta:
   - `npm run check`
   - `npm run lint`
   - `npm run test`
   - `npm run build`

## Estándares

- TypeScript strict (no `any` sin justificación).
- Validar datos externos con Zod.
- No colocar lógica de negocio en componentes UI.
- No acceder a IndexedDB directamente desde React.
- Mantener accesibilidad (teclado, etiquetas, contraste).
- Texto de interfaz en español de El Salvador (es-SV).

## Añadir una plantilla

1. Crear el renderer en `src/features/templates/`.
2. Implementar la interfaz común de plantilla (datos de entrada + metadata).
3. Asegurar: una columna, texto real, sin tablas de layout, compatible con Carta/A4.
4. Agregar pruebas y vista previa.

## Añadir perfiles/preguntas del asistente

- El banco oficial vive en `src/data/banco-cv-es-SV.v2.json` y su contrato en `src/infrastructure/catalog/banco.ts`.
- Conservar IDs estables existentes.
- No inventar experiencias/métricas.
- Actualizar pruebas del banco y validar con `npm run test`.

## Traducciones

- Mantener `es-SV` como base.
- Proponer nuevos locales como archivos versionados (ej. `banco-cv-es-GT.v1.json`) con validación de esquema.

## Reporte de bugs

Incluye pasos para reproducir, comportamiento esperado, comportamiento real, navegador/dispositivo y capturas si aplica.
