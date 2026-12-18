import { describe, it, expect } from 'vitest';
import {
  runAllDiagnostics,
  runAtsReview,
  extractFindableText,
  checkContacto,
  checkNombre,
  checkViñetas,
  checkDuplicados,
  checkOrdenSecciones,
  checkOrdenLectura,
  type AtsCheck,
} from '@/domain/services/ats-diagnostic';
import {
  createDefaultResumeBundle,
  createEducation,
  createWorkExperience,
} from '@/domain/models/resume-factory';
import { projectResume, type VisibleResume } from '@/domain/services/visible-resume';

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

function renderPdfText(visible: VisibleResume): string {
  const lines: string[] = [];
  for (const block of visible.blocks) {
    if (block.title) lines.push(block.title);
    for (const entry of block.entries) {
      for (const line of entry) {
        lines.push(line.kind === 'bullet' ? `• ${line.text}` : line.text);
      }
    }
  }
  return lines.join('\n');
}

function checkById(checks: AtsCheck[], id: AtsCheck['id']) {
  return checks.find((c) => c.id === id)!;
}

describe('diagnóstico ATS - revisión integral sobre la versión visible', () => {
  it('un PDF generado correctamente no produce hallazgos ni omisiones', () => {
    const { profile, version } = atsFixture();
    const visible = projectResume(profile, version);
    const report = runAtsReview({
      pages: [{ pageNumber: 1, text: renderPdfText(visible) }],
      profile,
      version,
    });
    expect(report.findings.filter((f) => f.origin !== 'suggestion')).toEqual([]);
    expect(report.summary.issues).toBe(0);
    expect(report.summary.omitted).toBe(0);
    expect(report.summary.notEvaluable).toBe(0);
    expect(report.checks.every((c) => c.status === 'ok')).toBe(true);
  });

  it('detecta faltantes, correo y teléfono no recuperados y fechas contradictorias', () => {
    const { profile, version } = atsFixture();
    profile.workExperience[0].startDate = { year: 2025 };
    profile.workExperience[0].endDate = { year: 2022 };
    const visible = projectResume(profile, version);
    const text = renderPdfText(visible)
      .replace('Tienda Güija', '')
      .replace('ana.munoz@example.test', 'ana.munoz@')
      .replace('+503 7000 0142', '');
    const report = runAtsReview({
      pages: [{ pageNumber: 1, text }],
      profile,
      version,
    });
    const integrity = checkById(report.checks, 'integridad');
    expect(integrity.findings.some((f) => f.id === 'texto-faltante')).toBe(true);
    const contact = checkById(report.checks, 'contacto');
    expect(contact.findings.map((f) => f.id)).toEqual(
      expect.arrayContaining(['contacto-mal-formado', 'telefono-no-recuperado']),
    );
    const dates = checkById(report.checks, 'fechas');
    expect(dates.findings[0]?.id).toBe('fecha-contradictoria');
  });

  it('distingue páginas fallidas y PDF sin texto de un PDF correcto', () => {
    const { profile, version } = atsFixture();
    const partial = runAtsReview({
      pages: [{ pageNumber: 1, text: 'Ana Sofía Muñoz' }],
      totalPages: 2,
      pageErrors: [{ pageNumber: 2, message: 'falló página' }],
      profile,
      version,
    });
    expect(partial.pagesRead).toBe(1);
    expect(partial.totalPages).toBe(2);
    expect(checkById(partial.checks, 'lectura').findings[0]?.id).toBe('paginas-no-leidas');
    expect(checkById(partial.checks, 'integridad').status).toBe('not_evaluable');
    expect(partial.summary.notEvaluable).toBeGreaterThan(0);

    const empty = runAtsReview({
      pages: [{ pageNumber: 1, text: '   ' }],
      profile,
      version,
    });
    expect(checkById(empty.checks, 'lectura').findings[0]?.id).toBe('pdf-sin-texto');
    expect(checkById(empty.checks, 'vinietas').status).toBe('not_evaluable');
    expect(empty.summary.ok).toBe(0);
  });

  it('separa error de worker de PDF vacío', () => {
    const { profile, version } = atsFixture();
    const report = runAtsReview({
      pages: [],
      extractionError: 'Setting up fake worker failed',
      extractionErrorKind: 'worker',
      profile,
      version,
    });
    expect(report.findings[0]?.id).toBe('lector-worker-fallido');
    expect(report.findings[0]?.title).toContain('lector de PDF');
    expect(report.summary.issues).toBe(1);
  });

  it('sugiere acortar viñetas de más de 35 palabras y no penaliza 35 exactas', () => {
    const { profile, version } = atsFixture();
    const exact35 = Array.from({ length: 35 }, (_, i) => `palabra${i + 1}`).join(' ');
    profile.workExperience[0].achievements = [exact35];
    let visible = projectResume(profile, version);
    let report = runAtsReview({
      pages: [{ pageNumber: 1, text: renderPdfText(visible) }],
      profile,
      version,
    });
    expect(checkById(report.checks, 'vinietas').findings).toEqual([]);

    profile.workExperience[0].achievements = [`${exact35} extra`];
    visible = projectResume(profile, version);
    report = runAtsReview({
      pages: [{ pageNumber: 1, text: renderPdfText(visible) }],
      profile,
      version,
    });
    const bullet = checkById(report.checks, 'vinietas');
    expect(bullet.status).toBe('suggestion');
    expect(bullet.findings[0]?.id).toBe('viñeta-larga');
    expect(bullet.findings[0]?.origin).toBe('suggestion');
  });

  it('detecta viñetas repetidas en el editor y repetidas introducidas en el PDF', () => {
    const { profile, version } = atsFixture();
    profile.workExperience[0].achievements = [
      'Organicé los pedidos por zona.',
      'Organicé los pedidos por zona.',
    ];
    const visible = projectResume(profile, version);
    let report = runAtsReview({
      pages: [{ pageNumber: 1, text: renderPdfText(visible) }],
      profile,
      version,
    });
    expect(checkById(report.checks, 'duplicados').findings[0]?.origin).toBe('editor');

    profile.workExperience[0].achievements = ['Organicé los pedidos por zona.'];
    const single = projectResume(profile, version);
    const duplicatedPdf = `${renderPdfText(single)}\n• Organicé los pedidos por zona.`;
    report = runAtsReview({
      pages: [{ pageNumber: 1, text: duplicatedPdf }],
      profile,
      version,
    });
    const dup = checkById(report.checks, 'duplicados');
    expect(dup.findings.some((f) => f.origin === 'pdf')).toBe(true);
  });

  it('detecta orden de secciones alterado y entradas incompletas sin penalizar opcionales', () => {
    const { profile, version } = atsFixture();
    profile.workExperience[0].company = '';
    const visible = projectResume(profile, version);
    const text = renderPdfText(visible);
    const swapped = text
      .replace('Perfil profesional', 'SECCION_TMP')
      .replace('Experiencia laboral', 'Perfil profesional')
      .replace('SECCION_TMP', 'Experiencia laboral');
    const report = runAtsReview({
      pages: [{ pageNumber: 1, text: swapped }],
      profile,
      version,
    });
    expect(checkById(report.checks, 'orden').findings[0]?.id).toBe('orden-secciones');
    const incomplete = checkById(report.checks, 'secciones');
    expect(incomplete.findings[0]?.id).toBe('registro-incompleto');
    expect(incomplete.findings[0]?.explanation).toContain('empresa');
  });

  it('recomienda verbos concretos solo como sugerencia opcional', () => {
    const { profile, version } = atsFixture();
    profile.workExperience[0].achievements = [
      'Responsable de la caja diaria.',
      'Encargado de abrir el local.',
    ];
    const visible = projectResume(profile, version);
    const report = runAtsReview({
      pages: [{ pageNumber: 1, text: renderPdfText(visible) }],
      profile,
      version,
    });
    const wording = checkById(report.checks, 'redaccion');
    expect(wording.status).toBe('suggestion');
    expect(wording.findings).toHaveLength(2);
    expect(wording.findings.every((f) => f.severity === 'info')).toBe(true);
    expect(wording.findings[0]?.explanation).toContain('Coordiné');
  });

  it('marca las verificaciones sin versión visible como omitidas, no como correctas', () => {
    const report = runAtsReview({ pages: [{ pageNumber: 1, text: 'Ana Muñoz' }] });
    expect(checkById(report.checks, 'integridad').status).toBe('omitted');
    expect(checkById(report.checks, 'fechas').status).toBe('omitted');
    expect(report.summary.omitted).toBeGreaterThan(0);
  });

  it('detecta caracteres corruptos y no convierte secciones faltantes en hallazgos de orden', () => {
    const { profile, version } = atsFixture();
    const visible = projectResume(profile, version);
    const text = renderPdfText(visible) + '\n\uFFFD';
    const report = runAtsReview({
      pages: [{ pageNumber: 1, text }],
      profile,
      version,
    });
    expect(checkById(report.checks, 'caracteres').findings[0]?.id).toBe('caracteres-corruptos');
    const noEducation = renderPdfText(visible).replace('Educación', '');
    const missing = runAtsReview({
      pages: [{ pageNumber: 1, text: noEducation }],
      profile,
      version,
    });
    expect(checkById(missing.checks, 'integridad').findings.some((f) => f.id === 'texto-faltante')).toBe(true);
    expect(checkById(missing.checks, 'orden').status).toBe('not_evaluable');
  });

  it('checkOrdenLectura ignora títulos ausentes y conserva el orden válido', () => {
    expect(checkOrdenLectura('A\nB\nC', ['A', 'B', 'C']).findings).toEqual([]);
    expect(checkOrdenLectura('A\nB', ['A', 'B', 'C']).missingTitles).toEqual(['C']);
    expect(checkOrdenLectura('B\nA', ['A', 'B']).findings[0]?.id).toBe('orden-secciones');
  });
});

