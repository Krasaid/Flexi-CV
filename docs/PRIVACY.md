# Privacidad

## Comportamiento real (fase 2)

- Los datos del CV se guardan **localmente** en el navegador mediante IndexedDB (`flexicv_db`).
- La configuración ligera puede usar almacenamiento local del navegador.
- No hay registro, cuentas ni sincronización en la nube.
- No se envían datos personales a Cloudflare R2. R2 solo sirve recursos públicos opcionales (ej. catálogo JSON).
- No se integran herramientas de seguimiento de terceros por defecto.
- El usuario puede exportar/importar un respaldo JSON y borrar todos los datos locales.

## Responsabilidad del usuario

- Si borra datos del navegador/dispositivo, puede perder su CV si no tiene respaldo.
- Los respaldos JSON contienen la información del CV; guárdalos en un lugar seguro.

## Futuro

Cualquier función que implique envío de datos (IA opcional, sincronización, analítica) deberá ser explícita, opcional y documentada antes de implementarse.
