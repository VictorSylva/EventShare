# EventShare — Technical Architecture Document

## 1. Overview & Stack Justification

**EventShare** is a multi-tenant, QR-based event photo-sharing SaaS platform designed for wedding couples, event organisers, and professional event planners.

### Recommended Technology Stack (Audited for Local & Production Readiness)

| Layer | Choice | Justification |
|---|---|---|
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS v4 | Fast HMR, strict type safety, small bundle, responsive mobile-first guest portal, clean token-driven design system. |
| **Backend API** | Node.js 24 + TypeScript + Express | Single-language full-stack TypeScript, streaming uploads/ZIP downloads, SSE real-time slideshow updates, native `node:sqlite` + PostgreSQL-ready repository layer. |
| **Database** | SQLite (`node:sqlite` built-in) for zero-dependency local/MVP + PostgreSQL schema parity (`infra/postgres/schema.sql`) | Runs reliably without external daemon friction while enforcing strict relational integrity, transactions, and multi-tenant foreign keys. |
| **Image Processing** | `sharp` | High-speed C++ libvips pipeline generating optimized WebP/JPEG previews (`1600px`) and thumbnails (`480px`) while preserving exact original files byte-for-byte. |
| **Object Storage** | Pluggable `StorageProvider` (`local` disk + `s3` S3/R2/GCS-compatible) | Originals and previews are stored outside public web roots and streamed strictly via authenticated or token-scoped endpoints. |
| **QR & Print Generation** | `qrcode` + `pdfkit` / client `jspdf` | High-resolution PNG (`1024px+`), crisp SVG, and printable A4/A5 venue table-tent PDF cards with event branding. |
| **Payments** | Paystack (`PaymentProvider` abstraction) | Server-side initialization, backend transaction verification, HMAC-SHA512 webhook validation, and provider abstraction for future Stripe/Flutterwave support. |

> **Why this over Firebase Emulators in this environment?**  
> Environment audit confirmed Java JDK and `firebase-tools` are not installed locally. Building a self-contained Node.js/TypeScript backend with pluggable storage (`local` / `s3`) and database parity allows 100% genuine end-to-end execution, real multipart uploads, real image processing, real ZIP streaming, and full automated security testing without mocks or blocked emulators—while keeping cloud migration straightforward via Docker/Cloud Run/S3.

---

## 2. Multi-Tenancy & Security Model

1. **Tenant Hierarchy**:
   - `users` (`customer` or `super_admin`) → `customer_accounts` (1:1 for MVP, extensible to team members).
   - Every `events`, `subscriptions`, `payment_transactions`, `storage_usage`, and `event_photos` row carries `customer_id`.
   - Every customer-scoped API endpoint derives `customerId` solely from the verified JWT session (`req.auth.customerId`), never from request body/query overrides.
2. **Authentication & Session Security**:
   - Passwords hashed with Node `crypto.scryptSync` + 16-byte random salt, verified via `crypto.timingSafeEqual`.
   - HS256 JWT signed with server-only `JWT_SECRET`, stored in `HttpOnly; SameSite=Lax` cookies (and accepted via `Authorization: Bearer` for automated clients).
   - Super-admin routes enforce `req.auth.role === 'super_admin'` middleware independently of customer accounts.
3. **Guest Zero-Signup Access Scoping**:
   - Guests receive an unguessable 128-bit hex/base64url `upload_token` (`/u/:uploadToken`).
   - Public guest endpoints expose **only** event title, type, date, location, cover image URL, welcome message, upload enabled flag, max file limit, and custom accent color. No organiser email, phone, or billing data is ever leaked.
   - Uploads validate magic bytes (JPEG, PNG, WebP, HEIC/HEIF), enforce per-file size caps, check subscription storage quota + event expiry + `uploads_enabled`, and apply IP + token rate limiting.
4. **Live Slideshow Access Scoping**:
   - Uses a separate unguessable `slideshow_token` (`/live/:slideshowToken`).
   - Returns **only** `moderation_status = 'approved'` photos for active events. Streams preview-sized images (`preview_storage_key`), never raw private metadata.
