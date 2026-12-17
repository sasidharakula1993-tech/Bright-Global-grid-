# Bright Grid Global — Supabase Authentication Implementation Plan

**Date:** 2026-12-17  
**Gate Status:** **AWAITING EXPLICIT USER APPROVAL** (No DB writes, no packages installed, no auth accounts created yet)

---

## 1. Prerequisites Requiring User Action / Approval

1. **Dependencies (`backend/`):** Approve installing `@supabase/supabase-js` inside `backend/`.
2. **Backend Environment (`backend/.env`):** User configures locally (never commit or share in chat):
   - `SUPABASE_URL="https://gfspzgdzvepnyoealdlr.supabase.co"`
   - `SUPABASE_ANON_KEY="<project-anon-key>"`
   - `SUPABASE_SERVICE_ROLE_KEY="<project-service-role-key>"`
   - Confirm IPv4/network reachability to Supabase (`Session Pooler` `DATABASE_URL` + HTTPS `gfspzgdzvepnyoealdlr.supabase.co`).
3. **Migration Policy Approval for the 10 Existing Users:**
   - Choose confirmation mode: `email_confirm: true` + `recovery` links (**Confirmed**) OR `inviteUserByEmail` (**Pending** until first activation).
   - Confirm whether to provision `1` bootstrap `ADMIN` account (currently `0` in `user_roles`).

---

## 2. Step-by-Step Execution Roadmap (After Approval)

### Step 1 — Environment & Schema Preparation
- Extend `backend/src/config/env.ts` & `backend/.env.example` with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Create Prisma migration adding `supabase_auth_user_id` (`@unique @db.Uuid`), `auth_provider`, and `email_confirmed_at` on `public.users`.
- Validate & apply migration to Supabase PostgreSQL (`prisma migrate deploy` / reviewed SQL).

### Step 2 — Supabase Admin & Auth Client Layer
- Create `backend/src/services/supabaseAuthClient.ts`:
  - Exposes backend-only `supabaseAdmin` (`SUPABASE_SERVICE_ROLE_KEY`, `persistSession: false`, `autoRefreshToken: false`) and `supabasePublic` (`SUPABASE_ANON_KEY`).
  - Validates startup env safely without printing keys.

### Step 3 — Existing 10-User Account Linking Script (Dry-Run First)
- Build `backend/scripts/link-existing-users-to-supabase-auth.ts`:
  - `--dry-run` (default): compares `public.users` (`10` accounts) vs Supabase `auth.users` (`listUsers`), checks duplicate/orphan risks, prints sanitized linking plan.
  - `--execute --confirm-link-users`: creates/links each user via Supabase Admin API, populates `public.users.supabase_auth_user_id`, generates recovery/invite links, writes `AuditLog`, and verifies Supabase **Authentication → Users** displays all `10` company users (`Email`, `UID`, `Provider=Email`, `Status`).

### Step 4 — Refactor Backend Auth & Provisioning (`authService`, `auth`, `employeeProvisioningService`)
- Update `backend/src/services/authService.ts` + `middleware/auth.ts`:
  - Login verifies email/password via `supabasePublic.auth.signInWithPassword`, enforces `public.users` status (`ACTIVE`) + DB RBAC + requested role check, binds session row in `public.sessions`, and issues `HttpOnly` cookie.
  - Protected routes verify Supabase token validity + active `public.sessions` + DB RBAC.
  - `/forgot-password` triggers `supabasePublic.auth.resetPasswordForEmail(...)`; `/change-password` updates Supabase password via verified session/admin API and revokes other sessions.
  - `/logout` revokes `public.sessions` and Supabase session cleanly.
- Update `backend/src/services/employeeProvisioningService.ts`:
  - Provisions Supabase Auth user (`inviteUserByEmail` or `createUser`) -> links `supabaseAuthUserId` in `public.users` inside Prisma `$transaction` -> compensating delete on failure.
- Update `backend/src/routes/v1/adminRoutes.ts`:
  - Add `GET /api/admin/auth-users` (authorized `ADMIN` view of email, Supabase UUID, provider, confirmation status, role).
  - Sync `POST /api/admin/employees/:id/deactivate` to ban the user in Supabase Auth as well.

### Step 5 — Automated & Live Verification
- Run full test suite (mocked Supabase Admin/Auth client + security regression cases covering all 11 required checks: account linking, new user creation, duplicate email prevention, UUID mapping, email verification & password reset, login/logout, invalid/expired tokens, suspended/deactivated accounts, RBAC preservation, unauthorized creation, `ADMIN`/`CEO` privilege guards).
- Perform live verification against `https://gfspzgdzvepnyoealdlr.supabase.co` and confirm all users appear in Supabase **Authentication → Users**.
