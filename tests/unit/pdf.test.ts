import { describe, it, expect, vi, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { sha256HexBytes } from '@/utils/sha256';
import {
  createDefaultResumeBundle,
  createProject,
  createWorkExperience,
  createVolunteerExperience,
} from '@/domain/models/resume-factory';
import { projectResume, forExport, safeLink } from '@/domain/services/visible-resume';
import { pdfFilename } from '@/infrastructure/pdf/download';
import { layout } from '@/infrastructure/pdf/layout';

function example() {
  const { profile, version } = createDefaultResumeBundle();
  Object.assign(profile.personalInfo, {
    firstName: 'Ana Sofía',
    lastName: 'Muñoz',
    email: 'ana@example.test',
    phone: '7000-0000',
    photoId: 'foto',
  });
  profile.professionalSummary = 'Perfil original';
  profile.projects = [
    createProject({
      name: 'Proyecto de clase',
      description: 'Ejemplo legítimo',
      achievements: ['Texto propio.', 'Segundo logro.'],
    }),
  ];
  return { profile, version };
}
describe('contenido compartido y exportación', () => {
  it('distingue una selección vacía y un reemplazo vacío de la falta de configuración', () => {
    const { profile, version } = example();
    version.summaryOverride = '';
    expect(projectResume(profile, version).blocks.map((b) => b.key)).toEqual([
      'personalInfo',
      'projects',
    ]);
    version.selectedItems.projects = [];
    expect(() => forExport(profile, version)).toThrow(/activá/);
    delete version.selectedItems.projects;
    expect(JSON.stringify(forExport(profile, version))).toContain('Ejemplo legítimo');
  });
  it('usa reemplazos por versión sin modificar otra versión, conserva logros y respeta el orden', () => {
    const { profile, version } = example();
    const id = profile.projects[0].id;
    const customized = {
      ...version,
      summaryOverride: 'Solo para esta versión',
      contentOverrides: {
        [id]: 'Descripción revisada',
        ['projects.' + id + '.achievements.1']: 'Segundo logro revisado.',
      },
    };
    customized.sectionOrder = ['personalInfo', 'projects', 'professionalSummary', 'projects'];
    const cv = forExport(profile, customized);
    expect(cv).toEqual(projectResume(profile, customized));
    expect(cv.blocks.map((b) => b.key)).toEqual([
      'personalInfo',
      'projects',
      'professionalSummary',
    ]);
    expect(cv.blocks[1].entries[0].map((x) => x.text)).toEqual([
      'Proyecto de clase',
      'Descripción revisada',
      'Texto propio.',
      'Segundo logro revisado.',
    ]);
    expect(JSON.stringify(projectResume(profile, version))).not.toContain('revisad');
    expect(projectResume(profile, { ...version, profileId: 'otra' }).blocks).toEqual([]);
    expect(() => forExport(profile, { ...version, profileId: 'otra' })).toThrow();
  });
  it('reutiliza las fechas parciales, elimina bloques vacíos y excluye la foto si se oculta la identidad', () => {
    const { profile, version } = example();
    profile.workExperience = [
      createWorkExperience(),
      createWorkExperience({ company: 'Tienda', startDate: { year: 2024 }, current: true }),
    ];
    profile.volunteerExperience = [
      createVolunteerExperience({
        role: 'Tutoría',
        startDate: { year: 2021, month: 5 },
        endDate: { year: 2022 },
      }),
    ];
    version.appearance.showPhoto = true;
    const visible = forExport(profile, version);
    expect(visible.photoId).toBe('foto');
    expect(visible.blocks.find((b) => b.key === 'workExperience')?.entries).toHaveLength(1);
    expect(JSON.stringify(visible)).toContain('2024 – Actualidad');
    expect(JSON.stringify(visible)).toMatch(/mayo (de )?2021 – 2022/);
    version.hiddenSections = ['personalInfo'];
    const hidden = forExport(profile, version);
    expect(hidden.photoId).toBeUndefined();
    expect(JSON.stringify(hidden)).not.toMatch(/Muñoz|ana@example/);
  });
  it('aplica los campos obligatorios del esquema sin exigir empleo, foto o título', () => {
    const { profile, version } = example();
    expect(() => forExport(profile, version)).not.toThrow();
    for (const key of ['firstName', 'lastName', 'email', 'phone']) {
      expect(() =>
        forExport({ ...profile, personalInfo: { ...profile.personalInfo, [key]: '' } }, version),
      ).toThrow();
    }
  });
  it('restringe las anotaciones a HTTP y HTTPS, nunca enlaza rutas o protocolos activos', () => {
    for (const link of [
      'javascript:alert(1)',
      'data:text/plain,algo',
      'file:///tmp/test',
      'https://usuario:clave@example.org',
      'vbscript:foo',
      '\\ruta',
      'https://exa mple.test',
    ])
      expect(safeLink(link)).toBeUndefined();
    expect(safeLink('example.test/ana')).toBe('https://example.test/ana');
  });
  it('produce nombres legibles sin rutas, controles o extensiones inyectadas', () => {
    expect(pdfFilename('Ana Sofía Muñoz')).toBe('CV_Ana_Sofia_Munoz.pdf');
    expect(pdfFilename('../Ana\\Ríos\n')).toBe('CV_Ana_Rios.pdf');
    expect(pdfFilename(' ... ')).toBe('CV.pdf');
  });
  it('ambos adaptadores usan texto en flujo y no hacen indivisible la experiencia', () => {
    const { profile, version } = example();
    for (const template of ['minimal', 'harvard-classic'] as const) {
      const doc = layout(forExport(profile, version), template, 'a4');
      const content = JSON.stringify(doc.content);
      expect(content).toContain('• Texto propio.');
      expect(content).not.toMatch(/"table"|"columns"|"unbreakable"|"image"/);
      expect(doc.defaultStyle?.fontSize).toBeGreaterThanOrEqual(10.5);
    }
  });
});

describe('SHA-256 sin crypto.subtle', () => {
  const oracle = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('coincide con node:crypto para vacío, abc, UTF-8 con eñes y tildes y tamaños límite', async () => {
    vi.stubGlobal('crypto', undefined);
    const encoder = new TextEncoder();
    const cases = [
      new Uint8Array(),
      encoder.encode('abc'),
      encoder.encode('ñandú áéíóú Ñ — ñ'),
      ...[55, 56, 63, 64, 65].map((length) =>
        Uint8Array.from({ length }, (_, index) => (index * 37 + 11) % 256),
      ),
    ];
    for (const bytes of cases) {
      const expected = oracle(bytes);
      expect(await sha256HexBytes(bytes)).toBe(expected);
    }
  });
});
