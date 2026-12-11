import archiver from 'archiver';
import { Router } from 'express';
import { z } from 'zod';
import type { EventPhotoDTO, ModerationStatus } from '@eventshare/shared';
import { getDb } from '../db/database.js';
import { requireAuth, requireCustomer } from '../middleware/auth.js';
import { writeAuditLog } from '../services/audit.js';
import { broadcastSlideshowPhoto } from '../services/sseHub.js';
import { getStorage } from '../services/storage.js';
import {
  getActiveSubscriptionForCustomer,
  incrementCustomerStorageUsage,
} from '../services/subscription.js';

export const photosRouter = Router();
photosRouter.use('/events', requireAuth, requireCustomer);

interface PhotoRow {
  id: string;
  event_id: string;
  customer_id: string;
  guest_name: string | null;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  original_storage_key: string;
  preview_storage_key: string;
  thumb_storage_key: string;
  moderation_status: ModerationStatus;
  created_at: string;
}

export function mapPhotoRow(row: PhotoRow): EventPhotoDTO {
  return {
    id: row.id,
    eventId: row.event_id,
    guestName: row.guest_name,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes,
    width: row.width,
    height: row.height,
    moderationStatus: row.moderation_status,
    thumbUrl: `/api/events/${row.event_id}/photos/${row.id}/file?variant=thumb`,
    previewUrl: `/api/events/${row.event_id}/photos/${row.id}/file?variant=preview`,
    originalUrl: `/api/events/${row.event_id}/photos/${row.id}/file?variant=original&download=1`,
    createdAt: row.created_at,
  };
}

photosRouter.get('/events/:eventId/photos', (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();

  const event = db
    .prepare(`SELECT id FROM events WHERE id = ? AND customer_id = ?`)
    .get(req.params.eventId, customerId) as { id: string } | undefined;

  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const statusFilter = String(req.query.status ?? 'all');
  const search = String(req.query.search ?? '').trim();
  const dateFrom = String(req.query.dateFrom ?? '').trim();
  const dateTo = String(req.query.dateTo ?? '').trim();

  const clauses = ['event_id = ?', 'customer_id = ?'];
  const params: (string | number)[] = [event.id, customerId];

  if (['approved', 'pending', 'hidden'].includes(statusFilter)) {
    clauses.push('moderation_status = ?');
    params.push(statusFilter);
  }
  if (search) {
    clauses.push('(LOWER(COALESCE(guest_name, \'\')) LIKE ? OR LOWER(original_filename) LIKE ?)');
    const like = `%${search.toLowerCase()}%`;
    params.push(like, like);
  }
  if (dateFrom) {
    clauses.push('created_at >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    clauses.push('created_at <= ?');
    params.push(dateTo.length === 10 ? `${dateTo}T23:59:59.999Z` : dateTo);
  }

  const rows = db
    .prepare(
      `SELECT * FROM event_photos
       WHERE ${clauses.join(' AND ')}
       ORDER BY created_at DESC`,
    )
    .all(...params) as unknown as PhotoRow[];

  res.json({ photos: rows.map(mapPhotoRow) });
});

const moderationSchema = z.object({
  moderationStatus: z.enum(['approved', 'pending', 'hidden']),
});

photosRouter.patch('/events/:eventId/photos/:photoId', (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();
  const parsed = moderationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid moderation status.' });
    return;
  }

  const photo = db
    .prepare(
      `SELECT p.*, e.slideshow_token
       FROM event_photos p
       JOIN events e ON e.id = p.event_id
       WHERE p.id = ? AND p.event_id = ? AND p.customer_id = ?`,
    )
    .get(req.params.photoId, req.params.eventId, customerId) as
    | (PhotoRow & { slideshow_token: string })
    | undefined;

  if (!photo) {
    res.status(404).json({ error: 'Photograph not found.' });
    return;
  }

  db.prepare(
    `UPDATE event_photos SET moderation_status = ? WHERE id = ? AND customer_id = ?`,
  ).run(parsed.data.moderationStatus, photo.id, customerId);

  const updated: PhotoRow = { ...photo, moderation_status: parsed.data.moderationStatus };
  const dto = mapPhotoRow(updated);

  if (parsed.data.moderationStatus === 'approved' && photo.moderation_status !== 'approved') {
    broadcastSlideshowPhoto(photo.slideshow_token, 'photo_added', {
      ...dto,
      previewUrl: `/api/slideshow/${photo.slideshow_token}/photos/${photo.id}/file`,
    });
  } else if (
    parsed.data.moderationStatus !== 'approved' &&
    photo.moderation_status === 'approved'
  ) {
    broadcastSlideshowPhoto(photo.slideshow_token, 'photo_removed', { id: photo.id });
  }

  res.json({ photo: dto });
});

