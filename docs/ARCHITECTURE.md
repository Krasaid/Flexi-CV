# Arquitectura

## Resumen

Flexi CV es una aplicación **local-first** construida con Astro (salida estática) y React para islas interactivas. El dominio se modela con Zod y se persiste en IndexedDB mediante Dexie.

## Capas

- **Presentación (`src/pages`, `src/layouts`, `src/components`, `src/features`)**: UI y composición. Sin lógica de negocio ni acceso directo a IndexedDB.
- **Dominio (`src/domain`)**: esquemas Zod (fuente de verdad), tipos inferidos, fábricas y validadores. No depende de React/Astro.
- **Infraestructura (`src/infrastructure`)**: adaptadores de persistencia (Dexie), almacenamiento/backup, catálogo de preguntas (local + R2 opcional).
- **Estado (`src/stores`)**: Zustand como estado de UI; orquesta persistencia mediante servicios/repositorios.

## Flujo de datos

1. La UI dispara una acción del store.
2. El store actualiza estado en memoria y marca guardado.
3. Un autosave con debounce persiste en IndexedDB vía repositorios.
4. Los repositorios validan con Zod y evitan escrituras fuera de orden (`updatedAt`).

## Estructura

Ver árbol en `README.md`. Módulos previstos por feature: landing, onboarding, editor, assistant, preview, templates, ats, export, settings.

## Decisiones

- **Zod como fuente de verdad**: tipos TS inferidos de schemas.
- **IDs estables**: `crypto.randomUUID()`.
- **Fechas de CV parciales**: `{ year, month? }` para soportar mes/año.
- **Separación borrador/exportación**: validación suave al editar, estricta al exportar.
- **Banco v2**: se conserva el módulo original en `resources/` y se integra una copia tipada en `src/infrastructure/catalog/`.
- **Sin SSR/backend**: salida estática para Firebase Hosting.

## Asistente de redacción

`EditorApp` monta `AssistantEntryCard` y recibe la sección de destino tras la aplicación. La tarjeta carga `AssistantWizard` mediante `React.lazy`. El catálogo y el motor se descargan al abrir el asistente. Los componentes de `steps/` reciben el borrador y acciones de cambio. El diálogo nativo se monta fuera del formulario para evitar interferencias con la navegación y la vista previa.

- `assistant-service.ts` coordina la validación, la generación incremental, las confirmaciones y las habilidades sugeridas.
- `assistant-mapping.ts` calcula el resumen, detecta duplicados y construye una copia validada del perfil mediante las fábricas del dominio. Ambos servicios son independientes de React.
- `useAssistantDraft` controla el autoguardado y bloquea envíos simultáneos. `assistant-draft-service.ts` serializa operaciones sobre la tabla existente o sobre el estado temporal de Zustand.
- `commitAssistant` espera la escritura manual pendiente. `applyAssistantDraft` compara revisiones, guarda el perfil y elimina el borrador dentro de la misma transacción. La vista previa lee el estado ya confirmado.
- Si el guardado está desactivado, el onboarding abre el editor en la misma página para mantener el perfil en memoria. Las preferencias del navegador están separadas del contenido temporal.

Ver [flujo y privacidad](ASSISTANT.md) y [esquemas](DATA_MODEL.md).

## Documento visible y PDF

El editor mantiene el perfil y la versión en Zustand. El servicio puro `src/domain/services/visible-resume.ts` proyecta bloques visibles en orden de lectura, sin depender del almacenamiento ni del asistente. `ResumePreview` adapta esos bloques a HTML. `forExport` aplica la validación de exportación a la misma fuente de datos.

El módulo `src/features/pdf/` gestiona acciones, revisión, invalidación de resultados y foco. `src/infrastructure/pdf/` resuelve imágenes del perfil, registra fuentes locales, prepara la maquetación para pdfmake y descarga el Blob. PDF.js recibe una copia del archivo revisado y solo pinta la página activa. El código del worker y las fuentes pueden reutilizarse localmente durante la sesión. Los binarios del CV no se persisten en la base de datos.

Ver [PDF.md](PDF.md) para la API, pruebas, límites y puntos de extensión.

## Límites actuales

La vista HTML inmediata no pagina. La revisión del archivo final muestra los saltos reales. ATS, instalación offline y sincronización quedan fuera de esta entrega.
