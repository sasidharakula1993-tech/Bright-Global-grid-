# Bright Grid Global — Phase 2: Authentication Audit Report

**Audit Type:** Read-Only Architecture & Security Inspection  
**Legacy Server:** Express + SQLite (`server/`, Port `4000`)  
**New Backend:** Node.js + Express + Prisma + Supabase PostgreSQL (`backend/`, Port `5000`)  
**Overall Auth Readiness Status:** Legacy SQLite Auth **PASS** (existing tests/runtime) | Port 5000 Auth API **NOT TESTED / MISSING** (routes not yet ported) | Password Migration Crypto **PASS** (unit tests)

---

## 1. Inspected Files

- `server/app.ts`
- `server/middleware/auth.ts`
- `server/routes/authRoutes.ts`
- `server/utils/crypto.ts`
- `backend/src/app.ts`
- `backend/src/config/env.ts`
- `backend/src/middleware/auth.ts`
- `backend/src/utils/password.ts`
- `backend/src/routes/v1/index.ts`
- `backend/prisma/schema.prisma` (`User`, `Role`, `UserRole`, `RolePermission`, `Permission`, `Session`, `LoginHistory`, `AuditLog`)
- `backend/tests/passwordMigration.test.ts`
- `backend/tests/foundation.test.ts`
- `src/services/authService.ts`
- `src/components/AccountSecurityPanel.tsx`

---

## 2. Existing Functionality

### 2.1 Legacy Authentication (`server/routes/authRoutes.ts`, `server/middleware/auth.ts`)
1. **Login (`POST /api/auth/login`):**
   - Rate-limited in-memory via sliding-window map (`30` requests / `60,000ms` per IP, returns `429`).
   - Requires non-empty `email` (lowercased/trimmed) and `password`.
   - Validates optional `requestedRole` against `VALID_ROLES` (`employee`, `team_leader`, `hr`, `manager`, `finance`, `pdo`, `ceo`).
   - Queries `users` by `lower(email)`. Rejects missing user, inactive (`!user.is_active`), or bad password (`crypto.scryptSync(password, salt, 64)` + `crypto.timingSafeEqual`) with `401` and logs `FAILED_INVALID_CREDENTIALS` to `login_history`.
   - Enforces requested-role match (`requestedRole && user.role !== requestedRole` -> `403`, logs `BLOCKED_ROLE_MISMATCH` to `login_history`, returns `assignedRole` + denial message).
   - Creates `sessions` row (`id = crypto.randomUUID()`, `token_hash = SHA-256(rawToken)` where `rawToken` is `32` random bytes hex), logs `SUCCESS` to `login_history`, writes `LOGIN_SUCCESS` to `audit_logs`.
   - Sets HttpOnly `SameSite=Lax` cookie `bgg_session` (`path: '/'`, `maxAge`: `7d` if `rememberMe`, else `12h`).
2. **Current Session (`GET /api/auth/me`):**
   - Protected by `requireAuth`: parses cookie `bgg_session`, hashes with SHA-256, joins `sessions` + `users` + `employees`, verifies `!session.revoked_at`, `Boolean(session.is_active)`, and `expires_at > now`.
   - Returns `{ user: { id, employeeId, employeeCode, name, email, assignedRole } }`.
3. **Logout (`POST /api/auth/logout`):**
   - Reads cookie `bgg_session`, sets `sessions.revoked_at = nowIso()` where `token_hash = SHA-256(rawToken)`, clears cookie `bgg_session`.
4. **Forgot Password (`POST /api/auth/forgot-password`):**
   - Validates email format (`email.includes('@')`), writes `PASSWORD_RESET_REQUESTED` to `audit_logs`, returns generic non-enumerating message noting SMTP integration is pending.
5. **Change Password (`POST /api/auth/change-password`):**
   - Protected by `requireAuth`. Requires `currentPassword` and `newPassword.length >= 8`.
   - Verifies `currentPassword` via `verifyPassword`, generates new scrypt salt+hash, updates `users`, logs `PASSWORD_CHANGED` in `audit_logs`.
6. **Session Management (`GET /api/auth/sessions`, `POST /api/auth/sessions/:sessionId/revoke`):**
   - Protected by `requireAuth`. Lists latest `20` sessions and `20` `login_history` rows for `req.auth.userId`, returns `currentSessionId`, `mfaEnabled`, and marks `isCurrent`.
   - Revokes only sessions matching `id = targetId AND user_id = auth.userId AND revoked_at IS NULL` (`404` if unmatched).

