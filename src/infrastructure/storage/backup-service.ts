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
      dataUrl: await blobToDataUrl(asset.blob, asset.mimeType),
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

export function exportMemoryBackup(
  profile: BackupPayload['profile'],
  version: BackupPayload['versions'][number],
  settings: BackupPayload['settings'],
): BackupPayload {
  const { photoId: _omittedPhotoId, ...personalInfoWithoutPhoto } = profile.personalInfo;
  const exportedProfile: BackupPayload['profile'] = {
    ...profile,
    personalInfo: personalInfoWithoutPhoto,
  };
  const exportedVersion: BackupPayload['versions'][number] = {
    ...version,
    appearance: {
      ...version.appearance,
      showPhoto: false,
    },
  };

  const payload = {
    format: 'flexicv-backup' as const,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    profile: exportedProfile,
    versions: [exportedVersion],
    settings,
    assets: [],
  };

  return backupPayloadSchema.parse(payload);
}

export interface BackupImportInspection {
  hadOrphanPhoto: boolean;
  existingProfileExists: boolean;
  existingProfileName: string | null;
  existingVersionCount: number;
  existingAssetCount: number;
  lostVersionCount: number;
  lostVersionNames: string[];
  lostAssetCount: number;
  lostDraftCount: number;
}

export function normalizeBackupForImport(payload: BackupPayload): {
  payload: BackupPayload;
  hadOrphanPhoto: boolean;
} {
  const parsed = backupPayloadSchema.parse(payload);
  const photoId = parsed.profile.personalInfo.photoId;
  const hasMatchingPhoto =
    typeof photoId === 'string' &&
    photoId.length > 0 &&
    parsed.assets.some(
      (asset) =>
        asset.id === photoId &&
        asset.profileId === parsed.profile.id &&
        asset.kind === 'photo',
    );

  if (!photoId || hasMatchingPhoto) {
    return { payload: parsed, hadOrphanPhoto: false };
  }

  const { photoId: _omittedPhotoId, ...personalInfoWithoutPhoto } = parsed.profile.personalInfo;
  const normalized: BackupPayload = {
    ...parsed,
    profile: {
      ...parsed.profile,
      personalInfo: personalInfoWithoutPhoto,
    },
    versions: parsed.versions.map((version) => ({
      ...version,
      appearance: {
        ...version.appearance,
        showPhoto: false,
      },
    })),
  };

  return { payload: normalized, hadOrphanPhoto: true };
}

function profileDisplayName(profile: BackupPayload['profile']): string {
  const name = [profile.personalInfo.firstName, profile.personalInfo.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  return name || 'Currículum sin nombre';
}

export async function inspectBackupImport(
  payload: BackupPayload,
): Promise<BackupImportInspection> {
  const { payload: parsed, hadOrphanPhoto } = normalizeBackupForImport(payload);
  const profileId = parsed.profile.id;

  try {
    const existingProfile = await db.profiles.get(profileId);
    if (!existingProfile) {
      return {
        hadOrphanPhoto,
        existingProfileExists: false,
        existingProfileName: null,
        existingVersionCount: 0,
        existingAssetCount: 0,
        lostVersionCount: 0,
        lostVersionNames: [],
        lostAssetCount: 0,
        lostDraftCount: 0,
      };
    }

    const [existingVersions, existingAssets, lostDraftCount] = await Promise.all([
      db.resumeVersions.where('profileId').equals(profileId).toArray(),
      db.assets.where('profileId').equals(profileId).toArray(),
      db.assistantDrafts.where('profileId').equals(profileId).count(),
    ]);

    const incomingVersionIds = new Set(parsed.versions.map((v) => v.id));
    const lostVersions = existingVersions.filter((v) => !incomingVersionIds.has(v.id));
    const incomingAssetIds = new Set(
      parsed.assets
        .filter((a) => a.profileId === profileId && a.kind === 'photo')
        .map((a) => a.id),
    );
    const lostAssets = existingAssets.filter((a) => !incomingAssetIds.has(a.id));

    return {
      hadOrphanPhoto,
      existingProfileExists: true,
      existingProfileName: profileDisplayName(existingProfile),
      existingVersionCount: existingVersions.length,
      existingAssetCount: existingAssets.length,
      lostVersionCount: lostVersions.length,
      lostVersionNames: lostVersions.map((v) => v.name).filter(Boolean),
      lostAssetCount: lostAssets.length,
      lostDraftCount,
    };
  } catch {
    return {
      hadOrphanPhoto,
      existingProfileExists: false,
      existingProfileName: null,
      existingVersionCount: 0,
      existingAssetCount: 0,
      lostVersionCount: 0,
      lostVersionNames: [],
      lostAssetCount: 0,
      lostDraftCount: 0,
    };
  }
}

export function formatImportConfirmationMessage(
  payload: BackupPayload,
  inspection: BackupImportInspection,
): string {
  const targetName = profileDisplayName(payload.profile);
  const parts: string[] = [`Vas a importar «${targetName}».`];

  if (inspection.hadOrphanPhoto) {
    parts.push(
      'Este archivo referencia una fotografía que no viene incluida; si continuás, se recuperará el texto del currículum sin foto.',
    );
  }

  if (inspection.existingProfileExists) {
    const losses: string[] = [];
    if (inspection.lostAssetCount > 0) {
      losses.push(
        inspection.lostAssetCount === 1
          ? 'la fotografía guardada'
          : `${inspection.lostAssetCount} fotografías guardadas`,
      );
    }
    if (inspection.lostVersionCount > 0) {
      const names = inspection.lostVersionNames.slice(0, 3).join(', ');
      losses.push(
        inspection.lostVersionCount === 1
          ? `1 versión adicional (${names || 'sin nombre'})`
          : `${inspection.lostVersionCount} versiones adicionales${names ? ` (${names})` : ''}`,
      );
    }
    if (inspection.lostDraftCount > 0) {
      losses.push(
        inspection.lostDraftCount === 1
          ? '1 borrador del asistente'
          : `${inspection.lostDraftCount} borradores del asistente`,
      );
    }

    const existingLabel = inspection.existingProfileName || targetName;
    if (losses.length > 0) {
      parts.push(
        `Ya existe una copia completa guardada (${existingLabel}) con el mismo identificador. Si sustituís este perfil por el respaldo, se perderá: ${losses.join(', ')}.`,
      );
    } else {
      parts.push(
        `Ya existe un perfil guardado con este identificador (${existingLabel}) y se reemplazará su información local.`,
      );
    }
  } else {
    parts.push(
      'Si ya existe un perfil con el mismo identificador, se reemplazará su información local.',
    );
  }

  parts.push('¿Querés continuar?');
  return parts.join(' ');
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
  const { payload: parsed } = normalizeBackupForImport(payload);
  const assets = await Promise.all(
    parsed.assets.map(async (asset) => ({
      id: asset.id,
      profileId: asset.profileId,
      kind: 'photo' as const,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      blob: await dataUrlToBlob(asset.dataUrl),
      createdAt: asset.createdAt,
      updatedAt: asset.updatedAt,
    })),
  );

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
      for (const asset of assets) {
        await db.assets.put(asset);
      }
    },
  );
}
