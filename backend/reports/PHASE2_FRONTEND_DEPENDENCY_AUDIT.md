# Bright Grid Global — Phase 2: Frontend Dependency Audit Report

**Audit Type:** Read-Only Frontend API, Storage, Proxy & Type Contract Inspection  
**Frontend Stack:** React + Vite + TypeScript (`src/`, `vite.config.ts`)  
**Current Proxy Target:** `http://localhost:4000` (`vite.config.ts` lines `8-11`)  
**Port 5000 Cutover Status:** **NOT TESTED / PENDING** (`vite.config.ts` unchanged per safety rules)

---

## 1. Inspected Files

- `vite.config.ts`
- `src/App.tsx`
- `src/pages/LoginPage.tsx`
- `src/constants/roles.ts`
- `src/types/auth.ts`
- `src/services/authService.ts`
- `src/components/AccountSecurityPanel.tsx`
- `src/employee/services/employeeApi.ts` & `src/employee/types/employee.ts`
- `src/employee/modules/AttendanceWorkspaceModule.tsx`, `PayrollExpensesTravelModule.tsx`, `PeopleDocsAssetsModule.tsx`
- `src/teamLeader/services/teamLeaderApi.ts` & `src/teamLeader/types/teamLeader.ts`
- `src/teamLeader/modules/TlCommunicationDocsModule.tsx`, `TlOperationsReportsModule.tsx`
- `src/manager/services/managerApi.ts` & `src/manager/types/manager.ts`
- `src/manager/modules/MgrCommsReportsModule.tsx`
- `src/hr/services/hrApi.ts` & `src/hr/modules/HrGrowthDocsModule.tsx`
- `src/finance/services/financeApi.ts`
- `src/pdo/services/pdoApi.ts`
- `src/ceo/services/ceoApi.ts` & `src/ceo/CeoDashboard.tsx`
- `src/employee/EmployeeDashboard.tsx`

---

## 2. Existing Frontend API & Transport Architecture

### 2.1 Proxy & Base URL Configuration
- `vite.config.ts` (lines `6-13`) proxies all `/api` requests to `http://localhost:4000` with `changeOrigin: true`.
- **Zero hardcoded `:4000` URLs in `src/`:** Full scan of `src/` (excluding `src/test/`) confirmed `0` references to `4000`, `0` references to `5000` as a port/URL (only default UI form strings `'150000'`/`'25000'` containing substring `5000`), `0` `localStorage` calls, and `0` `sessionStorage` calls.
- **`VITE_API_BASE_URL` inconsistency:** Only `src/services/authService.ts` (line `9`) reads `import.meta.env.VITE_API_BASE_URL`. All `7` role `*Api.ts` clients, `src/App.tsx` (`/api/auth/me`), `src/components/AccountSecurityPanel.tsx`, and all `<a href="/api/...">` export/download links use bare relative `/api/...` paths.

### 2.2 Authentication & Session Lifecycle Dependencies
- **Session Boot (`src/App.tsx` line `32`):** Calls `fetch('/api/auth/me', { credentials: 'include' })` on mount, expecting `{ user: { assignedRole } }` (`200`) or unauthenticated (`401`). Redirects `/` or `/login` to `ROLE_MAP[role].dashboardPath` when valid, or forces `/dashboard/*` back to `/` when unauthenticated.
- **Login (`src/services/authService.ts` line `35`):** Sends `POST /api/auth/login` with `{ email, password, rememberMe, requestedRole }` and `credentials: 'include'`.
  - Expects `200` with `{ user: { id, name, email, assignedRole }, message }`.
  - Expects `401` with `{ message }` on invalid credentials.
  - Expects `403` with `{ assignedRole, message }` when `requestedRole !== user.assignedRole`.
- **Forgot Password (`src/services/authService.ts` line `145`):** Calls `POST /api/auth/forgot-password` with `{ email }`.
- **Shared Security Panel (`src/components/AccountSecurityPanel.tsx`) & Role Services:** Calls `GET /api/auth/sessions`, `POST /api/auth/change-password`, `POST /api/auth/sessions/:sessionId/revoke`, and `POST /api/auth/logout` with `credentials: 'include'`.

### 2.3 Dashboard Endpoint Inventory (`src/`)

| Frontend File | Endpoint Calls | Unique Endpoints | Direct Anchor/Window Downloads (`<a href>`) |
| --- | ---: | ---: | --- |
| `src/App.tsx` | 1 | 1 | — |
| `src/services/authService.ts` | 2 | 2 | — |
| `src/components/AccountSecurityPanel.tsx` | 3 | 3 | — |
| `src/employee/services/employeeApi.ts` | 76 | 65 | `AttendanceWorkspaceModule.tsx:251`, `PayrollExpensesTravelModule.tsx:98,523`, `PeopleDocsAssetsModule.tsx:329` |
| `src/teamLeader/services/teamLeaderApi.ts` | 52 | 41 | `TlCommunicationDocsModule.tsx:312`, `TlOperationsReportsModule.tsx:345,352` |
| `src/manager/services/managerApi.ts` | 42 | 37 | `MgrCommsReportsModule.tsx:86,93` |
| `src/hr/services/hrApi.ts` | 34 | 31 | `HrGrowthDocsModule.tsx:236,237` |
| `src/finance/services/financeApi.ts` | 23 | 22 | Uses `getExportUrl` helper (`/api/finance/reports/export`) |
| `src/pdo/services/pdoApi.ts` | 27 | 26 | Uses `getExportUrl` helper (`/api/pdo/reports/export`) |
| `src/ceo/services/ceoApi.ts` | 31 | 26 | Uses `getExportUrl` helper (`/api/ceo/reports/export`) |

