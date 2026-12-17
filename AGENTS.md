# AGENTS.md — Flexi CV

Guía para agentes (OpenCode/IA) que trabajen en este repositorio.

## Contexto

- Proyecto: **Flexi CV** (Nexbytes, El Salvador).
- Producto: creador de CV guiado, local-first, sin registro, Open Source (MIT).
- Idioma UI/contenido: español El Salvador (`es-SV`), tono cercano/profesional.
- Estado: fases 0-2 implementadas; faltan 3-7 (UI completa, asistente UI, PDF, ATS, PWA/lanzamiento).

## Stack y restricciones

- Astro 5 (static) + React 19 + TypeScript strict + Tailwind CSS 4.
- Zustand, React Hook Form, Zod, Dexie.
- Node 24 / npm. Linux openSUSE Tumbleweed.
- **No** usar: Firebase Auth/Firestore/RTDB/Functions, Express/backend, IA de pago, SSR, auth, Docker obligatorio.
- **No** instalar dependencias pesadas de fases futuras antes de necesitarlas (pdfmake/pdfjs-dist se agregan en fases 5-6).
- Mantener JS inicial de landing bajo presupuesto (<300 KB gzip objetivo, medir en build).

## Arquitectura

- `src/domain/`: modelos/esquemas/servicios puros (sin React/Astro/DOM). Zod = fuente de verdad.
- `src/infrastructure/`: adaptadores (Dexie, storage, catalogo, pdf futuro).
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
```

Ejecutar después de cambios relevantes. No afirmar que pasan si no se ejecutaron.

## Persistencia

- DB: `flexicv_db` (Dexie). Tablas: `profiles`, `resumeVersions`, `settings`, `assets`, `assistantDrafts`, `snapshots`.
- Guardado automático con debounce y protección ante escrituras fuera de orden (comparar `updatedAt`).
- Backups JSON validados con Zod; confirmar antes de reemplazar.

## Reglas para futuras sesiones

- Inspeccionar cambios existentes antes de editar; no borrar trabajo del usuario.
- No hacer commits/push/deploy sin autorización explícita.
- No operaciones destructivas de Git.
- Actualizar `docs/PROGRESS.md` al completar una fase.
- Si algo falla: encontrar causa raíz, corregir, revalidar, documentar limitación real.
