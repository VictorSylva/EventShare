import { Router } from 'express';
import { z } from 'zod';
import { getBrandConfig, getDb } from '../db/database.js';
import { requireAuth, requireSuperAdmin } from '../middleware/auth.js';
import { writeAuditLog } from '../services/audit.js';
import { newId } from '../services/security.js';
import {
  activateSubscriptionForCustomer,
  mapPlanRow,
} from '../services/subscription.js';

export const adminRouter = Router();
adminRouter.use('/admin', requireAuth, requireSuperAdmin);

adminRouter.get('/admin/overview', (_req, res) => {
  const db = getDb();

  const customerCount = (
    db.prepare(`SELECT COUNT(*) as c FROM customer_accounts`).get() as { c: number }
  ).c;
  const activeSubs = (
    db
      .prepare(`SELECT COUNT(*) as c FROM subscriptions WHERE status = 'active'`)
      .get() as { c: number }
  ).c;
  const revenueRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount_kobo), 0) as total_kobo, COUNT(*) as tx_count
       FROM payment_transactions WHERE status = 'success'`,
    )
    .get() as { total_kobo: number; tx_count: number };
  const eventCount = (
    db.prepare(`SELECT COUNT(*) as c FROM events`).get() as { c: number }
  ).c;
  const activeEventCount = (
    db.prepare(`SELECT COUNT(*) as c FROM events WHERE status = 'active'`).get() as {
      c: number;
    }
  ).c;
  const storageRow = db
    .prepare(
      `SELECT COALESCE(SUM(used_bytes), 0) as total_bytes,
              COALESCE(SUM(photo_count), 0) as total_photos
       FROM storage_usage`,
    )
    .get() as { total_bytes: number; total_photos: number };

  const opsCostRow = db
    .prepare(`SELECT value_json FROM platform_settings WHERE key = 'ops_costs'`)
    .get() as { value_json: string } | undefined;
  const opsCosts = opsCostRow
    ? (JSON.parse(opsCostRow.value_json) as {
        costPerGbNgn: number;
        bandwidthPerGbNgn: number;
      })
    : { costPerGbNgn: 45, bandwidthPerGbNgn: 80 };

  const storageGb = storageRow.total_bytes / (1024 * 1024 * 1024);
  const estimatedMonthlyCostNgn = Math.round(
    storageGb * (opsCosts.costPerGbNgn + opsCosts.bandwidthPerGbNgn * 0.5) * 100,
  ) / 100;

  const recentLogs = db
    .prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 20`)
    .all();

  const contactMessages = db
    .prepare(`SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 20`)
    .all();

  res.json({
    metrics: {
      totalCustomers: customerCount,
      activeSubscriptions: activeSubs,
      totalRevenueKobo: revenueRow.total_kobo,
      successfulTransactions: revenueRow.tx_count,
      totalEvents: eventCount,
      activeEvents: activeEventCount,
      totalPhotos: storageRow.total_photos,
      totalStorageBytes: storageRow.total_bytes,
      estimatedMonthlyCostNgn,
      opsCosts,
    },
    recentLogs,
    contactMessages,
  });
});

adminRouter.get('/admin/customers', (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT c.id as customer_id, c.business_name, c.phone, c.country, c.created_at,
              u.id as user_id, u.email, u.full_name, u.status as user_status,
              COALESCE(su.used_bytes, 0) as used_bytes,
              COALESCE(su.photo_count, 0) as photo_count,
              (SELECT COUNT(*) FROM events e WHERE e.customer_id = c.id) as event_count,
              (SELECT p.name FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
               WHERE s.customer_id = c.id ORDER BY s.created_at DESC LIMIT 1) as plan_name,
              (SELECT s.status FROM subscriptions s
               WHERE s.customer_id = c.id ORDER BY s.created_at DESC LIMIT 1) as subscription_status
       FROM customer_accounts c
       JOIN users u ON u.id = c.owner_user_id
       LEFT JOIN storage_usage su ON su.customer_id = c.id
       ORDER BY c.created_at DESC`,
    )
    .all();

  res.json({ customers: rows });
});

const patchCustomerSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  assignPlanId: z.string().optional(),
});

adminRouter.patch('/admin/customers/:customerId', (req, res) => {
  const parsed = patchCustomerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid customer update payload.' });
    return;
  }

  const db = getDb();
  const customer = db
    .prepare(
      `SELECT c.id, c.owner_user_id, u.status
       FROM customer_accounts c
       JOIN users u ON u.id = c.owner_user_id
       WHERE c.id = ?`,
    )
    .get(req.params.customerId) as
    | { id: string; owner_user_id: string; status: string }
    | undefined;

  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }

  if (parsed.data.status) {
    db.prepare(`UPDATE users SET status = ?, updated_at = ? WHERE id = ?`).run(
      parsed.data.status,
      new Date().toISOString(),
      customer.owner_user_id,
    );
    writeAuditLog({
      actorUserId: req.auth!.userId,
      actorRole: 'super_admin',
      customerId: customer.id,
      action: `admin.customer_${parsed.data.status}`,
      targetType: 'customer',
      targetId: customer.id,
      ipAddress: req.ip,
    });
  }

  if (parsed.data.assignPlanId) {
    const sub = activateSubscriptionForCustomer({
      customerId: customer.id,
      planId: parsed.data.assignPlanId,
      provider: 'manual',
      providerRef: `ADMIN_${Date.now()}`,
    });
    writeAuditLog({
      actorUserId: req.auth!.userId,
      actorRole: 'super_admin',
      customerId: customer.id,
      action: 'admin.subscription_assigned',
      targetType: 'subscription',
      targetId: sub.id,
      details: { planId: parsed.data.assignPlanId },
      ipAddress: req.ip,
    });
  }

  res.json({ ok: true });
});

adminRouter.get('/admin/events', (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT e.*, u.email as owner_email, c.business_name,
              COUNT(p.id) as photo_count,
              COALESCE(SUM(p.file_size_bytes), 0) as total_bytes
       FROM events e
       JOIN customer_accounts c ON c.id = e.customer_id
       JOIN users u ON u.id = c.owner_user_id
       LEFT JOIN event_photos p ON p.event_id = e.id
       GROUP BY e.id
       ORDER BY e.created_at DESC`,
    )
    .all();

  res.json({ events: rows });
});

