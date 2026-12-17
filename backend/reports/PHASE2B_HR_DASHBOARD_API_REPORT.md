# Bright Grid Global — Phase 2B: HR Dashboard API Report

**Router File:** `backend/src/routes/v1/hrRoutes.ts`  
**Mount Paths:** `/api/hr/*` and `/api/v1/hr/*`  
**Authorization:** `authenticate` + `requireRole('HR')` + explicit `requirePermission(...)`  
**Status:** Implementation & Build **PASS** | Vitest API/RBAC Suite **PASS** | Live Supabase Execution **NOT TESTED** (local DNS resolution failure)

---

## 1. Ported Endpoints (`34` Routes)

- **Separation-of-Duties `403` Blocks:** `POST /payroll/execute-payment`, `PUT /payroll/:id`.
- **Overview & Search:** `GET /overview` (`employee.read`, `report.view` — 12 summary cards, `deptHeadcount`, `pipeline`, `notifications`), `GET /search` (`SearchQuerySchema`).
- **Recruitment:** `GET /recruitment`, `POST /recruitment/jobs`, `POST /recruitment/candidates`, `PATCH /recruitment/candidates/:id` (`UuidParamSchema`).
- **Employee Directory & Records:** `GET /employees` (`SearchQuerySchema` with `page`/`limit` pagination), `GET /employees/:id` (`UuidParamSchema`), `PUT /employees/:id` (`UuidParamSchema`, `employee.update` — **explicitly blocks HR from modifying `employmentStatus` on privileged `ADMIN` or `CEO` accounts (`403`)**, writes `DesignationHistory`, `EmployeeProbationRecord`, `AuditLog` in `$transaction`).
- **Lifecycle, Attendance & Leaves:** `GET /lifecycle`, `POST /lifecycle/onboarding`, `PATCH /lifecycle/offboarding/:id` (`404` check), `GET /attendance` (`attendance.read`), `POST /attendance/corrections/:id/review` (self-approval blocked `403`), `GET /leaves`, `POST /leaves/policies`, `POST /leaves/:id/review` (`leave.approve`, self-approval blocked `403`, updates `LeaveBalance` inside `$transaction`).
- **Payroll Coordination, Performance, Training, Docs, Engagement, Export & Self:** `GET/POST /payroll-coordination`, `GET/POST /performance(/cycles)`, `GET/POST /training(/courses)`, `GET/POST /documents`, `GET /engagement`, `POST /engagement/announcements`, `POST /engagement/surveys`, `GET /reports/export` (`sendSafeExport`), `GET /notifications`, `PATCH /notifications/:id/read`, `GET /profile`.

> **Phase 2C Boundary Note:** HR/Admin account creation (`POST /employees`) is deferred to **Phase 2C (Employee Management API Porting)** as planned, without creating any ADMIN accounts or altering role mappings.

## 2. Test Results
- `GET /api/hr/overview` (`200`), `GET /api/hr/employees/42` (`422` UUID check), `GET /api/hr/employees?page=0` (`422`), `POST /api/hr/payroll/execute-payment` (`403`), `PUT /api/hr/employees/:ceoId` status change (`403`), `GET /api/hr/overview` unauthenticated (`401`): **PASS** (`phase2bDashboards.test.ts`).
- Live Supabase DB run: **NOT TESTED** (DNS offline).
