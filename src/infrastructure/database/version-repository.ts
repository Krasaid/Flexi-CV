import { db } from './db';
import { resumeVersionSchema, type ResumeVersion } from '@/domain/schemas/resume-version.schema';

export async function getVersionsByProfileId(profileId: string): Promise<ResumeVersion[]> {
  const versions = await db.resumeVersions.where('profileId').equals(profileId).sortBy('updatedAt');
  return versions.reverse().map((v) => resumeVersionSchema.parse(v));
}

export async function getVersionById(id: string): Promise<ResumeVersion | undefined> {
  const version = await db.resumeVersions.get(id);
  return version ? resumeVersionSchema.parse(version) : undefined;
}

export async function saveVersion(version: ResumeVersion): Promise<ResumeVersion> {
  const parsed = resumeVersionSchema.parse(version);
  await db.transaction('rw', db.resumeVersions, async () => {
    const existing = await db.resumeVersions.get(parsed.id);
    if (existing && existing.updatedAt > parsed.updatedAt) {
      return;
    }
    await db.resumeVersions.put(parsed);
  });
  return parsed;
}

export async function deleteVersion(id: string): Promise<void> {
  await db.resumeVersions.delete(id);
}
