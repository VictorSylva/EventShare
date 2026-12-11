import { Router } from 'express';
import multer from 'multer';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { EventDTO, EventStatus, EventType, SlideshowTransition } from '@eventshare/shared';
import { resolvePublicOrigin } from '../config.js';
import { getBrandConfig, getDb } from '../db/database.js';
import { requireAuth, requireCustomer } from '../middleware/auth.js';
import { writeAuditLog } from '../services/audit.js';
import { processCoverImage } from '../services/imageProcessor.js';
import { detectImageMagicBytes, newId, randomToken } from '../services/security.js';
import { getStorage } from '../services/storage.js';
import {
  getActiveSubscriptionForCustomer,
  getStorageUsageForCustomer,
  incrementCustomerStorageUsage,
} from '../services/subscription.js';

export const eventsRouter = Router();
eventsRouter.use('/dashboard', requireAuth, requireCustomer);
eventsRouter.use('/events', requireAuth, requireCustomer);

const coverUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

interface EventRow {
  id: string;
  customer_id: string;
  client_name: string | null;
  title: string;
  event_type: EventType;
  event_date: string;
  expires_at: string;
  location: string;
  description: string;
  welcome_message: string;
  cover_photo_key: string | null;
  upload_token: string;
  slideshow_token: string;
  status: EventStatus;
  uploads_enabled: number;
  require_moderation: number;
  allow_guest_names: number;
  slideshow_transition: SlideshowTransition;
  slideshow_interval_sec: number;
  brand_accent_color: string | null;
  created_at: string;
  updated_at: string;
  photo_count?: number;
  approved_photo_count?: number;
  pending_photo_count?: number;
  total_bytes?: number;
}

