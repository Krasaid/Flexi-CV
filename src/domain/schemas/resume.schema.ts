import { z } from 'zod';

export const SCHEMA_VERSION = 1;

export const nonEmptyString = z.string().trim().min(1);
export const optionalTrimmedString = z.string().trim().optional().default('');

const yearSchema = z.number().int().min(1900).max(2100);
const monthSchema = z.number().int().min(1).max(12);

/** Fecha parcial: permite año solo o año + mes. */
export const partialDateSchema = z
  .object({
    year: yearSchema,
    month: monthSchema.optional(),
  })
  .strict();

export type PartialDate = z.infer<typeof partialDateSchema>;

export const optionalPartialDateSchema = partialDateSchema.optional();

function toMonthIndex(year: number, month: number): number {
  return year * 12 + month;
}

/**
 * Devuelve true cuando la fecha final es claramente anterior a la inicial.
 * Si falta el mes, se interpreta de forma permisiva (inicio=enero, fin=diciembre).
 */
export function isEndDateBeforeStartDate(start: PartialDate, end: PartialDate): boolean {
  const startIndex = toMonthIndex(start.year, start.month ?? 1);
  const endIndex = toMonthIndex(end.year, end.month ?? 12);
  return endIndex < startIndex;
}

export function formatPartialDate(date: PartialDate | undefined, locale = 'es-SV'): string {
  if (!date) return '';
  if (!date.month) return String(date.year);
  const d = new Date(Date.UTC(date.year, date.month - 1, 1));
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

const urlStringSchema = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (!value) return true;
      try {
        const url = new URL(value.startsWith('http') ? value : `https://${value}`);
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Ingresá un enlace válido (http o https).' },
  )
  .optional()
  .default('');

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

const emailSchema = z
  .string()
  .trim()
  .refine((value) => value === '' || isValidEmail(value), {
    message: 'Ingresá un correo válido.',
  })
  .optional()
  .default('');

const phoneSchema = z.string().trim().max(40).optional().default('');

export const languageProficiencySchema = z.enum(['basico', 'intermedio', 'avanzado', 'nativo']);

export type LanguageProficiency = z.infer<typeof languageProficiencySchema>;

export const personalInfoSchema = z
  .object({
    firstName: z.string().trim().default(''),
    lastName: z.string().trim().default(''),
    professionalTitle: z.string().trim().default(''),
    email: emailSchema,
    phone: phoneSchema,
    country: z.string().trim().default('El Salvador'),
    department: z.string().trim().default(''),
    city: z.string().trim().default(''),
    website: urlStringSchema,
    linkedin: urlStringSchema,
    github: urlStringSchema,
    portfolio: urlStringSchema,
    photoId: z.string().trim().optional(),
  })
  .strict();

export type PersonalInfo = z.infer<typeof personalInfoSchema>;

export const workExperienceSchema = z
  .object({
    id: nonEmptyString,
    company: z.string().trim().default(''),
    position: z.string().trim().default(''),
    location: z.string().trim().default(''),
    employmentType: z.string().trim().default(''),
    startDate: optionalPartialDateSchema,
    endDate: optionalPartialDateSchema,
    current: z.boolean().default(false),
    description: z.string().trim().default(''),
    achievements: z.array(z.string().trim().min(1)).default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.current && value.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Si el trabajo es actual, no debe tener fecha final.',
      });
    }
    if (
      value.startDate &&
      value.endDate &&
      isEndDateBeforeStartDate(value.startDate, value.endDate)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'La fecha final no puede ser anterior a la inicial.',
      });
    }
  });

export type WorkExperience = z.infer<typeof workExperienceSchema>;

export const educationSchema = z
  .object({
    id: nonEmptyString,
    institution: z.string().trim().default(''),
    degree: z.string().trim().default(''),
    fieldOfStudy: z.string().trim().default(''),
    startDate: optionalPartialDateSchema,
    endDate: optionalPartialDateSchema,
    current: z.boolean().default(false),
    description: z.string().trim().default(''),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.current && value.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Si el estudio está en curso, no debe tener fecha final.',
      });
    }
    if (
      value.startDate &&
      value.endDate &&
      isEndDateBeforeStartDate(value.startDate, value.endDate)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'La fecha final no puede ser anterior a la inicial.',
      });
    }
  });

export type Education = z.infer<typeof educationSchema>;

export const projectSchema = z
  .object({
    id: nonEmptyString,
    name: z.string().trim().default(''),
    role: z.string().trim().default(''),
    description: z.string().trim().default(''),
    technologies: z.array(z.string().trim().min(1)).default([]),
    url: urlStringSchema,
    startDate: optionalPartialDateSchema,
    endDate: optionalPartialDateSchema,
    achievements: z.array(z.string().trim().min(1)).default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.startDate &&
      value.endDate &&
      isEndDateBeforeStartDate(value.startDate, value.endDate)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'La fecha final no puede ser anterior a la inicial.',
      });
    }
  });

