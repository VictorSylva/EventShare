import { Router } from 'express';
import { getBrandConfig, getDb } from '../db/database.js';
import { subscribeSlideshowStream } from '../services/sseHub.js';
import { getStorage } from '../services/storage.js';

export const slideshowRouter = Router();

interface SlideshowEventRow {
  id: string;
  title: string;
  event_type: string;
  event_date: string;
  location: string;
  upload_token: string;
  slideshow_token: string;
  status: string;
  slideshow_transition: 'fade' | 'slide' | 'zoom';
  slideshow_interval_sec: number;
  brand_accent_color: string | null;
  owner_status: string;
}

function findSlideshowEvent(slideshowToken: string): SlideshowEventRow | undefined {
  return getDb()
    .prepare(
      `SELECT e.*, u.status as owner_status
       FROM events e
       JOIN customer_accounts c ON c.id = e.customer_id
       JOIN users u ON u.id = c.owner_user_id
       WHERE e.slideshow_token = ?`,
    )
    .get(slideshowToken) as SlideshowEventRow | undefined;
}

slideshowRouter.get('/slideshow/:slideshowToken', (req, res) => {
  const event = findSlideshowEvent(req.params.slideshowToken);
  if (!event || event.status === 'suspended' || event.owner_status !== 'active') {
    res.status(404).json({ error: 'Live slideshow not found or unavailable.' });
    return;
  }

  const photos = getDb()
    .prepare(
      `SELECT id, event_id, guest_name, original_filename, mime_type, file_size_bytes,
              width, height, moderation_status, created_at
       FROM event_photos
       WHERE event_id = ? AND moderation_status = 'approved'
       ORDER BY created_at DESC`,
    )
    .all(event.id) as Array<{
    id: string;
    event_id: string;
    guest_name: string | null;
    original_filename: string;
    mime_type: string;
    file_size_bytes: number;
    width: number | null;
    height: number | null;
    moderation_status: 'approved';
    created_at: string;
  }>;

  const brand = getBrandConfig();

  res.json({
    slideshow: {
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      location: event.location,
      uploadToken: event.upload_token,
      transition: event.slideshow_transition,
      intervalSec: event.slideshow_interval_sec,
      accentColor: event.brand_accent_color || brand.accentColor,
      brandName: brand.brandName,
    },
    photos: photos.map((p) => ({
      id: p.id,
      eventId: p.event_id,
      guestName: p.guest_name,
      originalFilename: p.original_filename,
      mimeType: p.mime_type,
      fileSizeBytes: p.file_size_bytes,
      width: p.width,
      height: p.height,
      moderationStatus: p.moderation_status,
      thumbUrl: `/api/slideshow/${event.slideshow_token}/photos/${p.id}/file`,
      previewUrl: `/api/slideshow/${event.slideshow_token}/photos/${p.id}/file`,
      originalUrl: '',
      createdAt: p.created_at,
    })),
  });
});

slideshowRouter.get('/slideshow/:slideshowToken/stream', (req, res) => {
  const event = findSlideshowEvent(req.params.slideshowToken);
  if (!event || event.status === 'suspended' || event.owner_status !== 'active') {
    res.status(404).json({ error: 'Slideshow stream unavailable.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const unsubscribe = subscribeSlideshowStream(event.slideshow_token, res);
  const heartbeat = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

slideshowRouter.get('/slideshow/:slideshowToken/photos/:photoId/file', async (req, res) => {
  const event = findSlideshowEvent(req.params.slideshowToken);
  if (!event || event.status === 'suspended' || event.owner_status !== 'active') {
    res.status(404).json({ error: 'Slideshow unavailable.' });
    return;
  }

  const photo = getDb()
    .prepare(
      `SELECT preview_storage_key, mime_type
       FROM event_photos
       WHERE id = ? AND event_id = ? AND moderation_status = 'approved'`,
    )
    .get(req.params.photoId, event.id) as
    | { preview_storage_key: string; mime_type: string }
    | undefined;

  if (!photo) {
    res.status(404).json({ error: 'Approved photograph not found.' });
    return;
  }

  try {
    const stream = await getStorage().getObjectStream(photo.preview_storage_key);
    res.setHeader(
      'Content-Type',
      photo.preview_storage_key.endsWith('.webp') ? 'image/webp' : photo.mime_type,
    );
    res.setHeader('Cache-Control', 'public, max-age=3600');
    stream.pipe(res);
  } catch {
    res.status(404).json({ error: 'Image unavailable.' });
  }
});
