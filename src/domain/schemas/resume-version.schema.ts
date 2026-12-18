import { z } from 'zod';
import { nonEmptyString } from './resume.schema';

export const pageSizeSchema = z.enum(['letter', 'a4']);
export type PageSize = z.infer<typeof pageSizeSchema>;

export const templateIdSchema = z.enum(['harvard-classic', 'minimal']);
export type TemplateId = z.infer<typeof templateIdSchema>;

export const sectionKeySchema = z.enum([
  'personalInfo',
  'professionalSummary',
  'workExperience',
  'education',
  'projects',
  'skills',
  'languages',
  'certifications',
  'volunteerExperience',
  'references',
  'additionalInformation',
]);

export type SectionKey = z.infer<typeof sectionKeySchema>;

export const defaultSectionOrder: SectionKey[] = [
  'personalInfo',
  'professionalSummary',
  'workExperience',
  'education',
  'projects',
  'skills',
  'languages',
  'certifications',
  'volunteerExperience',
  'references',
  'additionalInformation',
];

export const resumeVersionSchema = z
  .object({
    id: nonEmptyString,
    profileId: nonEmptyString,
    name: z.string().trim().min(1).default('Versión principal'),
    templateId: templateIdSchema.default('harvard-classic'),
    pageSize: pageSizeSchema.default('letter'),
    sectionOrder: z.array(sectionKeySchema).default(() => [...defaultSectionOrder]),
    hiddenSections: z.array(sectionKeySchema).default([]),
    selectedItems: z.record(z.string(), z.array(z.string())).default({}),
    summaryOverride: z.string().trim().optional(),
    contentOverrides: z.record(z.string(), z.string()).default({}),
    appearance: z
      .object({
        showPhoto: z.boolean().default(false),
        accentColor: z.string().trim().default('#D4AF37'),
      })
      .strict()
      .default(() => ({ showPhoto: false, accentColor: '#D4AF37' })),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();

export type ResumeVersion = z.infer<typeof resumeVersionSchema>;

export function createDefaultResumeVersion(params: {
  id: string;
  profileId: string;
  now: string;
  name?: string;
}): ResumeVersion {
  return resumeVersionSchema.parse({
    id: params.id,
    profileId: params.profileId,
    name: params.name ?? 'Versión principal',
    templateId: 'harvard-classic',
    pageSize: 'letter',
    sectionOrder: defaultSectionOrder,
    hiddenSections: [],
    selectedItems: {},
    contentOverrides: {},
    appearance: { showPhoto: false, accentColor: '#D4AF37' },
    createdAt: params.now,
    updatedAt: params.now,
  });
}

export const firstJobOrder: SectionKey[] = [
  'personalInfo',
  'education',
  'projects',
  'volunteerExperience',
  'skills',
  'workExperience',
  'professionalSummary',
  'languages',
  'certifications',
  'references',
  'additionalInformation',
];
