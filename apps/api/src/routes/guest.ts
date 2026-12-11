import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { getBrandConfig, getDb } from '../db/database.js';
import { processImageVariants } from '../services/imageProcessor.js';
import {
  detectImageMagicBytes,
  newId,
  sanitizeFilename,
  sha256Hex,
} from '../services/security.js';
import { broadcastSlideshowPhoto } from '../services/sseHub.js';
import { getStorage } from '../services/storage.js';
import {
  getActiveSubscriptionForCustomer,
  getStorageUsageForCustomer,
  incrementCustomerStorageUsage,
} from '../services/subscription.js';

export const guestRouter = Router();

const guestUploadRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many uploads from this device. Please wait a few minutes.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB per photo
    files: 15,
  },
});

interface PublicEventRow {
  id: string;
  customer_id: string;
  title: string;
  event_type: string;
  event_date: string;
  expires_at: string;
  location: string;
  description: string;
  welcome_message: string;
  cover_photo_key: string | null;
  upload_token: string;
  slideshow_token: string;
  status: string;
  uploads_enabled: number;
  require_moderation: number;
  allow_guest_names: number;
  brand_accent_color: string | null;
  updated_at: string;
  owner_status: string;
}

function findPublicEvent(uploadToken: string): PublicEventRow | undefined {
  return getDb()
    .prepare(
      `SELECT e.*, u.status as owner_status
       FROM events e
       JOIN customer_accounts c ON c.id = e.customer_id
       JOIN users u ON u.id = c.owner_user_id
       WHERE e.upload_token = ?`,
    )
    .get(uploadToken) as PublicEventRow | undefined;
}

guestRouter.get('/public/events/:uploadToken', (req, res) => {
  const event = findPublicEvent(String(req.params.uploadToken));
  if (!event) {
    res.status(404).json({ error: 'Event upload link not found.' });
    return;
  }

  const brand = getBrandConfig();
  const isExpired = new Date(event.expires_at).getTime() <= Date.now();
  const canUpload =
    event.status === 'active' &&
    event.owner_status === 'active' &&
    Boolean(event.uploads_enabled) &&
    !isExpired;

  let disabledReason: string | null = null;
  if (event.status === 'suspended' || event.owner_status !== 'active') {
    disabledReason = 'This event gallery is currently unavailable.';
  } else if (event.status !== 'active' || !event.uploads_enabled) {
    disabledReason = 'Photo uploads are currently paused by the event host.';
  } else if (isExpired) {
    disabledReason = 'The upload window for this event has closed.';
  }

  res.json({
    event: {
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      location: event.location,
      welcomeMessage: event.welcome_message,
      coverPhotoUrl: event.cover_photo_key
        ? `/api/public/events/${event.upload_token}/cover?v=${encodeURIComponent(event.updated_at)}`
        : null,
      allowGuestNames: Boolean(event.allow_guest_names),
      canUpload,
      disabledReason,
      accentColor: event.brand_accent_color || brand.accentColor,
      brandName: brand.brandName,
    },
  });
});

guestRouter.get('/public/events/:uploadToken/cover', async (req, res) => {
  const event = findPublicEvent(String(req.params.uploadToken));
  if (!event || !event.cover_photo_key) {
    res.status(404).json({ error: 'Cover photograph not found.' });
    return;
  }
  try {
    const stream = await getStorage().getObjectStream(event.cover_photo_key);
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    stream.pipe(res);
  } catch {
    res.status(404).json({ error: 'Cover image unavailable.' });
  }
});