export function mapEventRow(row: EventRow): EventDTO {
  return {
    id: row.id,
    customerId: row.customer_id,
    clientName: row.client_name,
    title: row.title,
    eventType: row.event_type,
    eventDate: row.event_date,
    expiresAt: row.expires_at,
    location: row.location,
    description: row.description,
    welcomeMessage: row.welcome_message,
    hasCoverPhoto: Boolean(row.cover_photo_key),
    coverPhotoUrl: row.cover_photo_key
      ? `/api/public/events/${row.upload_token}/cover?v=${encodeURIComponent(row.updated_at)}`
      : null,
    uploadToken: row.upload_token,
    slideshowToken: row.slideshow_token,
    status: row.status,
    uploadsEnabled: Boolean(row.uploads_enabled),
    requireModeration: Boolean(row.require_moderation),
    allowGuestNames: Boolean(row.allow_guest_names),
    slideshowTransition: row.slideshow_transition,
    slideshowIntervalSec: row.slideshow_interval_sec,
    brandAccentColor: row.brand_accent_color,
    photoCount: Number(row.photo_count ?? 0),
    approvedPhotoCount: Number(row.approved_photo_count ?? 0),
    pendingPhotoCount: Number(row.pending_photo_count ?? 0),
    totalBytes: Number(row.total_bytes ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function queryEventWithStats(eventId: string, customerId: string): EventRow | undefined {
  return getDb()
    .prepare(
      `SELECT e.*,
              COUNT(p.id) as photo_count,
              SUM(CASE WHEN p.moderation_status = 'approved' THEN 1 ELSE 0 END) as approved_photo_count,
              SUM(CASE WHEN p.moderation_status = 'pending' THEN 1 ELSE 0 END) as pending_photo_count,
              COALESCE(SUM(p.file_size_bytes), 0) as total_bytes
       FROM events e
       LEFT JOIN event_photos p ON p.event_id = e.id
       WHERE e.id = ? AND e.customer_id = ?
       GROUP BY e.id`,
    )
    .get(eventId, customerId) as EventRow | undefined;
}

eventsRouter.get('/dashboard/overview', (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();

  const subscription = getActiveSubscriptionForCustomer(customerId);
  const storage = getStorageUsageForCustomer(customerId, subscription);

  const eventRows = db
    .prepare(
      `SELECT e.*,
              COUNT(p.id) as photo_count,
              SUM(CASE WHEN p.moderation_status = 'approved' THEN 1 ELSE 0 END) as approved_photo_count,
              SUM(CASE WHEN p.moderation_status = 'pending' THEN 1 ELSE 0 END) as pending_photo_count,
              COALESCE(SUM(p.file_size_bytes), 0) as total_bytes
       FROM events e
       LEFT JOIN event_photos p ON p.event_id = e.id
       WHERE e.customer_id = ?
       GROUP BY e.id
       ORDER BY e.created_at DESC`,
    )
    .all(customerId) as unknown as EventRow[];

  const recentUploads = db
    .prepare(
      `SELECT p.id, p.event_id, p.guest_name, p.original_filename, p.file_size_bytes,
              p.moderation_status, p.created_at, e.title as event_title
       FROM event_photos p
       JOIN events e ON e.id = p.event_id
       WHERE p.customer_id = ?
       ORDER BY p.created_at DESC
       LIMIT 12`,
    )
    .all(customerId) as Array<{
    id: string;
    event_id: string;
    guest_name: string | null;
    original_filename: string;
    file_size_bytes: number;
    moderation_status: string;
    created_at: string;
    event_title: string;
  }>;

  const activeEventsCount = eventRows.filter((e) => e.status === 'active').length;
  const totalPhotosCount = eventRows.reduce((sum, e) => sum + Number(e.photo_count ?? 0), 0);
  const pendingModerationCount = eventRows.reduce(
    (sum, e) => sum + Number(e.pending_photo_count ?? 0),
    0,
  );

  res.json({
    stats: {
      totalEvents: eventRows.length,
      activeEvents: activeEventsCount,
      totalPhotos: totalPhotosCount,
      pendingModeration: pendingModerationCount,
    },
    subscription,
    storage,
    events: eventRows.map(mapEventRow),
    recentUploads: recentUploads.map((u) => ({
      id: u.id,
      eventId: u.event_id,
      eventTitle: u.event_title,
      guestName: u.guest_name,
      originalFilename: u.original_filename,
      fileSizeBytes: u.file_size_bytes,
      moderationStatus: u.moderation_status,
      thumbUrl: `/api/events/${u.event_id}/photos/${u.id}/file?variant=thumb`,
      createdAt: u.created_at,
    })),
  });
});

eventsRouter.get('/events', (req, res) => {
  const customerId = req.auth!.customerId!;
  const rows = getDb()
    .prepare(
      `SELECT e.*,
              COUNT(p.id) as photo_count,
              SUM(CASE WHEN p.moderation_status = 'approved' THEN 1 ELSE 0 END) as approved_photo_count,
              SUM(CASE WHEN p.moderation_status = 'pending' THEN 1 ELSE 0 END) as pending_photo_count,
              COALESCE(SUM(p.file_size_bytes), 0) as total_bytes
       FROM events e
       LEFT JOIN event_photos p ON p.event_id = e.id
       WHERE e.customer_id = ?
       GROUP BY e.id
       ORDER BY e.created_at DESC`,
    )
    .all(customerId) as unknown as EventRow[];

  res.json({ events: rows.map(mapEventRow) });
});

const createEventSchema = z.object({
  title: z.string().trim().min(2).max(160),
  eventType: z.enum(['wedding', 'birthday', 'corporate', 'graduation', 'party', 'other']),
  eventDate: z.string().min(4).max(40),
  location: z.string().trim().max(200).optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
  welcomeMessage: z.string().trim().max(500).optional(),
  clientName: z.string().trim().max(140).optional().nullable(),
  requireModeration: z.boolean().optional().default(false),
  allowGuestNames: z.boolean().optional().default(true),
  brandAccentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().nullable(),
});

eventsRouter.post('/events', (req, res) => {
  const customerId = req.auth!.customerId!;
  const sub = getActiveSubscriptionForCustomer(customerId);
  if (!sub || sub.status !== 'active') {
    res.status(402).json({
      error: 'An active subscription plan is required before creating an event.',
    });
    return;
  }

  const parsed = createEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid event details.',
    });
    return;
  }

  const db = getDb();
  const activeCount = db
    .prepare(
      `SELECT COUNT(*) as count FROM events WHERE customer_id = ? AND status = 'active'`,
    )
    .get(customerId) as { count: number };

  if (activeCount.count >= sub.limits.maxActiveEvents) {
    res.status(403).json({
      error: `Your ${sub.planName} plan allows up to ${sub.limits.maxActiveEvents} active event(s). Archive an older event or upgrade your plan.`,
    });
    return;
  }

  const now = new Date();
  const eventDateObj = new Date(parsed.data.eventDate);
  const baseDate = Number.isNaN(eventDateObj.getTime()) ? now : eventDateObj;
  const expiresAt = new Date(
    Math.max(baseDate.getTime(), now.getTime()) +
      sub.limits.eventDurationDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const accentColor = sub.limits.allowCustomBranding
    ? (parsed.data.brandAccentColor ?? null)
    : null;

  const clientName = sub.limits.allowMultiClient
    ? (parsed.data.clientName ?? null)
    : null;

  const id = newId();
  const uploadToken = randomToken(16);
  const slideshowToken = randomToken(16);
  const nowIso = now.toISOString();

  db.prepare(
    `INSERT INTO events (
      id, customer_id, client_name, title, event_type, event_date, expires_at,
      location, description, welcome_message, cover_photo_key,
      upload_token, slideshow_token, status, uploads_enabled,
      require_moderation, allow_guest_names, slideshow_transition,
      slideshow_interval_sec, brand_accent_color, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 'active', 1, ?, ?, 'fade', 6, ?, ?, ?)`,
  ).run(
    id,
    customerId,
    clientName,
    parsed.data.title,
    parsed.data.eventType,
    parsed.data.eventDate,
    expiresAt,
    parsed.data.location,
    parsed.data.description,
    parsed.data.welcomeMessage ||
      'Welcome! Snap or select your favourite moments to share with us.',
    uploadToken,
    slideshowToken,
    parsed.data.requireModeration ? 1 : 0,
    parsed.data.allowGuestNames ? 1 : 0,
    accentColor,
    nowIso,
    nowIso,
  );

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'customer',
    customerId,
    action: 'event.created',
    targetType: 'event',
    targetId: id,
    details: { title: parsed.data.title, eventType: parsed.data.eventType },
    ipAddress: req.ip,
  });

  const created = queryEventWithStats(id, customerId)!;
  res.status(201).json({ event: mapEventRow(created) });
});

