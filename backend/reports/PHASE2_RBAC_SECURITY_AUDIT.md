# Bright Grid Global — Phase 2: RBAC & Security Audit Report

**Audit Type:** Read-Only RBAC, Permission Matrix & Vulnerability Inspection  
**Database RBAC Baseline (Verified in Stage 7):** `8` Roles | `19` Permissions | `60` Role-Permission Mappings | `10` Assigned `user_roles`

---

## 1. Inspected Files

- `backend/prisma/seed.ts`
- `backend/prisma/schema.prisma` (`Role`, `Permission`, `RolePermission`, `UserRole`, `Team`, `ManagerDepartment`)
- `backend/src/middleware/auth.ts`
- `server/middleware/auth.ts`
- `server/routes/authRoutes.ts`
- `server/routes/ceoRoutes.ts`, `hrRoutes.ts`, `financeRoutes.ts`, `pdoRoutes.ts`, `managerRoutes.ts`, `teamLeaderRoutes.ts`, `attendanceRoutes.ts`, `workRoutes.ts`, `leaveCalendarRoutes.ts`, `financeServicesRoutes.ts`, `peopleCommsRoutes.ts`, `growthSupportRoutes.ts`
- `src/App.tsx`, `src/constants/roles.ts`, `src/services/authService.ts`

---

## 2. Verified 8-Role & 19-Permission Matrix (`60` Mappings)

Confirmed against `backend/prisma/seed.ts` and live PostgreSQL Stage 7 `roleDist`:

| Role | `is_privileged` | Seeded Users (Stage 7) | Mapping Count | Assigned Permission Keys |
| --- | :---: | ---: | ---: | --- |
| `ADMIN` | `true` | `0` | `19` | All 19 keys (`employee.create/read/update/deactivate`, `role.assign`, `attendance.read/update`, `leave.create/approve`, `task.create/assign/update`, `payroll.read/manage`, `expense.manage`, `project.manage`, `report.view`, `audit.read`, `system.manage`) |
| `CEO` | `true` | `1` | `7` | `employee.read`, `attendance.read`, `leave.approve`, `project.manage`, `payroll.read`, `report.view`, `audit.read` |
| `HR` | `false` | `1` | `7` | `employee.create`, `employee.read`, `employee.update`, `attendance.read`, `leave.create`, `leave.approve`, `report.view` |
| `FINANCE` | `false` | `1` | `5` | `employee.read`, `payroll.read`, `payroll.manage`, `expense.manage`, `report.view` |
| `PDO` | `false` | `1` | `5` | `project.manage`, `task.create`, `task.assign`, `task.update`, `report.view` |
| `MANAGER` | `false` | `2` | `8` | `employee.read`, `attendance.read`, `leave.approve`, `task.create`, `task.assign`, `task.update`, `project.manage`, `report.view` |
| `TEAM_LEADER` | `false` | `2` | `6` | `employee.read`, `attendance.read`, `task.create`, `task.assign`, `task.update`, `report.view` |
| `EMPLOYEE` | `false` | `2` | `3` | `attendance.update`, `leave.create`, `task.update` |

**Total:** `19 + 7 + 7 + 5 + 5 + 8 + 6 + 3 = 60` role-permission mappings across `8` roles and `19` permission keys (`0` orphan `user_roles`, `0` users without `employee`).

---

## 3. Existing RBAC Controls & Strengths

1. **Dedicated Middleware Per Portal (`server/middleware/auth.ts`):** Every route group mounts `router.use(require<Role>)` enforcing both `req.auth.role === '<role>'` AND non-null `req.auth.employeeId`.
2. **Backend-Enforced Login Role Check:** `server/routes/authRoutes.ts` (`POST /login`) treats `requestedRole` strictly as a requested target portal and verifies `user.role === requestedRole` from the database (`403` `BLOCKED_ROLE_MISMATCH` otherwise).
3. **Explicit Separation-of-Duties `403` Blocks:**
   - Employee: `PUT /payroll/:id`, `POST /leaves/:id/approve`, `PUT /assets/:id`, and `RESTRICTED_HR_FIELDS` in `PUT /profile`.
   - Team Leader: `PUT /payroll/:id`, `PUT /employees/:id/designation`, `PUT /attendance/:id`, `PUT /resources/assets/:id`, plus `RESTRICTED_HR_FIELDS` in `PUT /profile`.
   - Manager: `GET /payroll`, `PUT /payroll/:id`, `POST /accounts`, `PUT /attendance/:id`, plus `RESTRICTED_PROFILE_FIELDS` in `PUT /profile`.
   - HR: `POST /payroll/execute-payment`, `PUT /payroll/:id`, self-approval blocks in `POST /attendance/corrections/:id/review` and `POST /leaves/:id/review`.
   - PDO: `POST /proposals/:id/approve`, `POST /budget-requests/:id/approve`, `POST /roles/assign`.
   - CEO: `POST /finance/execute-payment` (cannot directly trigger Finance disbursements).
