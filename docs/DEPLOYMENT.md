# EventShare — Production Deployment Guide

## 1. Pre-Deployment Checklist
1. Provision a Linux host, Fly.io/Render/Cloud Run service, or VPS with Docker & TLS (Caddy, Nginx, or Cloudflare).
2. Create a production `.env` from `.env.example` (never commit `.env`):
   - Generate a 64-char `JWT_SECRET`.
   - Set `APP_ORIGIN=https://yourdomain.com`.
   - Set `COOKIE_SECURE=true` and `NODE_ENV=production`.
   - Change `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` to strong credentials.
3. Configure Object Storage (`STORAGE_PROVIDER=s3`):
   - Recommended: **Cloudflare R2** (zero egress fees for bulk ZIP downloads) or **AWS S3**.
   - Keep the bucket **private** (disable all public bucket access). EventShare streams authorized assets through authenticated API routes.
4. Configure Paystack Production Keys:
   - Set `PAYMENT_PROVIDER_MODE=paystack`.
   - Supply `PAYSTACK_SECRET_KEY=sk_live_...` and `PAYSTACK_WEBHOOK_SECRET`.
   - In your Paystack Dashboard → **Settings → API Keys & Webhooks**, register the webhook URL:
     `https://yourdomain.com/api/webhooks/paystack`

## 2. Running with Docker Compose
```bash
cp .env.example .env
# Edit .env with production secrets
docker compose up -d --build
```
Check health:
```bash
curl https://yourdomain.com/api/health
```

## 3. Backup & Recovery Strategy
- **Database**: Schedule daily snapshots of `/app/data/eventshare.sqlite` (using `sqlite3 .backup` so WAL journals are safely checkpointed) or managed PostgreSQL automated snapshots (`infra/postgres/schema.sql`).
- **Media Storage**: Enable object versioning and lifecycle rules on your S3/R2 bucket, or sync `/app/storage` nightly to offsite encrypted storage.

## 4. Monitoring & Cost Control
- Monitor `/api/health` every 60 seconds with UptimeRobot / BetterStack.
- Use the Super-Admin **Overview & Branding/Costs** tab to configure per-GB storage and bandwidth cost rates (`₦/GB`) and track per-tenant storage growth.