eventsRouter.get('/events/:eventId', (req, res) => {
  const customerId = req.auth!.customerId!;
  const row = queryEventWithStats(req.params.eventId, customerId);
  if (!row) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }
  res.json({ event: mapEventRow(row) });
});

const updateEventSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  eventType: z
    .enum(['wedding', 'birthday', 'corporate', 'graduation', 'party', 'other'])
    .optional(),
  eventDate: z.string().min(4).max(40).optional(),
  location: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  welcomeMessage: z.string().trim().max(500).optional(),
  clientName: z.string().trim().max(140).nullable().optional(),
  status: z.enum(['active', 'paused', 'archived']).optional(),
  uploadsEnabled: z.boolean().optional(),
  requireModeration: z.boolean().optional(),
  allowGuestNames: z.boolean().optional(),
  slideshowTransition: z.enum(['fade', 'slide', 'zoom']).optional(),
  slideshowIntervalSec: z.number().int().min(3).max(30).optional(),
  brandAccentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
});

eventsRouter.patch('/events/:eventId', (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM events WHERE id = ? AND customer_id = ?`)
    .get(req.params.eventId, customerId) as EventRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  if (existing.status === 'suspended') {
    res.status(403).json({
      error: 'This event was suspended by a platform administrator.',
    });
    return;
  }

  const parsed = updateEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
    return;
  }

  const sub = getActiveSubscriptionForCustomer(customerId);
  if (parsed.data.status === 'active' && existing.status !== 'active') {
    if (!sub || sub.status !== 'active') {
      res.status(402).json({ error: 'Active subscription required to activate event.' });
      return;
    }
    const activeCount = db
      .prepare(
        `SELECT COUNT(*) as count FROM events WHERE customer_id = ? AND status = 'active' AND id != ?`,
      )
      .get(customerId, existing.id) as { count: number };
    if (activeCount.count >= sub.limits.maxActiveEvents) {
      res.status(403).json({
        error: `Active event limit (${sub.limits.maxActiveEvents}) reached on your plan.`,
      });
      return;
    }
  }

  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE events SET
      title = ?,
      event_type = ?,
      event_date = ?,
      location = ?,
      description = ?,
      welcome_message = ?,
      client_name = ?,
      status = ?,
      uploads_enabled = ?,
      require_moderation = ?,
      allow_guest_names = ?,
      slideshow_transition = ?,
      slideshow_interval_sec = ?,
      brand_accent_color = ?,
      updated_at = ?
    WHERE id = ? AND customer_id = ?`,
  ).run(
    d.title ?? existing.title,
    d.eventType ?? existing.event_type,
    d.eventDate ?? existing.event_date,
    d.location ?? existing.location,
    d.description ?? existing.description,
    d.welcomeMessage ?? existing.welcome_message,
    sub?.limits.allowMultiClient ? (d.clientName !== undefined ? d.clientName : existing.client_name) : existing.client_name,
    d.status ?? existing.status,
    d.uploadsEnabled !== undefined ? (d.uploadsEnabled ? 1 : 0) : existing.uploads_enabled,
    d.requireModeration !== undefined
      ? d.requireModeration
        ? 1
        : 0
      : existing.require_moderation,
    d.allowGuestNames !== undefined
      ? d.allowGuestNames
        ? 1
        : 0
      : existing.allow_guest_names,
    d.slideshowTransition ?? existing.slideshow_transition,
    d.slideshowIntervalSec ?? existing.slideshow_interval_sec,
    sub?.limits.allowCustomBranding
      ? d.brandAccentColor !== undefined
        ? d.brandAccentColor
        : existing.brand_accent_color
      : existing.brand_accent_color,
    now,
    existing.id,
    customerId,
  );

  const updated = queryEventWithStats(existing.id, customerId)!;
  res.json({ event: mapEventRow(updated) });
});

