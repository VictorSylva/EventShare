# EventShare — QR-Based Event Photo-Sharing SaaS

**EventShare** is a multi-tenant SaaS platform that lets wedding couples, event organisers, and professional event planners collect original-quality photographs from guests using unique event QR codes—with zero guest app installs or sign-ups.

## Key Capabilities
- **Public SaaS Website**: Editorial landing page, dynamic pricing plans, FAQ, and contact/support portal.
- **Organiser Dashboard**: Create & manage events, upload cover images, export printable A4 PDF / PNG / SVG QR codes, browse galleries, moderate photos, and download original-resolution single photos or streaming ZIP archives.
- **Mobile-First Guest Upload Portal (`/u/:uploadToken`)**: Direct smartphone camera capture + multi-photo gallery selection, optional guest attribution, progress bars, retry on failure, and magic-byte security checks.
- **Live Venue Slideshow (`/live/:slideshowToken`)**: Full-screen theater display powered by Server-Sent Events (SSE) for real-time approved photo projection.
- **Paystack Subscriptions**: Server-side transaction initialization, backend verification, HMAC-SHA512 webhooks, and configurable Starter / Professional / Business plans.
- **Super-Admin Console (`/admin`)**: Customer & event governance, plan configurator, storage & operational cost monitoring, configurable white-label branding, and audit logs.

## Quickstart (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env

# 3. Run API (port 4000) & Web (port 5173) concurrently
npm run dev
```

- Web App: `http://localhost:5173`
- API Health: `http://localhost:4000/api/health`
- Default Super Admin (local dev seed): `admin@eventshare.app` / `ChangeMeAdmin123!`

## Testing & Verification
```bash
npm run lint
npm run build
npm test
```

## Documentation
- [Technical Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Project Task Board](PROJECT_TASKS.md)
- [Environment Variables](docs/ENVIRONMENT.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [User Guide](docs/USER_GUIDE.md)