5. **Storage Protection**:
   - Local storage lives under `STORAGE_ROOT` outside any static file server.
   - Downloads check tenant ownership (`event.customer_id === req.auth.customerId` or `super_admin`) before streaming original bytes.

---

## 3. Database Schema

### Core Tables
- `users`: `id`, `email` (unique), `password_hash`, `full_name`, `role` (`customer` | `super_admin`), `status` (`active` | `suspended`), `created_at`, `updated_at`
- `customer_accounts`: `id`, `owner_user_id` (FK `users`), `business_name`, `phone`, `country`, `created_at`, `updated_at`
- `subscription_plans`: `id`, `slug`, `name`, `description`, `price_kobo`, `currency`, `billing_interval`, `max_active_events`, `storage_limit_mb`, `max_photos_per_event`, `event_duration_days`, `allow_bulk_download`, `allow_custom_branding`, `allow_live_slideshow`, `allow_multi_client`, `allow_advanced_analytics`, `priority_support`, `is_active`, `sort_order`, `created_at`, `updated_at`
- `subscriptions`: `id`, `customer_id`, `plan_id`, `status` (`active` | `past_due` | `expired` | `cancelled`), `provider`, `provider_ref`, `current_period_start`, `current_period_end`, `auto_renew`, `created_at`, `updated_at`
- `payment_transactions`: `id`, `customer_id`, `subscription_id`, `plan_id`, `provider`, `reference` (unique), `amount_kobo`, `currency`, `status` (`initialized` | `success` | `failed`), `channel`, `paid_at`, `metadata_json`, `raw_response_json`, `created_at`
- `events`: `id`, `customer_id`, `client_name`, `title`, `event_type`, `event_date`, `expires_at`, `location`, `description`, `welcome_message`, `cover_photo_key`, `upload_token` (unique), `slideshow_token` (unique), `status` (`active` | `paused` | `archived` | `suspended`), `uploads_enabled`, `require_moderation`, `allow_guest_names`, `slideshow_transition`, `slideshow_interval_sec`, `brand_accent_color`, `created_at`, `updated_at`
- `guest_uploads`: `id`, `event_id`, `guest_name`, `ip_hash`, `user_agent`, `file_count`, `total_bytes`, `status`, `created_at`
- `event_photos`: `id`, `event_id`, `customer_id`, `guest_upload_id`, `guest_name`, `original_filename`, `mime_type`, `file_size_bytes`, `width`, `height`, `original_storage_key`, `preview_storage_key`, `thumb_storage_key`, `moderation_status` (`approved` | `pending` | `hidden`), `checksum_sha256`, `created_at`
- `storage_usage`: `customer_id` (PK), `used_bytes`, `photo_count`, `updated_at`
- `audit_logs`: `id`, `actor_user_id`, `actor_role`, `customer_id`, `action`, `target_type`, `target_id`, `details_json`, `ip_address`, `created_at`
- `platform_settings`: `key` (PK), `value_json`, `updated_at`
- `webhook_events`: `id`, `provider`, `event_type`, `reference`, `signature_valid`, `payload_json`, `processed_at`, `created_at`
- `contact_messages`: `id`, `name`, `email`, `subject`, `message`, `status`, `created_at`

---

## 4. API Surface Summary

### Public & Marketing
- `GET /api/health` — Liveness & DB check
- `GET /api/public/config` — Configurable branding, currency, and active subscription plans
- `POST /api/public/contact` — Submit support/contact inquiry

### Authentication
- `POST /api/auth/register` — Register customer account + initialize free/starter trial or pending plan
- `POST /api/auth/login` — Authenticate customer or super admin
- `POST /api/auth/logout` — Clear session cookie
- `GET /api/auth/me` — Current user, customer profile, active subscription, and storage usage

