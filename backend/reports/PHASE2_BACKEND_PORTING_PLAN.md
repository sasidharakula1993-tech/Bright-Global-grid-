# Bright Grid Global — Phase 2: Backend Porting Plan (Port 5000 / Prisma + Supabase)

**Audit Type:** Architecture & Implementation Roadmap (No Code Written Yet)  
**Target Stack:** Node.js + Express + Prisma (`6.5.0`/`6.19.3`) + Supabase PostgreSQL (`17.12`) + Zod + JWT HttpOnly Cookie + DB Session Verification  
**Database Status:** Stage 6C & Stage 7 **PASS** (`113` tables, `308` baseline rows across `99` parity tables, `8` roles, `19` permissions, `60` mappings, `10` `user_roles`, `10/10` `$legacy-scrypt$` credentials)

---

## 1. Inspected Files

- `backend/package.json`, `backend/tsconfig.json`, `backend/src/app.ts`, `backend/src/server.ts`
- `backend/src/config/env.ts`, `backend/src/config/prisma.ts`
- `backend/src/middleware/auth.ts`, `backend/src/middleware/validate.ts`, `backend/src/middleware/errorHandler.ts`
- `backend/src/routes/healthRoutes.ts`, `backend/src/routes/v1/index.ts`
- `backend/src/utils/errors.ts`, `backend/src/utils/password.ts`
- `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`
- All `14` legacy `server/routes/*.ts` files & `server/middleware/auth.ts`

---

## 2. New Backend Readiness Assessment

| Component | Current State (`backend/`) | Readiness | Gap to Address in Phase 2 |
| --- | --- | :---: | --- |
| Express Shell (`app.ts`, `server.ts`) | Helmet, CORS, global rate limit, JSON parser (`1mb`), cookie-parser, `/api/health`, `/api/v1` | **PASS** | Mount `/api/*` compatibility prefix alongside `/api/v1/*`; add strict auth login rate limiter |
| Config & DB (`env.ts`, `prisma.ts`) | Zod env check, live Supabase PostgreSQL probe (`SELECT 1` healthy) | **PASS** | Use `env.COOKIE_SECURE`, `env.JWT_SECRET`, support `7d` (`rememberMe`) vs `12h` |
| Error Handling & Zod (`errorHandler.ts`, `validate.ts`, `errors.ts`) | Typed `AppError`, `ZodError` (`422`), Prisma `P2002`/`P2025`/`P2003` mapping | **PASS** | Ensure legacy `400` validation expectations in frontend/tests or consistent `err.message` handling work cleanly |
| Password Crypto (`password.ts`) | `verifyAndUpgradePassword` (`$legacy-scrypt$` -> Argon2id) | **PASS** | Wire DB persistence of `upgradedHash` on first login |
| Auth Middleware (`middleware/auth.ts`) | Stateless JWT check + `requireRoles` + `requirePermissions` | **NEEDS UPGRADE** | Add PostgreSQL `Session` + `User.isActive` + `AccountStatus.ACTIVE` check, live `user_roles` / `role_permissions` + `Employee` hydration, and stricter CSRF handling |
| Domain & Auth Routes (`routes/v1/`) | Only `/health` exists | **NOT TESTED / MISSING** | Port `7` auth routes + `283` role routes (`7` portals) + `ADMIN`/HR account creation |

---

## 3. Proposed Route & Middleware Architecture (`backend/src/`)

### 3.1 Proposed Folder Layout
```text
backend/src/
├── middleware/
│   ├── auth.ts                 # DB-backed session + JWT verification, Role & Permission guards
│   ├── rateLimiters.ts         # Tight auth login/reset rate limiter
│   ├── validate.ts             # Existing body/query/params Zod validators (add UuidParamSchema)
│   └── errorHandler.ts
├── services/
│   ├── authService.ts          # Login (scrypt->Argon2id upgrade), logout, sessions, password change
│   ├── auditService.ts         # Centralized audit_logs & attendance_audit_logs writers
│   ├── scopeService.ts         # getAuthorizedTeamScope, getAuthorizedManagerScope, PDO assignments
│   └── exportService.ts        # Safe HTML-escaped & CSV-formula-sanitized export builders
├── mappers/
│   └── legacyDto.ts            # Explicit snake_case DTO serializers preserving frontend contracts
└── routes/v1/
    ├── index.ts                # Mounts health, auth, employee, team-leader, manager, hr, finance, pdo, ceo, admin
    ├── authRoutes.ts           # /auth/* (7 routes)
    ├── employee/               # dashboard, attendance, work, leaves/calendar, payroll/expenses, comms/docs, growth/support (79 routes)
    ├── teamLeaderRoutes.ts     # /team-leader/* (54 routes)
    ├── managerRoutes.ts        # /manager/* (43 routes)
    ├── hrRoutes.ts             # /hr/* (34 routes + employee account creation)
    ├── financeRoutes.ts        # /finance/* (19 routes)
    ├── pdoRoutes.ts            # /pdo/* (26 routes)
    ├── ceoRoutes.ts            # /ceo/* (28 routes)
    └── adminRoutes.ts          # /admin/* (users, role assignment, audit logs, system governance)
```

