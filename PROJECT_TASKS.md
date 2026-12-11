# EventShare — Project Task Board & Execution Log

**Statuses**: `Backlog` | `Ready` | `In Progress` | `Code Review` | `Testing` | `Completed` | `Blocked`

---

## Epics & Task Breakdown

### Epic 1: Requirements and Architecture
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-101 | Audit workspace, Node runtime, DB & storage capabilities | Lead Architect | P0 | None | Completed |
| T-102 | Author `docs/ARCHITECTURE.md` & `docs/DESIGN_SYSTEM.md` | Lead Architect & UI/UX | P0 | T-101 | Completed |
| T-103 | Establish `PROJECT_TASKS.md` & tracking workflow | Project Manager | P0 | T-101 | Completed |

### Epic 2: UI/UX Design & Configurable Branding
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-201 | Create CSS token system & configurable `BrandProvider` | UI/UX & Frontend | P0 | T-102 | Completed |
| T-202 | Build reusable UI primitives (`Button`, `Card`, `Modal`, `Badge`, `Toast`, `EmptyState`) | Frontend Dev | P0 | T-201 | Completed |

### Epic 3: Marketing Website
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-301 | Build Landing Page (Hero, How It Works, Features, Pricing, FAQ, CTA) | UI/UX & Frontend | P0 | T-202 | Completed |
| T-302 | Build Contact & Support page + backend submission endpoint | Frontend & Backend | P1 | T-301 | Completed |

### Epic 4: Authentication and Customer Accounts
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-401 | Implement scrypt password hashing, JWT cookies & auth middleware | Backend Dev | P0 | T-102 | Completed |
| T-402 | Build Login & Registration pages with validation | Frontend Dev | P0 | T-202, T-401 | Completed |

### Epic 5: Event Creation and Management
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-501 | Implement Event CRUD, cover upload & quota enforcement APIs | Backend Dev | P0 | T-401 | Completed |
| T-502 | Build Organiser Dashboard overview & Event Management UI | Frontend Dev | P0 | T-402, T-501 | Completed |

### Epic 6: QR Code Generation
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-601 | Implement backend QR PNG, SVG & printable venue PDF generator | Backend & Cloud | P0 | T-501 | Completed |
| T-602 | Build QR Share Modal & Print Preview in Organiser Dashboard | Frontend Dev | P0 | T-601 | Completed |

### Epic 7: Guest Upload Portal
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-701 | Implement public token-scoped event lookup & rate-limited upload API | Backend & Security | P0 | T-501 | Completed |
| T-702 | Build mobile-first Guest Upload Portal (`/u/:uploadToken`) | UI/UX & Frontend | P0 | T-701 | Completed |

### Epic 8: Image Storage and Processing
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-801 | Implement `StorageProvider` (`local` + `s3` adapter) & `sharp` pipeline | Cloud & Backend | P0 | T-102 | Completed |

### Epic 9: Event Photo Gallery & Live Slideshow
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-901 | Implement Gallery APIs (filtering, moderation, original download, streaming ZIP) | Backend Dev | P0 | T-801 | Completed |
| T-902 | Build Event Gallery UI with grid, lightbox, bulk select & moderation | Frontend Dev | P0 | T-901 | Completed |
| T-903 | Implement Live Slideshow SSE backend & full-screen TV presentation UI (`/live/:token`) | Backend & Frontend | P0 | T-901 | Completed |

### Epic 10: Subscription and Payment Integration
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-1001 | Implement Paystack provider, server-side checkout, verify & HMAC webhook | Payments & Backend | P0 | T-401 | Completed |
| T-1002 | Build Billing & Plans UI + Checkout Callback verification page | Frontend Dev | P0 | T-1001 | Completed |

### Epic 11: Platform Administrator Dashboard
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-1101 | Implement Super-Admin APIs (KPIs, customers, events, plans, storage, branding, audit logs) | Backend Dev | P0 | T-401, T-1001 | Completed |
| T-1102 | Build Super-Admin Console UI (`/admin`) | Frontend Dev | P0 | T-1101 | Completed |

### Epic 12: Security and Access Control
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-1201 | Harden headers (`helmet`), CORS, rate limits, magic-byte validation & path traversal guards | QA / Security | P0 | T-701, T-901 | Completed |
| T-1202 | Automated cross-tenant, privilege-escalation, payment-tamper & invalid-upload tests | QA / Security | P0 | T-1201 | Completed |

### Epic 13: Testing and Bug Fixing
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-1301 | Run full automated API + security + integration test suite | QA / Security | P0 | T-1202 | Completed |
| T-1302 | Production builds (`tsc` + `vite build`), HTTP smoke check, & Chrome DevTools visual E2E | QA & Frontend | P0 | T-1301 | Blocked (Builds & HTTP smoke passed; Chrome DevTools MCP unavailable in host) |

### Epic 14: Deployment and Documentation
| ID | Task | Responsibility | Priority | Dependencies | Status |
|---|---|---|---|---|---|
| T-1401 | Create Dockerfiles, `docker-compose.yml`, `.env.example`, Postgres schema | Cloud / Infra | P1 | T-801 | Completed |
| T-1402 | Author `docs/DEPLOYMENT.md`, `docs/ENVIRONMENT.md`, `docs/USER_GUIDE.md`, `docs/SECURITY_QA_REPORT.md` & `README.md` | Lead Architect & QA | P0 | T-1302 | Completed |

---

## Key Bug Caught & Fixed During QA
- **Router-level auth middleware bleed**: Initial Express mount order placed `router.use(requireAuth, requireCustomer)` at `/api` root in `billing.ts`, `events.ts`, `photos.ts`, and `admin.ts`, intercepting public `/api/public/events/:token` requests. Fixed by scoping each middleware to its exact path prefix (`/billing`, `/events`, `/dashboard`, `/admin`). Verified immediately via `npm test`.