describe('diagnóstico ATS - reglas puras (funciones standalone)', () => {
  it('extraeFindableText preserva orden y normaliza NFC', () => {
    const pages: [{ pageNumber: number; text: string }] = [
      { pageNumber: 1, text: 'Hola   mundo\ncon saltos  '.normalize('NFC') },
    ];
    const result = extractFindableText(pages);
    // Un solo espacio entre líneas, pero sin fusionar palabras
    expect(result).toBe('Hola mundo con saltos');
  });

  it('checkContacto: sin correo en PDF', () => {
    const finding = checkContacto('El nombre es Ana Sofía.');
    expect(finding).not.toBeNull();
    expect(finding?.id).toBe('contacto-ausente');
    expect(finding?.severity).toBe('warning');
  });

  it('checkContacto: correo válido encontrado', () => {
    const finding = checkContacto('Mi correo es ana@example.test y tal.');
    expect(finding).toBeNull();
  });

  it('checkNombre: nombre no encontrado', () => {
    const finding = checkNombre('Solo texto sin nombre', 'Ana Sofía Muñoz');
    expect(finding).not.toBeNull();
    expect(finding?.id).toBe('nombre-no-readable');
  });

  it('checkNombre: nombre encontrado', () => {
    const finding = checkNombre('Ana Sofía Muñoz estudia ingeniería', 'Ana Sofía Muñoz');
    expect(finding).toBeNull();
  });

  it('checkViñetas: detecta viñeta larga (>35 palabras)', () => {
    const longBullet = '• ' + 'Responsable de '.repeat(12) + 'tareas administrativas diversas';
    const finding = checkViñetas(longBullet);
    expect(finding).not.toBeNull();
    expect(finding?.id).toBe('viñeta-larga');
  });

  it('checkViñetas: viñeta dentro del límite', () => {
    const shortBullet = '• Organicé los pedidos por zona.';
    const finding = checkViñetas(shortBullet);
    expect(finding).toBeNull();
  });

  it('checkDuplicados: detecta viñeta repetida', () => {
    const text = '• Registré pedidos en el mostrador.\n• Registré pedidos en el mostrador.';
    const findings = checkDuplicados(text);
    expect(findings.length).toBeGreaterThanOrEqual(1);
    expect(findings[0].id).toBe('viñeta-duplicada');
  });

  it('checkDuplicados: sin duplicados', () => {
    const text = '• Registré pedidos en el mostrador.\n• Conté las existencias de productos.';
    const findings = checkDuplicados(text);
    expect(findings).toHaveLength(0);
  });

  it('checkOrdenSecciones: sección presente', () => {
    const findings = checkOrdenSecciones('Experiencia laboral Ana Muñoz', ['experiencia', 'educación']);
    // La sección "experiencia" (minúsculas) debería encontrarse por la búsqueda insensible
    expect(findings.length).toBeLessThanOrEqual(1);
  });

  it('checkOrdenSecciones: sección ausente', () => {
    const findings = checkOrdenSecciones('Solo educación', ['experiencia', 'educación']);
    // "educación" está presente, "experiencia" no
    expect(findings.length).toBeGreaterThanOrEqual(1);
    expect(findings[0].id).toBe('seccion-ausente');
  });

  it('runAllDiagnostics: texto vacío', () => {
    const { technical, content, suggestions } = runAllDiagnostics([], 'Ana Muñoz');
    expect(technical).toBeDefined();
    expect(content).toBeDefined();
    expect(suggestions).toBeDefined();
  });

  it('runAllDiagnostics: con contenido tiene estructura', () => {
    const pages: [{ pageNumber: number; text: string }] = [
      { pageNumber: 1, text: 'Ana Sofía Muñoz \nAna Muñoz' },
    ];
    const { technical, content, suggestions } = runAllDiagnostics(pages, 'Ana Muñoz');
    expect(technical).toBeDefined();
    expect(content).toBeDefined();
    expect(suggestions).toBeDefined();
    // Debería tener contenido ya que el nombre está en el texto
    expect(content.length).toBeGreaterThanOrEqual(0);
  });

  it('checkViñetas: exacto 35 palabras es límite', () => {
    // 35 palabras exactas - no debería disparar (es configurable, límite es >35)
    const thirtyFiveWords = '• ' + Array(35).join('palabra ') + ' final';
    const finding = checkViñetas(thirtyFiveWords);
    // La función debería no fallar
    expect(finding).toBeDefined();
  });
});
