# Flexi CV

**Flexi CV** es una aplicación web Open Source para crear currículums profesionales paso a paso. Está pensada para personas que buscan su primer empleo, estudiantes, trabajadores informales y profesionales que quieren mejorar su presentación laboral.

Proyecto de **Nexbytes** (El Salvador).

## Estado actual

**MVP en construcción — fases 0, 1 y 2 completadas (base técnica).**

- [x] Fase 0: auditoría inicial e integración del módulo `FlexiCV-Banco-v2`.
- [x] Fase 1: fundación del proyecto (Astro + React + TypeScript + Tailwind + calidad + docs).
- [x] Fase 2: dominio y persistencia (esquema Zod, Dexie/IndexedDB, Zustand, respaldos JSON).
- [ ] Fase 3: interfaz inicial (landing, onboarding, editor).
- [ ] Fase 4: asistente guiado.
- [ ] Fase 5: plantillas y PDF.
- [ ] Fase 6: inspector ATS.
- [ ] Fase 7: PWA, accesibilidad, rendimiento y lanzamiento.

## Principios

- 100% gratuito y Open Source (MIT).
- Sin registro obligatorio.
- Sin marcas de agua ni límites de descarga.
- Sin publicidad invasiva.
- Sin dependencia de IA de pago.
- Privacidad local por defecto: tus datos se guardan en tu navegador.
- Mobile First y preparado para funcionar offline (PWA en fase 7).
- PDF con texto real seleccionable (fase 5).
- Compatibilidad ATS como objetivo de diseño (no promesa absoluta).

## Stack

- **Frontend:** Astro + React + TypeScript (strict) + Tailwind CSS + Lucide React.
- **Estado/formularios:** Zustand, React Hook Form, Zod.
- **Persistencia local:** Dexie.js + IndexedDB.
- **Documentos (planificado):** pdfmake + PDF.js.
- **Pruebas:** Vitest, Testing Library, Playwright.
- **Calidad:** ESLint, Prettier, Astro Check, TypeScript strict.
- **Infra:** Firebase Hosting (estático) + Cloudflare R2 (recursos públicos opcionales).

## Requisitos

- Node.js >= 22.18 (probado con Node 24).
- npm.

## Instalación

```bash
npm install
```

## Desarrollo local

```bash
npm run dev
```

Abre la URL que muestra Astro (por defecto `http://localhost:4321`).

## Scripts

| Comando                | Descripción                                     |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo                          |
| `npm run build`        | Build estático de producción                    |
| `npm run preview`      | Vista previa del build                          |
| `npm run check`        | `astro check` + `tsc --noEmit`                  |
| `npm run lint`         | ESLint                                          |
| `npm run lint:fix`     | ESLint con autofix                              |
| `npm run format`       | Prettier (escribe)                              |
| `npm run format:check` | Prettier (verifica)                             |
| `npm run test`         | Vitest (unitarias/integración)                  |
| `npm run test:watch`   | Vitest en modo watch                            |
| `npm run test:e2e`     | Playwright (requiere build/preview y navegador) |

## Arquitectura

Estructura modular por funcionalidad:

```text
src/
  components/      # UI base, layout y componentes compartidos
  features/        # Módulos por dominio funcional (landing, editor, assistant, etc.)
  domain/          # Modelos, esquemas Zod, servicios y validadores (sin React/Astro)
  infrastructure/  # Dexie, almacenamiento, catálogo, PDF (adaptadores)
  stores/          # Zustand
  data/            # Datos estáticos locales (banco v2)
  pages/           # Rutas Astro
  layouts/         # Layouts Astro
  styles/          # Estilos globales y tokens
```

Reglas clave:

- El dominio no depende de React ni de Astro.
- Los componentes no acceden directamente a IndexedDB; usan repositorios/servicios.
- Zod es la fuente de verdad de los tipos.

Ver más en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) y [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md).

## Banco de actividades (FlexiCV-Banco-v2)

El módulo original se conserva en `resources/FlexiCV-Banco-v2/` y su integración de runtime vive en:

- `src/data/banco-cv-es-SV.v2.json`
- `src/infrastructure/catalog/banco.ts`
- `src/infrastructure/catalog/catalogo.ts`

Propiedades preservadas: 8 perfiles, 24 actividades, selección múltiple, actividad libre, detalles/resultados opcionales, confirmación individual, validaciones Zod y respaldo local ante fallas de R2.

## Configuración

Copia `.env.example` a `.env` si necesitás personalizar valores:

```bash
cp .env.example .env
```

Variables públicas:

- `PUBLIC_SITE_URL`: URL del sitio.
- `PUBLIC_R2_BASE_URL`: base pública de Cloudflare R2 (vacía = solo local).

No se deben incluir secretos ni credenciales privadas en el frontend.

## Privacidad

Flexi CV guarda la información del currículum localmente en el navegador (IndexedDB). No envía datos personales a R2 ni a servicios externos por defecto. Ver [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Despliegue

El proyecto genera salida estática (`dist/`) compatible con Firebase Hosting. Ver [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Licencia

MIT. Ver [LICENSE](LICENSE).

## Desarrollado por

[Nexbytes](https://nexbytes1.web.app/) — El Salvador.
