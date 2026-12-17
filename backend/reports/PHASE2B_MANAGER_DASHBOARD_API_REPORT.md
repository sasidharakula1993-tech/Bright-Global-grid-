# Bright Grid Global — Phase 2B: Manager Dashboard API Report

**Router File:** `backend/src/routes/v1/managerRoutes.ts`  
**Mount Paths:** `/api/manager/*` and `/api/v1/manager/*`  
**Authorization:** `authenticate` + `requireRole('MANAGER')` + `getAuthorizedManagerScope` (`ManagerDepartment` isolation & permission flags)  
**Status:** Implementation & Build **PASS** | Vitest API/RBAC Suite **PASS** | Live Supabase Execution **NOT TESTED** (local DNS resolution failure)

---

## 1. Ported Endpoints (`27` Read/Dashboard/Export/Guard Routes)

- **Separation-of-Duties `403` Blocks:** `GET /payroll`, `PUT /payroll/:id`, `POST /accounts`, `PUT /attendance/:id`.
- **Overview, Preferences & Search:** `GET /overview` (`employee.read`, `report.view`, `DateRangeQuerySchema`), `PUT /preferences`, `GET /search`.
- **Department & Team Leaders:** `GET /department`, `GET /team-leaders`.
- **Department-Scoped Employees:** `GET /employees` (paginated, excludes salary & private PII), `GET /employees/:employeeId` (`EmployeeIdParamSchema` + strict `scope.employeeIds.includes(employeeId)` -> `403` if outside manager's assigned departments).
- **Projects, Tasks, Attendance, Leaves, Performance, Workload, Comms, Issues, Budget:** `GET /projects`, `GET /tasks`, `GET /attendance`, `GET /leaves`, `GET /performance`, `GET /workload`, `GET /communications`, `GET /issues`, `GET /budget` (enforces `scope.permissions.canViewProjectBudgets` -> `403` when false).
- **Reports & Self:** `GET /reports/export` (`sendSafeExport`), `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `PUT /notifications/preferences`, `GET /profile`, `PUT /profile` (`RESTRICTED_PROFILE_FIELDS` blocked `403`).

## 2. Test Results
- `GET /api/manager/overview?range=week` (`200`), `GET /api/manager/payroll` (`403`), `GET /api/manager/employees/:outsideId` (`403` dept isolation), `GET /api/manager/budget` when flag false (`403`), `GET /api/manager/employees/bad-id` (`422` UUID validation): **PASS** (`phase2bDashboards.test.ts`).
- Live Supabase DB run: **NOT TESTED** (DNS offline).