### 3.2 Critical Architectural Decisions Before Coding
1. **Mount Both `/api/*` and `/api/v1/*`:** Keep `/api/v1/*` as the versioned namespace AND mount the exact same sub-routers at `/api/*` in `backend/src/app.ts` so existing frontend `fetch('/api/...')` and `<a href="/api/...">` downloads require zero URL rewrites.
2. **Authoritative Prisma Models = The 99 Migrated Tables:** Query `AttendanceRecord`, `AttendanceCorrection`, `Document`, `LeavePolicy`, `LeaveRequest` (`leave_applications`), `PayrollRecord`, `DepartmentDetail`, etc. Do **not** switch reads/writes to the 10 empty normalized Phase-1 tables (`attendance`, `payroll`, `leave_types`, etc.) without an approved data migration.
3. **UUID Route Params Everywhere:** Replace all `Number(req.params.id)` parses with `validateParams(z.object({ id: z.string().uuid() }))` (or `id: 'all' | UUID` for `/notifications/:id/read`), returning `422`/`400` cleanly on malformed IDs instead of Prisma `P2023` crashes.
4. **Prisma Enum Normalization Boundary:** PostgreSQL enums (`AccountStatus`, `EmploymentStatus`, `AttendanceStatus`, `AdjustmentStatus`, `LeaveStatus`, `TaskPriority`, `TaskStatus`, `ProjectStatus`, `ReportStatus`, `PayrollStatus`, `ExpenseStatus`) use `UPPER_SNAKE_CASE`, while the frontend UI sends/displays Title Case strings (`'In Progress'`, `'Approved'`, `'High'`, `'Completed'`). Add a shared bidirectional enum mapper (`toPrismaEnum` / `fromPrismaEnum`) in `mappers/legacyDto.ts`.
5. **Hybrid JWT + DB Session Revocation:** Sign JWT with `{ sub: user.id, sessionId }`, store `tokenHash = SHA-256(jwt)` in `sessions`, and verify `Session.revokedAt === null && Session.expiresAt > now && User.isActive && User.status === 'ACTIVE'` in `authenticate`. Populate `req.userAuth` with `roles`, `permissions`, `employeeId`, `employeeCode`, `departmentId`, `fullName` from PostgreSQL.
6. **Privilege Escalation Prevention:** Resolve `roles`/`permissions` strictly from `user_roles -> role_permissions -> permissions`. Reject `HR` (`employee.create`) attempts to assign `ADMIN`, `CEO`, or any role with `isPrivileged = true` (`403`). Restrict `employee.deactivate` and `role.assign` to `ADMIN`. Never treat `CEO.isPrivileged = true` as a bypass for `requirePermissions(...)`.

---

## 4. Recommended Porting & Cutover Sequence

| Step | Scope | Key Deliverables & Gates |
| --- | --- | --- |
| **Phase 2A** | Auth, DB Session Middleware & Shared Helpers | Upgrade `middleware/auth.ts`, build `authService.ts`, `auditService.ts`, `exportService.ts`, `legacyDto.ts`, port 7 `/auth/*` routes + positive/negative Supertest suite (`scrypt` -> `Argon2id` live DB test) |
| **Phase 2B** | Employee Portal (`79` routes) | Port 7 employee route modules, fix `Engineering` channel leak, enforce UUID validation + `RESTRICTED_HR_FIELDS` + snake_case DTO parity |
| **Phase 2C** | Team Leader (`54`) & Manager (`43`) | Port hierarchical scopes (`getAuthorizedTeamScope`, `getAuthorizedManagerScope`), fix `POST /meetings/:meetingId/action-items` IDOR, guard empty `teamIds[0]`/`departmentIds[0]` |
| **Phase 2D** | HR (`34` + provisioning), Finance (`19`), Admin (`ADMIN` endpoints) | Port HR/Finance workflows, add guarded HR vs Admin account creation (`isPrivileged` block for HR), protect `CEO`/`ADMIN` records in `PUT /hr/employees/:id`, wrap payroll cycle advances in `prisma.$transaction` |
| **Phase 2E** | PDO (`26`) & CEO (`28`) + Security Hardening | Port PDO & CEO endpoints, enforce `404` checks + XSS/CSV escaping on all `/reports/export` routes |
| **Phase 2F** | Full Verification & Port `5000` Cutover | Run 8-role RBAC positive & negative integration tests, update frontend `id` TS types, decide delta-sync strategy for the `3` newer SQLite runtime rows (`311` vs `308`), switch `vite.config.ts` proxy `4000 -> 5000`, verify all dashboards in live browser |

---

## 5. Risks & Dependencies

- **SQLite vs PostgreSQL Data Delta (`3` rows):** Live `server/data/brightgrid.sqlite` currently has `311` rows (`+1 session`, `+1 login_history`, `+1 audit_logs`) vs Supabase `308`-row backup baseline. Users will simply re-authenticate on port `5000` (setting `bgg_v1_session`) upon cutover, or delta audit rows can be ignored/reconciled explicitly.
- **Database Schema Compatibility:** Some legacy tables (e.g., `notifications`, `tasks`) may store snake_case fields in Prisma with `@map(...)`; verify each ported route against `backend/prisma/schema.prisma` field types (`Decimal` vs `Float`, `DateTime` vs `String`).

## 6. Verification Status

| Component | Status | Notes |
| --- | :---: | --- |
| `backend/` Foundation & Health Probe (`/api/health`, `/api/v1/health`) | **PASS** | `npm test` (`5/5`) + live Supabase `200` probe verified in Stage 7 |
| Prisma Schema (`113` models) & Live Migrated Data (`308` rows, `8` roles) | **PASS** | Verified in Stage 7 |
| Port 5000 Auth & 7 Role Dashboard Endpoints | **NOT TESTED** | Pending user approval to start Phase 2A implementation |
