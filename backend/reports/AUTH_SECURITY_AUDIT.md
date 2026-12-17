# Bright Grid Global — Supabase Authentication Security Audit

**Date:** 2026-12-17  
**Scope:** Identity provider unification, session lifecycle, RBAC, secrets handling, and attack-surface analysis

---

## 1. Threat Model & Control Matrix

| Risk ID | Threat / Vulnerability | Severity | Planned Mitigation Control |
| --- | --- | :---: | --- |
| **AUTH-01** | Frontend exposes `SUPABASE_SERVICE_ROLE_KEY` or bypasses backend RBAC via direct Supabase REST calls | **CRITICAL** | Keep `SUPABASE_SERVICE_ROLE_KEY` strictly in `backend/.env` (`EnvSchema` backend-only). Never place `VITE_SUPABASE_*` keys with write/admin access in `src/`. Continue routing auth through Express `/api/auth/*`. |
| **AUTH-02** | Role elevation at login (`EMPLOYEE` selects `CEO` card) or self-assigned metadata tampering | **CRITICAL** | Ignore `user_metadata` for authorization; store role & permission graph strictly in PostgreSQL `user_roles` -> `role_permissions`. Enforce `requestedRole` check on backend `POST /api/auth/login` (`403` on mismatch). |
| **AUTH-03** | `HR` creates `ADMIN` or `CEO` Supabase user via provisioning API | **CRITICAL** | Keep `assertCanAssignRole(actor.roles, targetRole)` before calling `supabase.auth.admin.createUser` / `inviteUserByEmail` so `HR` receives `403`. |
| **AUTH-04** | Deactivated or suspended employee still holds a valid Supabase JWT until natural expiry (`1h`) | **HIGH** | Retain `public.sessions` check + `user.isActive && user.status === 'ACTIVE'` DB check inside `authenticate` middleware on EVERY request, AND call `supabase.auth.admin.updateUserById(..., { ban_duration })` upon deactivation. |
| **AUTH-05** | Conflicting dual passwords (`public.users.passwordHash` vs `auth.users`) | **HIGH** | Retire local password verification (`public.users.passwordHash` cleared after verified migration) once Supabase Auth cutover is approved. Single IdP verification only. |
| **AUTH-06** | Duplicate or mismatched email accounts (`auth.users` vs `public.users`) | **HIGH** | Normalize all emails `.trim().toLowerCase()`, enforce `@unique` on `public.users.supabaseAuthUserId`, run pre-migration collision audit, and reject `409 Conflict` if email exists in either store. |
| **AUTH-07** | Orphan `auth.users` created when PostgreSQL `$transaction` fails during employee onboarding | **MEDIUM** | Implement compensating `supabase.auth.admin.deleteUser(createdId)` inside `catch` block if Prisma transaction aborts. |
| **AUTH-08** | Brute-force login / forgot-password abuse | **HIGH** | Keep Express `authRateLimiter` (`rateLimit`), Helmet headers, strict CORS allowlist (`CORS_ORIGIN`), CSRF Origin/Referer checks on state-changing cookie requests, and Zod input validation. |
| **AUTH-09** | Leaking legacy scrypt hashes or Supabase admin errors | **HIGH** | Never query or return `passwordHash` in API responses or logs; sanitize third-party Supabase errors into safe domain error messages. |
| **AUTH-10** | Direct SQL writes to Supabase internal `auth.*` schemas breaking GoTrue triggers/invariants | **CRITICAL** | Explicitly forbidden. All identity creation, confirmation, recovery, and ban actions must go through Supabase Auth Admin API (`@supabase/supabase-js`). |