photosRouter.delete('/events/:eventId/photos/:photoId', async (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();
  const photo = db
    .prepare(
      `SELECT p.*, e.slideshow_token
       FROM event_photos p
       JOIN events e ON e.id = p.event_id
       WHERE p.id = ? AND p.event_id = ? AND p.customer_id = ?`,
    )
    .get(req.params.photoId, req.params.eventId, customerId) as
    | (PhotoRow & { slideshow_token: string })
    | undefined;

  if (!photo) {
    res.status(404).json({ error: 'Photograph not found.' });
    return;
  }

  db.prepare(`DELETE FROM event_photos WHERE id = ? AND customer_id = ?`).run(
    photo.id,
    customerId,
  );
  incrementCustomerStorageUsage(customerId, -photo.file_size_bytes, -1);

  const storage = getStorage();
  await Promise.allSettled([
    storage.deleteObject(photo.original_storage_key),
    storage.deleteObject(photo.preview_storage_key),
    storage.deleteObject(photo.thumb_storage_key),
  ]);

  broadcastSlideshowPhoto(photo.slideshow_token, 'photo_removed', { id: photo.id });

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'customer',
    customerId,
    action: 'photo.deleted',
    targetType: 'event_photo',
    targetId: photo.id,
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

photosRouter.get('/events/:eventId/photos/:photoId/file', async (req, res) => {
  const customerId = req.auth!.customerId!;
  const photo = getDb()
    .prepare(
      `SELECT * FROM event_photos WHERE id = ? AND event_id = ? AND customer_id = ?`,
    )
    .get(req.params.photoId, req.params.eventId, customerId) as PhotoRow | undefined;

  if (!photo) {
    res.status(404).json({ error: 'Photograph not found.' });
    return;
  }

  const variant = String(req.query.variant ?? 'preview');
  const key =
    variant === 'original'
      ? photo.original_storage_key
      : variant === 'thumb'
        ? photo.thumb_storage_key
        : photo.preview_storage_key;

  try {
    const stream = await getStorage().getObjectStream(key);
    if (variant === 'original') {
      res.setHeader('Content-Type', photo.mime_type);
    } else {
      res.setHeader(
        'Content-Type',
        key.endsWith('.webp') ? 'image/webp' : photo.mime_type,
      );
    }
    if (req.query.download === '1') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${photo.original_filename}"`,
      );
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    stream.pipe(res);
  } catch {
    res.status(404).json({ error: 'Image file unavailable.' });
  }
});

const zipSchema = z.object({
  photoIds: z.array(z.string()).optional(),
});

photosRouter.post('/events/:eventId/photos/download-zip', async (req, res) => {
  const customerId = req.auth!.customerId!;
  const sub = getActiveSubscriptionForCustomer(customerId);
  if (!sub || !sub.limits.allowBulkDownload) {
    res.status(403).json({
      error:
        'Bulk ZIP downloads are included on Professional and Business plans. Please upgrade to download all photos at once.',
    });
    return;
  }

  const db = getDb();
  const event = db
    .prepare(`SELECT id, title FROM events WHERE id = ? AND customer_id = ?`)
    .get(req.params.eventId, customerId) as { id: string; title: string } | undefined;

  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const parsed = zipSchema.safeParse(req.body ?? {});
  const ids = parsed.success && parsed.data.photoIds?.length ? parsed.data.photoIds : null;

  let photos: PhotoRow[];
  if (ids) {
    const placeholders = ids.map(() => '?').join(',');
    photos = db
      .prepare(
        `SELECT * FROM event_photos WHERE event_id = ? AND customer_id = ? AND id IN (${placeholders})`,
      )
      .all(event.id, customerId, ...ids) as unknown as PhotoRow[];
  } else {
    photos = db
      .prepare(
        `SELECT * FROM event_photos WHERE event_id = ? AND customer_id = ? ORDER BY created_at ASC`,
      )
      .all(event.id, customerId) as unknown as PhotoRow[];
  }

  if (photos.length === 0) {
    res.status(400).json({ error: 'No photographs available to export.' });
    return;
  }

  const safeSlug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'event';
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-photos.zip"`);

  const archive = archiver('zip', { zlib: { level: 5 } });
  archive.on('error', (err) => {
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    } else {
      res.end();
    }
  });
  archive.pipe(res);

  const storage = getStorage();
  const seenNames = new Map<string, number>();

  for (const photo of photos) {
    let entryName = photo.original_filename;
    const count = seenNames.get(entryName) ?? 0;
    seenNames.set(entryName, count + 1);
    if (count > 0) {
      const dot = entryName.lastIndexOf('.');
      entryName =
        dot > 0
          ? `${entryName.slice(0, dot)}-${count}${entryName.slice(dot)}`
          : `${entryName}-${count}`;
    }

    try {
      const buf = await storage.getObjectBuffer(photo.original_storage_key);
      archive.append(buf, { name: entryName });
    } catch {
      // Skip missing file gracefully rather than corrupting archive
    }
  }

  await archive.finalize();
});
