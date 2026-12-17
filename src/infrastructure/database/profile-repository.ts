import { db } from './db';
import { resumeProfileSchema, type ResumeProfile } from '@/domain/schemas/resume.schema';

export async function getAllProfiles(): Promise<ResumeProfile[]> {
  const profiles = await db.profiles.orderBy('updatedAt').reverse().toArray();
  return profiles.map((p) => resumeProfileSchema.parse(p));
}

export async function getProfileById(id: string): Promise<ResumeProfile | undefined> {
  const profile = await db.profiles.get(id);
  return profile ? resumeProfileSchema.parse(profile) : undefined;
}

export async function saveProfile(profile: ResumeProfile): Promise<ResumeProfile> {
  const parsed = resumeProfileSchema.parse(profile);
  await db.transaction('rw', db.profiles, async () => {
    const existing = await db.profiles.get(parsed.id);
    if (existing && existing.updatedAt > parsed.updatedAt) {
      // Escritura fuera de orden: conservar la versión más reciente.
      return;
    }
    await db.profiles.put(parsed);
  });
  return parsed;
}

export async function deleteProfile(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.profiles, db.resumeVersions, db.assets, db.assistantDrafts, db.snapshots],
    async () => {
      await db.profiles.delete(id);
      await db.resumeVersions.where('profileId').equals(id).delete();
      await db.assets.where('profileId').equals(id).delete();
      await db.assistantDrafts.where('profileId').equals(id).delete();
      await db.snapshots.where('profileId').equals(id).delete();
    },
  );
}
