import { db, type AssetRecord } from './db';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function validatePhotoFile(file: Blob & { type: string; size: number }): void {
  if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
    throw new Error('Formato de imagen no permitido. Usa JPG, PNG o WebP.');
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error('La imagen es demasiado grande. El límite es 2 MB.');
  }
}

export async function savePhotoAsset(params: {
  id: string;
  profileId: string;
  file: File;
}): Promise<AssetRecord> {
  validatePhotoFile(params.file);
  const now = new Date().toISOString();
  const record: AssetRecord = {
    id: params.id,
    profileId: params.profileId,
    kind: 'photo',
    mimeType: params.file.type,
    fileName: params.file.name || 'foto',
    blob: params.file,
    createdAt: now,
    updatedAt: now,
  };
  await db.assets.put(record);
  return record;
}

export async function getAssetById(id: string): Promise<AssetRecord | undefined> {
  return db.assets.get(id);
}

export async function getAssetsByProfileId(profileId: string): Promise<AssetRecord[]> {
  return db.assets.where('profileId').equals(profileId).toArray();
}

export async function deleteAsset(id: string): Promise<void> {
  await db.assets.delete(id);
}

export async function blobToDataUrl(blob: Blob, fallbackMimeType?: string): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    try {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      if (typeof blob.arrayBuffer !== 'function') throw error;
    }
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const mime = blob.type || fallbackMimeType || 'application/octet-stream';
  return `data:${mime};base64,${btoa(binary)}`;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  if (!res.ok) throw new Error('No se pudo procesar la imagen del respaldo.');
  return res.blob();
}
