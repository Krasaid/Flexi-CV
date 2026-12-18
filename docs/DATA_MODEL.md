# Modelo de datos

Fuente de verdad: `src/domain/schemas/resume.schema.ts` (Zod).

## ResumeProfile

- `id` (uuid string)
- `schemaVersion` (int, default 1)
- `createdAt` / `updatedAt` (ISO datetime)
- `personalInfo`
- `professionalSummary`
- `workExperience[]`
- `education[]`
- `projects[]`
- `skills[]`
- `languages[]`
- `certifications[]`
- `volunteerExperience[]`
- `references[]`
- `additionalInformation[]`

## Submodelos

- **PersonalInfo**: nombre, apellido, título, email, teléfono, país/departamento/ciudad, website/linkedin/github/portfolio, `photoId`.
- **WorkExperience**: empresa, puesto, ubicación, tipo empleo, fechas parciales, `current`, descripción, logros.
- **Education**: institución, grado, área, fechas parciales, `current`, descripción.
- **Project**: nombre, rol, descripción, tecnologías, url, fechas, logros.
- **Skill**: nombre, categoría.
- **Language**: nombre, nivel (`basico|intermedio|avanzado|nativo`).
- **Certification**: nombre, emisor, fecha, expiración, credencial, url.
- **VolunteerExperience**: organización, rol, ubicación, fechas, descripción, logros.
- **Reference**: nombre, relación, contacto.
- **AdditionalSection**: título, items.

## Fechas

`PartialDate = { year: number; month?: 1-12 }`. Permite mes/año o solo año.

- Si `current=true`, no debe haber `endDate`.
- `endDate` no puede ser anterior a `startDate`.

## ResumeVersion (`resume-version.schema.ts`)

Permite variar presentación sin duplicar el perfil:

- `profileId`, `name`, `templateId` (`harvard-classic|minimal`), `pageSize` (`letter|a4`)
- `sectionOrder`, `hiddenSections`, `selectedItems`
- `summaryOverride`, `contentOverrides`
- `appearance` (`showPhoto`, `accentColor`)
- timestamps

## Validación

- **Borrador (`resumeProfileDraftSchema`)**: tolerante para edición incompleta.
- **Exportación (`resumeProfileExportSchema`)**: exige nombre, apellido, correo válido, teléfono y al menos una sección con contenido.

## Backup

`backup.schema.ts` (`flexicv-backup`, v1): incluye perfil, versiones, settings y assets (foto como data URL) para import/export validado.

## Migraciones

- `schemaVersion` en perfil (actual: 1).
- `formatVersion` en backup (actual: 1).
- Futuras migraciones: transformar payload al cargar/importar antes de validar.

## Borrador del asistente

`assistantDraftSchema` extiende la tabla `assistantDrafts` de `flexicv_db` sin cambiar sus índices. Admite respuestas aún incompletas. Se valida la respuesta completa al generar y el perfil completo al incorporar.

| Datos | Uso |
|---|---|
| `id`, `profileId`, `createdAt`, `updatedAt` | Identidad local, perfil propietario y revisión para escrituras concurrentes. |
| `perfilId`, `version`, `revision` | Perfil del catálogo o ruta manual y versión del banco utilizado. |
| `actividades` | Opciones por `accionId` o acciones libres con UUID e `inicio`. Cada una conserva su propio `detalle` y `resultado`. |
| `borradores` | Propuestas con `key`, `original`, `texto`, `confirmada` y `descartada`. Las antiguas sin vínculo no se aplican automáticamente. |
| `targetSection`, `targetEntryId`, `entry` | Sección, registro existente opcional y campos del alta. Año y mes se conservan como texto mientras se escribe. |
| `step`, `skills` | Etapa reanudable y selección explícita de habilidades. |

Los valores predeterminados permiten leer el formato anterior. Un alta usa la fábrica de la sección y el identificador del borrador. El año solo es válido, el mes requiere un año y las fechas pueden omitirse. Trabajo y voluntariado admiten ubicación y actividad actual. Proyectos conserva los campos propios de su modelo. Las tres secciones reciben las viñetas en `achievements`. Se preservan descripciones y logros anteriores. El respaldo v1 sigue incluyendo el CV aplicado y excluye las respuestas pendientes.

## Documento visible

La fase 5 utiliza el perfil y la versión existentes. `VisibleResume` es una proyección transitoria sin almacenamiento propio. El [manual de PDF](PDF.md) especifica las claves de `contentOverrides`, la diferencia entre ausencia y arreglo vacío en `selectedItems` y las condiciones para incluir una fotografía. Ni los respaldos ni las tablas de Dexie incluyen el PDF generado.
