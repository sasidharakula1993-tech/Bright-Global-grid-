# Bright Grid Global — Phase 3 Frontend & Backend Integration Report

**Date:** 2026-12-17  
**Workspace:** `d:\New folder`  
**Status:** **PARTIALLY COMPLETE** (Centralized client, UUID/integer ID compatibility, configurable proxy & build/unit verification **PASS**; live end-to-end browser cutover to port `5000` with Supabase **NOT TESTED** because `db.gfspzgdzvepnyoealdlr.supabase.co` DNS failed in current environment and legacy port `4000` was intentionally preserved).

---

## 1. Changes Implemented

- Created centralized API transport `src/utils/apiClient.ts`:
  - Supports optional `VITE_API_BASE_URL` prefix via `buildApiUrl(path)` while defaulting to relative `/api/...` paths so existing Vite dev proxy routes cleanly.
  - Enforces `credentials: 'include'` on all requests for `HttpOnly` cookie session transmission.
  - Adds request timeouts via `AbortController` (`20000ms` default) returning structured `ApiClientError` (`status: 408`, `code: 'REQUEST_TIMEOUT'`).
  - Dispatches `SESSION_EXPIRED_EVENT` (`bgg:session-expired`) on `401` responses outside login endpoints.
  - Exports `EntityId = number | string` so frontend API clients work uniformly with both legacy SQLite integer IDs and Prisma/PostgreSQL UUID strings.
- Updated all 7 role API clients to use `apiRequest`, `buildApiUrl`, and `EntityId`:
  - `src/employee/services/employeeApi.ts`
  - `src/manager/services/managerApi.ts`
  - `src/teamLeader/services/teamLeaderApi.ts`
  - `src/hr/services/hrApi.ts`
  - `src/finance/services/financeApi.ts`
  - `src/pdo/services/pdoApi.ts`
  - `src/ceo/services/ceoApi.ts`
- Updated `vite.config.ts`:
  - Configured `server.proxy['/api'].target` via `process.env.VITE_API_PROXY_TARGET || 'http://localhost:4000'` so Port `4000` remains intact by default and switching to Port `5000` requires only `VITE_API_PROXY_TARGET=http://localhost:5000`.
  - Excluded `backend/**` from root `vitest` collection so frontend tests run cleanly without cross-workspace Prisma dependency mismatch.
  - Configured Rollup `manualChunks` (`vendor-react`, `vendor-icons`).

---

## 2. Verification Results

- Created `src/test/apiClient.test.ts` (3 tests verifying `buildApiUrl`, `401` event dispatch + `ApiClientError`, and UUID string `EntityId` compatibility across all 7 role API clients).
- Root `npm run build` (`tsc -b && vite build`): **PASS** (`✓ 1662 modules transformed`, built in `15.03s`, exit code `0`).
- Root `npm test` (`vitest run`): **PASS** — **19/19 test files, 50/50 tests passed**.

---

## 3. Remaining Cutover Prerequisite

- Keep legacy server on Port `4000` active until Supabase network/DNS resolution succeeds and live `POST /api/auth/login` + dashboard smoke checks against `backend/` on Port `5000` pass. Then set `VITE_API_PROXY_TARGET=http://localhost:5000` (or `VITE_API_BASE_URL`) to complete live cutover.