### 2.2 New Backend Auth Building Blocks (`backend/src/`)
- **`backend/src/utils/password.ts`:** Implements `encodeLegacyScryptCredential(saltHex, hashHex)`, `hashPasswordArgon2id` (`@node-rs/argon2`, `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), and `verifyAndUpgradePassword`. All `10/10` migrated Supabase users currently hold `$legacy-scrypt$<saltHex>$<hashHex>` and will transparently signal `needsUpgradeToArgon2id: true` on first valid login.
- **`backend/src/middleware/auth.ts`:** Provides `authenticate`, `requireRoles(...allowedRoles)`, and `requirePermissions(...requiredPerms)` verifying JWT signed with `env.JWT_SECRET` from cookie `env.COOKIE_NAME` (`bgg_v1_session`) and enforcing Origin check for non-GET/HEAD/OPTIONS requests when `Origin` header is present.
- **`backend/src/config/env.ts`:** Validates `JWT_SECRET` (`>= 32` chars), `JWT_EXPIRES_IN` (default `'12h'`), `COOKIE_NAME` (`'bgg_v1_session'`), `COOKIE_SECURE`, `CORS_ORIGIN`.

---

## 3. Missing Functionality (New Backend Port 5000)

1. **No Auth Routes Mounted in `backend/`:** `backend/src/routes/v1/index.ts` mounts `/health` only. Missing `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`, `/api/auth/forgot-password`, `/api/auth/change-password`, `/api/auth/sessions`, and `/api/auth/sessions/:sessionId/revoke`.
2. **Legacy `/api/auth/*` Path Prefix Missing in `backend/src/app.ts`:** `backend/src/app.ts` mounts `/api/v1`, whereas frontend calls `/api/auth/*` directly.
3. **No DB Session / User Active Re-Validation in `backend/src/middleware/auth.ts`:** `authenticate` verifies the JWT signature and claims only; it does not check PostgreSQL `sessions.revokedAt`, `sessions.expiresAt`, `users.isActive`, or `users.status` (`AccountStatus`), nor does it hydrate `employeeId`, `employeeCode`, `departmentId`, and `fullName` from `employees`.
4. **No `ADMIN` Role Support in Auth Flow:** `server/routes/authRoutes.ts` (`VALID_ROLES`) and `src/constants/roles.ts` exclude `ADMIN`, even though PostgreSQL `roles` seeds `ADMIN`.
5. **Account Status (`AccountStatus`) & `rememberMe` TTL Handling:** `backend/src/config/env.ts` has a single `JWT_EXPIRES_IN=12h` and does not differentiate `rememberMe` (`7d` vs `12h`), nor does `authenticate` enforce `users.status === 'ACTIVE'`.
6. **Password Invitation Flow (`password_invitations`):** Schema table exists in PostgreSQL (`0` rows), but no invite/activation route exists yet.

---

## 4. Security Risks

1. **HIGH — Stateless JWT Revocation Bypass in `backend/src/middleware/auth.ts`:** Because `authenticate` trusts the signed JWT without querying `sessions` or `users`, calling `POST /logout`, `POST /sessions/:sessionId/revoke`, or deactivating a user (`isActive = false` / `status = DEACTIVATED`) will **not** invalidate existing cookies until JWT `exp` (`12h`).
   - *Mitigation:* Store a session row in `sessions` on login (`id`, `userId`, `tokenHash = SHA-256(jwtOrOpaqueId)`), include `sessionId` in JWT, and verify `session.revokedAt === null && session.expiresAt > now && user.isActive && user.status === 'ACTIVE'` inside `authenticate` (with optional short-TTL in-memory cache invalidated on logout/revoke/deactivation).
2. **MEDIUM — CSRF Origin Check Skips Missing `Origin` Header:** `backend/src/middleware/auth.ts` line 45 checks `if (origin && !options.allowedOrigins.includes(origin))`. Requests without an `Origin` header bypass this check (relying solely on `SameSite=Lax`).
   - *Mitigation:* Require `Origin` or matching `Referer` on browser state-changing requests (while allowing non-cookie automated supertest/CLI only when explicitly handled or enforcing `SameSite=Lax` + JSON `Content-Type` verification).
3. **MEDIUM — In-Memory Auth Rate Limiter in Legacy Server & Broad Global Limiter in New Backend:** Legacy `rateBuckets` resets on restart and grows unboundedly; new `backend/src/app.ts` uses `max: 300` per `15` min globally, which is too permissive for `/api/auth/login` credential stuffing.
   - *Mitigation:* Mount a dedicated tighter rate limiter on `/api/auth/login` and `/api/auth/forgot-password` (e.g., `15-30` req/min per IP + email lockout/throttling).
4. **MEDIUM — Legacy Weak Password Policy & Missing Session Invalidation on Password Change:** `change-password` only checks `length >= 8` (no complexity check) and does **not** revoke other active sessions after password change.
   - *Mitigation:* Revoke other sessions (`id != currentSessionId`) on password change and require strong password rules via Zod.
5. **LOW — Error Code Leakage vs Status Parity:** Legacy auth exposes `403` `assignedRole` on role mismatch (intentional per Login UI flow in `src/services/authService.ts` lines 78-86). Preserve exact contract for UX compatibility only when credentials already verified valid (`401` happens before `403` role mismatch check!).
6. **LOW — `forgot-password` SMTP Not Integrated:** Currently audit-only stub; does not dispatch real reset tokens or emails.

---

## 5. Dependencies

- `@prisma/client` (`6.5.0`) -> `User`, `Role`, `UserRole`, `RolePermission`, `Permission`, `Session`, `LoginHistory`, `AuditLog`, `Employee`
- `@node-rs/argon2` (`2.0.2`) -> Argon2id hashing & verification
- `jsonwebtoken` (`9.0.2`) -> JWT signing/verification
- `cookie-parser` (`1.4.7`), `cors` (`2.8.5`), `helmet` (`8.0.0`), `express-rate-limit` (`7.5.0`), `zod` (`3.24.2`)
- Frontend consumers: `src/App.tsx` (`/api/auth/me`), `src/services/authService.ts` (`/api/auth/login`, `/api/auth/forgot-password`), `src/components/AccountSecurityPanel.tsx` & all 7 `*Api.ts` clients (`/api/auth/logout`, `/api/auth/sessions`, `/api/auth/sessions/:id/revoke`, `/api/auth/change-password`).

---

## 6. Recommended Implementation Sequence

1. Upgrade `backend/src/middleware/auth.ts` to look up `sessions` (`revokedAt`, `expiresAt`), `users` (`isActive`, `status`), `userRoles -> rolePermissions -> permissions`, and `employees` (`id`, `employeeCode`, `departmentId`, `fullName`) on each authenticated request.
2. Implement `backend/src/services/authService.ts` using Prisma `$transaction`:
   - `verifyAndUpgradePassword` (`$legacy-scrypt$` -> Argon2id transparent upgrade on first valid login).
   - Authoritative RBAC resolution from `user_roles` -> `role_permissions` -> `permissions` (ignoring `requestedRole` for authorization).
   - `sessions` + `login_history` + `audit_logs` persistence; `COOKIE_NAME` (`bgg_v1_session`) HttpOnly `SameSite=Lax` cookie with `7d` (`rememberMe`) vs `12h`.
3. Create `backend/src/routes/v1/authRoutes.ts` with Zod schemas for all 7 endpoints (`/login`, `/me`, `/logout`, `/forgot-password`, `/change-password`, `/sessions`, `/sessions/:sessionId/revoke`), mounting under both `/api/auth` and `/api/v1/auth`.
4. Add unit + Supertest integration tests against PostgreSQL/mocked Prisma covering legacy scrypt upgrade, role mismatch (`403`), invalid creds (`401`), session revocation invalidating subsequent `/me` (`401`), inactive user blocking (`401`), and CSRF Origin checks.

---

## 7. Verification Status

| Check / Component | Status | Evidence |
| --- | :---: | --- |
| Legacy auth inspection (`server/routes/authRoutes.ts`, `server/middleware/auth.ts`, `server/utils/crypto.ts`) | **PASS** | Code inspected directly; `308`-row baseline + `10` active `$legacy-scrypt$` users verified in Stage 7 |
| Legacy-scrypt-to-Argon2id upgrade utility (`backend/src/utils/password.ts`) | **PASS** | `backend/tests/passwordMigration.test.ts` (`2/2` tests passed in Stage 7 `npm test`) |
| JWT & Zod middleware foundation (`backend/src/middleware/auth.ts`) | **PASS** | `backend/tests/foundation.test.ts` (`3/3` tests passed in Stage 7 `npm test`) |
| New Backend `/api/auth/*` endpoints on Port `5000` | **NOT TESTED** | Endpoints do not exist yet in `backend/src/` |