eventsRouter.delete('/events/:eventId', async (req, res) => {
  const customerId = req.auth!.customerId!;
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM events WHERE id = ? AND customer_id = ?`)
    .get(req.params.eventId, customerId) as EventRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const photos = db
    .prepare(
      `SELECT id, file_size_bytes, original_storage_key, preview_storage_key, thumb_storage_key
       FROM event_photos WHERE event_id = ? AND customer_id = ?`,
    )
    .all(existing.id, customerId) as Array<{
    id: string;
    file_size_bytes: number;
    original_storage_key: string;
    preview_storage_key: string;
    thumb_storage_key: string;
  }>;

  const storage = getStorage();
  const keysToDelete: string[] = [];
  if (existing.cover_photo_key) keysToDelete.push(existing.cover_photo_key);
  let reclaimedBytes = 0;
  for (const p of photos) {
    reclaimedBytes += p.file_size_bytes;
    keysToDelete.push(p.original_storage_key, p.preview_storage_key, p.thumb_storage_key);
  }

  db.prepare(`DELETE FROM events WHERE id = ? AND customer_id = ?`).run(
    existing.id,
    customerId,
  );
  if (reclaimedBytes > 0 || photos.length > 0) {
    incrementCustomerStorageUsage(customerId, -reclaimedBytes, -photos.length);
  }

  await Promise.allSettled(keysToDelete.map((k) => storage.deleteObject(k)));

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'customer',
    customerId,
    action: 'event.deleted',
    targetType: 'event',
    targetId: existing.id,
    details: { title: existing.title, deletedPhotos: photos.length },
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

eventsRouter.post(
  '/events/:eventId/cover',
  coverUpload.single('cover'),
  async (req, res) => {
    const customerId = req.auth!.customerId!;
    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM events WHERE id = ? AND customer_id = ?`)
      .get(String(req.params.eventId), customerId) as EventRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Cover image file is required.' });
      return;
    }

    const detected = detectImageMagicBytes(req.file.buffer);
    if (!detected) {
      res.status(400).json({ error: 'Cover must be a valid JPEG, PNG, or WebP image.' });
      return;
    }

    const processed = await processCoverImage(req.file.buffer);
    const key = `covers/${customerId}/${existing.id}/${Date.now()}.webp`;
    const storage = getStorage();
    await storage.putObject(key, processed, 'image/webp');

    if (existing.cover_photo_key) {
      await storage.deleteObject(existing.cover_photo_key).catch(() => {});
    }

    db.prepare(`UPDATE events SET cover_photo_key = ?, updated_at = ? WHERE id = ?`).run(
      key,
      new Date().toISOString(),
      existing.id,
    );

    const updated = queryEventWithStats(existing.id, customerId)!;
    res.json({ event: mapEventRow(updated) });
  },
);

