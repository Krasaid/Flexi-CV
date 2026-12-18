# Pruebas

## Ejecución local

Usá Node 24 y las dependencias del proyecto con Chromium de Playwright instalado. Ejecutá en orden desde la raíz. La auditoría reconstruye `dist/` y necesita el puerto 4331 disponible. Playwright sirve la compilación estática en el puerto 4321.

```bash
npm run check
npm run lint
npm run test
npm run build
npm run test:e2e
npm run audit:visual
```

Para repetir solo el flujo guiado después del build, usá `npm run test:e2e -- tests/e2e/assistant.spec.ts`. El informe visual se genera en `test-results/visual-audit/reports/summary.json` y su índice en `test-results/visual-audit/index.html`.

## Vitest

- Las pruebas anteriores cubren fechas, Unicode, validación del CV, URLs, versiones, Banco v2, catálogo remoto inaccesible, persistencia, orden de escrituras y respaldo JSON.
- `tests/unit/assistant.test.ts` recorre las ocho experiencias y las 24 actividades sin copiar ejemplos. Prueba texto libre, cambios de selección, estados de aprobación, fechas, habilidades, duplicados y los tres destinos.
- `tests/integration/assistant.test.ts` usa Dexie con `fake-indexeddb`. Verifica recuperación, aislamiento, concurrencia, descarte, eliminación del perfil, sesión temporal y reversión transaccional ante un error inducido después de escribir el perfil.

## Playwright

Se mantienen las pruebas de portada, creación, edición, navegación, ajuste automático y zoom de la fase 3.6. `tests/e2e/assistant.spec.ts` comprueba la carga diferida y los siguientes recorridos.

| Caso | Resultado exigido |
|---|---|
| A01 | Primer empleo y tienda. Solo dos de tres actividades aparecen tras recargar. |
| A02 | La propuesta editada de un proyecto se ve en el editor y el documento. |
| A03 | Se reanuda el paso con los detalles independientes después de recargar. |
| A04 | Editar una propuesta confirmada obliga a aprobarla de nuevo. |
| A05 | Ampliar un registro conserva descripción y logros y avisa de repeticiones. |
| A06 | El doble clic genera un único registro persistente. |
| A07 | Descartar y recargar no restaura el borrador. |
| A08 | A 375 px se incorpora voluntariado y una habilidad elegida. |
| A09 | Se completa la escritura con la red desconectada tras la carga local. |
| A10 | Los marcadores privados no aparecen en URL, cabeceras inspeccionadas ni cuerpos de solicitudes. |

Otros dos recorridos simulan un error al borrar el borrador en IndexedDB y verifican que el modo temporal permite crear, continuar y aplicar sin persistir respuestas. La auditoría [UI_AUDIT.md](UI_AUDIT.md) detalla los tamaños y límites de la inspección.

## Convenciones

Usar datos ficticios y contextos de navegador aislados. Mantener casos válidos e inválidos de Zod, probar cambios de persistencia con transacciones reales de Dexie y conservar las comprobaciones previas sin deshabilitarlas.

## Exportación PDF

Después del build podés ejecutar solo `npm run test:pdf`. Los mismos casos se ejecutan con `npm run test:e2e`. Los archivos de prueba se escriben en `test-results/pdf-review/`, fuera del control de versiones.

- Vitest comprueba orden, texto personalizado, selecciones vacías, fechas, exclusión de datos, requisitos del esquema, enlaces, nombres de descarga, límites de fotos y estado editable anterior al guardado.
- Playwright descarga las cuatro combinaciones de plantilla y papel. PDF.js lee los archivos desde disco y valida dimensiones con tolerancia de 1 pt, presencia y orden de textos independientes, enlaces, márgenes, secuencia de líneas y caracteres. Si está instalado, Poppler contrasta las cuatro muestras usando `pdftotext`.
- La prueba de primer empleo toma una huella SHA-256 de la copia enviada al worker y la compara con la descarga. Después edita y vuelve a exportar sin esperar el autoguardado.
- Los casos de recuperación cubren recursos no disponibles, primer uso sin conexión, reintento, modo temporal, fotos, doble clic y respuestas tardías. La prueba de tráfico utiliza Chromium DevTools Protocol y registra los bytes transferidos en `trafico.json`. Las cargas de interfaz preexistentes se distinguen de los recursos locales del PDF.
- La auditoría visual del editor sigue siendo independiente. Para revisar saltos, renderizá todas las páginas de las descargas y contrastalas con sus textos extraídos siguiendo [PDF.md](PDF.md). No basta con observar el HTML del editor.
