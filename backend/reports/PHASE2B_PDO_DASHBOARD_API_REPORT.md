# Bright Grid Global — Phase 2B: PDO Dashboard API Report

**Router File:** `backend/src/routes/v1/pdoRoutes.ts`  
**Mount Paths:** `/api/pdo/*` and `/api/v1/pdo/*`  
**Authorization:** `authenticate` + `requireRole('PDO')` + `requirePermission(...)` + strict `isPdoAssignedToProject` ownership verification  
**Status:** Implementation & Build **PASS** | Vitest API/RBAC Suite **PASS** | Live Supabase Execution **NOT TESTED** (local DNS resolution failure)

---

## 1. Ported Endpoints (`26` Routes)

- **Separation-of-Duties `403` Blocks:** `POST /proposals/:id/approve`, `POST /budget-requests/:id/approve`, `POST /roles/assign`.
- **Overview:** `GET /overview` (`project.manage`, `report.view` — strictly scoped to `PdoProjectAssignment`, batched counts for milestones, deliverables, defects, QA reviews, resource requests).
- **Proposals:** `GET /proposals`, `POST /proposals`, `PATCH /proposals/:id/submit` (verifies `submittedByEmployeeId === empId`).
- **Projects, Milestones & Tasks:** `GET /projects` (paginated), `PATCH /projects/:id`, `POST /milestones`, `PATCH /milestones/:id`, `POST /tasks` (`task.create`, `task.assign`), `PATCH /tasks/:id/review` (`task.update`) — every mutation asserts `isPdoAssignedToProject` (`403` otherwise).
- **Quality & Docs:** `GET /quality`, `POST /qa-reviews`, `PATCH /qa-reviews/:id`, `POST /tech-docs`, `POST /defects`, `PATCH /defects/:id` — project-assignment verified.
- **Resources, Discussions, Export & Self:** `GET /resources`, `POST /budget-requests`, `POST /discussions`, `GET /reports/export` (`sendSafeExport`), `GET /notifications`, `PATCH /notifications/:id/read`, `GET /profile`.

## 2. Test Results
- `GET /api/pdo/overview` (`200` with empty assigned project state), unauthenticated (`401`), `POST /api/pdo/proposals/:id/approve` (`403`): **PASS** (`phase2bDashboards.test.ts`).
- Live Supabase DB run: **NOT TESTED** (DNS offline).