const patchEventAdminSchema = z.object({
  status: z.enum(['active', 'paused', 'archived', 'suspended']),
});

adminRouter.patch('/admin/events/:eventId', (req, res) => {
  const parsed = patchEventAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event status.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare(`SELECT id, customer_id FROM events WHERE id = ?`)
    .get(req.params.eventId) as { id: string; customer_id: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  db.prepare(`UPDATE events SET status = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.status,
    new Date().toISOString(),
    existing.id,
  );

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'super_admin',
    customerId: existing.customer_id,
    action: `admin.event_status_${parsed.data.status}`,
    targetType: 'event',
    targetId: existing.id,
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

adminRouter.get('/admin/plans', (_req, res) => {
  const rows = getDb()
    .prepare(`SELECT * FROM subscription_plans ORDER BY sort_order ASC, price_kobo ASC`)
    .all() as unknown as Parameters<typeof mapPlanRow>[0][];
  res.json({ plans: rows.map(mapPlanRow) });
});

const planSchema = z.object({
  slug: z.string().trim().min(2).max(40).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(300),
  priceKobo: z.number().int().min(0),
  billingInterval: z.enum(['monthly', 'yearly', 'one_time']),
  maxActiveEvents: z.number().int().min(1).max(10000),
  storageLimitMb: z.number().int().min(50).max(10000000),
  maxPhotosPerEvent: z.number().int().min(10).max(1000000),
  eventDurationDays: z.number().int().min(1).max(3650),
  allowBulkDownload: z.boolean(),
  allowCustomBranding: z.boolean(),
  allowLiveSlideshow: z.boolean(),
  allowMultiClient: z.boolean(),
  allowAdvancedAnalytics: z.boolean(),
  prioritySupport: z.boolean(),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().optional().default(10),
});

adminRouter.post('/admin/plans', (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan.' });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const exists = db
    .prepare(`SELECT id FROM subscription_plans WHERE slug = ?`)
    .get(d.slug) as { id: string } | undefined;
  if (exists) {
    res.status(409).json({ error: 'A plan with this slug already exists.' });
    return;
  }

  const id = newId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO subscription_plans (
      id, slug, name, description, price_kobo, currency, billing_interval,
      max_active_events, storage_limit_mb, max_photos_per_event, event_duration_days,
      allow_bulk_download, allow_custom_branding, allow_live_slideshow,
      allow_multi_client, allow_advanced_analytics, priority_support,
      is_active, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'NGN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    d.slug,
    d.name,
    d.description,
    d.priceKobo,
    d.billingInterval,
    d.maxActiveEvents,
    d.storageLimitMb,
    d.maxPhotosPerEvent,
    d.eventDurationDays,
    d.allowBulkDownload ? 1 : 0,
    d.allowCustomBranding ? 1 : 0,
    d.allowLiveSlideshow ? 1 : 0,
    d.allowMultiClient ? 1 : 0,
    d.allowAdvancedAnalytics ? 1 : 0,
    d.prioritySupport ? 1 : 0,
    d.isActive ? 1 : 0,
    d.sortOrder,
    now,
    now,
  );

  const created = db
    .prepare(`SELECT * FROM subscription_plans WHERE id = ?`)
    .get(id) as unknown as Parameters<typeof mapPlanRow>[0];
  res.status(201).json({ plan: mapPlanRow(created) });
});

adminRouter.patch('/admin/plans/:planId', (req, res) => {
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM subscription_plans WHERE id = ?`)
    .get(req.params.planId) as Parameters<typeof mapPlanRow>[0] | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }

  const parsed = planSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan update.' });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE subscription_plans SET
      name = ?,
      description = ?,
      price_kobo = ?,
      billing_interval = ?,
      max_active_events = ?,
      storage_limit_mb = ?,
      max_photos_per_event = ?,
      event_duration_days = ?,
      allow_bulk_download = ?,
      allow_custom_branding = ?,
      allow_live_slideshow = ?,
      allow_multi_client = ?,
      allow_advanced_analytics = ?,
      priority_support = ?,
      is_active = ?,
      sort_order = ?,
      updated_at = ?
    WHERE id = ?`,
  ).run(
    d.name ?? existing.name,
    d.description ?? existing.description,
    d.priceKobo ?? existing.price_kobo,
    d.billingInterval ?? existing.billing_interval,
    d.maxActiveEvents ?? existing.max_active_events,
    d.storageLimitMb ?? existing.storage_limit_mb,
    d.maxPhotosPerEvent ?? existing.max_photos_per_event,
    d.eventDurationDays ?? existing.event_duration_days,
    d.allowBulkDownload !== undefined
      ? d.allowBulkDownload
        ? 1
        : 0
      : existing.allow_bulk_download,
    d.allowCustomBranding !== undefined
      ? d.allowCustomBranding
        ? 1
        : 0
      : existing.allow_custom_branding,
    d.allowLiveSlideshow !== undefined
      ? d.allowLiveSlideshow
        ? 1
        : 0
      : existing.allow_live_slideshow,
    d.allowMultiClient !== undefined
      ? d.allowMultiClient
        ? 1
        : 0
      : existing.allow_multi_client,
    d.allowAdvancedAnalytics !== undefined
      ? d.allowAdvancedAnalytics
        ? 1
        : 0
      : existing.allow_advanced_analytics,
    d.prioritySupport !== undefined
      ? d.prioritySupport
        ? 1
        : 0
      : existing.priority_support,
    d.isActive !== undefined ? (d.isActive ? 1 : 0) : existing.is_active,
    d.sortOrder ?? existing.sort_order,
    now,
    existing.id,
  );

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'super_admin',
    action: 'admin.plan_updated',
    targetType: 'subscription_plan',
    targetId: existing.id,
    details: d as Record<string, unknown>,
    ipAddress: req.ip,
  });

  const updated = db
    .prepare(`SELECT * FROM subscription_plans WHERE id = ?`)
    .get(existing.id) as unknown as Parameters<typeof mapPlanRow>[0];
  res.json({ plan: mapPlanRow(updated) });
});

adminRouter.get('/admin/payments', (_req, res) => {
  const db = getDb();
  const transactions = db
    .prepare(
      `SELECT t.*, p.name as plan_name, u.email as customer_email, c.business_name
       FROM payment_transactions t
       JOIN subscription_plans p ON p.id = t.plan_id
       JOIN customer_accounts c ON c.id = t.customer_id
       JOIN users u ON u.id = c.owner_user_id
       ORDER BY t.created_at DESC
       LIMIT 100`,
    )
    .all();

  const webhooks = db
    .prepare(
      `SELECT id, provider, event_type, reference, signature_valid, processed_at, created_at
       FROM webhook_events
       ORDER BY created_at DESC
       LIMIT 50`,
    )
    .all();

  res.json({ transactions, webhooks });
});

adminRouter.get('/admin/audit-logs', (_req, res) => {
  const logs = getDb()
    .prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 150`)
    .all();
  res.json({ logs });
});

