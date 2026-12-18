# AGENTS.md — Flexi CV

Guía para agentes (OpenCode/IA) que trabajen en este repositorio.

## Contexto

- Proyecto: **Flexi CV** (Nexbytes, El Salvador).
- Producto: creador de CV guiado, local-first, sin registro, Open Source (MIT).
- Idioma UI/contenido: español El Salvador (`es-SV`), tono cercano/profesional.
- Las fases 0 a 5 están implementadas, incluida la validación 3.6. Quedan ATS y PWA/lanzamiento.

## Stack y restricciones

- Astro 5 (static) + React 19 + TypeScript strict + Tailwind CSS 4.
- Zustand, React Hook Form, Zod, Dexie.
- Node 24 / npm. Linux openSUSE Tumbleweed.
- **No** usar: Firebase Auth/Firestore/RTDB/Functions, Express/backend, IA de pago, SSR, auth, Docker obligatorio.
- **No** instalar dependencias pesadas de fases futuras antes de necesitarlas.
- Mantener JS inicial de landing bajo presupuesto (<300 KB gzip objetivo, medir en build).

## Arquitectura

- `src/domain/`: modelos/esquemas/servicios puros (sin React/Astro/DOM). Zod = fuente de verdad.
- `src/infrastructure/`: adaptadores (Dexie, storage, catálogo, PDF).
- `src/stores/`: Zustand. UI consume store/servicios, no Dexie directo.
- `src/components/`: UI reutilizable; sin lógica de negocio.
- `src/features/`: módulos funcionales.
- `src/data/`: datos estáticos locales.

## Convenciones

- TypeScript strict; evitar `any`.
- IDs: `crypto.randomUUID()` (ver `src/utils/id.ts`).
- Fechas internas ISO; fechas de CV como `{ year, month? }`.
- No mutar estado fuera del store/factory; usar schemas para validar entradas externas.
- No usar `dangerouslySetInnerHTML` con datos de usuario.
- No poner secretos en frontend.
- Mantener el módulo Banco v2 consistente (IDs/estructura) y no sobrescribir `resources/FlexiCV-Banco-v2/` original.

## Comandos de validación

```bash
npm run check    # astro check + tsc --noEmit
npm run lint     # eslint
npm run test     # vitest
npm run build    # build estático
npm run test:e2e # Chromium contra dist/
npm run audit:visual # vuelve a compilar y mide con Playwright
```

Ejecutar después de cambios relevantes. No afirmar que pasan si no se ejecutaron.

Para cambios de documentos consultá [docs/PDF.md](docs/PDF.md). Preservá la proyección compartida y la carga diferida. Después de compilar, `npm run test:pdf` permite repetir las pruebas de descarga incluidas en E2E.

## Persistencia

- DB: `flexicv_db` (Dexie). Tablas: `profiles`, `resumeVersions`, `settings`, `assets`, `assistantDrafts`, `snapshots`.
- Guardado automático con debounce y protección ante escrituras fuera de orden (comparar `updatedAt`).
- Backups JSON validados con Zod; confirmar antes de reemplazar.

## Asistente de redacción

- Revisar [docs/ASSISTANT.md](docs/ASSISTANT.md) antes de cambiar el asistente. Mantener su carga bajo demanda y la generación local.
- Los ejemplos y cargos sugeridos solo orientan. Transferir exclusivamente actividades confirmadas y habilidades seleccionadas de forma explícita.
- Proteger la revisión leída del borrador y del CV. Actualizar el perfil y eliminar el borrador en una sola transacción. Mantener los borradores temporales en memoria.
- Conservar las pruebas de la fase 3.6. Ejecutar la auditoría después de Playwright para que la reconstrucción de `dist/` no interrumpa las pruebas.

## Reglas para futuras sesiones

- Inspeccionar cambios existentes antes de editar; no borrar trabajo del usuario.
- No hacer commits/push/deploy sin autorización explícita.
- No operaciones destructivas de Git.
- Actualizar `docs/PROGRESS.md` al completar una fase.
- Si algo falla: encontrar causa raíz, corregir, revalidar, documentar limitación real.