### Organiser Dashboard (Authenticated `customer`)
- `GET /api/dashboard/overview` — Stats, active events, recent uploads, storage & plan quotas
- `GET /api/events` | `POST /api/events` — List & create events (enforces `max_active_events` & `event_duration_days`)
- `GET /api/events/:eventId` | `PATCH /api/events/:eventId` | `DELETE /api/events/:eventId` — Event settings & lifecycle
- `POST /api/events/:eventId/cover` — Upload event cover image
- `GET /api/events/:eventId/qr` — Download QR as PNG (`?format=png`) or printable venue PDF (`?format=pdf`) or SVG (`?format=svg`)
- `GET /api/events/:eventId/photos` — Filterable/paginated gallery (`status`, `dateFrom`, `dateTo`, `search`)
- `PATCH /api/events/:eventId/photos/:photoId` — Moderate (`approved` | `hidden` | `pending`)
- `DELETE /api/events/:eventId/photos/:photoId` — Delete photo & reclaim storage quota
- `GET /api/events/:eventId/photos/:photoId/file` — Stream `original`, `preview`, or `thumb`
- `POST /api/events/:eventId/photos/download-zip` — Stream ZIP archive of all or selected original-quality photos (enforces `allow_bulk_download`)

### Guest Upload Portal (Public, Token-Scoped)
- `GET /api/public/events/:uploadToken` — Public event metadata + cover image
- `GET /api/public/events/:uploadToken/cover` — Stream event cover image
- `POST /api/public/events/:uploadToken/uploads` — Rate-limited multipart photo upload (JPEG, PNG, WebP, HEIC)

### Live Slideshow (Public, Slideshow-Token-Scoped)
- `GET /api/slideshow/:slideshowToken` — Slideshow config + approved photos list
- `GET /api/slideshow/:slideshowToken/stream` — Server-Sent Events (SSE) real-time push when new approved photos arrive
- `GET /api/slideshow/:slideshowToken/photos/:photoId/file` — Stream approved preview photo

### Billing & Paystack
- `GET /api/billing/status` — Current subscription, plan limits, payment history
- `POST /api/billing/checkout` — Initialize Paystack transaction server-side
- `POST /api/billing/verify` — Verify Paystack transaction reference server-side & activate subscription
- `POST /api/webhooks/paystack` — HMAC-SHA512 verified webhook processor

### Super-Admin Console (Authenticated `super_admin`)
- `GET /api/admin/overview` — Platform KPIs, revenue, storage consumption, operational cost estimates
- `GET /api/admin/customers` | `PATCH /api/admin/customers/:customerId` — Manage & suspend/activate accounts
- `GET /api/admin/events` | `PATCH /api/admin/events/:eventId` — Monitor & suspend/reactivate events
- `GET /api/admin/plans` | `POST /api/admin/plans` | `PATCH /api/admin/plans/:planId` — Configure plans & limits
- `GET /api/admin/payments` — Monitor transactions & webhooks
- `GET /api/admin/audit-logs` — Immutable audit trail
- `GET /api/admin/settings` | `PATCH /api/admin/settings` — Update configurable branding, colors, logo, currency

---

## 5. Payment Flow & Security Guarantee

1. Customer selects a plan and clicks **Subscribe / Upgrade**.
2. Frontend calls `POST /api/billing/checkout` with `planId`.
3. Backend computes exact `amount_kobo` from `subscription_plans` table, creates a `payment_transactions` row (`status = 'initialized'`), and calls Paystack Initialize API using `PAYSTACK_SECRET_KEY` (or local Paystack Sandbox Simulator when `PAYMENT_PROVIDER_MODE=mock`).
4. Customer completes payment on Paystack Checkout URL and returns to `/dashboard/billing/callback?reference=...`.
5. Frontend calls `POST /api/billing/verify` with `reference`. Backend calls Paystack Verify API, verifies `data.status === 'success'`, `data.amount >= tx.amount_kobo`, and `data.currency === tx.currency`, and atomically updates `payment_transactions` + `subscriptions`.
6. Paystack also delivers `POST /api/webhooks/paystack` signed with `x-paystack-signature` (HMAC-SHA512). Backend verifies signature before trusting payload and ensures idempotency.