4. **Scoped Team & Department Helpers:** `getAuthorizedTeamScope` (Team Leader) and `getAuthorizedManagerScope` (Manager) filter queries to assigned teams/departments and check per-team/department delegation flags (`can_approve_leaves`, `can_approve_attendance_corrections`, `can_create_projects`, `can_view_project_budgets`).
5. **PII Filtering in Directory & Manager/CEO Views:** `GET /api/employee/directory` obeys `privacy_show_phone` / `privacy_show_email` and omits `personal_email`, `dob`, `address`, and emergency contacts; Manager/CEO employee lists exclude personal banking, private phone, address, and individual salaries.

---

## 4. Security Findings, Missing Permission Checks & Vulnerabilities

### 4.1 Direct Object Access (IDOR) & Missing Scope Checks
1. **HIGH — IDOR in `teamLeaderRoutes.ts` (`POST /meetings/:meetingId/action-items`, L1536):** Does not verify that `:meetingId` belongs to a meeting created by or involving the Team Leader (`meetings.organizer_employee_id` or `meeting_participants`) before inserting into `meeting_action_items` with `scope.teamIds[0]`.
2. **HIGH — Missing Object Ownership Checks in `ceoRoutes.ts` (`PATCH /goals/:id`, `DELETE /goals/:id`, `PATCH /risks/issue/:id`) & `hrRoutes.ts` (`PATCH /lifecycle/offboarding/:id`):** While CEO/HR are company-wide roles, `DELETE /goals/:id`, `PATCH /risks/issue/:id`, and `PATCH /lifecycle/offboarding/:id` execute `UPDATE`/`DELETE` without verifying `404` existence (`res.json({ ok: true })` silently succeeds on nonexistent IDs) or valid state transitions.
3. **MEDIUM — Unchecked `scope.teamIds[0]` / `scope.departmentIds[0]` Fallback:** In `teamLeaderRoutes.ts` (`L1552`, `L1587`, etc.) and `managerRoutes.ts` (`L1464`), if a newly created Team Leader or Manager has `0` assigned teams/departments yet, `[0]` is `undefined` -> runtime constraint error or null insert.
4. **MEDIUM — Employee `GET /documents` & `POST /documents/:id/acknowledge` (`peopleCommsRoutes.ts` L248, L307):** Correctly restricts `scope = 'Personal'` to `employee_id = empId`, while allowing `scope = 'Company'` for all employees. When porting, ensure `scope` cannot be forged by employees on `POST /documents` (hardcoded `'Personal'` in L279 — good, preserve this!) and ensure `scope = 'Personal'` is strictly isolated from `'HR'` / `'Team'` docs if added later.
5. **MEDIUM — Employee `GET /messages` (`peopleCommsRoutes.ts` L143):** Hardcodes `OR m.channel_name = 'Engineering'` for ALL employees regardless of department! Non-Engineering employees can read Engineering channel messages. Must scope channel visibility to `m.department_id = req.auth!.departmentId` or explicit channel membership.

### 4.2 Privilege Escalation & `is_privileged` Risks
6. **CRITICAL (Design Requirement for Phase 2) — Missing `ADMIN` vs `HR` Account Creation Guard:** Currently no account-creation endpoint exists in `backend/` or `server/`. When implementing `employee.create` for `HR` and `ADMIN`:
   - `HR` has `employee.create` and `employee.update` but does **not** have `role.assign` or `system.manage`.
   - Backend must strictly reject any `HR` attempt to create or promote a user into privileged roles (`Role.isPrivileged === true`, i.e., `ADMIN` or `CEO`) or assign roles beyond `HR`'s allowed standard roles (`403 Forbidden`).
   - Only `ADMIN` (holding `role.assign` + `system.manage`) may assign `ADMIN`/`CEO` or modify `users.is_active` / `employee.deactivate` (`employee.deactivate` is exclusively on `ADMIN`, NOT `HR`!).