guestRouter.post(
  '/public/events/:uploadToken/uploads',
  guestUploadRateLimiter,
  upload.array('photos', 15),
  async (req, res) => {
    const event = findPublicEvent(String(req.params.uploadToken));
    if (!event) {
      res.status(404).json({ error: 'Event upload link is invalid.' });
      return;
    }

    if (event.status === 'suspended' || event.owner_status !== 'active') {
      res.status(403).json({ error: 'This event has been disabled.' });
      return;
    }

    if (event.status !== 'active' || !event.uploads_enabled) {
      res.status(403).json({
        error: 'The event organiser has paused guest uploads for this event.',
      });
      return;
    }

    if (new Date(event.expires_at).getTime() <= Date.now()) {
      res.status(403).json({ error: 'The upload window for this event has ended.' });
      return;
    }

    const sub = getActiveSubscriptionForCustomer(event.customer_id);
    if (!sub || sub.status !== 'active') {
      res.status(403).json({
        error: 'Uploads are temporarily unavailable for this event.',
      });
      return;
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Please select at least one photograph to upload.' });
      return;
    }

    const db = getDb();
    const currentEventCount = (
      db
        .prepare(`SELECT COUNT(*) as count FROM event_photos WHERE event_id = ?`)
        .get(event.id) as { count: number }
    ).count;

    if (currentEventCount + files.length > sub.limits.maxPhotosPerEvent) {
      res.status(403).json({
        error: 'This event has reached its maximum photo capacity.',
      });
      return;
    }

    const storageUsage = getStorageUsageForCustomer(event.customer_id, sub);
    const incomingTotal = files.reduce((sum, f) => sum + f.size, 0);
    if (storageUsage.limitBytes > 0 && storageUsage.usedBytes + incomingTotal > storageUsage.limitBytes) {
      res.status(413).json({
        error: 'Event storage quota reached. Please ask the event organiser to upgrade storage.',
      });
      return;
    }

    const rawGuestName =
      event.allow_guest_names && typeof req.body?.guestName === 'string'
        ? req.body.guestName.trim().slice(0, 80)
        : '';
    const guestName = rawGuestName || null;

    const uploadBatchId = newId();
    const nowIso = new Date().toISOString();
    const storage = getStorage();
    const uploaded: Array<{
      id: string;
      filename: string;
      size: number;
      moderationStatus: string;
    }> = [];
    const rejected: Array<{ filename: string; reason: string }> = [];

    let acceptedBytes = 0;

    // Create batch record first
    db.prepare(
      `INSERT INTO guest_uploads (
        id, event_id, guest_name, ip_hash, user_agent, file_count, total_bytes, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'processing', ?)`,
    ).run(
      uploadBatchId,
      event.id,
      guestName,
      sha256Hex(req.ip || 'unknown'),
      String(req.headers['user-agent'] ?? '').slice(0, 200),
      files.length,
      incomingTotal,
      nowIso,
    );

    for (const file of files) {
      const detected = detectImageMagicBytes(file.buffer);
      if (!detected) {
        rejected.push({
          filename: file.originalname,
          reason: 'Unsupported or invalid image format. Allowed: JPEG, PNG, WebP, HEIC.',
        });
        continue;
      }

      const photoId = newId();
      const safeName = sanitizeFilename(file.originalname);
      const originalKey = `events/${event.customer_id}/${event.id}/originals/${photoId}.${detected.ext}`;
      const previewKey = `events/${event.customer_id}/${event.id}/previews/${photoId}.webp`;
      const thumbKey = `events/${event.customer_id}/${event.id}/thumbs/${photoId}.webp`;

      const variants = await processImageVariants(file.buffer, detected.mime);

      // Persist original bytes untouched + generated preview/thumb
      await Promise.all([
        storage.putObject(originalKey, file.buffer, detected.mime),
        storage.putObject(previewKey, variants.previewBuffer, variants.previewMime),
        storage.putObject(thumbKey, variants.thumbBuffer, variants.thumbMime),
      ]);

      const moderationStatus = event.require_moderation ? 'pending' : 'approved';
      const checksum = sha256Hex(file.buffer);
      const createdAt = new Date().toISOString();

      db.prepare(
        `INSERT INTO event_photos (
          id, event_id, customer_id, guest_upload_id, guest_name,
          original_filename, mime_type, file_size_bytes, width, height,
          original_storage_key, preview_storage_key, thumb_storage_key,
          moderation_status, checksum_sha256, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        photoId,
        event.id,
        event.customer_id,
        uploadBatchId,
        guestName,
        safeName,
        detected.mime,
        file.size,
        variants.width,
        variants.height,
        originalKey,
        previewKey,
        thumbKey,
        moderationStatus,
        checksum,
        createdAt,
      );

      acceptedBytes += file.size;
      uploaded.push({
        id: photoId,
        filename: safeName,
        size: file.size,
        moderationStatus,
      });

      if (moderationStatus === 'approved') {
        broadcastSlideshowPhoto(event.slideshow_token, 'photo_added', {
          id: photoId,
          eventId: event.id,
          guestName,
          originalFilename: safeName,
          mimeType: detected.mime,
          fileSizeBytes: file.size,
          width: variants.width,
          height: variants.height,
          moderationStatus: 'approved',
          thumbUrl: `/api/slideshow/${event.slideshow_token}/photos/${photoId}/file`,
          previewUrl: `/api/slideshow/${event.slideshow_token}/photos/${photoId}/file`,
          originalUrl: '',
          createdAt,
        });
      }
    }

    if (uploaded.length > 0) {
      incrementCustomerStorageUsage(event.customer_id, acceptedBytes, uploaded.length);
    }

    const batchStatus =
      uploaded.length === 0 ? 'failed' : rejected.length > 0 ? 'partial' : 'completed';
    db.prepare(
      `UPDATE guest_uploads SET status = ?, file_count = ?, total_bytes = ? WHERE id = ?`,
    ).run(batchStatus, uploaded.length, acceptedBytes, uploadBatchId);

    if (uploaded.length === 0) {
      res.status(400).json({
        error: rejected[0]?.reason || 'No valid image files were uploaded.',
        uploaded,
        rejected,
      });
      return;
    }

    res.status(201).json({
      uploadBatchId,
      uploaded,
      rejected,
      requireModeration: Boolean(event.require_moderation),
    });
  },
);
