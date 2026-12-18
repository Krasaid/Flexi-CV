// Verificación de los cinco archivos de prueba. No ejecuta el inspector de Flexi CV.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getDocument, version } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ruta = nombre => new URL(nombre, import.meta.url);
const base = JSON.parse(await readFile(ruta('referencia.json'), 'utf8'));
const normalizar = texto => texto.normalize('NFC').replace(/\s+/gu, ' ').trim();
const poppler = process.argv.includes('--poppler');
const hashes = new Set();

// Solo describe el texto que debe tener cada archivo de prueba.
// A los diagnósticos del producto se les debe pasar SIEMPRE la misma base.
function textoDelArchivo(id) {
  const r = structuredClone(base);
  const exp = r.secciones.find(s => s.id === 'experiencia');
  if (id === 'B') exp.logros.pop();
  if (id === 'C') r.correo = 'ana.munoz@example.co';
  if (id === 'D') [r.secciones[1], r.secciones[2]] = [r.secciones[2], r.secciones[1]];
  if (id === 'E') exp.logros.push(exp.logros[1]);
  return normalizar([
    r.nombre, r.titulo, [r.ubicacion, r.correo, r.telefono].join(' | '),
    ...r.secciones.flatMap(s => [s.titulo, ...s.lineas, ...(s.logros ?? []).map(l => '• ' + l)])
  ].join(' '));
}

console.log('PDF.js', version, poppler ? '+ pdftotext' : '');
for (const id of 'ABCDE') {
  const archivo = ruta(id + '.pdf');
  const bytes = await readFile(archivo);
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert(!hashes.has(hash), 'Archivo repetido en caso ' + id);
  hashes.add(hash);
  const tarea = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  try {
    const doc = await tarea.promise;
    assert.equal(doc.numPages, 1);
    const pagina = await doc.getPage(1);
    const { items } = await pagina.getTextContent();
    // Estos cinco PDF contienen líneas completas, sin palabras fragmentadas.
    const texto = normalizar(items.filter(i => typeof i.str === 'string').map(i => i.str).join(' '));
    assert.equal(texto, textoDelArchivo(id), 'Texto inesperado en ' + id);
    if (poppler) {
      const salida = execFileSync('pdftotext', ['-enc', 'UTF-8', fileURLToPath(archivo), '-'], { encoding: 'utf8' });
      assert.equal(normalizar(salida), texto, 'Lecturas distintas en ' + id);
    }
    console.log(id + '.pdf OK', hash);
  } finally {
    await tarea.destroy();
  }
}
console.log('5/5 archivos de control verificados. Falta ejecutar por separado el inspector del proyecto.');
