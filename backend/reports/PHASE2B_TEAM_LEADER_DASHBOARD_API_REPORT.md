# Bright Grid Global — Phase 2B: Team Leader Dashboard API Report

**Router File:** `backend/src/routes/v1/teamLeaderRoutes.ts`  
**Mount Paths:** `/api/team-leader/*` and `/api/v1/team-leader/*`  
**Authorization:** `authenticate` + `requireRole('TEAM_LEADER')` + `getAuthorizedTeamScope` (team-level isolation)  
**Status:** Implementation & Build **PASS** | Vitest API/RBAC Suite **PASS** | Live Supabase Execution **NOT TESTED** (local DNS resolution failure)

---

## 1. Ported Endpoints (`30` Dashboard/Scoped/Security Routes)

- **Separation-of-Duties `403` Blocks:** `PUT /payroll/:id`, `PUT /employees/:id/designation`, `PUT /attendance/:id`, `PUT /resources/assets/:id`.
- **Overview & Search:** `GET /overview` (`employee.read`, `report.view` — `12` team summary cards & `4` chart datasets), `GET /search`.
- **Team & Member Ownership:** `GET /team`, `GET /team/members/:employeeId` (`EmployeeIdParamSchema`, strictly verifies `scope.memberEmployeeIds.includes(employeeId)` -> `403` otherwise).
- **Tasks, Projects, Goals, Attendance, Leaves, Performance, Training, Recognition, Comms, Meetings, Docs, Issues, Resources, Escalations, Reports:** All scoped strictly to `scope.teamIds` and `scope.memberEmployeeIds`.
- **Security Fixes Applied:**
  - `POST /meetings/:meetingId/action-items` now verifies `scope.teamIds.length > 0` AND verifies the meeting is owned by or includes the Team Leader or an authorized team member (`403` otherwise), fixing the legacy IDOR vulnerability.
  - `GET /documents/:id/download` verifies `scope.teamIds.includes(doc.teamId)` (`403` otherwise) and sanitizes filenames.
- **Export & Self:** `GET /reports/export` (`sendSafeExport`), `GET/PUT /profile` (`RESTRICTED_HR_FIELDS` blocked `403`), `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `PUT /notifications/preferences`.

## 2. Test Results
- `GET /api/team-leader/overview` (`200`), `GET /api/team-leader/team/members/:outsideId` (`403`), `POST /api/team-leader/meetings/:unownedId/action-items` (`403` IDOR blocked), `GET /api/team-leader/team/members/99` (`422` UUID validation), `PUT /api/team-leader/payroll/:id` (`403`): **PASS** (`phase2bDashboards.test.ts`).
- Live Supabase DB run: **NOT TESTED** (DNS offline).
