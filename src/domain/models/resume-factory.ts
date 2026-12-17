import { createId } from '@/utils/id';
import {
  personalInfoSchema,
  resumeProfileSchema,
  type Education,
  type PersonalInfo,
  type Project,
  type ResumeProfile,
  type Skill,
  type WorkExperience,
  type Certification,
  type Language,
  type VolunteerExperience,
  type Reference,
} from '@/domain/schemas/resume.schema';
import {
  createDefaultResumeVersion,
  type ResumeVersion,
} from '@/domain/schemas/resume-version.schema';

export function nowIso(): string {
  return new Date().toISOString();
}

export function createEmptyResumeProfile(partial?: Partial<ResumeProfile>): ResumeProfile {
  const now = nowIso();
  const base = {
    id: createId(),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    personalInfo: personalInfoSchema.parse({}),
    professionalSummary: '',
    workExperience: [],
    education: [],
    projects: [],
    skills: [],
    languages: [],
    certifications: [],
    volunteerExperience: [],
    references: [],
    additionalInformation: [],
  } satisfies ResumeProfile;

  return resumeProfileSchema.parse({ ...base, ...partial, updatedAt: partial?.updatedAt ?? now });
}

export function createDefaultResumeBundle(name = 'Versión principal'): {
  profile: ResumeProfile;
  version: ResumeVersion;
} {
  const profile = createEmptyResumeProfile();
  const version = createDefaultResumeVersion({
    id: createId(),
    profileId: profile.id,
    now: profile.createdAt,
    name,
  });
  return { profile, version };
}

export function createWorkExperience(partial?: Partial<WorkExperience>): WorkExperience {
  return {
    id: createId(),
    company: '',
    position: '',
    location: '',
    employmentType: '',
    current: false,
    description: '',
    achievements: [],
    ...partial,
  };
}

export function createEducation(partial?: Partial<Education>): Education {
  return {
    id: createId(),
    institution: '',
    degree: '',
    fieldOfStudy: '',
    current: false,
    description: '',
    ...partial,
  };
}

export function createProject(partial?: Partial<Project>): Project {
  return {
    id: createId(),
    name: '',
    role: '',
    description: '',
    technologies: [],
    url: '',
    achievements: [],
    ...partial,
  };
}

export function createSkill(name = '', category = ''): Skill {
  return { id: createId(), name, category };
}

export function createLanguage(
  name = '',
  proficiency: Language['proficiency'] = 'intermedio',
): Language {
  return { id: createId(), name, proficiency };
}

export function createCertification(partial?: Partial<Certification>): Certification {
  return {
    id: createId(),
    name: '',
    issuer: '',
    credentialId: '',
    url: '',
    ...partial,
  };
}

export function createVolunteerExperience(
  partial?: Partial<VolunteerExperience>,
): VolunteerExperience {
  return {
    id: createId(),
    organization: '',
    role: '',
    location: '',
    current: false,
    description: '',
    achievements: [],
    ...partial,
  };
}

export function createReference(partial?: Partial<Reference>): Reference {
  return {
    id: createId(),
    name: '',
    relationship: '',
    contact: '',
    ...partial,
  };
}

export function createSampleResumeProfile(): ResumeProfile {
  const now = nowIso();
  return resumeProfileSchema.parse({
    id: createId(),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    personalInfo: {
      firstName: 'María Fernanda',
      lastName: 'Martínez López',
      professionalTitle: 'Asistente administrativa',
      email: 'maria.martinez@ejemplo.com',
      phone: '+503 7000 0000',
      country: 'El Salvador',
      department: 'San Salvador',
      city: 'San Salvador',
      website: '',
      linkedin: 'https://www.linkedin.com/in/maria-martinez-ejemplo',
      github: '',
      portfolio: '',
    },
    professionalSummary:
      'Estudiante de administración de empresas con experiencia en atención al cliente y organización de documentos. Me caracterizo por el orden, la responsabilidad y la comunicación clara.',
    workExperience: [
      {
        id: createId(),
        company: 'Tienda El Ahorro',
        position: 'Auxiliar de atención al cliente',
        location: 'San Salvador, El Salvador',
        employmentType: 'Medio tiempo',
        startDate: { year: 2024, month: 2 },
        endDate: { year: 2024, month: 11 },
        current: false,
        description: '',
        achievements: [
          'Atendí consultas sobre precios y disponibilidad por WhatsApp.',
          'Registré las ventas del día en una hoja de cálculo y evité duplicados.',
        ],
      },
    ],
    education: [
      {
        id: createId(),
        institution: 'Universidad de El Salvador',
        degree: 'Bachillerato técnico',
        fieldOfStudy: 'Administración',
        startDate: { year: 2022, month: 1 },
        current: true,
        description: 'Participación en proyectos de servicio social comunitario.',
      },
    ],
    projects: [],
    skills: [
      { id: createId(), name: 'Atención al cliente', category: 'Habilidades blandas' },
      { id: createId(), name: 'Microsoft Excel', category: 'Herramientas' },
    ],
    languages: [
      { id: createId(), name: 'Español', proficiency: 'nativo' },
      { id: createId(), name: 'Inglés', proficiency: 'basico' },
    ],
    certifications: [],
    volunteerExperience: [],
    references: [],
    additionalInformation: [],
  });
}

export function touchProfile(profile: ResumeProfile): ResumeProfile {
  return { ...profile, updatedAt: nowIso() };
}

export function getFullName(personalInfo: PersonalInfo): string {
  return [personalInfo.firstName, personalInfo.lastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');
}
