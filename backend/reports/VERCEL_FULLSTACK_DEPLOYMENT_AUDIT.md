# Bright Grid Global — Vercel Full-Stack Deployment Audit

**Date:** 2026-12-17  
**Target:** Vercel for BOTH React + Vite Frontend and Express + TypeScript + Prisma Backend (+ Supabase PostgreSQL)  
**Mode:** Read-Only Deployment Preparation Audit (No files edited, no deployment executed)

---

## 1. Current Architecture

- **Frontend (`d:\New folder`):** React `19`, Vite `6`, TypeScript, Vitest (`npm run build` produces static assets in `dist/`, `index.html` at root). Uses relative `/api/*` paths via `src/utils/apiClient.ts` (`VITE_API_BASE_URL` supported) and dev proxy in `vite.config.ts`.
- **Backend (`d:\New folder\backend`):** Node.js ESM (`"type": "module"`, `tsconfig` `NodeNext`), Express `4.21.2`, Zod, Helmet, CORS, Cookie-Parser, Express-Rate-Limit, JSONWebToken, `@node-rs/argon2`, Prisma Client `6.5.0`.
- **App Entrypoints:**
  - `backend/src/app.ts` exports `createApp({ env, prisma, authRateLimiter })` mounting `/api/health`, `/api/v1/*`, `/api/*`, `NotFoundError`, and `errorHandler`.
  - `backend/src/server.ts` invokes `loadEnv()`, `getPrismaClient()`, `checkDatabaseConnectivity()`, and `app.listen(env.PORT)`.
