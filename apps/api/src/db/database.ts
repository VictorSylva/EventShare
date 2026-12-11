import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { BrandConfig } from '@eventshare/shared';
import { config } from '../config.js';
import { hashPassword, newId } from '../services/security.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    return initDatabase(config.dbPath);
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function initDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'super_admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_accounts (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT,
      phone TEXT,
      country TEXT NOT NULL DEFAULT 'NG',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_kobo INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'NGN',
      billing_interval TEXT NOT NULL CHECK (billing_interval IN ('monthly', 'yearly', 'one_time')),
      max_active_events INTEGER NOT NULL,
      storage_limit_mb INTEGER NOT NULL,
      max_photos_per_event INTEGER NOT NULL,
      event_duration_days INTEGER NOT NULL,
      allow_bulk_download INTEGER NOT NULL DEFAULT 0,
      allow_custom_branding INTEGER NOT NULL DEFAULT 0,
      allow_live_slideshow INTEGER NOT NULL DEFAULT 1,
      allow_multi_client INTEGER NOT NULL DEFAULT 0,
      allow_advanced_analytics INTEGER NOT NULL DEFAULT 0,
      priority_support INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      status TEXT NOT NULL CHECK (status IN ('active', 'past_due', 'expired', 'cancelled', 'pending')),
      provider TEXT NOT NULL,
      provider_ref TEXT,
      current_period_start TEXT NOT NULL,
      current_period_end TEXT NOT NULL,
      auto_renew INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(customer_id, status);

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      subscription_id TEXT REFERENCES subscriptions(id),
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      provider TEXT NOT NULL,
      reference TEXT NOT NULL UNIQUE,
      amount_kobo INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'NGN',
      status TEXT NOT NULL CHECK (status IN ('initialized', 'success', 'failed', 'abandoned')),
      channel TEXT,
      paid_at TEXT,
      metadata_json TEXT,
      raw_response_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payments_customer ON payment_transactions(customer_id, created_at);

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      client_name TEXT,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL,
      event_date TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      welcome_message TEXT NOT NULL DEFAULT 'Welcome! Snap or select your favourite moments to share with us.',
      cover_photo_key TEXT,
      upload_token TEXT NOT NULL UNIQUE,
      slideshow_token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived', 'suspended')),
      uploads_enabled INTEGER NOT NULL DEFAULT 1,
      require_moderation INTEGER NOT NULL DEFAULT 0,
      allow_guest_names INTEGER NOT NULL DEFAULT 1,
      slideshow_transition TEXT NOT NULL DEFAULT 'fade' CHECK (slideshow_transition IN ('fade', 'slide', 'zoom')),
      slideshow_interval_sec INTEGER NOT NULL DEFAULT 6,
      brand_accent_color TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_events_customer ON events(customer_id, status);

    CREATE TABLE IF NOT EXISTS guest_uploads (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      guest_name TEXT,
      ip_hash TEXT NOT NULL,
      user_agent TEXT,
      file_count INTEGER NOT NULL,
      total_bytes INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_photos (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      guest_upload_id TEXT REFERENCES guest_uploads(id) ON DELETE SET NULL,
      guest_name TEXT,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      width INTEGER,
      height INTEGER,
      original_storage_key TEXT NOT NULL,
      preview_storage_key TEXT NOT NULL,
      thumb_storage_key TEXT NOT NULL,
      moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'pending', 'hidden')),
      checksum_sha256 TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_photos_event ON event_photos(event_id, moderation_status, created_at);
    CREATE INDEX IF NOT EXISTS idx_photos_customer ON event_photos(customer_id);

    CREATE TABLE IF NOT EXISTS storage_usage (
      customer_id TEXT PRIMARY KEY REFERENCES customer_accounts(id) ON DELETE CASCADE,
      used_bytes INTEGER NOT NULL DEFAULT 0,
      photo_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      actor_role TEXT,
      customer_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details_json TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      reference TEXT,
      signature_valid INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      processed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    );
  `);

  dbInstance = db;
  seedInitialData(db);
  return db;
}

function seedInitialData(db: DatabaseSync): void {
  const now = new Date().toISOString();

  // 1. Seed default brand & operational settings
  const defaultBrand: BrandConfig = {
    brandName: config.defaultBrand.brandName,
    tagline: config.defaultBrand.tagline,
    primaryColor: '#181615',
    accentColor: '#B45309',
    supportEmail: config.defaultBrand.supportEmail,
    currency: 'NGN',
    logoText: config.defaultBrand.brandName,
    logoUrl: null,
    footerNote: 'Crafted for unforgettable celebrations & live event galleries.',
  };

  db.prepare(
    `INSERT OR IGNORE INTO platform_settings (key, value_json, updated_at) VALUES (?, ?, ?)`,
  ).run('brand', JSON.stringify(defaultBrand), now);

  db.prepare(
    `INSERT OR IGNORE INTO platform_settings (key, value_json, updated_at) VALUES (?, ?, ?)`,
  ).run('ops_costs', JSON.stringify({ costPerGbNgn: 45, bandwidthPerGbNgn: 80 }), now);

  // 2. Seed initial subscription plans if none exist
  const planCount = db
    .prepare('SELECT COUNT(*) as count FROM subscription_plans')
    .get() as { count: number };

  if (planCount.count === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans (
        id, slug, name, description, price_kobo, currency, billing_interval,
        max_active_events, storage_limit_mb, max_photos_per_event, event_duration_days,
        allow_bulk_download, allow_custom_branding, allow_live_slideshow,
        allow_multi_client, allow_advanced_analytics, priority_support,
        is_active, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'NGN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    insertPlan.run(
      newId(),
      'starter',
      'Starter',
      'Ideal for intimate weddings, birthdays, and single-day celebrations.',
      1200000, // NGN 12,000
      'monthly',
      1,
      2048, // 2 GB
      500,
      14,
      0, // basic gallery, individual downloads
      0,
      1, // live slideshow included? Let's allow basic slideshow or Pro; let's allow slideshow for all or Pro+ -> let's allow live slideshow on all plans, or keep it enabled so MVP definition of success works out-of-the-box!
      0,
      0,
      0,
      1,
      now,
      now,
    );

    insertPlan.run(
      newId(),
      'professional',
      'Professional',
      'Built for couples & hosts wanting bulk ZIP exports, extended access, and custom branding.',
      3500000, // NGN 35,000
      'monthly',
      5,
      15360, // 15 GB
      3000,
      90,
      1, // bulk ZIP download
      1, // custom branding
      1,
      0,
      1,
      0,
      2,
      now,
      now,
    );

    insertPlan.run(
      newId(),
      'business',
      'Business / Event Planner',
      'Designed for professional planners & agencies managing multiple clients and venues.',
      8500000, // NGN 85,000
      'monthly',
      25,
      102400, // 100 GB
      15000,
      365,
      1,
      1,
      1,
      1, // multi-client
      1, // advanced analytics
      1, // priority support
      3,
      now,
      now,
    );
  }

  // 3. Seed Super Admin account if missing
  const adminExists = db
    .prepare(`SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`)
    .get() as { id: string } | undefined;

  if (!adminExists) {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'super_admin', 'active', ?, ?)`,
    ).run(
      newId(),
      config.adminSeed.email.toLowerCase(),
      hashPassword(config.adminSeed.password),
      config.adminSeed.fullName,
      now,
      now,
    );
  }
}

export function getBrandConfig(): BrandConfig {
  const row = getDb()
    .prepare(`SELECT value_json FROM platform_settings WHERE key = 'brand'`)
    .get() as { value_json: string } | undefined;
  if (!row) {
    return {
      brandName: config.defaultBrand.brandName,
      tagline: config.defaultBrand.tagline,
      primaryColor: '#181615',
      accentColor: '#B45309',
      supportEmail: config.defaultBrand.supportEmail,
      currency: 'NGN',
      logoText: config.defaultBrand.brandName,
      logoUrl: null,
      footerNote: 'Crafted for unforgettable celebrations & live event galleries.',
    };
  }
  return JSON.parse(row.value_json) as BrandConfig;
}
