# Asistente guiado de Flexi CV

El asistente ayuda a describir actividades reales de estudio, trabajo, apoyo familiar o voluntariado. Genera frases en el navegador mediante las reglas del Banco v2. La persona decide qué hizo, cómo lo cuenta y en qué sección aparecerá.

## Usarlo en el editor

Elegí **Ayudarme a redactar** desde Experiencia laboral, Proyectos o Voluntariado. El orden inicial de «Busco mi primer empleo» también habilita el acceso en Datos personales. El editor mantiene los campos manuales. Si ya hay datos, el acceso se vuelve más compacto.

| Etapa | Qué podés hacer |
|---|---|
| Experiencia | Elegí un perfil del catálogo o «Otra experiencia». Cambiar de perfil con actividades requiere aceptar que se reiniciarán las respuestas del borrador. |
| Actividades | Marcá una o varias opciones. Podés escribir, corregir y eliminar acciones propias. Para continuar se requiere al menos una acción válida. |
| Detalles | Completá cómo hiciste cada actividad y qué resultado pudiste comprobar. Ambos datos son opcionales. Podés revisar la frase preliminar, consultar un ejemplo o quitar una actividad. |
| Propuestas | Editá, confirmá o descartá cada frase. El contador indica cuántas se incorporarán. Necesitás una confirmación para avanzar. |
| Destino | Revisá la sección sugerida, elegí otra o seleccioná un registro existente. Para un registro nuevo escribí al menos un nombre o participación. El botón «Usar sugerencia» copia el cargo al campo editable solo si lo pedís. |
| Habilidades | Si hay opciones pertinentes, elegí únicamente las que reconocés como propias. Podés seguir sin marcar nada. Si no hay opciones se pasa al resumen. |
| Resumen | Revisá destino, registro, cargo, actividades nuevas, coincidencias y habilidades. «Volver a revisar» vuelve a las propuestas. «Agregar a mi currículum» aplica la selección y abre la sección actualizada. |

En móvil el diálogo ocupa la pantalla y usa la altura del área visible. En escritorio conserva el contexto del editor. Las preguntas se desplazan dentro del diálogo y las acciones de navegación permanecen accesibles.

## Redacción, identidad y confirmación

El motor de `src/infrastructure/catalog/banco.ts` comprueba la respuesta con `RespuestaSchema` y combina el inicio de la acción elegida con el detalle. Si hay resultado, genera otra oración. Normaliza espacios, mayúscula inicial y puntuación. Las actividades libres usan las mismas reglas y requieren un verbo o texto que aporte la persona. La ruta interna `manual` admite exclusivamente acciones propias.

Cada sugerencia usa el identificador de la opción o el UUID de la actividad libre. `crearBorradores()` genera pendientes. `editar()` invalida la confirmación aunque el texto anterior ya estuviera aprobado. `confirmar()` requiere contenido y aprueba solo esa frase. Descartar la deja fuera. Restaurar recupera la versión generada y exige confirmar de nuevo. Volver a editar una respuesta invalida su propuesta y conserva las demás sin regenerarlas. Los cambios de propuesta o de actividad reinician la selección de habilidades para que se vuelva a revisar.

La transferencia usa `paraCV()` solo sobre confirmaciones vigentes vinculadas a actividades presentes. Las coincidencias se buscan entre las propuestas del lote y en las viñetas y líneas de descripción del registro elegido. Para altas también se comparan registros con el mismo nombre y cargo. Se normalizan Unicode NFC, espacios, mayúsculas y puntuación final. Las coincidencias se muestran y se omiten. Si no queda contenido nuevo se desactiva la incorporación.

## Criterios éticos

- Los ejemplos y los textos de ayuda son orientación. Nunca se usan como respuestas predeterminadas.
- No inventar empresas, puestos, empleos, certificaciones, responsabilidades, cantidades, clientes, ventas ni porcentajes. No afirmar que un apoyo informal fue un empleo formal.
- La sección y el puesto sugeridos requieren revisión. La participación puede describirse con palabras propias. No exigir fechas desconocidas.
- Los temas internos solo permiten formular preguntas de autoevaluación. Se usa una lista limitada de temas de propuestas confirmadas sin editar. Una mención explícita de WhatsApp puede ofrecer una pregunta adicional. No se otorgan competencias ni niveles. Se omiten habilidades ya presentes y se requiere selección explícita.

