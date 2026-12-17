import { z } from 'zod';
import { nonEmptyString } from './resume.schema';

export const assistantActivitySchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('opcion'),
    accionId: nonEmptyString,
    detalle: z.string().trim().optional(),
    resultado: z.string().trim().optional(),
  }),
  z.object({
    tipo: z.literal('otra'),
    inicio: z.string().trim().min(1),
    detalle: z.string().trim().optional(),
    resultado: z.string().trim().optional(),
  }),
]);

export const assistantDraftSchema = z
  .object({
    id: nonEmptyString,
    profileId: nonEmptyString,
    targetSection: z
      .enum(['workExperience', 'volunteerExperience', 'projects'])
      .default('workExperience'),
    targetEntryId: z.string().trim().optional(),
    perfilId: nonEmptyString,
    actividades: z.array(assistantActivitySchema).default([]),
    borradores: z
      .array(
        z.object({
          texto: z.string(),
          confirmada: z.boolean(),
        }),
      )
      .default([]),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();

export type AssistantDraft = z.infer<typeof assistantDraftSchema>;
