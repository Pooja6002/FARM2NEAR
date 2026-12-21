# FARM2NEAR

> **Fresh From Nearby Farms. Directly To You.**

FARM2NEAR is a hyperlocal agricultural marketplace connecting **Farmers**, **Wholesalers / Retail Shop Owners (B2B)**, and **Consumers (B2C)** with **Admin** governance, starting with a Chennai, Tamil Nadu focus.

## Architecture (npm workspaces monorepo)

```text
FARM2NEAR/
├── packages/shared/   # @farm2near/shared — enums, constants, Zod schemas, geo/currency utils
├── server/            # @farm2near/server — Node.js + Express + Prisma + PostgreSQL + Socket.IO
├── client/            # @farm2near/client — Vite + React + TypeScript + Tailwind CSS + i18next
└── .github/workflows/ # CI pipeline (typecheck, lint, format, build, secret scan, tests)
```

## Target Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Lucide React, Leaflet + OpenStreetMap, Recharts, i18next (`en`, `ta`, `hi`), React Hook Form + Zod.
- **Backend:** Node.js 20+ (verified locally on v24.14.0), Express, TypeScript, PostgreSQL 17 + Prisma 6, JWT (in-memory access) + `HttpOnly` rotating opaque refresh cookie, `bcryptjs`, Zod, Helmet, CORS, rate limiting, `pino`, `multer` + `file-type`, Cloudinary, Razorpay Test Mode, Socket.IO, `pdfkit`.
- **Testing:** Vitest, Supertest, React Testing Library, Playwright + Axe.

## Local Development Setup (Native PostgreSQL 17)

1. **Prerequisites:**
   - Node.js `>=20` (tested on `v24.14.0`) and npm `>=10`
   - Local PostgreSQL 17 listening on `127.0.0.1:5432`
   - Optional: add `C:\Program Files\PostgreSQL\17\bin` to `PATH` on Windows for `psql` / `pg_isready`

2. **Create local databases** (once PostgreSQL credentials are configured):
   ```sql
   CREATE DATABASE farm2near_dev;
   CREATE DATABASE farm2near_test;
   ```

3. **Configure environment variables:**
   - Copy `server/.env.example` to `server/.env` and set `DATABASE_URL` + a random `JWT_ACCESS_SECRET`.
   - Copy `client/.env.example` to `client/.env` (public `VITE_*` variables only — never add secrets).

4. **Install dependencies and run:**
   ```bash
   npm install
   npm run build --workspace=@farm2near/shared
   npx --workspace=@farm2near/server prisma generate
   npm run dev
   ```

   - Frontend: `http://localhost:5173`
   - Backend API health: `http://localhost:4000/api/v1/health`
   - Backend readiness: `http://localhost:4000/api/v1/health/ready`
   - Integration capabilities: `http://localhost:4000/api/v1/health/capabilities`

## Vercel + Render Deployment

- Set the Vercel build environment variable `VITE_API_URL` to
  `https://farm2near-api.onrender.com/api/v1`. It is read at build time; rebuild and redeploy
  the frontend after changing it. The client also normalizes a Render service root URL by
  appending `/api/v1`, and avoids adding the prefix twice.
- Set the Render backend variable `CLIENT_ORIGIN` to the exact frontend origin
  `https://farm2near.vercel.app` (origin only: no `/login` path or trailing slash). Add any
  additional frontend origins as a comma-separated allow-list.
- The backend uses credentialed CORS and production refresh cookies with `SameSite=None`,
  `Secure`, and `HttpOnly`. The cookie intentionally has no `Domain` attribute, so it remains
  host-only to the Render API while supporting requests from the separate Vercel site.

### Adding genuine production inventory

- Do not run the demo seed script against production. A platform admin signs in and creates
  real product categories from `/admin/categories` (`slug`, `name`, `nameTa`, and `nameHi` are
  required). The backend only allows authenticated admins to create or manage categories.
- Farmers register with their real farm details and submit verification documents. An admin
  reviews and approves the request in `/admin/verifications`.
- An approved farmer adds genuine products and actual available stock at `/farmer/products/new`.
  Only active listings from approved farmers appear in the public marketplace and recommendations.

## External Integration Test / Unconfigured Modes

FARM2NEAR never uses fake success buttons or simulated API successes:

- **Cloudinary:** If `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` are unset, remote media uploads report as unconfigured.
- **Razorpay:** If `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are unset, the UI displays an explicit unconfigured notice and only offers COD when ordering is enabled.
- **Webhooks:** Local testing of `POST /api/v1/payments/webhooks/razorpay` requires an HTTPS tunnel (e.g., ngrok or Cloudflare Tunnel) and `RAZORPAY_WEBHOOK_SECRET`.

## Current Phase

**Phase 0 — Scaffold & Foundation.** Features, database migrations, authentication, dashboards, and integrations are built incrementally across Phases 1–8.
