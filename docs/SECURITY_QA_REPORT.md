# EventShare — Security & QA Verification Report

## 1. Security Controls Implemented & Verified

| Control | Implementation | Verification |
|---|---|---|
| **Password Hashing** | Node `crypto.scryptSync` with per-user 16-byte random salt & `crypto.timingSafeEqual` (`apps/api/src/services/security.ts`) | Verified in `eventshare.test.ts` (register + login) |
| **Session Authentication** | HS256 JWT (`jose`) stored in `HttpOnly; SameSite=Lax` cookies (`AUTH_COOKIE_NAME`) + `Bearer` support (`apps/api/src/middleware/auth.ts`) | Verified unauthenticated `/api/events` → `401` |
| **Multi-Tenant Isolation** | Every query filters strictly by `customer_id = req.auth.customerId` derived from verified JWT | Verified Tenant B accessing Tenant A event/photos/originals/delete → `404` |
| **Account Suspension Enforcement** | `requireAuth` checks `users.status === 'active'` on every request | Verified suspended customer's existing JWT immediately returns `403` |
| **Privilege Escalation Guard** | `requireSuperAdmin` enforces `role === 'super_admin'` on `/api/admin/*` | Verified customer token calling `/api/admin/overview` → `403` |
| **Guest Token Scoping** | Public routes expose minimal event display fields only; no organiser email/PII leaked | Verified `email` and `customerId` absent on `/api/public/events/:uploadToken` |
| **File Upload Validation** | Magic-byte inspection (`detectImageMagicBytes`) for JPEG, PNG, WebP, HEIC/HEIF + Multer 25MB/15-file limit | Verified disguised shell script `.jpg` upload rejected with `400` |
| **Storage Path Traversal Guard** | `LocalStorageProvider.resolveSafePath` rejects `..` and paths escaping `STORAGE_ROOT` | Verified in `security.test.ts` |
| **Original Quality Integrity** | `sharp` generates WebP `preview`/`thumb` separately; original bytes saved untouched | Verified downloaded original matches uploaded PNG byte-for-byte |
| **Storage Quota & Reclamation** | Guest uploads verify `storage_usage` vs plan `storageLimitMb`; deletes decrement `used_bytes` | Verified in `security.test.ts` |
| **Paystack Payment Integrity** | Secret key backend-only; server-side `verify` checks status/amount/currency; HMAC-SHA512 webhook validation (`express.raw`) | Verified bad signature → `401`, valid HMAC → `200` activates plan, failed ref rejected |
| **Slideshow Moderation Guard** | `/api/slideshow/:token` & image stream allow only `moderation_status = 'approved'` | Verified pending photo returns `404` until approved |
| **HTTP Hardening & Rate Limits** | `helmet`, `cors` locked to `APP_ORIGIN`, `express-rate-limit` on auth and guest upload routes | Verified in `apps/api/src/app.ts` & `guest.ts` |

## 2. Automated Test & Build Results
- **TypeScript Typecheck (`npm run lint`)**: Passed (`@eventshare/api` & `@eventshare/web`, 0 errors)
- **Production Build (`npm run build`)**: Passed (`packages/shared`, `apps/api`, `apps/web` Vite bundle built cleanly)
- **Automated Integration & Security Tests (`npm test`)**: **3 / 3 passed**
  1. `Full E2E customer, guest, slideshow, admin, and security isolation flow` — Passed
  2. `Storage path traversal protection blocks directory escapes` — Passed
  3. `Storage quota enforcement and reclamation on photo/event delete` — Passed
- **Live Server & Proxy Smoke Check**: Verified `http://localhost:4000/api/health` (`ok: true`), `http://localhost:5173` (`200`), and `http://localhost:5173/api/public/config` (`EventShare`).
- **Known Environment Limitation**: Live interactive Chrome visual rendering via the `chrome_devtools` MCP bridge could not run because `chrome_devtools` MCP was not connected in this host session.