- **Legacy Server (`d:\New folder\server\`):** SQLite Express server on Port `4000` (excluded from Vercel deployment scope).

---

## 2. Frontend Readiness

- **Build Output:** `npm run build` (`tsc -b && vite build`) already succeeded cleanly (`1662` modules, `dist/index.html`, `vendor-react`, `vendor-icons`, CSS `40.36 kB`, JS `737.21 kB`).
- **SPA Routing Requirement:** Needs `/(.*) -> /index.html` rewrite so client-side dashboard routes (`/dashboard/*`) do not `404` on reload.
- **API Routing Readiness:** `src/utils/apiClient.ts` uses `credentials: 'include'` and defaults to same-origin `/api/*` when `VITE_API_BASE_URL` is unset — ideal for single-domain Vercel full-stack hosting.

---

## 3. Backend Readiness

- **Stateless Execution Compatibility:** **HIGH** (after thin serverless wrapper).
  - Zero local disk writes (`fs`, `multer`), zero WebSockets, zero cron/worker loops inside `backend/src/`.
  - Request payload cap (`1mb` JSON) complies with Vercel's `4.5 MB` function payload limit.
  - Export endpoints (`employeeAttendanceRoutes.ts`, `ceoRoutes.ts`, `pdoRoutes.ts`, `financeRoutes.ts`, `managerRoutes.ts`, `teamLeaderRoutes.ts`) generate CSV/HTML/TXT in memory and return response headers via `sendSafeExport`.
- **Required Code Adjustments for Vercel Functions:**
  1. Create a Vercel Function handler (without calling `app.listen()` or `process.exit()`) that caches `{ env, prisma, app }` across warm invocations on Fluid Compute.
  2. Add `app.set('trust proxy', 1)` inside `backend/src/app.ts` so `req.ip` and `express-rate-limit` read Vercel's `X-Forwarded-For` cleanly.
  3. Address per-instance `express-rate-limit` memory reset by adding **Vercel WAF Rate Limiting** (recommended) or an external rate-limit store.
  4. Avoid module-blocking `checkDatabaseConnectivity()` crash loops inside `server.ts` by exporting the app directly without blocking startup listeners.

---

## 4. Prisma Compatibility

- `backend/prisma/schema.prisma` targets PostgreSQL with `url = env("DATABASE_URL")` and `directUrl = env("DIRECT_URL")`.
- **Required on Vercel:**
  - Wire `"postinstall": "prisma generate"` or `"vercel-build": "prisma generate && npm run build"` inside `backend/package.json` so Linux engine binaries exist inside `.prisma/client`.
  - Keep `getPrismaClient()` module singleton (`backend/src/config/prisma.ts`) to reuse pooled connections across Fluid Compute requests without leaking new `PrismaClient` instances per request.
  - Verify traced deployment size of `@prisma/client` + `@node-rs/argon2` stays well under Vercel's `250 MB` standard bundle limit (`5 GB` optional via `VERCEL_SUPPORT_LARGE_FUNCTIONS=1`).

---

## 5. Supabase Connectivity

- **Pooling Rule:** Replace direct port `5432` in `DATABASE_URL` with Supabase **PgBouncer Transaction Pooler** (`port 6543`, `?pgbouncer=true&connection_limit=1&sslmode=require`) for Vercel runtime traffic; retain port `5432` only in `DIRECT_URL` for Prisma CLI migrations.
- **Current Blocker:** Local check confirmed `db.gfspzgdzvepnyoealdlr.supabase.co` failed DNS resolution in this local environment; test the IPv4 Supabase Pooler URL before deployment.

---

## 6. Authentication Compatibility

- **Cookies (`HttpOnly`, `SameSite=Lax`, `Secure`):**
  - Deploying Frontend and Backend behind the **same Vercel domain** (`/api/*` -> backend, `/*` -> frontend) guarantees same-origin cookie behavior (`SameSite=Lax`, `COOKIE_SECURE=true`) with existing `src/services/authService.ts` and `src/utils/apiClient.ts`.
  - Cross-domain deployment (`frontend.vercel.app` -> `backend.vercel.app` without rewrite/shared domain) would be blocked by `SameSite=Lax` on credentialed XHR mutations.
- **CSRF Verification (`backend/src/middleware/auth.ts`):**
  - State-changing requests inspect `Origin` and `Referer` against `CORS_ORIGIN`; set `CORS_ORIGIN` in Vercel production & preview env settings to match the deployed HTTPS URL(s).
- **Supabase Auth Unification Dependency:** Plan documented in `SUPABASE_AUTH_IMPLEMENTATION_PLAN.md`; pending user approval before migrating auth flows.

---

## 7. Required Vercel Configuration

- **Architecture Option A — Vercel Services (Beta, Single Project):**
  - Root `vercel.json` declares `"services": { "frontend": { "root": "." }, "backend": { "root": "backend", "entrypoint": "api/index.ts" } }` with top-level rewrites mapping `/api/(.*)` -> `backend` and `/(.*)` -> `frontend` (plus SPA catch-all `/(.*) -> /index.html` inside `frontend`). Preserves full route path `/api/*` matching `backend/src/app.ts`, atomic preview + prod deploys, and same-origin cookies.
- **Architecture Option B — Two Separate GA Vercel Projects + Frontend Rewrite:**
  - Project 1 (`backend/` root, zero Vite deps) hosts Express serverless handler cleanly with its own `package.json`.
  - Project 2 (`d:\New folder` root) hosts React + Vite static build and rewrites `/api/:path*` to the backend origin (or shares a custom domain via subdomain + `SameSite`/`CORS` setup).

---

## 8. Required Environment Variables (Names Only)

- **Vercel Backend Environment (Production / Preview — Encrypted):**
  - `NODE_ENV`
  - `DATABASE_URL`
  - `DIRECT_URL`
  - `JWT_SECRET`
  - `JWT_EXPIRES_IN`
  - `COOKIE_NAME`
  - `COOKIE_SECURE`
  - `CORS_ORIGIN`
  - *(When Supabase Auth Unification is enabled)* `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Vercel Frontend Environment:**
  - `VITE_API_BASE_URL` (empty for same-origin proxy/Services; explicit HTTPS URL only if separate origin)

---

## 9. Security Risks

| Finding | Severity | Mitigation |
| --- | :---: | --- |
| Missing `trust proxy` + per-isolate memory `express-rate-limit` on serverless | **HIGH** | Set `app.set('trust proxy', 1)` and enable **Vercel WAF Rate Limiting** rules on `/api/auth/login` & `/api/auth/forgot-password`. |
| `SameSite=Lax` cookie breakage if frontend/backend are separate domains | **HIGH** | Serve both behind one origin via Vercel Services or frontend `/api/(.*)` rewrite; set `COOKIE_SECURE=true` on HTTPS. |
| Exhausting PostgreSQL connections via direct port `5432` | **CRITICAL** | Enforce Supabase Transaction Pooler (`6543`, `?pgbouncer=true&connection_limit=1`) for `DATABASE_URL`. |
| `CORS_ORIGIN` left as `http://localhost:5173` in Vercel | **HIGH** | Configure production/preview HTTPS origin(s) in `CORS_ORIGIN` before going live. |
| Secret exposure in Vite build (`src/`) | **CRITICAL** | Keep `.gitignore` intact; never assign `VITE_` prefixes to DB URLs, JWT secrets, or Supabase service-role keys. |

---

## 10. Deployment Blockers

1. No `vercel.json` or serverless Express handler (`api/index.ts`) created yet.
2. Root vs `backend/` split `package.json` requires either Vercel Services (`Beta`) or dual-project Vercel configuration.
3. Production Supabase **PgBouncer Transaction Pooler** `DATABASE_URL` not yet verified live in this network environment.
4. `app.set('trust proxy', 1)` and Vercel-compatible `prisma generate` build hook not yet added.
5. Production `CORS_ORIGIN`, `COOKIE_SECURE=true`, and optional Supabase Auth unification env keys (`SUPABASE_*`) not yet configured in Vercel.

---

## 11. Exact Implementation Plan (Awaiting Approval)

1. Choose Vercel layout: **Vercel Services (Beta, single project)** vs **Two separate GA Vercel projects**.
2. Add thin Vercel Express entrypoint in `backend/` (reusing `createApp` + `getPrismaClient` without `app.listen` or `process.exit`), add `app.set('trust proxy', 1)`, and configure `prisma generate` in `backend/package.json`.
3. Create `vercel.json` with `/api/(.*)` backend routing and `/(.*) -> /index.html` SPA fallback.
4. Configure Vercel project environment variables (Transaction Pooler `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `COOKIE_SECURE=true`, production `CORS_ORIGIN`).
5. Validate with `vercel dev` / preview deployment, run end-to-end health, login cookie, RBAC, and DB query checks across all 8 roles, and enable Vercel WAF rate limits before production domain cutover.

---

## 12. Final Readiness Status

**NOT READY — PREPARATION & EXPLICIT APPROVAL REQUIRED** (Core Express & Vite codebases are cleanly structured for Vercel Functions + Vercel CDN with zero filesystem/WebSocket blockers, pending `vercel.json`, serverless handler wiring, PgBouncer pooler URL, `trust proxy`, and Vercel env setup).
