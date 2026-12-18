import { z } from 'zod';
import { createId } from '@/utils/id';
import { nonEmptyString } from './resume.schema';

export const targetSchema = z.enum(['workExperience', 'volunteerExperience', 'projects']);
export type Target = z.infer<typeof targetSchema>;

// El borrador admite campos incompletos. RespuestaSchema valida al generar.
const details = { detalle: z.string().optional(), resultado: z.string().optional() };
export const assistantActivitySchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('opcion'), accionId: nonEmptyString, ...details }),
  z.object({
    tipo: z.literal('otra'),
    id: nonEmptyString.default(createId),
    inicio: z.string(),
    ...details,
  }),
]);

const suggestionSchema = z.object({
  key: nonEmptyString.optional(),
  original: z.string().optional(),
  texto: z.string(),
  confirmada: z.boolean(),
  descartada: z.boolean().default(false),
});

const entrySchema = z.object({
  name: z.string().default(''),
  role: z.string().default(''),
  location: z.string().default(''),
  startYear: z.string().default(''),
  startMonth: z.string().default(''),
  endYear: z.string().default(''),
  endMonth: z.string().default(''),
  current: z.boolean().default(false),
});

export const assistantDraftSchema = z.strictObject({
  id: nonEmptyString,
  profileId: nonEmptyString,
  targetSection: targetSchema.default('workExperience'),
  targetEntryId: z.string().optional(),
  entry: entrySchema.prefault({}),
  perfilId: z.string().default(''),
  actividades: z.array(assistantActivitySchema).default([]),
  borradores: z.array(suggestionSchema).default([]),
  skills: z.array(nonEmptyString).default([]),
  step: z
    .enum(['profile', 'activities', 'details', 'review', 'destination', 'skills', 'summary'])
    .default('profile'),
  version: z.literal(2).default(2),
  revision: z.number().int().positive().default(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type AssistantDraft = z.infer<typeof assistantDraftSchema>;
export type Activity = AssistantDraft['actividades'][number];
export type Suggestion = AssistantDraft['borradores'][number];