export type Project = z.infer<typeof projectSchema>;

export const skillSchema = z
  .object({
    id: nonEmptyString,
    name: z.string().trim().min(1),
    category: z.string().trim().default(''),
  })
  .strict();

export type Skill = z.infer<typeof skillSchema>;

export const languageSchema = z
  .object({
    id: nonEmptyString,
    name: z.string().trim().min(1),
    proficiency: languageProficiencySchema,
  })
  .strict();

export type Language = z.infer<typeof languageSchema>;

export const certificationSchema = z
  .object({
    id: nonEmptyString,
    name: z.string().trim().default(''),
    issuer: z.string().trim().default(''),
    date: optionalPartialDateSchema,
    expirationDate: optionalPartialDateSchema,
    credentialId: z.string().trim().default(''),
    url: urlStringSchema,
  })
  .strict();

export type Certification = z.infer<typeof certificationSchema>;

export const volunteerExperienceSchema = z
  .object({
    id: nonEmptyString,
    organization: z.string().trim().default(''),
    role: z.string().trim().default(''),
    location: z.string().trim().default(''),
    startDate: optionalPartialDateSchema,
    endDate: optionalPartialDateSchema,
    current: z.boolean().default(false),
    description: z.string().trim().default(''),
    achievements: z.array(z.string().trim().min(1)).default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.current && value.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Si el voluntariado está activo, no debe tener fecha final.',
      });
    }
    if (
      value.startDate &&
      value.endDate &&
      isEndDateBeforeStartDate(value.startDate, value.endDate)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'La fecha final no puede ser anterior a la inicial.',
      });
    }
  });

export type VolunteerExperience = z.infer<typeof volunteerExperienceSchema>;

export const referenceSchema = z
  .object({
    id: nonEmptyString,
    name: z.string().trim().default(''),
    relationship: z.string().trim().default(''),
    contact: z.string().trim().default(''),
  })
  .strict();

export type Reference = z.infer<typeof referenceSchema>;

export const additionalSectionSchema = z
  .object({
    id: nonEmptyString,
    title: z.string().trim().min(1),
    items: z.array(z.string().trim().min(1)).default([]),
  })
  .strict();

export type AdditionalSection = z.infer<typeof additionalSectionSchema>;

export const resumeProfileSchema = z
  .object({
    id: nonEmptyString,
    schemaVersion: z.number().int().positive().default(SCHEMA_VERSION),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    personalInfo: personalInfoSchema.default(() => personalInfoSchema.parse({})),
    professionalSummary: z.string().trim().default(''),
    workExperience: z.array(workExperienceSchema).default([]),
    education: z.array(educationSchema).default([]),
    projects: z.array(projectSchema).default([]),
    skills: z.array(skillSchema).default([]),
    languages: z.array(languageSchema).default([]),
    certifications: z.array(certificationSchema).default([]),
    volunteerExperience: z.array(volunteerExperienceSchema).default([]),
    references: z.array(referenceSchema).default([]),
    additionalInformation: z.array(additionalSectionSchema).default([]),
  })
  .strict();

export type ResumeProfile = z.infer<typeof resumeProfileSchema>;

export const resumeProfileDraftSchema = resumeProfileSchema;

export const resumeProfileExportSchema = resumeProfileSchema.superRefine((value, ctx) => {
  const { firstName, lastName, email, phone } = value.personalInfo;
  if (!firstName.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['personalInfo', 'firstName'],
      message: 'El nombre es obligatorio para exportar.',
    });
  }
  if (!lastName.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['personalInfo', 'lastName'],
      message: 'El apellido es obligatorio para exportar.',
    });
  }
  if (!email.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['personalInfo', 'email'],
      message: 'El correo es obligatorio para exportar.',
    });
  } else if (!isValidEmail(email)) {
    ctx.addIssue({
      code: 'custom',
      path: ['personalInfo', 'email'],
      message: 'Ingresá un correo válido.',
    });
  }
  if (!phone.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['personalInfo', 'phone'],
      message: 'El teléfono es obligatorio para exportar.',
    });
  }

  const hasContent =
    value.professionalSummary.trim().length > 0 ||
    value.workExperience.length > 0 ||
    value.education.length > 0 ||
    value.projects.length > 0 ||
    value.skills.length > 0 ||
    value.languages.length > 0 ||
    value.certifications.length > 0 ||
    value.volunteerExperience.length > 0;

  if (!hasContent) {
    ctx.addIssue({
      code: 'custom',
      path: ['professionalSummary'],
      message: 'Agregá al menos una sección con contenido antes de exportar.',
    });
  }
});

export type ResumeProfileExport = z.infer<typeof resumeProfileExportSchema>;

export function createEmptyPersonalInfo(): PersonalInfo {
  return personalInfoSchema.parse({});
}
