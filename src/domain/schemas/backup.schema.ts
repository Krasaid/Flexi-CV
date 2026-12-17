import { z } from 'zod';
import { resumeProfileSchema } from './resume.schema';
import { resumeVersionSchema } from './resume-version.schema';
import { appSettingsSchema } from './settings.schema';

export const BACKUP_FORMAT_VERSION = 1;

export const assetSchema = z
  .object({
    id: z.string().trim().min(1),
    profileId: z.string().trim().min(1),
    kind: z.literal('photo'),
    mimeType: z.string().trim().min(1),
    fileName: z.string().trim().min(1),
    dataUrl: z.string().trim().min(1),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();

export type AssetBackup = z.infer<typeof assetSchema>;

export const backupPayloadSchema = z
  .object({
    format: z.literal('flexicv-backup'),
    formatVersion: z.literal(BACKUP_FORMAT_VERSION),
    exportedAt: z.iso.datetime(),
    appVersion: z.string().trim().min(1),
    profile: resumeProfileSchema,
    versions: z.array(resumeVersionSchema).default([]),
    settings: appSettingsSchema.optional(),
    assets: z.array(assetSchema).default([]),
  })
  .strict();

export type BackupPayload = z.infer<typeof backupPayloadSchema>;
