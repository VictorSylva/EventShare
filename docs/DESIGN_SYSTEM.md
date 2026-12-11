# EventShare — Design System & Surface Direction

## 1. Brand Identity & Configurable Tokens

**EventShare** balances editorial wedding warmth with crisp SaaS clarity. Every visual token is driven by CSS custom properties hydrated from `platform_settings` so platform owners can rebrand name, logo, primary ink, and accent hue without touching code.

### Default Palette
- **Canvas Light**: `#FAF8F5` (warm alabaster paper — avoids sterile cold `#FFFFFF` AI-default)
- **Elevated Surface**: `#FFFFFF` with hairline border `rgba(24, 24, 27, 0.08)`
- **Muted Surface**: `#F3EFEA` (warm stone)
- **Primary Ink**: `#181615` (deep charcoal espresso)
- **Secondary Ink**: `#5C5752`
- **Brand Primary (Configurable `--brand-primary`)**: `#1E293B` / `#181615`
- **Brand Accent (Configurable `--brand-accent`)**: `#B45309` (warm champagne amber / gold) with `#92400E` hover
- **Semantic Status**:
  - Success: `#15803D` / `#DCFCE7`
  - Warning: `#B45309` / `#FEF3C7`
  - Danger: `#B91C1C` / `#FEE2E2`

### Typography
- **Display / Editorial Headlines**: `Cormorant Garamond` / `Playfair Display` (loaded cleanly with graceful serif fallback) for wedding & event editorial warmth.
- **UI & Body**: `Plus Jakarta Sans` / `Inter` with `tabular-nums` for storage quotas, prices, photo counts, and timestamps.

---

## 2. Six Distinct Surface Treatments

| Surface | Design Treatment | Primary User Goal |
|---|---|---|
| **1. Public Marketing Website** (`/`, `/pricing`, `/contact`) | Editorial warm-alabaster layout, crisp hero with live interactive QR → Guest → Gallery preview flow, transparent NGN pricing cards, FAQ accordion, responsive header/footer. | Understand EventShare in 5 seconds and register or sign in. |
| **2. Customer / Organiser Dashboard** (`/dashboard/*`) | Clean structured sidebar shell, overview metrics (events, photos, storage meter, active plan), quick QR access, recent upload strip, event creation drawer/modal. | Create events, download venue QR codes, track uploads & quotas. |
| **3. Guest Photo Upload Portal** (`/u/:uploadToken`) | **Mobile-first, zero-chrome, app-like capture experience.** Full-bleed event cover header, warm welcome card, prominent dual actions ("Take Photo" camera capture + "Choose from Gallery"), optional guest name input, per-file upload progress bars, retry failed button, celebratory confirmation state. | Scan QR and upload photos in <15 seconds with zero login. |
| **4. Event Photo Gallery** (`/dashboard/events/:id`) | Responsive masonry/grid gallery with hover selection checkboxes, filter bar (All / Approved / Pending / Hidden, date range, guest name search), full-screen lightbox with keyboard arrows, original-quality download & ZIP export, moderation controls. | Browse, moderate, and download guest memories in original quality. |
| **5. Live Event Slideshow** (`/live/:slideshowToken`) | Pure dark theater canvas (`#09090B`), zero dashboard chrome, subtle bottom-left event title & QR join badge, smooth configurable transitions (`fade`, `slide`, `zoom`), real-time SSE auto-ingestion of newly approved photos, fullscreen toggle. | Project onto wedding/event TVs and projectors hands-free. |
| **6. Platform Super-Admin Console** (`/admin/*`) | High-density operational workspace with distinct dark-slate admin sidebar, platform MRR/revenue stats, storage & cost monitor, customer/event moderation tables, configurable plan editor, white-label branding customizer, and audit log viewer. | Govern tenants, plans, payments, storage costs, and platform branding. |
