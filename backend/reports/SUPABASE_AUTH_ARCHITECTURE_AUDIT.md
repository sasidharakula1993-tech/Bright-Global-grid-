# Bright Grid Global — Supabase Authentication Architecture Audit

**Date:** 2026-12-17  
**Mode:** Read-Only Pre-Implementation Audit (No DB writes, no auth mutations, no user creation)  
**Target Project:** `gfspzgdzvepnyoealdlr` (`https://gfspzgdzvepnyoealdlr.supabase.co`)

---

## 1. Current State Observed in Project & Supabase Dashboard

| Layer | Inspected Source | Current State | Gap vs. Supabase Auth Target |
| --- | --- | --- | --- |
| **Supabase Auth (`auth.users`)** | User screenshot (`supabase.com/dashboard/project/gfspzgdzvepnyoealdlr/auth/users`) | **0 users displayed** ("No users in your project") | Supabase Authentication → Users does not show any registered company accounts yet. |
| **PostgreSQL App Table (`public.users`)** | `backend/prisma/schema.prisma`, `STAGE3_STEP7_FINAL_VERIFICATION_REPORT.md` | `10` migrated company accounts using deterministic UUIDv5 PKs, `isActive`, `AccountStatus`, and `$legacy-scrypt$` hashes | No `supabase_auth_user_id` mapping column links `public.users` to `auth.users.id`. |
| **Employee & RBAC Graph** | `employees`, `roles` (`8`), `permissions` (`19`), `role_permissions` (`60`), `user_roles` (`10`) | All `10` users linked cleanly to `employees` (`0` orphans) and `user_roles` (`CEO=1, HR=1, FINANCE=1, PDO=1, MANAGER=2, TEAM_LEADER=2, EMPLOYEE=2, ADMIN=0`) | `ADMIN` currently has `0` seeded/migrated accounts (`ADMIN` bootstrap decision needed). |
| **Password Compatibility** | `backend/src/utils/password.ts`, `STAGE3_STEP6C_EXECUTION_REPORT.md` | Custom `$legacy-scrypt$<saltHex>$<hashHex>` verifier + lazy upgrade to Argon2id on login | Supabase GoTrue cannot import custom Node `scrypt` strings directly. |
| **Backend Auth Pipeline (Phase 2A)** | `backend/src/services/authService.ts`, `backend/src/middleware/auth.ts`, `backend/src/routes/v1/authRoutes.ts` | Issues self-signed HMAC JWT (`JWT_SECRET`) + stores `sha256(token)` in `public.sessions`, validates `HttpOnly` cookie, CSRF Origin/Referer, `isActive`, `status === 'ACTIVE'`, and RBAC permissions | Does not authenticate against or verify Supabase Auth (`auth.users`) tokens; relies solely on custom local password verification. |
| **Account Provisioning (Phase 2C)** | `backend/src/services/employeeProvisioningService.ts`, `hrRoutes.ts`, `adminRoutes.ts` | Writes `public.users` + `public.employees` + `user_roles` locally using Argon2id | Does not create users in Supabase Auth via Admin API. |
| **Environment & Packages** | `backend/package.json`, `backend/src/config/env.ts`, `backend/.env` | `.env` contains `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `COOKIE_*`, `CORS_ORIGIN`; `@supabase/supabase-js` is not installed | Missing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `@supabase/supabase-js` on the backend. |
| **Frontend Auth Client** | `src/services/authService.ts`, `src/types/auth.ts` | Calls `/api/auth/login`, `/api/auth/forgot-password` with `credentials: 'include'`, enforces `requestedRole === assignedRole` | Expects backend `/api/auth/*` contract (`{ user, message }` on login; `403 { assignedRole }` on role mismatch). |

---

## 2. Recommended Unified Architecture

**Decision:** Keep **Supabase Auth** (`@supabase/supabase-js` server-side + Supabase `auth.users`) as the **single credential & identity authority**, and keep **`public.users` + `employees` + `roles`/`permissions`** as the **company RBAC, HR, and status authority**, bridged behind the existing Express backend API contract so frontend dashboards remain unbroken.

### Request & Identity Flow
1. **Sign-In (`POST /api/auth/login`):**
   - Backend validates `email`, `password`, and `requestedRole` schema (`Zod`).
   - Backend authenticates credentials via Supabase Auth (`supabaseAuthClient.auth.signInWithPassword({ email, password })`).
   - Backend resolves `public.users` by `supabaseAuthUserId` (with fallback match on normalized lowercase `email` only if unlinked and explicitly pre-approved).
   - Backend enforces `user.isActive === true` and `user.status === 'ACTIVE'` BEFORE verifying role/issuing session.
   - Backend loads `userRoles` -> `rolePermissions` from PostgreSQL and rejects role elevation mismatch (`403 { assignedRole }`).
   - Backend sets an `HttpOnly`, `SameSite=Lax` cookie containing either the verified Supabase session token / bound backend session ID backed by `public.sessions` so logout, single-session revocation (`POST /api/auth/sessions/:sessionId/revoke`), and `GET /api/auth/sessions` keep working seamlessly.
2. **Protected Routes (`authenticate` middleware):**
   - Reads the `HttpOnly` cookie (or optional `Authorization: Bearer <supabase_access_token>` for service/API tests if enabled).
   - Verifies token authenticity via Supabase (`auth.getUser(accessToken)` or Supabase JWKS `jose` local verification + DB session revocation check in `public.sessions`).
   - Attaches `req.userAuth` (`userId` = `public.users.id`, `supabaseAuthUserId`, `employeeId`, `employeeCode`, `departmentId`, `roles`, `permissions`, `isPrivilegedRole`).
3. **No Dual / Conflicting Passwords:**
   - Once cut over to Supabase Auth, `public.users.passwordHash` is retired (never overwritten silently or exported, cleared only after explicit verified migration step) so users never have two conflicting passwords across systems.