## Guardado y recuperación

El asistente trabaja en un borrador separado del perfil. El autoguardado espera 800 ms de inactividad y también intenta guardar al ocultar la pestaña. Para asegurar la conservación, usá **Guardar y continuar después** y esperá el cierre. También podés seguir editando o descartar.

Al volver, **Tenés una experiencia sin terminar** permite continuar, empezar otra o descartar. Puede haber varios borradores del mismo perfil. Se consultan por `profileId`. La identidad del perfil del CV es distinta del identificador de catálogo `perfilId`. El respaldo JSON del CV no incluye estas respuestas pendientes.

La sesión serializa escrituras y exige la revisión leída. El descarte espera las operaciones en curso y cierra la cola. La aplicación valida el perfil, espera guardados manuales pendientes y verifica las revisiones en una transacción de Dexie. La actualización del perfil y la eliminación del borrador se confirman juntas. Zustand publica el resultado después del éxito. El bloqueo del botón, la revisión y la eliminación transaccional evitan aplicar dos veces. Un fallo conserva el borrador para reintentar. Si otra pestaña cambió el perfil, recargá y revisá de nuevo la información guardada antes de aplicarla.

Con el guardado desactivado, tanto los cambios del currículum como los borradores temporales permanecen en memoria. Al recargar o cerrar se pierden. Reactivar el guardado persiste el perfil actual. Los borradores temporales no se copian automáticamente a IndexedDB. Eliminar un perfil retira sus borradores.

## Datos públicos y privados

El archivo público `src/data/banco-cv-es-SV.v2.json` contiene preguntas, opciones, temas, sugerencias y ejemplos. Las respuestas, nombres, resultados y textos editados quedan en el navegador. No se envían a servicios de lenguaje ni a telemetría. La persistencia local depende de la disponibilidad y las políticas del navegador.

Si se configura `PUBLIC_R2_BASE_URL`, `cargarBanco()` puede leer la ruta pública fija `/v2/r1/questions/es-SV.json` sin credenciales ni referente. Se valida la revisión y la continuidad de los identificadores. Ante un fallo o un catálogo incompatible se usa `bancoLocal`. Si el borrador corresponde a la revisión incluida, se conserva esa copia. Si necesita una opción exclusiva de otra revisión y no está disponible, conservá el borrador para retomarlo cuando esté accesible.

## Ampliar el Banco v2

1. Trabajá sobre la copia de ejecución en `src/data/`. Conservá intacto `resources/FlexiCV-Banco-v2/`.
2. Para un perfil, asigná un ID nuevo y estable. Usá minúsculas ASCII, dígitos, guion o guion bajo y empezá con letra. Reservá `manual`. Definí nombre, puesto orientativo, sección compatible y las tres preguntas en orden de acción, detalle y resultado. El control de selección es múltiple. Podés asociar un icono en `steps/Activities.tsx`.
3. Para agregar una acción, añadí una opción a `preguntas[0].opciones` con ID único global, texto sencillo, inicio en primera persona sin puntuación final, ejemplos de detalle y resultado y temas pertinentes. Revisá si corresponde una pregunta de habilidad en `assistant-service.ts`.
4. El ejemplo del perfil debe apuntar a una de sus acciones y coincidir exactamente con la frase ensamblada. Validá con `BancoSchema`. Nunca reutilicés, renombrés ni trasladés IDs existentes. Incrementá `revision` para cambios compatibles y mantené `version` en 2.
5. Conservá las pruebas de las opciones anteriores. Extendé la cobertura y los recuentos del catálogo cuando la ampliación sea intencional. Ejecutá [las validaciones](TESTING.md). Publicar una revisión remota es una operación separada.

## Límites

El motor no interpreta el significado, verifica hechos ni corrige concordancia gramatical. Dos paráfrasis pueden pasar la comparación de duplicados. La persona debe revisar el contenido. El funcionamiento sin red requiere que el navegador ya tenga los recursos del asistente. No hay instalación offline garantizada, sincronización entre equipos, exportación PDF ni evaluación ATS en esta fase.
