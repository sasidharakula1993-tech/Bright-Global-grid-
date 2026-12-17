# Bright Grid Global — Vercel Deployment Readiness Audit

**Date:** 2026-12-17  
**Workspace:** `d:\New folder`  
**Audit Type:** Strictly Read-Only Pre-Deployment Audit (No files modified, no deploy executed, no DB/DNS changes)

---

## 1. Current Architecture

- **Frontend (`d:\New folder`):** React `19.0.0` + Vite `6.x` + TypeScript (`npm run build` outputs `dist/`). Uses `src/utils/apiClient.ts` (`VITE_API_BASE_URL` optional; relative `/api/*` by default) and `vite.config.ts` dev proxy (`VITE_API_PROXY_TARGET || 'http://localhost:4000'`).
- **Legacy Server (`d:\New folder\server\`):** Express + SQLite (`sql.js`) on Port `4000` (kept untouched during migration).
- **Target Backend (`d:\New folder\backend\`):** Express `4.21.2` + TypeScript (`NodeNext` ESM) + Prisma ORM `6.5.0` + `@node-rs/argon2` + JWT `HttpOnly` cookie sessions (`backend/src/server.ts` invokes `app.listen()`, while `backend/src/app.ts` exports stateless `createApp()`).
- **Database:** Supabase PostgreSQL (`db.gfspzgdzvepnyoealdlr.supabase.co`).

---

## 2. Frontend Compatibility with Vercel

- **Status:** **COMPATIBLE (minor SPA rewrite config required)**
- Static Vite output (`dist/`) deploys cleanly to Vercel CDN with `npm run build` (`tsc -b && vite build`).
- **Gap:** Deep links (`/dashboard/employee`, `/dashboard/ceo`, etc.) require a catch-all SPA rewrite (`/(.*) -> /index.html`) in `vercel.json` so refreshes do not return Vercel `404`.
- **Bundle note:** Current main chunk `dist/assets/index-*.js` is `737.21 kB` (>500 kB Vite warning; functional, though lazy-loading role dashboards is recommended later).

---

## 3. Backend Compatibility with Vercel Functions

- **Status:** **COMPATIBLE AFTER CONFIGURATION ADJUSTMENTS (NOT READY AS-IS)**
- **Favorable Traits Observed in `backend/src/`:**
  - `backend/src/app.ts` cleanly separates Express app creation (`createApp`) from TCP port binding (`backend/src/server.ts`).
  - Zero local disk uploads (`multer` / `fs.writeFile`), zero WebSockets (`ws` / `socket.io`), and zero long-running background daemons (`setInterval` / worker loops). Document uploads store metadata in PostgreSQL, and CSV/HTML exports stream inline with `sendSafeExport` (`backend/src/utils/exportSecurity.ts`).
  - `express.json({ limit: '1mb' })` sits safely within Vercel Functions' **4.5 MB** request/response payload cap, and CRUD/reporting endpoints execute well inside Vercel Fluid Compute's **300s** default timeout.
- **Blocking Gaps / Serverless Limitations:**
  1. **No Vercel Entrypoint or `vercel.json`:** `d:\New folder\vercel.json` does not exist. `backend/src/server.ts` calls `app.listen(env.PORT)` and `process.exit(1)` on startup failure, which cannot act directly as a Vercel Function handler.
  2. **Split `package.json` Dependency Graph:** Express, `@prisma/client`, and `@node-rs/argon2` live in `backend/package.json`, while Vite lives in root `package.json`. Root single-directory deployment without **Vercel Services** (currently Beta) or a dedicated workspace/project configuration will miss `backend/node_modules`.
  3. **In-Memory Rate Limiting (`express-rate-limit`):** Both global (`300 / 15m`) and auth (`20 / 60s`) limiters use per-isolate memory; across horizontally scaled Vercel Functions, counters do not share state cleanly. Additionally, `app.set('trust proxy', 1)` is missing in `backend/src/app.ts` for `X-Forwarded-For` behind Vercel edge proxies.
  4. **Native Binaries (`@node-rs/argon2` + Prisma Engine):** Require build-time `prisma generate` on Vercel's Linux build container and verification that native binaries stay within the 250 MB unzipped bundle limit.

---

## 4. Prisma and Supabase Compatibility

- **Pooler Requirement:** `backend/.env.example` configures `DATABASE_URL` and `DIRECT_URL` using direct port `5432`. In serverless Vercel Functions, direct port `5432` connections exhaust PostgreSQL slots under concurrent load. Production **must** use Supabase **Transaction Pooler** (`port 6543`, `?pgbouncer=true&connection_limit=1`) for `DATABASE_URL`, reserving `DIRECT_URL` (`5432`) for migrations.
- **Singleton & Schema:** `backend/src/config/prisma.ts` reuses `singletonClient` per warm isolate; `backend/prisma/schema.prisma` must run `prisma generate` during Vercel build (`postinstall` or `vercel-build`).
- **Connectivity Note:** Current workstation network check showed `db.gfspzgdzvepnyoealdlr.supabase.co` failed DNS resolution locally; verify Supavisor Pooler host (`*.pooler.supabase.com:6543`) before deploying.

---

## 5. Environment Variables Required (Names Only)

- **Backend Secret / Server Variables:** `NODE_ENV`, `DATABASE_URL` (Transaction Pooler), `DIRECT_URL` (Direct/Session for migrations), `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_NAME`, `COOKIE_SECURE`, `CORS_ORIGIN` (+ `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` once Supabase Auth unification is approved).
- **Frontend Variables:** `VITE_API_BASE_URL` (leave empty if using same-origin `/api/*` rewrites).

---

## 6. Security Risks Identified

1. **Cross-Origin Cookie Failure (`SameSite=Lax`):** Hosting frontend and backend on different origins (`vercel.app` vs separate backend domain) breaks `POST`/`PATCH`/`DELETE` credentialed requests under `sameSite: 'lax'`. Same-origin `/api/(.*)` routing avoids loosening to `SameSite=None`.
2. **Cookie Secure Flag & Origin Allowlist:** `COOKIE_SECURE` must be `'true'` on HTTPS; `CORS_ORIGIN` must explicitly list exact deployed HTTPS origins without wildcards, matching CSRF Origin/Referer verification in `backend/src/middleware/auth.ts`.
3. **Ephemeral In-Memory Auth Rate Limiter:** Relying solely on in-memory `express-rate-limit` in serverless functions weakens brute-force defense; pair with **Vercel WAF Rate Limiting** or distributed store.
4. **Secret Isolation:** `.gitignore` properly ignores `.env` and `backend/.env*`; never prefix backend keys with `VITE_`.

---

## 7. Required Configuration Changes (Before Deployment)

1. Add serverless Express export wrapper (exporting `createApp({ env, prisma })` safely without `app.listen` or `process.exit`) + `app.set('trust proxy', 1)`.
2. Add `vercel.json` defining frontend SPA fallback + `/api/*` routing.
3. Add `prisma generate` to backend build (`postinstall` or `vercel-build`) and verify Linux target binaries + `@node-rs/argon2` tracing.
4. Switch production `DATABASE_URL` to Supabase PgBouncer Transaction Pooler (`6543`) with `?pgbouncer=true&connection_limit=1`, set `COOKIE_SECURE=true`, and configure exact `CORS_ORIGIN`.

---

## 8. Recommended Deployment Architecture

1. **Primary Recommendation (Full-Stack Single Domain on Vercel):**
   - **Option 1A — Vercel Services (Beta) in One Project:** Configure root `vercel.json` `services` with `frontend` (`root: "."`) and `backend` (`root: "backend"`), top-level rewrites `/api/(.*) -> backend` and `/(.*) -> frontend`, plus service SPA rewrite `/(.*) -> /index.html`. Preserves **same origin** so `HttpOnly` + `SameSite=Lax` + CSRF Origin checks work seamlessly out of the box. *(Note: Vercel Services is currently in Beta.)*
   - **Option 1B — Dedicated Backend Project + Frontend Project with Reverse-Proxy Rewrite (GA Alternative):** Deploy `backend/` as its own GA Vercel Project (Express entrypoint) and `root` Vite SPA as its own GA Vercel Project, or proxy `/api/*` through custom domain routing under one root domain (`app.<domain>` + `/api/*` rewrite or `api.<domain>` with cookie/CORS hardening).
   - **Database:** Supabase PostgreSQL via PgBouncer Transaction Pooler (`DATABASE_URL`).
   - **Edge Security:** Enable Vercel WAF rate limiting on `/api/auth/login` and `/api/auth/forgot-password`.
2. **Alternative (If Traditional Stateful Express Hosting Preferred Later):** Host `backend/` on a persistent Node container platform (Render/Railway/Fly) behind `VITE_API_BASE_URL`, keeping stateful in-memory rate limits and avoiding serverless cold starts—while still keeping frontend on Vercel CDN.

---

## 9. Blockers and Unresolved Phases

- Missing `vercel.json` and serverless backend entrypoint.
- `DATABASE_URL` currently targets Direct port `5432` (and `db.gfspzgdzvepnyoealdlr.supabase.co` failed local DNS resolution).
- Missing `app.set('trust proxy', 1)` and distributed/WAF rate limiting for serverless isolates.
- Supabase Auth Unification (Audit Phase awaiting approval) & live Port `5000` / Supabase integration test remain pending.

---

## 10. Final Readiness Status

**NOT READY FOR DEPLOYMENT — PREPARATION REQUIRED** (Architecture is cleanly serverless-compatible in principle, but requires `vercel.json`, serverless Express export, PgBouncer pooler `DATABASE_URL`, `trust proxy`, `prisma generate` build wiring, and production HTTPS cookie/CORS env configuration before deploying).
