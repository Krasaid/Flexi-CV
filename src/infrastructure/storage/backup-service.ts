import { db } from '@/infrastructure/database/db';
import { getProfileById } from '@/infrastructure/database/profile-repository';
import { getVersionsByProfileId } from '@/infrastructure/database/version-repository';
import { getSettings } from '@/infrastructure/database/settings-repository';
import {
  getAssetsByProfileId,
  blobToDataUrl,
  dataUrlToBlob,
} from '@/infrastructure/database/asset-repository';
import {
  backupPayloadSchema,
  BACKUP_FORMAT_VERSION,
  type BackupPayload,
} from '@/domain/schemas/backup.schema';

const APP_VERSION = '0.1.0';
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

export async function exportProfileBackup(profileId: string): Promise<BackupPayload> {
  const profile = await getProfileById(profileId);
  if (!profile) throw new BackupError('No se encontró el perfil para exportar.');

  const [versions, settings, assets] = await Promise.all([
    getVersionsByProfileId(profileId),
    getSettings(),
    getAssetsByProfileId(profileId),
  ]);

  const assetBackups = await Promise.all(
    assets.map(async (asset) => ({
      id: asset.id,
      profileId: asset.profileId,
      kind: 'photo' as const,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      dataUrl: await blobToDataUrl(asset.blob),
      createdAt: asset.createdAt,
      updatedAt: asset.updatedAt,
    })),
  );

  const payload = {
    format: 'flexicv-backup' as const,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    profile,
    versions,
    settings,
    assets: assetBackups,
  };

  return backupPayloadSchema.parse(payload);
}

export function serializeBackup(payload: BackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function downloadJson(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function readFileText(file: File): Promise<string> {
  if (typeof (file as File & { text?: () => Promise<string> }).text === 'function') {
    return (file as File & { text: () => Promise<string> }).text();
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new BackupError('No se pudo leer el archivo de respaldo.'));
      reader.readAsText(file);
    });
  }
  return new Response(file).text();
}

export async function parseBackupFile(file: File): Promise<BackupPayload> {
  if (file.size > MAX_BACKUP_BYTES) {
    throw new BackupError('El archivo de respaldo es demasiado grande (máximo 5 MB).');
  }
  const text = await readFileText(file);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('El archivo no es un JSON válido.');
  }
  const parsed = backupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first?.path?.length ? ` (${first.path.join('.')})` : '';
    throw new BackupError(`El respaldo no tiene un formato válido${path}.`);
  }
  return parsed.data;
}

export async function importBackup(payload: BackupPayload): Promise<void> {
  const parsed = backupPayloadSchema.parse(payload);

  await db.transaction(
    'rw',
    [db.profiles, db.resumeVersions, db.settings, db.assets, db.assistantDrafts, db.snapshots],
    async () => {
      // Reemplazar datos del perfil importado (respaldo de un perfil).
      const profileId = parsed.profile.id;
      await db.resumeVersions.where('profileId').equals(profileId).delete();
      await db.assets.where('profileId').equals(profileId).delete();
      await db.assistantDrafts.where('profileId').equals(profileId).delete();
      await db.snapshots.where('profileId').equals(profileId).delete();

      await db.profiles.put(parsed.profile);
      if (parsed.versions.length > 0) {
        await db.resumeVersions.bulkPut(parsed.versions);
      }
      if (parsed.settings) {
        await db.settings.put({ ...parsed.settings, id: 'app' });
      }
      for (const asset of parsed.assets) {
        const blob = await dataUrlToBlob(asset.dataUrl);
        await db.assets.put({
          id: asset.id,
          profileId: asset.profileId,
          kind: 'photo',
          mimeType: asset.mimeType,
          fileName: asset.fileName,
          blob,
          createdAt: asset.createdAt,
          updatedAt: asset.updatedAt,
        });
      }
    },
  );
}
