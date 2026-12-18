import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { extractPdfText } from '@/domain/services/pdf-extractor';
import { runAtsReview } from '@/domain/services/ats-diagnostic';
import type { VisibleResume, Line } from '@/domain/services/visible-resume';
import {
  createDefaultResumeBundle,
  createEducation,
  createWorkExperience,
} from '@/domain/models/resume-factory';
import { projectResume } from '@/domain/services/visible-resume';

const WIN_ANSI: Record<string, number> = {
  'á': 0xe1,
  'é': 0xe9,
  'í': 0xed,
  'ó': 0xf3,
  'ú': 0xfa,
  'ñ': 0xf1,
  'ü': 0xfc,
  'Á': 0xc1,
  'É': 0xc9,
  'Í': 0xcd,
  'Ó': 0xd3,
  'Ú': 0xda,
  'Ñ': 0xd1,
  'Ü': 0xdc,
  '–': 0x96,
  '—': 0x97,
  '•': 0x95,
  '·': 0xb7,
  '“': 0x93,
  '”': 0x94,
};

function encodeWinAnsi(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code < 128) bytes.push(code);
    else bytes.push(WIN_ANSI[char] ?? 0x3f);
  }
  return Uint8Array.from(bytes);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function buildPdf(pagesLines: string[][]): Blob {
  const pageCount = pagesLines.length;
  const fontObjectNumber = 3 + pageCount * 2;
  const objects: { number: number; body: Uint8Array }[] = [];
  const ascii = (text: string) => new TextEncoder().encode(text);

  objects.push({
    number: 1,
    body: ascii('<< /Type /Catalog /Pages 2 0 R >>'),
  });
  const kids = pagesLines
    .map((_, index) => `${3 + index * 2} 0 R`)
    .join(' ');
  objects.push({
    number: 2,
    body: ascii(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`),
  });

  pagesLines.forEach((lines, index) => {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    objects.push({
      number: pageObject,
      body: ascii(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
          `/Resources << /Font << /F1 ${fontObjectNumber} 0 R >> >> ` +
          `/Contents ${contentObject} 0 R >>`,
      ),
    });
    const escapedLines = lines.map((line) =>
      line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'),
    );
    const contentBytes = concatBytes([
      encodeWinAnsi('BT\n/F1 11 Tf\n72 740 Td\n14 TL\n'),
      ...escapedLines.map((line) =>
        concatBytes([encodeWinAnsi(`(${line}) Tj T*\n`)]),
      ),
      ascii('ET\n'),
    ]);
    objects.push({
      number: contentObject,
      body: concatBytes([
        ascii(`<< /Length ${contentBytes.length} >>\nstream\n`),
        contentBytes,
        ascii('\nendstream'),
      ]),
    });
  });

  objects.push({
    number: fontObjectNumber,
    body: ascii(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ),
  });

  objects.sort((a, b) => a.number - b.number);
  const chunks: Uint8Array[] = [ascii('%PDF-1.4\n')];
  const offsets: number[] = [];
  let length = chunks[0].length;
  for (const object of objects) {
    offsets[object.number] = length;
    const header = ascii(`${object.number} 0 obj\n`);
    const footer = ascii('\nendobj\n');
    chunks.push(header, object.body, footer);
    length += header.length + object.body.length + footer.length;
  }
  const xrefOffset = length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let number = 1; number <= objects.length; number += 1) {
    xref += `${String(offsets[number]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(ascii(xref));

  return new Blob([concatBytes(chunks).buffer as ArrayBuffer], {
    type: 'application/pdf',
  });
}

function atsFixture() {
  const { profile, version } = createDefaultResumeBundle();
  Object.assign(profile.personalInfo, {
    firstName: 'Ana Sofía',
    lastName: 'Muñoz',
    email: 'ana.munoz@example.test',
    phone: '+503 7000 0142',
    professionalTitle: 'Asistente de proyectos',
    city: 'Santa Ana',
  });
  profile.professionalSummary = 'Me interesa la gestión de proyectos culturales.';
  profile.workExperience = [
    createWorkExperience({
      position: 'Apoyo administrativo',
      company: 'Tienda Güija',
      startDate: { year: 2023 },
      endDate: { year: 2024 },
      description: 'Atención al público.',
      achievements: ['Registré las ventas del día.', 'Organicé los pedidos por zona.'],
    }),
  ];
  profile.education = [
    createEducation({
      degree: 'Bachillerato general',
      institution: 'Instituto del Lago',
      startDate: { year: 2021 },
      endDate: { year: 2023 },
    }),
  ];
  version.hiddenSections = [];
  version.sectionOrder = [
    'personalInfo',
    'professionalSummary',
    'workExperience',
    'education',
  ];
  return { profile, version };
}

function pdfLinesFor(profile: ReturnType<typeof atsFixture>['profile'], version: ReturnType<typeof atsFixture>['version']) {
  const visible = projectResume(profile, version);
  const lines: string[] = [];
  for (const block of visible.blocks) {
    if (block.title) lines.push(block.title);
    for (const entry of block.entries) {
      for (const line of entry) {
        lines.push(line.kind === 'bullet' ? `• ${line.text}` : line.text);
      }
    }
  }
  return lines;
}

describe('integración PDF real + diagnóstico ATS', () => {
  it('extrae texto real con acentos y no produce hallazgos en un CV correcto', async () => {
    const { profile, version } = atsFixture();
    const lines = pdfLinesFor(profile, version);
    const extracted = await extractPdfText(buildPdf([lines]));
    expect(extracted.error).toBeUndefined();
    expect(extracted.totalPages).toBe(1);
    expect(extracted.blobHash).toMatch(/^[a-f0-9]{64}$/);
    expect(extracted.pages[0]?.text).toContain('Ana Sofía Muñoz');
    expect(extracted.pages[0]?.text).toContain('Tienda Güija');
    const textLines = (extracted.pages[0]?.text ?? '').split('\n').filter(Boolean);
    expect(textLines.length).toBeGreaterThan(8);
    expect(textLines).toContain('Perfil profesional');
    expect(textLines).toContain('Educación');

    const report = runAtsReview({
      pages: extracted.pages,
      totalPages: extracted.totalPages,
      pageErrors: extracted.pageErrors,
      profile,
      version,
    });
    expect(report.summary.issues).toBe(0);
    expect(report.summary.notEvaluable).toBe(0);
    expect(report.checks.every((c) => c.status === 'ok')).toBe(true);
  });

  it('detecta faltantes reales en el PDF extraído', async () => {
    const { profile, version } = atsFixture();
    const lines = pdfLinesFor(profile, version).map((line) =>
      line.replace('Tienda Güija', '').replace('ana.munoz@example.test', ''),
    );
    const extracted = await extractPdfText(buildPdf([lines]));
    expect(extracted.error).toBeUndefined();
    const report = runAtsReview({
      pages: extracted.pages,
      totalPages: extracted.totalPages,
      profile,
      version,
    });
    const integrity = report.checks.find((c) => c.id === 'integridad')!;
    const contact = report.checks.find((c) => c.id === 'contacto')!;
    expect(integrity.findings.some((f) => f.id === 'texto-faltante')).toBe(true);
    expect(contact.findings.some((f) => f.id === 'correo-no-recuperado')).toBe(true);
  });

  it('un PDF real de dos páginas informa el total y lee ambas', async () => {
    const { profile, version } = atsFixture();
    const lines = pdfLinesFor(profile, version);
    const first = lines.slice(0, 6);
    const second = lines.slice(6);
    const extracted = await extractPdfText(buildPdf([first, second]));
    expect(extracted.error).toBeUndefined();
    expect(extracted.totalPages).toBe(2);
    expect(extracted.pages).toHaveLength(2);
    const report = runAtsReview({
      pages: extracted.pages,
      totalPages: extracted.totalPages,
      profile,
      version,
    });
    expect(report.summary.issues).toBe(0);
    expect(report.pagesRead).toBe(2);
  });

  it('un PDF real sin contenido de texto informa PDF sin texto extraíble', async () => {
    const extracted = await extractPdfText(buildPdf([[]]));
    expect(extracted.error).toBeUndefined();
    expect(extracted.pages[0]?.text.trim()).toBe('');
    const report = runAtsReview({
      pages: extracted.pages,
      totalPages: extracted.totalPages,
    });
    expect(report.findings[0]?.id).toBe('pdf-sin-texto');
    expect(report.summary.ok).toBe(0);
  });

  it('un archivo que no es PDF devuelve error de lectura, no texto vacío', async () => {
    const extracted = await extractPdfText(
      new Blob(['esto no es un pdf'], { type: 'application/pdf' }),
    );
    expect(extracted.error).toBeTruthy();
    expect(extracted.errorKind).toBe('document');
    expect(extracted.pages).toEqual([]);
  });
});

/** Control ATS externo: cinco PDF sintéticos con su referencia independiente. */
describe('control ATS externo: cinco PDF contra extractor y motor de producción', () => {
  const CONTROL_DIR = path.resolve(__dirname, '../fixtures/FlexiCV-ATS-Control');

  interface SeccionReferencia {
    id: string;
    titulo: string;
    lineas: string[];
    logros?: string[];
  }

  interface ReferenciaControl {
    nombre: string;
    titulo: string;
    correo: string;
    telefono: string;
    secciones: SeccionReferencia[];
  }

  let referencia: ReferenciaControl;

  const line = (text: string, kind: Line['kind'] = 'body'): Line => ({ text, kind });
  const bullet = (text: string): Line => ({ text, kind: 'bullet' });

  /**
   * Adaptación única de referencia.json al tipo real de contenido visible
   * esperado (VisibleResume), como lo proyecta el editor. La misma
   * referencia se usa para los cinco casos.
   */
  function visibleEsperada(): VisibleResume {
    const porId = new Map(referencia.secciones.map((s) => [s.id, s]));
    const info = porId.get('datos');
    const blocks: VisibleResume['blocks'] = [
      {
        key: 'personalInfo',
        title: '',
        entries: [
          [
            line(referencia.nombre, 'name'),
            line(referencia.titulo, 'contact'),
            line((info?.lineas ?? []).join(' '), 'contact'),
          ],
        ],
      },
    ];
    const resumen = porId.get('perfil')!;
    blocks.push({
      key: 'professionalSummary',
      title: resumen.titulo,
      entries: [resumen.lineas.map((t) => line(t))],
    });
    const exp = porId.get('experiencia')!;
    blocks.push({
      key: 'workExperience',
      title: exp.titulo,
      entries: [
        [...exp.lineas.map((t) => line(t, 'title')), ...(exp.logros ?? []).map((t) => bullet(t))],
      ],
    });
    const edu = porId.get('educacion')!;
    blocks.push({
      key: 'education',
      title: edu.titulo,
      entries: [edu.lineas.map((t) => line(t, 'title'))],
    });
    const proy = porId.get('proyectos')!;
    blocks.push({
      key: 'projects',
      title: proy.titulo,
      entries: [proy.lineas.map((t) => line(t))],
    });
    const hab = porId.get('habilidades')!;
    blocks.push({
      key: 'skills',
      title: hab.titulo,
      entries: [hab.lineas.map((t) => line(t))],
    });
    return { blocks };
  }

  async function controlPdf(id: string): Promise<Blob> {
    const bytes = await readFile(path.join(CONTROL_DIR, `${id}.pdf`));
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  }

  function checkDe(report: ReturnType<typeof runAtsReview>, id: string) {
    const check = report.checks.find((c) => c.id === id);
    expect(check, `falta la comprobación ${id}`).toBeTruthy();
    return check!;
  }

  beforeAll(async () => {
    const raw = await readFile(path.join(CONTROL_DIR, 'referencia.json'), 'utf8');
    referencia = JSON.parse(raw) as ReferenciaControl;
  });

  const casos = ['A', 'B', 'C', 'D', 'E'] as const;

  it.each(casos)(
    'caso %s: extrae texto real y ejecuta el diagnóstico completo',
    async (id) => {
      const extracted = await extractPdfText(await controlPdf(id));
      expect(extracted.error).toBeUndefined();
      expect(extracted.errorKind).toBeUndefined();
      expect(extracted.pageErrors ?? []).toEqual([]);
      expect(extracted.totalPages).toBe(1);
      expect(extracted.blobHash).toMatch(/^[a-f0-9]{64}$/);

      const texto = extracted.pages[0]?.text ?? '';
      const visible = visibleEsperada();
      const { profile, version } = createDefaultResumeBundle();
      profile.personalInfo.email = referencia.correo;
      profile.personalInfo.phone = referencia.telefono;

      const report = runAtsReview({
        pages: extracted.pages,
        totalPages: extracted.totalPages,
        pageErrors: extracted.pageErrors,
        extractionError: extracted.error ?? null,
        extractionErrorKind: extracted.errorKind,
        visible,
        profile,
        version,
        firstJob: false,
      });

      expect(report.pagesRead).toBe(1);
      // El texto copiable y los hallazgos se verifican por separado.
      const vinietas = texto.split('\n').filter((l) => l.trim().startsWith('•'));

      if (id === 'A') {
        expect(vinietas).toEqual([
          '• Registré pedidos en el mostrador.',
          '• Conté las existencias de productos.',
        ]);
        expect(texto).toContain('Ana Sofía Muñoz');
        expect(report.summary.issues).toBe(0);
        expect(report.summary.suggestions).toBe(0);
        expect(report.checks.every((c) => c.status === 'ok')).toBe(true);
      }

      if (id === 'B') {
        expect(vinietas).toEqual(['• Registré pedidos en el mostrador.']);
        expect(texto).not.toContain('Conté las existencias de productos.');
        const faltante = checkDe(report, 'integridad').findings.find(
          (f) => f.id === 'texto-faltante',
        );
        expect(faltante).toBeTruthy();
        expect(faltante?.record).toBe('workExperience.0');
        expect(report.preservedText).not.toContain('Conté las existencias');
      }

      if (id === 'C') {
        expect(texto).toContain('ana.munoz@example.co');
        expect(texto).not.toContain('ana.munoz@example.com');
        const contacto = checkDe(report, 'contacto');
        // La coincidencia parcial del correo no cuenta como recuperado.
        expect(contacto.findings.some((f) => f.id === 'correo-no-recuperado')).toBe(true);
      }

      if (id === 'D') {
        const educacion = texto.indexOf('Educación');
        const experiencia = texto.indexOf('Experiencia laboral');
        expect(educacion).toBeGreaterThanOrEqual(0);
        expect(experiencia).toBeGreaterThan(educacion);
        expect(
          checkDe(report, 'orden').findings.some((f) => f.id === 'orden-secciones'),
        ).toBe(true);
        // Ambas secciones siguen presentes: sin hallazgos de integridad.
        expect(checkDe(report, 'integridad').findings).toEqual([]);
      }

      if (id === 'E') {
        const repetida = vinietas.filter((l) =>
          l.includes('Conté las existencias de productos.'),
        );
        expect(repetida).toHaveLength(2);
        expect(
          checkDe(report, 'duplicados').findings.some((f) => f.id === 'viñeta-duplicada'),
        ).toBe(true);
        expect(report.summary.issues).toBeGreaterThan(0);
      }
    },
  );

  it('caso D con orden elegido deliberadamente por el usuario deja de alertar', async () => {
    const extracted = await extractPdfText(await controlPdf('D'));
    expect(extracted.error).toBeUndefined();
    const visible = visibleEsperada();
    // El usuario eligió Educación antes de Experiencia laboral.
    const blocks = visible.blocks.slice();
    const eduIndex = blocks.findIndex((b) => b.key === 'education');
    const expIndex = blocks.findIndex((b) => b.key === 'workExperience');
    const [edu] = blocks.splice(eduIndex, 1);
    blocks.splice(expIndex > eduIndex ? expIndex - 1 : expIndex, 0, edu);
    visible.blocks = blocks;

    const { profile, version } = createDefaultResumeBundle();
    profile.personalInfo.email = referencia.correo;
    profile.personalInfo.phone = referencia.telefono;

    const report = runAtsReview({
      pages: extracted.pages,
      totalPages: extracted.totalPages,
      visible,
      profile,
      version,
      firstJob: false,
    });
    expect(
      checkDe(report, 'orden').findings.some((f) => f.id === 'orden-secciones'),
    ).toBe(false);
    expect(report.summary.issues).toBe(0);
  });
});
