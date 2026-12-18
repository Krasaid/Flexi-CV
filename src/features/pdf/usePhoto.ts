import { useEffect, useState } from 'react';
import { watchPhoto } from '@/infrastructure/pdf/photo';

export function usePhoto(profileId: string, id?: string) {
  const [image, setImage] = useState<{ owner: string; id: string; src?: string }>();
  useEffect(() => {
    if (!id) return;
    return watchPhoto(profileId, id, (src) => setImage({ owner: profileId, id, src }));
  }, [id, profileId]);
  return image?.owner === profileId && image.id === id ? image.src : undefined;
}
