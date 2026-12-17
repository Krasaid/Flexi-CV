# Flexi CV · Banco de actividades de primer empleo

Módulo de datos y redacción para la versión 0.1.0 del editor. El contrato del banco es v2, revisión 1, en español de El Salvador. Conserva los 8 identificadores de perfil y las 24 claves de actividad del banco v1.

## Probar el módulo

Usá Node 24 o Node 22.18 en adelante de la serie 22, con npm. Desde la carpeta que contiene este archivo ejecutá lo siguiente.

```sh
npm ci
npm test
```

La prueba comprueba tipos y ejecuta la suite de Node. Las respuestas de red son simuladas. Podés instalar las dependencias una vez y ejecutar las pruebas sin conexión.

## Integración en el editor

Copiá el contenido de `src` a un módulo de tu proyecto con Zod 4. Si se ofrece desde una página estática, importalo al abrir el asistente para diferir el costo de Zod. En cada experiencia, presentá las opciones como casillas. Por cada opción marcada, creá dos campos opcionales independientes. Usá el texto de ayuda como placeholder y nunca como valor inicial. Permití varias tareas libres mediante la opción «Otra». Pedí que el usuario confirme el puesto real y la sección.

```ts
import { bancoLocal } from "./src/catalogo.ts";
import { crearBorradores, editar, confirmar, paraCV } from "./src/banco.ts";

const pendientes = crearBorradores(bancoLocal, {
  perfilId: "tienda",
  actividades: [
    { tipo: "opcion", accionId: "tienda_1", detalle: "por WhatsApp" },
    { tipo: "opcion", accionId: "tienda_3", detalle: "en un cuaderno" },
    { tipo: "otra", inicio: "Organicé los estantes" }
  ]
});

// Ejemplo de acciones de interfaz. Conectá cada operación a una decisión del usuario.
pendientes[0] = editar(pendientes[0], "Atendí consultas sobre precios por WhatsApp.");
pendientes[0] = confirmar(pendientes[0]);
const lineas = paraCV(pendientes); // Solo contiene la primera viñeta.
```

Mostrá cada viñeta como texto plano. Confirmar y editar devuelven objetos nuevos. Si la persona cambia un dato que sirvió para redactar una viñeta, volvé a generar su borrador y pedí otra confirmación. Mantené los demás elementos sin cambios. Guardá el texto aprobado en la experiencia para que un cambio futuro del catálogo no modifique un CV existente. Una selección vacía es válida durante la edición del formulario. Llamá a crearBorradores cuando haya al menos una actividad.

## Banco local y R2 opcional

La copia local completa funciona en cuanto se carga el módulo. Si tu aplicación requiere abrirse sin conexión, añadí los recursos del asistente al precaché de la PWA. Este módulo no instala un service worker ni escribe en IndexedDB.

Para servir una actualización, publicá únicamente el JSON de orientación en una ruta nueva, por ejemplo `/v2/r1/questions/es-SV.json`. Configurá el origen de Firebase Hosting para GET en CORS y usá el tipo application/json. Para archivos inmutables, cambiá la ruta a r2 al aumentar la revisión. Si la distribución del editor ya incluye la misma revisión, podés omitir la petición a R2.

Llamá a `cargarBanco(urlPublica)` con una URL de configuración confiable. Devuelve el banco, su origen y un aviso opcional. Si no recibe una URL, usa el banco local. Si la solicitud falla, tarda más de 2500 ms, devuelve un archivo inválido o pierde claves de la copia incluida, conserva la copia local. Aplicá la actualización al iniciar una nueva experiencia, sin sustituir las opciones de un formulario abierto. No envíes respuestas ni credenciales a R2.

## Migración desde v1

La versión 2 sustituye la selección única por una lista. Para una respuesta antigua con un perfil conocido, envolvé su acción en un elemento de actividades con tipo opcion, accionId, detalle y resultado. Si era libre, utilizá tipo otra e inicio. No copies los ejemplos del catálogo. Conservá el texto que la persona ya aprobó.

El banco no contiene el frontend, el motor PDF, las cuentas, la persistencia ni el despliegue. La redacción funciona con reglas locales y no necesita IA. Las sugerencias se pueden editar sin contratar servicios de revisión.
