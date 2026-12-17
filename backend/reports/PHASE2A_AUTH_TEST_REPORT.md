# Bright Grid Global — Phase 2A: Authentication Test Report

**Test Suite:** `backend/tests/phase2aAuth.test.ts`, `backend/tests/passwordMigration.test.ts`, `backend/tests/foundation.test.ts` + Live Read-Only Supabase Probe  
**Execution Command:** `npm test` (`vitest run`) & `npx tsx --input-type=module -`  
**Overall Auth Test Status:** **PASS (`12/12` Vitest tests passed; live read-only Supabase probe passed)**

---

## 1. Test Cases & Observed Results

| # | Test Scenario | Test Source | Status | Observed Result |
| ---: | --- | --- | :---: | --- |
| 1 | Valid login with `$legacy-scrypt$` credentials | `phase2aAuth.test.ts` | **PASS** | `POST /api/auth/login` returns `200`, sets `HttpOnly` `bgg_v1_session` cookie, returns top-level `user` (`assignedRole: 'employee'`, no `passwordHash`), logs `LOGIN_SUCCESS` |
| 2 | Transparent upgrade to Argon2id + re-login | `phase2aAuth.test.ts`, `passwordMigration.test.ts` | **PASS** | Stored hash upgrades to `$argon2id$...` on first login; second login verifies directly via Argon2id (`200`) |
| 3 | Invalid password rejection (`401`) | `phase2aAuth.test.ts` | **PASS** | Returns `401`, does not leak `assignedRole`, logs `FAILED_INVALID_CREDENTIALS` |
| 4 | Role mismatch (`403`) after valid password check | `phase2aAuth.test.ts` | **PASS** | Returns `403` with `assignedRole: 'employee'` only when password is valid |
| 5 | `GET /api/auth/me` hydration (`userId`, `employeeId`, `roles`, `permissions`) | `phase2aAuth.test.ts` | **PASS** | Returns `200` with hydrated `user`, `roles: ['EMPLOYEE']`, and DB permissions |
| 6 | Expired JWT rejected (`401`) | `phase2aAuth.test.ts` | **PASS** | Returns `401` on expired JWT signature |
| 7 | Revoked DB session rejected (`401` even with valid JWT) | `phase2aAuth.test.ts` | **PASS** | Setting `revokedAt` or calling `/logout` immediately yields `401` on `/api/auth/me` |
| 8 | Expired DB session rejected (`401` even with valid JWT) | `phase2aAuth.test.ts` | **PASS** | Expired `sessions.expiresAt` immediately yields `401` on `/api/auth/me` |
| 9 | Live Supabase forged-session JWT rejected (`401`) | Live Supabase Read-Only Probe | **PASS** | Validly signed JWT referencing nonexistent UUID session queries Supabase `sessions` and returns `401 ("Session is invalid or has been revoked.")` |
| 10 | Inactive user (`isActive = false`) rejected (`401`) | `phase2aAuth.test.ts` | **PASS** | Rejected on both `POST /login` and `GET /me` (`401`) |
| 11 | Non-`ACTIVE` `AccountStatus` (`SUSPENDED` / `DEACTIVATED`) rejected (`401`) | `phase2aAuth.test.ts` | **PASS** | Rejected on both `POST /login` and `GET /me` (`401`) |
| 12 | Session list & UUID revoke (`200` / `404` / `422`) | `phase2aAuth.test.ts` | **PASS** | Non-UUID returns `422`; valid UUID revokes session (`200`), invalidates revoked cookie (`401`), repeat returns `404` |
| 13 | Password change revokes other active sessions | `phase2aAuth.test.ts` | **PASS** | `POST /change-password` keeps current session valid (`200`) and invalidates peer session (`401`) |
| 14 | Forgot password & login rate limiter (`429`) | `phase2aAuth.test.ts` | **PASS** | Writes `PASSWORD_RESET_REQUESTED` audit log; exceeding `max: 5` returns `429 RATE_LIMITED` |
| 15 | Live credential login write against production migrated Supabase accounts | — | **NOT TESTED** | Intentionally avoided modifying migrated Supabase `users.password_hash` / `sessions` during Phase 2A |
