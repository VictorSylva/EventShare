import type {
  BillingInterval,
  StorageUsageDTO,
  SubscriptionPlanDTO,
  SubscriptionStatus,
  SubscriptionSummaryDTO,
} from '@eventshare/shared';
import { getDb } from '../db/database.js';
import { newId } from './security.js';

interface PlanRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_kobo: number;
  currency: string;
  billing_interval: BillingInterval;
  max_active_events: number;
  storage_limit_mb: number;
  max_photos_per_event: number;
  event_duration_days: number;
  allow_bulk_download: number;
  allow_custom_branding: number;
  allow_live_slideshow: number;
  allow_multi_client: number;
  allow_advanced_analytics: number;
  priority_support: number;
  is_active: number;
  sort_order: number;
}

export function mapPlanRow(row: PlanRow): SubscriptionPlanDTO {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    priceKobo: row.price_kobo,
    currency: row.currency,
    billingInterval: row.billing_interval,
    maxActiveEvents: row.max_active_events,
    storageLimitMb: row.storage_limit_mb,
    maxPhotosPerEvent: row.max_photos_per_event,
    eventDurationDays: row.event_duration_days,
    allowBulkDownload: Boolean(row.allow_bulk_download),
    allowCustomBranding: Boolean(row.allow_custom_branding),
    allowLiveSlideshow: Boolean(row.allow_live_slideshow),
    allowMultiClient: Boolean(row.allow_multi_client),
    allowAdvancedAnalytics: Boolean(row.allow_advanced_analytics),
    prioritySupport: Boolean(row.priority_support),
    isActive: Boolean(row.is_active),
    sortOrder: row.sort_order,
  };
}

export function getActiveSubscriptionForCustomer(
  customerId: string,
): SubscriptionSummaryDTO | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.*, p.slug as plan_slug, p.name as plan_name,
              p.max_active_events, p.storage_limit_mb, p.max_photos_per_event,
              p.event_duration_days, p.allow_bulk_download, p.allow_custom_branding,
              p.allow_live_slideshow, p.allow_multi_client,
              p.allow_advanced_analytics, p.priority_support
       FROM subscriptions s
       JOIN subscription_plans p ON p.id = s.plan_id
       WHERE s.customer_id = ?
       ORDER BY s.created_at DESC
       LIMIT 1`,
    )
    .get(customerId) as
    | {
        id: string;
        plan_id: string;
        plan_slug: string;
        plan_name: string;
        status: SubscriptionStatus;
        provider: string;
        current_period_start: string;
        current_period_end: string;
        auto_renew: number;
        max_active_events: number;
        storage_limit_mb: number;
        max_photos_per_event: number;
        event_duration_days: number;
        allow_bulk_download: number;
        allow_custom_branding: number;
        allow_live_slideshow: number;
        allow_multi_client: number;
        allow_advanced_analytics: number;
        priority_support: number;
      }
    | undefined;

  if (!row) return null;

  let status = row.status;
  if (status === 'active' && new Date(row.current_period_end).getTime() <= Date.now()) {
    status = 'expired';
    db.prepare(`UPDATE subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      row.id,
    );
  }

  return {
    id: row.id,
    planId: row.plan_id,
    planSlug: row.plan_slug,
    planName: row.plan_name,
    status,
    provider: row.provider,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    autoRenew: Boolean(row.auto_renew),
    limits: {
      maxActiveEvents: row.max_active_events,
      storageLimitMb: row.storage_limit_mb,
      maxPhotosPerEvent: row.max_photos_per_event,
      eventDurationDays: row.event_duration_days,
      allowBulkDownload: Boolean(row.allow_bulk_download),
      allowCustomBranding: Boolean(row.allow_custom_branding),
      allowLiveSlideshow: Boolean(row.allow_live_slideshow),
      allowMultiClient: Boolean(row.allow_multi_client),
      allowAdvancedAnalytics: Boolean(row.allow_advanced_analytics),
      prioritySupport: Boolean(row.priority_support),
    },
  };
}

export function getStorageUsageForCustomer(
  customerId: string,
  sub: SubscriptionSummaryDTO | null,
): StorageUsageDTO {
  const row = getDb()
    .prepare(`SELECT used_bytes, photo_count FROM storage_usage WHERE customer_id = ?`)
    .get(customerId) as { used_bytes: number; photo_count: number } | undefined;

  const usedBytes = row?.used_bytes ?? 0;
  const photoCount = row?.photo_count ?? 0;
  const limitBytes = (sub?.limits.storageLimitMb ?? 0) * 1024 * 1024;
  const percentUsed =
    limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 1000) / 10) : 0;

  return { usedBytes, photoCount, limitBytes, percentUsed };
}

export function incrementCustomerStorageUsage(
  customerId: string,
  addedBytes: number,
  addedPhotos: number,
): void {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO storage_usage (customer_id, used_bytes, photo_count, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(customer_id) DO UPDATE SET
         used_bytes = MAX(0, storage_usage.used_bytes + excluded.used_bytes),
         photo_count = MAX(0, storage_usage.photo_count + excluded.photo_count),
         updated_at = excluded.updated_at`,
    )
    .run(customerId, addedBytes, addedPhotos, now);
}

export function computePeriodEnd(start: Date, interval: BillingInterval): Date {
  const end = new Date(start);
  if (interval === 'yearly') {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  } else {
    end.setUTCDate(end.getUTCDate() + 30);
  }
  return end;
}

export function activateSubscriptionForCustomer(params: {
  customerId: string;
  planId: string;
  provider: string;
  providerRef?: string | null;
}): SubscriptionSummaryDTO {
  const db = getDb();
  const plan = db
    .prepare(`SELECT * FROM subscription_plans WHERE id = ?`)
    .get(params.planId) as PlanRow | undefined;

  if (!plan) {
    throw new Error('Subscription plan not found');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const periodEndIso = computePeriodEnd(now, plan.billing_interval).toISOString();

  // Expire/supersede any existing active subscriptions for this customer
  db.prepare(
    `UPDATE subscriptions
     SET status = 'cancelled', updated_at = ?
     WHERE customer_id = ? AND status IN ('active', 'pending', 'past_due')`,
  ).run(nowIso, params.customerId);

  const subId = newId();
  db.prepare(
    `INSERT INTO subscriptions (
      id, customer_id, plan_id, status, provider, provider_ref,
      current_period_start, current_period_end, auto_renew, created_at, updated_at
    ) VALUES (?, ?, ?, 'active', ?, ?, ?, ?, 1, ?, ?)`,
  ).run(
    subId,
    params.customerId,
    plan.id,
    params.provider,
    params.providerRef ?? null,
    nowIso,
    periodEndIso,
    nowIso,
    nowIso,
  );

  return getActiveSubscriptionForCustomer(params.customerId)!;
}