7. **HIGH — Dual Source of Truth (`users.role` string vs `user_roles` table):** `users.role` is a legacy varchar column (`employee`, `ceo`, etc.) while `user_roles` holds the normalized RBAC join (`ADMIN`, `CEO`, etc.). If Phase 2 checks only `users.role` OR lets an update change `users.role` without `user_roles`, RBAC can drift or be bypassed.
   - *Fix:* Resolve `roles` and `permissions` solely from `user_roles -> role_permissions -> permissions` at request/auth time, and treat `users.role` strictly as a server-managed lowercase mirror updated inside the same `$transaction`.
8. **HIGH — `is_privileged` Enforcement in `CEO` vs `FINANCE` / `HR`:**
   - Note `CEO` has `is_privileged = true` in `roles`, **yet has only 7 permissions** (does **NOT** have `payroll.manage`, `expense.manage`, `employee.create`, `employee.deactivate`, `role.assign`, `system.manage`).
   - Never treat `is_privileged = true` as a wildcard bypass in `requirePermissions()`! Check explicit permission keys (`requirePermissions(...)`) AND explicit role checks (`requireRoles(...)`), preserving CEO separation of duties (e.g., CEO cannot execute Finance payments or create/deactivate user accounts).
9. **MEDIUM — `HR` Modifying Privileged User Records (`hrRoutes.ts` `PUT /employees/:id`):** Legacy HR can alter `department_id`, `designation`, `grade`, and `employment_status` of **any** employee row, including the CEO or Finance head, without restriction. Protect `ADMIN` and `CEO` employment status changes or restrict to `ADMIN`/`CEO` governance.

### 4.3 Input Validation & Output Escaping Risks
10. **HIGH — Unescaped HTML/CSV Report Exports:** `ceoRoutes.ts`, `hrRoutes.ts`, `financeRoutes.ts`, `pdoRoutes.ts`, `managerRoutes.ts`, `teamLeaderRoutes.ts`, and `attendanceRoutes.ts` interpolate DB fields and query parameters (`kind`, `payee_name`, `full_name`, `title`) directly into HTML (`format=html`) and CSV (`format=csv`) without HTML entity escaping (stored/reflected XSS when opened in browser) or CSV formula-prefix escaping (`=`, `+`, `-`, `@`).
11. **MEDIUM — Missing `requirePermissions` on Existing `backend/src/middleware/auth.ts` Token Staleness:** As noted in the Auth Audit, `req.userAuth.permissions` is baked into the stateless JWT (`12h`) and not re-checked against PostgreSQL `sessions` / `user_roles` / `users.isActive`.

---

## 5. Dependencies & Recommended Implementation Sequence

- **Dependencies:** `User`, `Role`, `Permission`, `RolePermission`, `UserRole`, `Employee`, `Team`, `ManagerDepartment`, `Session`, `AuditLog` in `backend/prisma/schema.prisma`.
- **Sequence:**
  1. Refactor `backend/src/middleware/auth.ts` to validate active DB `Session` + `User.isActive` + `AccountStatus.ACTIVE` and load `UserRole` + `RolePermission` + `Employee` scope cleanly.
  2. Enforce explicit `requireRoles` + `requirePermissions` on every route module (e.g., `CEO` routes require `CEO` + relevant permission keys; `HR` employee create rejects `isPrivileged` roles).
  3. Add strict `z.string().uuid()` param validation (`validateParams`) and `404`/ownership assertions on all `:id` handlers, fixing `POST /meetings/:meetingId/action-items` IDOR and `Engineering` channel leak.
  4. Implement shared HTML-escaping and CSV-formula-sanitization helpers for all `/reports/export` and `/export` endpoints.
  5. Write positive and negative (`401`/`403`) Supertest suites for all 8 roles before cutover.

---

## 6. Verification Status

| Check | Status | Evidence |
| --- | :---: | --- |
| 8 Roles / 19 Permissions / 60 Mappings parity in Supabase | **PASS** | Verified in Stage 7 (`roleDist` & `rbacCheck`) and `backend/prisma/seed.ts` |
| Static RBAC audit of all 14 legacy route files | **PASS** | Inspected `server/middleware/auth.ts` and `server/routes/*.ts` (`290` routes) |
| Live negative RBAC tests against Port `5000` APIs | **NOT TESTED** | Domain routes not yet ported to `backend/` |
