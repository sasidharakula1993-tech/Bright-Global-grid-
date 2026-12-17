# Bright Grid Global — Phase 2B: Employee Dashboard API Report

**Router File:** `backend/src/routes/v1/employeeRoutes.ts`  
**Mount Paths:** `/api/employee/*` and `/api/v1/employee/*`  
**Authorization:** `authenticate` + `requireRole('EMPLOYEE')` + strict `employeeId === req.userAuth.employeeId` isolation  
**Status:** Implementation & Build **PASS** | Vitest API/RBAC Suite **PASS** | Live Supabase Execution **NOT TESTED** (local DNS resolution failure)

---

## 1. Ported Endpoints (`36` Self-Service Dashboard, Read, Export & Guard Routes)

- **Separation-of-Duties `403` Blocks:** `PUT /payroll/:id`, `POST /leaves/:id/approve`, `PUT /assets/:id`, and `RESTRICTED_HR_FIELDS` in `PUT /profile`.
- **Overview, Preferences & Search:** `GET /overview` (batched `Promise.all`, profile completion, `12` summary cards, `attendanceSeries`, `taskDistribution`, `widgets`, `preferences`), `PUT /preferences`, `GET /search`.
- **Attendance, Work & Leaves:** `GET /attendance` (`daily`/`weekly`/`monthly`/`all`), `GET /attendance/shifts`, `GET /attendance/export` (`sendSafeExport`), `GET /tasks`, `GET /projects`, `GET /work-reports`, `GET /leaves`, `GET /calendar`, `GET /meetings`. *(Note: Attendance/task/leave mutations continue in Phase 2C/2D scopes).*
- **Payroll, Expenses & Travel:** `GET /payroll`, `GET /payroll/:id/payslip-document` (`UuidParamSchema`, checks `record.employeeId === empId` -> `403`, HTML-escaped via `escapeHtml`), `GET /expenses`, `GET /expenses/export` (`sendSafeExport`), `GET /travel`.
- **Profile, Comms, Directory & Docs:** `GET/PUT /profile`, `GET /announcements`, `GET /messages` (**fixed legacy `'Engineering'` channel leak**: filters channel messages to `departmentId === req.userAuth.departmentId`), `GET /directory` (`SearchQuerySchema` paginated, privacy-filtered), `GET /documents`, `GET /documents/:id/download` (`UuidParamSchema`, checks `scope === 'Company' || doc.employeeId === empId` -> `403`).
- **Growth, Support, Notifications & Planner:** `GET /performance`, `GET /learning`, `GET /recognition`, `GET /assets`, `GET /it-requests`, `GET /lifecycle`, `GET /surveys`, `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `PUT /notifications/preferences`, `GET /support`, `GET /planner`.

## 2. Test Results
- `GET /api/employee/overview` (`200`), `GET /api/employee/payroll/:otherId/payslip-document` (`403` IDOR blocked), `GET /api/employee/documents/:otherPersonalId/download` (`403` IDOR blocked), `GET /api/employee/messages` (verified no `'Engineering'` leak), `GET /api/employee/payroll/100/payslip-document` (`422` UUID check): **PASS** (`phase2bDashboards.test.ts`).
- Live Supabase DB run: **NOT TESTED** (DNS offline).