eventsRouter.get('/events/:eventId/qr', async (req, res) => {
  const customerId = req.auth!.customerId!;
  const event = getDb()
    .prepare(`SELECT * FROM events WHERE id = ? AND customer_id = ?`)
    .get(String(req.params.eventId), customerId) as EventRow | undefined;

  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const format = String(req.query.format ?? 'png').toLowerCase();
  const uploadUrl = `${resolvePublicOrigin(req)}/u/${event.upload_token}`;
  const brand = getBrandConfig();
  const safeSlug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'event';

  if (format === 'svg') {
    const svg = await QRCode.toString(uploadUrl, {
      type: 'svg',
      margin: 2,
      width: 600,
      color: { dark: '#181615', light: '#FFFFFF' },
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-qr.svg"`);
    }
    res.send(svg);
    return;
  }

  if (format === 'pdf') {
    const qrPng = await QRCode.toBuffer(uploadUrl, {
      type: 'png',
      margin: 2,
      width: 900,
      errorCorrectionLevel: 'H',
      color: { dark: '#181615', light: '#FFFFFF' },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-venue-card.pdf"`);

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    doc.pipe(res);

    // Warm editorial venue tent card layout
    doc.rect(0, 0, doc.page.width, doc.page.height).fill('#FAF8F5');
    doc
      .roundedRect(48, 48, doc.page.width - 96, doc.page.height - 96, 16)
      .lineWidth(1.5)
      .strokeColor(event.brand_accent_color || brand.accentColor || '#B45309')
      .fillAndStroke('#FFFFFF', event.brand_accent_color || brand.accentColor || '#B45309');

    doc
      .fillColor(event.brand_accent_color || brand.accentColor || '#B45309')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(brand.brandName.toUpperCase(), 70, 88, {
        align: 'center',
        width: doc.page.width - 140,
        characterSpacing: 3,
      });

    doc
      .fillColor('#181615')
      .fontSize(30)
      .font('Helvetica-Bold')
      .text(event.title, 70, 126, {
        align: 'center',
        width: doc.page.width - 140,
      });

    const subtitleParts = [event.event_date, event.location].filter(Boolean);
    if (subtitleParts.length > 0) {
      doc
        .fillColor('#5C5752')
        .fontSize(13)
        .font('Helvetica')
        .text(subtitleParts.join('  •  '), 70, 182, {
          align: 'center',
          width: doc.page.width - 140,
        });
    }

    const qrSize = 290;
    const qrX = (doc.page.width - qrSize) / 2;
    const qrY = 235;
    doc.image(qrPng, qrX, qrY, { width: qrSize, height: qrSize });

    doc
      .fillColor('#181615')
      .fontSize(20)
      .font('Helvetica-Bold')
      .text('Share Your Photos With Us', 70, 560, {
        align: 'center',
        width: doc.page.width - 140,
      });

    doc
      .fillColor('#5C5752')
      .fontSize(13)
      .font('Helvetica')
      .text(
        'Open your smartphone camera, scan this QR code, and upload your favourite moments straight to our gallery — no app or sign-up required.',
        95,
        595,
        {
          align: 'center',
          width: doc.page.width - 190,
          lineGap: 4,
        },
      );

    doc
      .fillColor('#8A837C')
      .fontSize(10)
      .font('Helvetica')
      .text(uploadUrl, 70, 715, {
        align: 'center',
        width: doc.page.width - 140,
      });

    doc.end();
    return;
  }

  // Default: high-resolution 1024px PNG
  const png = await QRCode.toBuffer(uploadUrl, {
    type: 'png',
    margin: 2,
    width: 1024,
    errorCorrectionLevel: 'H',
    color: { dark: '#181615', light: '#FFFFFF' },
  });
  res.setHeader('Content-Type', 'image/png');
  if (req.query.download === '1') {
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-qr.png"`);
  }
  res.send(png);
});