---

## 3. Breaking Gaps & Required Changes for Future Port 5000 Integration

1. **CRITICAL — API Prefix Mismatch (`/api/*` vs `/api/v1/*`):**
   - Frontend uses `/api/auth/*`, `/api/employee/*`, `/api/team-leader/*`, `/api/manager/*`, `/api/hr/*`, `/api/finance/*`, `/api/pdo/*`, `/api/ceo/*` (including `<a href="/api/...">` tags).
   - `backend/src/app.ts` currently mounts `/api/v1` (`createV1Router`) and `/api/health`.
   - *Fix (Zero-Breakage):* Mount all Phase 2 routers under **both** `/api/*` and `/api/v1/*` in `backend/src/app.ts` so relative `/api/...` fetch calls and `<a href="/api/...">` downloads continue working seamlessly without rewriting 100+ frontend URLs.
2. **CRITICAL — `id` Data Type Migration (`number` vs PostgreSQL `UUID` string):**
   - Frontend TypeScript interfaces (`src/employee/types/employee.ts`, `src/teamLeader/types/teamLeader.ts`, `src/manager/types/manager.ts`, and inline method signatures in `*Api.ts`, e.g., `updateGoal(id: number, ...)`, `deleteGoal(id: number)`, `employeeId: number`) expect numeric SQLite IDs, whereas Supabase PostgreSQL rows use `UUID` strings (`@db.Uuid`).
   - *Impact:* At JS runtime, template literals like `` `/api/ceo/goals/${id}` `` and React `key={item.id}` work seamlessly with UUID strings **unless** frontend code runs `Number(id)` or `=== 0` or strict numeric comparisons (`typeof id === 'number'`).
   - *Required Audit/Update Before Cutover:* Update frontend TS param types (`id: string | number` or `string`) and audit any `Number(...)` casts in frontend `src/` modules when switching to port `5000`.
3. **HIGH — Error Response Envelope Alignment:**
   - Legacy `server/` returns `{ message: '...' }` on `4xx`/`5xx` (e.g., `src/components/AccountSecurityPanel.tsx:12` reads `body.message`).
   - New `backend/src/middleware/errorHandler.ts` returns `{ success: false, message: '...', error: { code, details } }`, which **does** preserve top-level `message`, keeping frontend error parsing compatible! However, `403` role-mismatch login responses MUST include top-level `assignedRole` (`authService.ts:78`), and `POST /api/auth/login` `200` must include top-level `user` (`authService.ts:98`) — not buried inside `data.user` unless `authService.ts` is updated.
4. **HIGH — Snake_Case vs CamelCase JSON Field Names:**
   - Legacy SQLite `SELECT *` queries return **snake_case** column names (`employee_code`, `full_name`, `department_name`, `attendance_date`, `total_work_minutes`, `is_read`, `ip_address`, `revoked_at`, etc.), and all frontend components and types (`EmployeeProfile`, `AccountSecurityPanel`, `*Module.tsx`) read snake_case fields!
   - Prisma queries return **camelCase** model properties (`employeeCode`, `fullName`, etc.)!
   - *Fix:* Ported `backend/` controllers/DTO mappers MUST serialize response objects in the exact snake_case / mixed shapes expected by existing frontend modules (or explicitly transform payloads before cutover).
5. **MEDIUM — `ADMIN` Role Missing from Frontend (`src/types/auth.ts`, `src/constants/roles.ts`, `src/App.tsx`):**
   - Frontend supports the 7 company roles (`employee`, `team_leader`, `hr`, `manager`, `finance`, `pdo`, `ceo`). An `ADMIN` portal/route can be added later if desired, or `ADMIN` logins must be handled gracefully rather than falling into `roleRecord not valid` (`authService.ts:102`).
6. **MEDIUM — Vite Proxy Cutover (`vite.config.ts`):**
   - Remains on `http://localhost:4000` until Phase 2 `backend/` routes pass end-to-end API + RBAC verification. Cutover requires changing only `target: 'http://localhost:5000'` in `vite.config.ts` (and keeping `CORS_ORIGIN=http://localhost:5173`).

---

## 4. Security Risks, Dependencies & Implementation Sequence

- **Security Risks:** `<a href="/api/.../export">` relies solely on browser HttpOnly cookie transport (`SameSite=Lax` allows top-level GET navigations to send cookies; ensure CSV/HTML exports escape HTML/CSV formulas and enforce strict backend role checks).
- **Dependencies:** Cookie compatibility (`bgg_session` vs `COOKIE_NAME=bgg_v1_session` — both work over `localhost` once frontend hits port `5000` and old `bgg_session` isn't required by port `5000`), exact JSON payload contracts (`assignedRole` lowercase in `/api/auth/login` and `/api/auth/me`).
- **Recommended Sequence:**
  1. Keep `vite.config.ts` on port `4000` during backend porting.
  2. Port `backend/` routes preserving exact `/api/...` paths and response shapes (`user`, `assignedRole`, snake_case DTO fields, UUID string IDs).
  3. Update frontend TypeScript `id` signatures (`number` -> `string | number`) and test against mocked & live port `5000`.
  4. Flip `vite.config.ts` proxy target `4000 -> 5000` and run full Vitest + browser end-to-end verification across all 7 roles.

## 5. Verification Status

- Frontend API calls, `<a href>` downloads, `localStorage`/`sessionStorage`, and `vite.config.ts` inspected: **PASS**
- Frontend running against Port `5000`: **NOT TESTED** (proxy intentionally remains on Port `4000`)
