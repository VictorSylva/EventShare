# EventShare — Environment Variables Reference

Copy `.env.example` to `.env` in the repository root and configure values before starting in production. **Never commit `.env` to Git.**

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | Yes | `development` | `development` or `production`. In production, API serves the built frontend bundle from `apps/web/dist`. |
| `PORT` | Yes | `4000` | HTTP port for the backend Express server. |
| `APP_ORIGIN` | Yes | `http://localhost:5173` | Canonical public URL of the web app (used for CORS, QR upload links, and Paystack callback URLs). |
| `API_ORIGIN` | No | `http://localhost:4000` | Public API origin. |
| `JWT_SECRET` | **Yes (Prod)** | dev placeholder | Minimum 32-character cryptographic secret for signing session JWTs. Generate with `openssl rand -hex 32`. |
| `COOKIE_SECURE` | **Yes (Prod)** | `false` | Set to `true` when serving over HTTPS so session cookies include the `Secure` attribute. |
| `DB_PATH` | Yes | `./data/eventshare.sqlite` | Path to the SQLite database file (mount as persistent volume in Docker). |
| `STORAGE_PROVIDER` | Yes | `local` | `local` for filesystem storage or `s3` for AWS S3 / Cloudflare R2 / MinIO / GCS S3-interop. |
| `STORAGE_ROOT` | If `local` | `./storage` | Directory where private original, preview, and thumbnail images are stored. |
| `S3_BUCKET` | If `s3` | `""` | Target bucket name. |
| `S3_REGION` | If `s3` | `us-east-1` | Bucket region (use `auto` for Cloudflare R2). |
| `S3_ENDPOINT` | Optional | `""` | Custom S3-compatible endpoint URL (required for Cloudflare R2 / MinIO). |
| `S3_ACCESS_KEY_ID` | If `s3` | `""` | S3 API access key ID. |
| `S3_SECRET_ACCESS_KEY` | If `s3` | `""` | S3 API secret key. |
| `PAYMENT_PROVIDER_MODE` | Yes | `mock` | `paystack` for real Paystack transactions, `mock` for local sandbox verification. |
| `PAYSTACK_SECRET_KEY` | If `paystack` | `""` | Secret key (`sk_live_...` or `sk_test_...`). **Backend only—never expose in frontend.** |
| `PAYSTACK_PUBLIC_KEY` | Optional | `""` | Paystack public key if needed for future inline integrations. |
| `PAYSTACK_WEBHOOK_SECRET` | If `paystack` | falls back to secret key | Secret used to verify `x-paystack-signature` HMAC-SHA512 headers. |
| `ADMIN_SEED_EMAIL` | First boot | `admin@eventshare.app` | Initial platform owner super-admin email seeded on an empty DB. |
| `ADMIN_SEED_PASSWORD` | First boot | `ChangeMeAdmin123!` | Initial super-admin password. Change immediately in production! |
| `ADMIN_SEED_NAME` | First boot | `EventShare Platform Owner` | Display name of initial super admin. |
| `DEFAULT_BRAND_NAME` | Optional | `EventShare` | Default product name before Super-Admin customization. |
| `DEFAULT_BRAND_TAGLINE` | Optional | `Every guest perspective...` | Default marketing tagline. |
| `DEFAULT_SUPPORT_EMAIL` | Optional | `support@eventshare.app` | Default support contact email. |
