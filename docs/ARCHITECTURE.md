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

## Límites actuales (fase 2)

- Solo existe página de verificación base (no landing/editor final).
- No hay PDF/pdfmake ni PDF.js aún.
- No hay PWA/service worker implementado (solo manifest base).
- La UI de asistente no está construida (solo lógica de banco integrada).
