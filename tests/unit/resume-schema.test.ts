import { describe, expect, it } from 'vitest';
import {
  educationSchema,
  isEndDateBeforeStartDate,
  personalInfoSchema,
  projectSchema,
  resumeProfileExportSchema,
  resumeProfileSchema,
  workExperienceSchema,
} from '@/domain/schemas/resume.schema';
import {
  createSampleResumeProfile,
  createEmptyResumeProfile,
} from '@/domain/models/resume-factory';

describe('resume schema', () => {
  it('crea un perfil vacío válido con valores por defecto', () => {
    const profile = createEmptyResumeProfile();
    expect(profile.schemaVersion).toBe(1);
    expect(profile.personalInfo.country).toBe('El Salvador');
    expect(profile.workExperience).toEqual([]);
    expect(profile.education).toEqual([]);
    expect(profile.skills).toEqual([]);
  });

  it('acepta datos completos de ejemplo', () => {
    const profile = createSampleResumeProfile();
    const parsed = resumeProfileSchema.parse(profile);
    expect(parsed.personalInfo.firstName).toBe('María Fernanda');
    expect(parsed.workExperience).toHaveLength(1);
  });

  it('preserva caracteres Unicode', () => {
    const profile = createSampleResumeProfile();
    profile.personalInfo.firstName = 'Ñoño Álvarez';
    profile.professionalSummary = 'Diseño gráfico, comunicación y organización — ¡listo!';
    profile.workExperience[0].achievements = [
      'Atendí consultas por WhatsApp y mejoré la atención.',
    ];

    const parsed = resumeProfileSchema.parse(profile);
    expect(parsed.personalInfo.firstName).toBe('Ñoño Álvarez');
    expect(parsed.professionalSummary).toContain('¡listo!');
    expect(parsed.workExperience[0].achievements[0]).toContain('WhatsApp');
  });

  it('permite fechas parciales de mes y año', () => {
    const exp = workExperienceSchema.parse({
      id: 'exp-1',
      company: 'Empresa',
      position: 'Asistente',
      location: '',
      employmentType: '',
      startDate: { year: 2024, month: 3 },
      endDate: { year: 2024 },
      current: false,
      description: '',
      achievements: [],
    });
    expect(exp.startDate?.month).toBe(3);
    expect(exp.endDate?.year).toBe(2024);
  });

  it('rechaza fecha final anterior a la inicial', () => {
    const result = workExperienceSchema.safeParse({
      id: 'exp-2',
      company: 'Empresa',
      position: 'Asistente',
      location: '',
      employmentType: '',
      startDate: { year: 2024, month: 5 },
      endDate: { year: 2023, month: 12 },
      current: false,
      description: '',
      achievements: [],
    });
    expect(result.success).toBe(false);
  });

  it('rechaza experiencia actual con fecha final', () => {
    const result = workExperienceSchema.safeParse({
      id: 'exp-3',
      company: 'Empresa',
      position: 'Asistente',
      location: '',
      employmentType: '',
      startDate: { year: 2024, month: 1 },
      endDate: { year: 2024, month: 2 },
      current: true,
      description: '',
      achievements: [],
    });
    expect(result.success).toBe(false);
  });

  it('compara fechas parciales correctamente', () => {
    expect(isEndDateBeforeStartDate({ year: 2024, month: 1 }, { year: 2023, month: 12 })).toBe(
      true,
    );
    expect(isEndDateBeforeStartDate({ year: 2024 }, { year: 2024, month: 6 })).toBe(false);
    expect(isEndDateBeforeStartDate({ year: 2024, month: 3 }, { year: 2024 })).toBe(false);
    expect(isEndDateBeforeStartDate({ year: 2024 }, { year: 2025 })).toBe(false);
  });

  it('valida correo y teléfono con tolerancia en borrador', () => {
    const info = personalInfoSchema.parse({
      firstName: 'Ana',
      lastName: '',
      email: '',
      phone: '',
      country: 'El Salvador',
      department: '',
      city: '',
      website: '',
      linkedin: '',
      github: '',
      portfolio: '',
    });
    expect(info.email).toBe('');
  });

  it('rechaza correo inválido cuando se proporciona', () => {
    const result = personalInfoSchema.safeParse({
      firstName: 'Ana',
      lastName: 'Pérez',
      professionalTitle: '',
      email: 'correo-malo',
      phone: '',
      country: 'El Salvador',
      department: '',
      city: '',
      website: '',
      linkedin: '',
      github: '',
      portfolio: '',
    });
    expect(result.success).toBe(false);
  });

  it('rechaza URL con protocolo peligroso', () => {
    const result = personalInfoSchema.safeParse({
      firstName: 'Ana',
      lastName: 'Pérez',
      professionalTitle: '',
      email: '',
      phone: '',
      country: 'El Salvador',
      department: '',
      city: '',
      website: 'javascript:alert(1)',
      linkedin: '',
      github: '',
      portfolio: '',
    });
    expect(result.success).toBe(false);
  });

  it('validación de exportación exige datos mínimos', () => {
    const draft = createEmptyResumeProfile();
    const result = resumeProfileExportSchema.safeParse(draft);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('personalInfo.firstName');
      expect(paths).toContain('personalInfo.lastName');
      expect(paths).toContain('personalInfo.email');
      expect(paths).toContain('personalInfo.phone');
    }
  });

  it('validación de exportación acepta perfil completo', () => {
    const sample = createSampleResumeProfile();
    const result = resumeProfileExportSchema.safeParse(sample);
    expect(result.success).toBe(true);
  });

  it('permite educación en curso sin fecha final', () => {
    const edu = educationSchema.parse({
      id: 'edu-1',
      institution: 'UES',
      degree: 'Bachillerato',
      fieldOfStudy: 'Comercial',
      startDate: { year: 2023 },
      current: true,
      description: '',
    });
    expect(edu.current).toBe(true);
    expect(edu.endDate).toBeUndefined();
  });

  it('rechaza proyecto con rango de fechas inválido', () => {
    const result = projectSchema.safeParse({
      id: 'p-1',
      name: 'Proyecto',
      role: '',
      description: '',
      technologies: [],
      url: '',
      startDate: { year: 2025, month: 2 },
      endDate: { year: 2024, month: 1 },
      achievements: [],
    });
    expect(result.success).toBe(false);
  });
});
