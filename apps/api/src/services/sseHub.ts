import type { Response } from 'express';
import type { EventPhotoDTO } from '@eventshare/shared';

const clientsByToken = new Map<string, Set<Response>>();

export function subscribeSlideshowStream(slideshowToken: string, res: Response): () => void {
  let set = clientsByToken.get(slideshowToken);
  if (!set) {
    set = new Set();
    clientsByToken.set(slideshowToken, set);
  }
  set.add(res);

  return () => {
    const current = clientsByToken.get(slideshowToken);
    if (!current) return;
    current.delete(res);
    if (current.size === 0) {
      clientsByToken.delete(slideshowToken);
    }
  };
}

export function broadcastSlideshowPhoto(
  slideshowToken: string,
  event: 'photo_added' | 'photo_removed' | 'config_updated',
  payload: EventPhotoDTO | { id: string } | Record<string, unknown>,
): void {
  const set = clientsByToken.get(slideshowToken);
  if (!set || set.size === 0) return;
  const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(serialized);
    } catch {
      set.delete(res);
    }
  }
}
