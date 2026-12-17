import { describe, expect, it } from 'vitest';
import {
  createDefaultResumeVersion,
  defaultSectionOrder,
  resumeVersionSchema,
} from '@/domain/schemas/resume-version.schema';

describe('resume version schema', () => {
  it('crea una versión por defecto válida', () => {
    const version = createDefaultResumeVersion({
      id: 'v1',
      profileId: 'p1',
      now: '2026-01-01T00:00:00.000Z',
    });

    expect(version.name).toBe('Versión principal');
    expect(version.templateId).toBe('harvard-classic');
    expect(version.pageSize).toBe('letter');
    expect(version.sectionOrder).toEqual(defaultSectionOrder);
    expect(version.hiddenSections).toEqual([]);
    expect(version.appearance.showPhoto).toBe(false);
  });

  it('rechaza plantilla desconocida', () => {
    const result = resumeVersionSchema.safeParse({
      id: 'v1',
      profileId: 'p1',
      name: 'X',
      templateId: 'inexistente',
      pageSize: 'letter',
      sectionOrder: defaultSectionOrder,
      hiddenSections: [],
      selectedItems: {},
      contentOverrides: {},
      appearance: { showPhoto: false, accentColor: '#D4AF37' },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });
});
