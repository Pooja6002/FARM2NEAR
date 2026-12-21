# FARM2NEAR — Project Status

> **Tagline:** Fresh From Nearby Farms. Directly To You.
> **Last Updated:** End-to-End Implementation Complete (Phases 0–8 Implemented & Verified Locally)
> **Repository Root:** `C:/Users/S.Pooja/Downloads/FARM2NEAR` (isolated Git repo on `main`)

---

## Phase Progress Checklist

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | Monorepo scaffold (`npm workspaces`), `@farm2near/shared`, `server/` health + 33-model Prisma schema + initial migration, `client/` Vite + Tailwind v4 + i18n | **Complete & Verified** |
| **Phase 1** | Test DB migration (`farm2near_test`), Chennai seed data (`farm2near_dev`), Auth (JWT + rotating `HttpOnly` refresh cookie + reuse detection), RBAC, Profiles, Verification, Addresses, Auth/Profile UI | **Complete & Verified** |
| **Phase 2** | Categories (EN/TA/HI), Products (dual B2C/B2B pricing & MOQ), Storage abstraction (Cloudinary + safe `dev-local` fallback w/ `file-type` magic-byte check), Atomic Inventory, Farmer Dashboard (8 pages) | **Complete & Verified** |
| **Phase 3** | Hyperlocal discovery (Haversine `5/10/20/50 km`, Leaflet + OSM, DB-cached Nominatim proxy), Public Marketplace (9 pages), Cart, Wishlist, Contact | **Complete & Verified** |
| **Phase 4** | Order engine (10 statuses, `SELECT ... FOR UPDATE` oversell prevention, order splitting per farmer, `Idempotency-Key`, partial fulfillment, cancel w/ stock release), Razorpay abstraction + raw-body HMAC webhook + `WebhookEventLog`, COD, PDF invoices (`pdfkit`) | **Complete & Verified** |
| **Phase 5** | B2B Bulk Marketplace, RFQ Negotiations (+ convert-to-order), Deliveries, Reviews & Ratings (aggregate recompute), Socket.IO real-time Notifications, Wholesaler Dashboard (8 pages) & Consumer Pages (8 pages) | **Complete & Verified** |
| **Phase 6** | Smart Insights (`INDICATIVE_MARKET` vs `CONFIRMED_ORDER` price trends, demand/supply, comparison, waste-reduction excess alerts, recommendations) | **Complete & Verified** |
| **Phase 7** | Admin Console (7 pages), Verification Queue, Listing/User Moderation, Disputes, Reports, `AuditLog`, Analytics & CSV Exports (formula-injection neutralized) | **Complete & Verified** |
| **Phase 8** | Production builds, Dockerfiles (`server`, `client` + nginx), `docker-compose.yml`, AWS deployment architecture (`docs/AWS_DEPLOYMENT.md`) | **Complete (Playwright browser E2E pending setup)** |

---

## Verified Test & Build Results

- **TypeScript (`npm run typecheck`):** **PASS** (exit `0` across `@farm2near/shared`, `@farm2near/server`, `@farm2near/client`)
- **Production Build (`npm run build`):** **PASS** (exit `0` across all 3 workspaces; Tamil/Devanagari/Latin fonts bundled)
- **Shared Unit Tests (`@farm2near/shared`):** **PASS — 7/7**
- **Backend Unit + Real PostgreSQL Integration Tests (`@farm2near/server`):** **PASS — 10/10**
  - `tests/health.test.ts` (4/4): liveness, capabilities, 404 envelope, CORS allow/deny
  - `tests/auth.integration.test.ts` (4/4): register/login, refresh rotation + **family reuse detection (`AUTH_REUSE_DETECTED`)**, public `ADMIN` block, duplicate email rejection, RBAC, profile + single-default address CRUD, suspended-user revocation
  - `tests/marketplace.integration.test.ts` (2/2): **10 parallel checkouts competing for stock=3 → exactly 3 succeed, 7 return `409 INSUFFICIENT_STOCK`, final stock 0**; full Journeys A–E (verify farmer, publish product, inventory restock, Tamil + 20km geo search, cart checkout w/ `Idempotency-Key`, 10-status lifecycle, PDF invoice, review, RFQ → B2B order, price-trend segregation, admin analytics & CSV export)
- **Frontend Tests (`@farm2near/client`):** **PASS — 2/2** (`src/App.test.tsx`; React Router v6 future flag warnings only)
- **Bundle Secret Scan (`client/dist/assets/*.js`):** **CLEAN** (zero server secrets exposed)
- **Database State:**
  - `farm2near_dev`: **READY & SEEDED** (34 tables, `pg_trgm`, 10 `CHECK` constraints, 5 custom partial/GIN indexes; 8 EN/TA/HI categories, 6 Chennai-belt farmers, 3 wholesalers, 3 consumers, 1 admin, 20 products, surplus alerts, 90 `INDICATIVE_MARKET` price-history rows).
  - `farm2near_test`: **READY** (migrated forward-only with `20261221120241_init`).

---

## Dev Demo Credentials (Local Non-Production Seed Only)

- **Admin:** `admin@farm2near.local` (password from `SEED_ADMIN_PASSWORD` env var or dev fallback `AdminF2N@2026`)
- **Farmer (Approved):** `murugan.farm@farm2near.local` / `Farm2Near@2026`
- **Wholesaler:** `koyambedu.traders@farm2near.local` / `Farm2Near@2026`
- **Consumer:** `adyar.home@farm2near.local` / `Farm2Near@2026`

*(Seed script explicitly refuses to run when `NODE_ENV === 'production'`.)*

---

## Integration Status & Remaining Manual Setup

| Integration | Status | Required Action for Live Mode |
|---|---|---|
| PostgreSQL 17.12 | **Configured & Active** | Ready locally (`farm2near_dev` + `farm2near_test`) |
| JWT Auth + Refresh Cookies | **Configured & Active** | Real HS256 JWT + SHA-256 DB refresh rotation |
| Leaflet + OpenStreetMap + Nominatim | **Configured & Active** | Backend proxy cached in `GeocodeCache` |
| Cloudinary | **Unconfigured (Safe Dev Fallback)** | Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `server/.env` (uses gitignored `uploads-dev/` outside prod; rejects in prod if unset) |
| Razorpay Payments | **Unconfigured (COD Active)** | Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` in `server/.env`; webhook: `POST /api/v1/payments/webhooks/razorpay` |
| Email (SMTP) | **Partially Set (`SMTP_PORT=587`)** | Set `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` + wire `nodemailer` transport |
| Playwright Browser E2E | **Not Installed Yet** | Install `@playwright/test` + Chromium when ready to automate live browser clicks |
| Dependency Audit | **Tracked** | Upgrade `multer@1.4.5-lts.2` → `2.x` before public production exposure |