adminRouter.get('/admin/settings', (_req, res) => {
  const brand = getBrandConfig();
  const opsRow = getDb()
    .prepare(`SELECT value_json FROM platform_settings WHERE key = 'ops_costs'`)
    .get() as { value_json: string } | undefined;
  const opsCosts = opsRow
    ? JSON.parse(opsRow.value_json)
    : { costPerGbNgn: 45, bandwidthPerGbNgn: 80 };

  res.json({ brand, opsCosts });
});

const settingsSchema = z.object({
  brand: z
    .object({
      brandName: z.string().trim().min(2).max(60),
      tagline: z.string().trim().min(2).max(160),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      supportEmail: z.string().trim().email(),
      currency: z.string().trim().min(3).max(5),
      logoText: z.string().trim().min(1).max(40),
      logoUrl: z.string().trim().max(500).nullable(),
      footerNote: z.string().trim().max(240),
    })
    .partial()
    .optional(),
  opsCosts: z
    .object({
      costPerGbNgn: z.number().min(0),
      bandwidthPerGbNgn: z.number().min(0),
    })
    .optional(),
});

adminRouter.patch('/admin/settings', (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings update.' });
    return;
  }

  const db = getDb();
  const now = new Date().toISOString();

  if (parsed.data.brand) {
    const current = getBrandConfig();
    const merged = { ...current, ...parsed.data.brand };
    db.prepare(
      `INSERT INTO platform_settings (key, value_json, updated_at)
       VALUES ('brand', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ).run(JSON.stringify(merged), now);
  }

  if (parsed.data.opsCosts) {
    db.prepare(
      `INSERT INTO platform_settings (key, value_json, updated_at)
       VALUES ('ops_costs', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ).run(JSON.stringify(parsed.data.opsCosts), now);
  }

  writeAuditLog({
    actorUserId: req.auth!.userId,
    actorRole: 'super_admin',
    action: 'admin.settings_updated',
    targetType: 'platform_settings',
    targetId: 'brand',
    ipAddress: req.ip,
  });

  res.json({ brand: getBrandConfig() });
});
