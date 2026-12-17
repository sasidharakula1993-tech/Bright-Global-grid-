# Bright Grid Global — New User Supabase Auth Provisioning Plan

**Date:** 2026-12-17  
**Mode:** Planning Only — Requires Explicit User Approval Before Implementation

---

## 1. Current Gap in Phase 2C Provisioning

Currently, `backend/src/services/employeeProvisioningService.ts` (`POST /api/hr/employees` and `POST /api/admin/employees`) inserts directly into `public.users` and `public.employees` using local Argon2id hashes, without registering the account in Supabase Auth (`auth.users`). As a result, newly created employees would not appear under **Supabase → Authentication → Users**.

---

## 2. Target Server-Side Provisioning Workflow

New users **must never** self-register on the public login page. All account creation flows run exclusively on the backend using `SUPABASE_SERVICE_ROLE_KEY` (never exposed to `src/`):

### Flow A — Invitation Flow (Status: `Pending` until user sets password)
1. Authorized `HR` (`employee.create`) or `ADMIN` (`employee.create` + `role.assign`) submits employee profile + department + role.
2. **Backend Validation & Guards:**
   - Zod validates email, employee code, department UUID, designation, role.
   - `assertCanAssignRole(actor.roles, targetRole)` enforces **strict escalation block**: `HR` gets `403` when requesting `ADMIN`, `CEO`, or any `isPrivileged` role.
   - Check both `public.users` (case-insensitive email) and `supabase.auth.admin` for duplicates -> reject with `409 Conflict` cleanly before writes.
3. **Create Supabase Auth Identity:**
   - Call `supabase.auth.admin.inviteUserByEmail(email, { data: { full_name, employee_code }, redirectTo })` (or `createUser` with `email_confirm: false`).
   - Supabase creates the user with a UUID in `auth.users` and sets confirmation status to **Pending**.
4. **Atomic Company Profile Transaction (`prisma.$transaction`):**
   - Create `public.users` with `supabaseAuthUserId: authUser.id`, `passwordHash: null`, `status: 'PENDING_INVITATION'`, `isActive: true`, `authProvider: 'email'`.
   - Create `UserRole`, `Employee`, `EmployeeProbationRecord` (if `PROBATION`), `LeaveBalance`, `NotificationPreference`, and `AuditLog` (`EMPLOYEE_PROVISIONED_SUPABASE_INVITE`).
   - **Compensating Rollback:** If the PostgreSQL Prisma transaction fails after Supabase user creation, backend immediately calls `supabase.auth.admin.deleteUser(authUser.id)` so no orphaned `auth.users` account remains!
5. **Activation Webhook / Confirmation Sync:**
   - Once the employee completes email confirmation + password setup (`POST /api/auth/activate` or first verified Supabase sign-in), backend updates `public.users.status = 'ACTIVE'` and `email_confirmed_at = now()`.

### Flow B — Admin Direct Provisioning (Status: `Confirmed` immediately)
- For pre-verified enterprise onboarding (`ADMIN`-initiated or explicit confirmation flag):
  - Calls `supabase.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, employee_code }, app_metadata: { assigned_role } })`.
  - Saves `public.users` with `status: 'ACTIVE'`, `supabaseAuthUserId: authUser.id`, `emailConfirmedAt: new Date()`, and audit-logs `ADMIN_PROVISIONED_CONFIRMED_USER`.

---

## 3. Admin User Directory View & Status Control

- Add `GET /api/admin/auth-users` (`requireRole('ADMIN')`, `requirePermission('employee.read', 'audit.read')`):
  - Fetches live confirmation/last-sign-in metadata from Supabase Admin API (`listUsers`) joined safely on `supabaseAuthUserId` with `public.users`, `employees`, and `user_roles`.
  - Returns safe DTO only: `{ id, supabaseAuthUserId, email, provider, confirmationStatus: 'Confirmed' | 'Pending', accountStatus, assignedRole, employeeCode, fullName, lastSignInAt }`.
  - Never returns tokens, secrets, or password hashes.
- **Deactivation (`POST /api/admin/employees/:id/deactivate`):**
  - Blocks self-deactivation (`403`).
  - Sets `public.users.isActive = false`, `status = 'DEACTIVATED'`, `Employee.employmentStatus = 'TERMINATED'`, revokes `public.sessions`, and bans the Supabase Auth identity (`supabase.auth.admin.updateUserById(supabaseAuthUserId, { ban_duration: '876000h' })` + `signOut` global revocation) so deactivated employees cannot log in even directly against Supabase GoTrue!
