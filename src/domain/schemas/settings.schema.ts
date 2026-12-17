import { z } from 'zod';

export const appSettingsSchema = z
  .object({
    id: z.literal('app'),
    persistenceEnabled: z.boolean().default(true),
    lastOpenedProfileId: z.string().optional(),
    theme: z.enum(['light']).default('light'),
    language: z.literal('es-SV').default('es-SV'),
    hasCompletedOnboarding: z.boolean().default(false),
    updatedAt: z.iso.datetime(),
  })
  .strict();

export type AppSettings = z.infer<typeof appSettingsSchema>;

export function createDefaultSettings(now: string): AppSettings {
  return appSettingsSchema.parse({
    id: 'app',
    persistenceEnabled: true,
    theme: 'light',
    language: 'es-SV',
    hasCompletedOnboarding: false,
    updatedAt: now,
  });
}
