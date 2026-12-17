# Bright Grid Global — New User Provisioning Report

**Date:** 2026-12-17  
**Implemented Files:**
- `backend/src/services/employeeProvisioningService.ts`
- `backend/src/services/supabaseAuthClient.ts`
- `backend/src/routes/v1/hrRoutes.ts` (`POST /api/hr/employees`)
- `backend/src/routes/v1/adminRoutes.ts` (`POST /api/admin/employees`, `GET /api/admin/auth-users`, `POST /api/admin/employees/:id/deactivate`)

---

## 1. Workflow Implemented

1. **Authorization & RBAC Enforcement:**
   - Only `HR` (`employee.create`) or `ADMIN` (`employee.create` + `role.assign`) can invoke provisioning. Unauthenticated requests receive `401`; non-authorized roles receive `403`.
   - `assertCanAssignRole(actor.roles, role)` blocks `HR` from creating `ADMIN`, `CEO`, or any `isPrivileged` role (`403 Forbidden`). No self-registration or automatic `ADMIN` bootstrap exists.
2. **Duplicate Prevention:**
   - Case-insensitive email check against `public.users` + `employeeCode` / `workEmail` check against `employees` rejects duplicates (`409 Conflict`) before creating external Auth users.
3. **Supabase Auth Admin API Provisioning (`SUPABASE_SERVICE_ROLE_KEY` Backend-Only):**
   - `inviteOnly: true` calls `supabaseGateway.inviteUserByEmail(...)`, creating a `Pending` identity in Supabase Auth (`emailConfirmedAt = null`) and setting `User.status = 'PENDING_INVITATION'`.
   - Direct confirmation provisioning calls `supabaseGateway.createUser({ email, password, emailConfirm: true, ... })` and sets `User.status = 'ACTIVE'`.
   - `passwordHash` in `public.users` is stored as `null` when authenticated via Supabase Auth (`authProvider: 'email'`).
4. **Atomic DB Transaction + Compensating Rollback:**
   - `prisma.$transaction` creates `User`, `UserRole`, `Employee`, `EmployeeProbationRecord` (if `PROBATION`), initial `LeaveBalance` rows from `LeavePolicy`, `NotificationPreference`, and `AuditLog`.
   - If Prisma throws any error after Supabase Auth user creation, `catch` invokes `supabaseGateway.deleteUser(supabaseAuthUserId)` so no orphaned `auth.users` account remains.
5. **Deactivation & Admin Directory:**
   - `GET /api/admin/auth-users` (`ADMIN` only) returns safe linked directory view (`companyUserId`, `supabaseAuthUserId`, `email`, `provider`, `confirmationStatus: 'Confirmed' | 'Pending'`, `assignedRole`, `lastSignInAt`).
   - `POST /api/admin/employees/:id/deactivate` blocks self-deactivation (`403`), sets `isActive: false` + `status: 'DEACTIVATED'`, revokes sessions, logs `ADMIN_EMPLOYEE_DEACTIVATED`, and calls `supabaseGateway.banUser(supabaseAuthUserId)`.
