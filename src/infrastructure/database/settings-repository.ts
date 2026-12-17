import { db } from './db';
import {
  appSettingsSchema,
  createDefaultSettings,
  type AppSettings,
} from '@/domain/schemas/settings.schema';

const SETTINGS_ID = 'app' as const;

export async function getSettings(): Promise<AppSettings> {
  const stored = await db.settings.get(SETTINGS_ID);
  if (!stored) {
    const defaults = createDefaultSettings(new Date().toISOString());
    await db.settings.put(defaults);
    return defaults;
  }
  return appSettingsSchema.parse(stored);
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const parsed = appSettingsSchema.parse({ ...settings, id: SETTINGS_ID });
  await db.settings.put(parsed);
  return parsed;
}

export async function patchSettings(patch: Partial<Omit<AppSettings, 'id'>>): Promise<AppSettings> {
  const current = await getSettings();
  const next = appSettingsSchema.parse({
    ...current,
    ...patch,
    id: SETTINGS_ID,
    updatedAt: new Date().toISOString(),
  });
  await db.settings.put(next);
  return next;
}
