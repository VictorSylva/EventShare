-- EventShare Production PostgreSQL Schema
-- Mirrors the application's SQLite schema with Postgres-native types & indexes.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'super_admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_accounts (
  id UUID PRIMARY KEY,
  owner_user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  business_name TEXT,
  phone TEXT,
  country TEXT NOT NULL DEFAULT 'NG',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_kobo BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('monthly', 'yearly', 'one_time')),
  max_active_events INTEGER NOT NULL,
  storage_limit_mb INTEGER NOT NULL,
  max_photos_per_event INTEGER NOT NULL,
  event_duration_days INTEGER NOT NULL,
  allow_bulk_download BOOLEAN NOT NULL DEFAULT FALSE,
  allow_custom_branding BOOLEAN NOT NULL DEFAULT FALSE,
  allow_live_slideshow BOOLEAN NOT NULL DEFAULT TRUE,
  allow_multi_client BOOLEAN NOT NULL DEFAULT FALSE,
  allow_advanced_analytics BOOLEAN NOT NULL DEFAULT FALSE,
  priority_support BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL CHECK (status IN ('active', 'past_due', 'expired', 'cancelled', 'pending')),
  provider TEXT NOT NULL,
  provider_ref TEXT,
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(customer_id, status);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id),
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  provider TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  amount_kobo BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL CHECK (status IN ('initialized', 'success', 'failed', 'abandoned')),
  channel TEXT,
  paid_at TIMESTAMPTZ,
  metadata_json JSONB,
  raw_response_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  client_name TEXT,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_date TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  welcome_message TEXT NOT NULL,
  cover_photo_key TEXT,
  upload_token TEXT NOT NULL UNIQUE,
  slideshow_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived', 'suspended')),
  uploads_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  require_moderation BOOLEAN NOT NULL DEFAULT FALSE,
  allow_guest_names BOOLEAN NOT NULL DEFAULT TRUE,
  slideshow_transition TEXT NOT NULL DEFAULT 'fade',
  slideshow_interval_sec INTEGER NOT NULL DEFAULT 6,
  brand_accent_color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_events_customer ON events(customer_id, status);

CREATE TABLE IF NOT EXISTS guest_uploads (
  id UUID PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_name TEXT,
  ip_hash TEXT NOT NULL,
  user_agent TEXT,
  file_count INTEGER NOT NULL,
  total_bytes BIGINT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_photos (
  id UUID PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  guest_upload_id UUID REFERENCES guest_uploads(id) ON DELETE SET NULL,
  guest_name TEXT,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  width INTEGER,
  height INTEGER,
  original_storage_key TEXT NOT NULL,
  preview_storage_key TEXT NOT NULL,
  thumb_storage_key TEXT NOT NULL,
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'pending', 'hidden')),
  checksum_sha256 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_photos_event ON event_photos(event_id, moderation_status, created_at);

CREATE TABLE IF NOT EXISTS storage_usage (
  customer_id UUID PRIMARY KEY REFERENCES customer_accounts(id) ON DELETE CASCADE,
  used_bytes BIGINT NOT NULL DEFAULT 0,
  photo_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY,
  actor_user_id UUID,
  actor_role TEXT,
  customer_id UUID,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details_json JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  reference TEXT,
  signature_valid BOOLEAN NOT NULL,
  payload_json JSONB NOT NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
