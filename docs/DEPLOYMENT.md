# Despliegue

## Firebase Hosting (app estática)

1. Construir: `npm run build` (genera `dist/`).
2. Configurar proyecto Firebase existente (no crear recursos automáticamente).
3. `firebase.json` ya apunta a `dist` con headers de cache/seguridad básicos.
4. Desplegar manualmente: `firebase deploy --only hosting`.

No desplegar automáticamente ni modificar proyectos Firebase sin autorización.

## Cloudflare R2 (recursos públicos opcionales)

Usar solo para recursos públicos versionados (banco JSON, fuentes, plantillas, previews).
No subir datos personales.

Estructura sugerida:

```text
flexicv-public/v2/r1/questions/es-SV.json
```

Configurar CORS para permitir GET desde el dominio de la app. Usar `Content-Type: application/json` y rutas versionadas/inmutables.

Variables frontend:

- `PUBLIC_R2_BASE_URL=https://<dominio-publico-r2>`

Si falta o falla R2, la app usa `src/data/banco-cv-es-SV.v2.json`.

## Caché

- Assets con hash: `max-age=31536000, immutable`.
- HTML/manifest/json: `must-revalidate`.
- `sw.js` (cuando exista): `must-revalidate`.
