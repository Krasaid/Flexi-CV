import { liveQuery } from 'dexie';
import { getAssetById, validatePhotoFile } from '../database/asset-repository';

export class PhotoError extends Error {}
export async function localPhoto(profileId: string, id: string) {
  try {
    const asset = await getAssetById(id);
    if (!asset || asset.profileId !== profileId || asset.kind !== 'photo') throw new PhotoError();
    validatePhotoFile(asset.blob);
    const image = await createImageBitmap(asset.blob);
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 480 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new PhotoError();
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.92);
    } finally {
      image.close();
    }
  } catch {
    throw new PhotoError(
      'No se pudo abrir la fotografía guardada. Reintentá o elegí continuar sin foto.',
    );
  }
}
export function watchPhoto(profileId: string, id: string, notify: (src?: string) => void) {
  const subscription = liveQuery(() => localPhoto(profileId, id).catch(() => undefined)).subscribe({
    next: notify,
    error: () => notify(),
  });
  return () => subscription.unsubscribe();
}
