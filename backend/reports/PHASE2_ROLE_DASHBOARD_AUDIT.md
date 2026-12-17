# Bright Grid Global — Phase 2: Seven Role Dashboard API Audit

**Audit Type:** Read-Only Route & Schema Inspection  
**Total Legacy Express Routes Audited:** `290` routes across `14` files in `server/routes/` (`7` Auth routes + `283` Dashboard routes across `7` role portals)  
**Target Database:** Supabase PostgreSQL (`113` Prisma models; `99` migrated parity tables)  
**Port 5000 Domain Route Status:** **NOT TESTED** (not yet implemented in `backend/src/routes/v1/`)

---

## 1. Inspected Files

- `server/app.ts`
- `server/routes/dashboardRoutes.ts` (`3`), `attendanceRoutes.ts` (`9`), `workRoutes.ts` (`6`), `leaveCalendarRoutes.ts` (`8`), `financeServicesRoutes.ts` (`11`), `peopleCommsRoutes.ts` (`11`), `growthSupportRoutes.ts` (`31`) -> **Employee (`79` routes)**
- `server/routes/teamLeaderRoutes.ts` (`54` routes) -> **Team Leader**
- `server/routes/managerRoutes.ts` (`43` routes) -> **Manager**
- `server/routes/hrRoutes.ts` (`34` routes) -> **HR**
- `server/routes/financeRoutes.ts` (`19` routes) -> **Finance**
- `server/routes/pdoRoutes.ts` (`26` routes) -> **PDO**
- `server/routes/ceoRoutes.ts` (`28` routes) -> **CEO**
- `backend/prisma/schema.prisma`
- Frontend API services: `src/ceo/services/ceoApi.ts`, `src/hr/services/hrApi.ts`, `src/finance/services/financeApi.ts`, `src/pdo/services/pdoApi.ts`, `src/manager/services/managerApi.ts`, `src/teamLeader/services/teamLeaderApi.ts`, `src/employee/services/employeeApi.ts`

> **Note on Auth & DB:** All 7 role portals also call shared auth routes (`/api/auth/logout`, `/api/auth/sessions`, `/api/auth/sessions/:sessionId/revoke`, `/api/auth/change-password`). All legacy routes currently parse SQLite integer IDs (`Number(req.params.id)`), whereas migrated PostgreSQL primary/foreign keys are `UUID` (`UUIDv5`).

---

## 2. Role 1: CEO Dashboard (`/api/ceo/*` — `28` Routes, `requireCeo`)

**Legacy File:** `server/routes/ceoRoutes.ts` | **Frontend Client:** `src/ceo/services/ceoApi.ts` (`26` unique paths)  
**Required Permission Profile:** `CEO` (`employee.read`, `attendance.read`, `leave.approve`, `project.manage`, `payroll.read`, `report.view`, `audit.read`, `is_privileged = true`)

| Endpoint | Method | Params / Query / Body | Tables Used | Response Shape |
| --- | --- | --- | --- | --- |
| `/api/ceo/overview` | `GET` | `query.range` | `employees`, `departments`, `projects`, `attendance_records`, `finance_revenue_entries`, `finance_invoices`, `expenses`, `department_details`, `project_proposals`, `pdo_budget_requests`, `department_budget_requests`, `manager_escalations`, `ceo_strategic_goals`, `team_issues`, `tasks`, `audit_logs`, `ceo_executive_decisions`, `notifications` | Summary KPIs, charts, executive metrics, notifications |
| `/api/ceo/search` | `GET` | `query.q` | `employees`, `departments`, `projects`, `ceo_strategic_goals` | `{ results: [...] }` |
| `/api/ceo/finance/execute-payment` | `POST` | — | — | `403` Separation-of-duties guard |
| `/api/ceo/departments` | `GET` | — | `departments`, `department_details`, `employees`, `projects`, `users` | `{ departments, leadership }` |
| `/api/ceo/departments` | `POST` | `code, name, mission, annualBudgetUsd` | `departments`, `department_details` | `201 { department }` |
| `/api/ceo/departments/:id` | `PATCH` | `params.id`, `mission, status` | `departments`, `department_details` | `{ ok: true }` |
| `/api/ceo/workforce` | `GET` | — | `employees`, `departments`, `users`, `attendance_records`, `leave_applications` | `{ employees, stats }` (excludes private PII/salary) |
| `/api/ceo/workforce/:employeeId/reporting` | `PATCH` | `params.employeeId`, `reportingManagerName` | `employees` | `{ ok: true }` |
| `/api/ceo/projects` | `GET` | — | `projects`, `departments`, `project_proposals`, `employees` | `{ projects, proposals, departments }` |
| `/api/ceo/projects` | `POST` | `name, description, departmentId, managerName, startDate, endDate` | `projects` | `201 { project }` |
| `/api/ceo/projects/:id` | `PATCH` | `params.id`, `status, progressPercent` | `projects` | `{ project }` |
| `/api/ceo/financial-oversight` | `GET` | — | `departments`, `department_details`, `finance_payroll_cycles`, `finance_invoices`, `finance_revenue_entries` | Budget vs utilized, payroll cycles, revenue |
| `/api/ceo/goals` | `GET` | — | `ceo_strategic_goals` | `{ goals }` |
| `/api/ceo/goals` | `POST` | `title, category, targetValue, unit, targetDate` | `ceo_strategic_goals` | `201 { goal }` |
| `/api/ceo/goals/:id` | `PATCH` | `params.id`, `currentValue, status` | `ceo_strategic_goals` | `{ goal }` |
| `/api/ceo/goals/:id` | `DELETE` | `params.id` | `ceo_strategic_goals` | `{ ok: true }` |
| `/api/ceo/approvals` | `GET` | — | `project_proposals`, `pdo_budget_requests`, `department_budget_requests`, `manager_escalations`, `ceo_executive_decisions`, `departments`, `employees`, `projects` | Pending approvals & decision log |
| `/api/ceo/approvals/:kind/:id` | `POST` | `params.kind` (`proposal`/`pdo-request`/`dept-budget`/`escalation`), `params.id`, `decision, rationale` | Above tables + `projects`, `pdo_project_assignments`, `department_details`, `audit_logs` | `{ ok: true, decision }` |
| `/api/ceo/risks` | `GET` | — | `team_issues`, `teams`, `departments`, `manager_escalations`, `employees` | `{ issues, escalations }` |
| `/api/ceo/risks/issue/:id` | `PATCH` | `params.id`, `status` | `team_issues`, `audit_logs` | `{ ok: true }` |
| `/api/ceo/communication` | `GET` | — | `announcements`, `meetings` | `{ announcements, meetings }` |
| `/api/ceo/announcements` | `POST` | `title, summary, scope` | `announcements` | `201 { announcement }` |
| `/api/ceo/meetings` | `POST` | `title, startDatetime, endDatetime, location` | `meetings`, `meeting_participants` | `201 { meeting }` |
| `/api/ceo/reports/export` | `GET` | `query.kind, query.format` (`csv`/`html`) | `employees`, `departments`, `projects`, `department_details` | CSV/HTML file attachment |
| `/api/ceo/notifications` | `GET` | — | `notifications` | `{ notifications }` |
| `/api/ceo/notifications/:id/read` | `PATCH` | `params.id` (`all` or ID) | `notifications` | `{ ok: true }` |
| `/api/ceo/profile` | `GET` | — | `employees`, `departments`, `login_history`, `audit_logs` | `{ profile, loginHistory, auditTrail }` |
| `/api/ceo/profile` | `PATCH` | `phone, workLocation` | `employees`, `departments` | `{ profile }` |

---

## 3. Role 2: HR Dashboard (`/api/hr/*` — `34` Routes, `requireHr`)

**Legacy File:** `server/routes/hrRoutes.ts` | **Frontend Client:** `src/hr/services/hrApi.ts` (`31` unique paths)  
**Required Permission Profile:** `HR` (`employee.create`, `employee.read`, `employee.update`, `attendance.read`, `leave.create`, `leave.approve`, `report.view`)

- **Security Guard Routes (`2`):** `POST /payroll/execute-payment` (`403`), `PUT /payroll/:id` (`403`).
- **Overview & Search (`2`):** `GET /overview` (12 summary cards, department headcount, candidate pipeline, notifications), `GET /search?q=`.
- **Recruitment (`4`):** `GET /recruitment` (`job_openings`, `candidates`, `departments`), `POST /recruitment/jobs`, `POST /recruitment/candidates`, `PATCH /recruitment/candidates/:id` (`Applied` -> `Offer Accepted`).
- **Employee Records (`3`):** `GET /employees?q=&department=`, `GET /employees/:id` (`employees`, `documents` where `scope='Personal'`, `designation_history`, `employee_probation_records`), `PUT /employees/:id` (updates `designation`, `grade`, `employment_status`, `department_id`, `work_location` + writes `designation_history`, `employee_probation_records`, `audit_logs`).
  - *Missing Endpoint:* `POST /employees` (account + employee creation for HR & Admin) is not implemented in `server/routes/hrRoutes.ts`.
- **Onboarding & Offboarding (`3`):** `GET /lifecycle`, `POST /lifecycle/onboarding`, `PATCH /lifecycle/offboarding/:id` (`offboarding_requests`).
- **Attendance & Leaves (`5`):** `GET /attendance`, `POST /attendance/corrections/:id/review` (self-approval blocked `403`, logs `attendance_audit_logs`), `GET /leaves`, `POST /leaves/policies`, `POST /leaves/:id/review` (`Approved` / `Rejected` / `Forward to Manager`; self-approval blocked `403`, updates `leave_balances`).
- **Payroll Coordination (`2`):** `GET /payroll-coordination`, `POST /payroll-coordination` (`salary_coordination_requests`, `payroll_records`, `payroll_queries`).
- **Performance, Training, Docs, Engagement, Export, Self-Service (`13`):** `GET /performance`, `POST /performance/cycles`, `GET /training`, `POST /training/courses`, `GET /documents`, `POST /documents`, `GET /engagement`, `POST /engagement/announcements`, `POST /engagement/surveys`, `GET /reports/export`, `GET /notifications`, `PATCH /notifications/:id/read`, `GET /profile`.

---

## 4. Role 3: Finance Dashboard (`/api/finance/*` — `19` Routes, `requireFinance`)

**Legacy File:** `server/routes/financeRoutes.ts` | **Frontend Client:** `src/finance/services/financeApi.ts` (`22` unique paths)  
**Required Permission Profile:** `FINANCE` (`employee.read`, `payroll.read`, `payroll.manage`, `expense.manage`, `report.view`)

- **Overview (`1`):** `GET /overview` (`employees`, `departments`, `finance_revenue_entries`, `finance_invoices`, `expenses`, `department_details`, `finance_payments`, `finance_payroll_cycles`, `finance_tax_compliance`, `notifications`).
- **Payroll & Salary (`4`):** `GET /payroll` (`finance_payroll_cycles`, `finance_salary_structures`, `payroll_records`, `salary_coordination_requests`), `POST /payroll/cycles`, `PATCH /payroll/cycles/:id/advance` (advances cycle state & inserts `payroll_records` / `finance_payments`), `PUT /salaries/:employeeId` (`finance_salary_structures`).
- **Expenses & Payments (`4`):** `GET /expenses`, `POST /expenses/:id/review` (writes `finance_payments` on reimbursement), `GET /payments`, `POST /payments`.
- **Budgets & Vendors/Invoices (`6`):** `GET /budgets`, `PUT /budgets/:departmentId`, `POST /budgets/requests/:id/review`, `GET /invoices-vendors`, `POST /vendors`, `POST /invoices`.
- **Reports & Self (`4`):** `GET /reports/export` (`csv`/`html` from `finance_payments`), `GET /notifications`, `PATCH /notifications/:id/read`, `GET /profile`.

---

## 5. Role 4: PDO Dashboard (`/api/pdo/*` — `26` Routes, `requirePdo`)

**Legacy File:** `server/routes/pdoRoutes.ts` | **Frontend Client:** `src/pdo/services/pdoApi.ts` (`26` unique paths)  
**Required Permission Profile:** `PDO` (`project.manage`, `task.create`, `task.assign`, `task.update`, `report.view`)

- **Security Guards (`3`):** `POST /proposals/:id/approve` (`403`), `POST /budget-requests/:id/approve` (`403`), `POST /roles/assign` (`403`).
- **Overview (`1`):** `GET /overview` (`projects`, `pdo_project_assignments`, `project_milestones`, `tasks`, `pdo_defects`, `pdo_qa_reviews`, `pdo_budget_requests`, `notifications`).
- **Proposals (`3`):** `GET /proposals`, `POST /proposals`, `PATCH /proposals/:id/submit`.
- **Projects, Milestones & Tasks (`6`):** `GET /projects`, `PATCH /projects/:id`, `POST /milestones`, `PATCH /milestones/:id`, `POST /tasks`, `PATCH /tasks/:id/review`.
- **Quality & Technical Docs (`6`):** `GET /quality` (`pdo_qa_reviews`, `pdo_tech_docs`, `pdo_defects`, `team_issues`), `POST /qa-reviews`, `PATCH /qa-reviews/:id`, `POST /tech-docs`, `POST /defects`, `PATCH /defects/:id`.
- **Resources, Discussions, Export & Self (`7`):** `GET /resources`, `POST /budget-requests`, `POST /discussions`, `GET /reports/export`, `GET /notifications`, `PATCH /notifications/:id/read`, `GET /profile`.

---

## 6. Role 5: Manager Dashboard (`/api/manager/*` — `43` Routes, `requireManager`)

**Legacy File:** `server/routes/managerRoutes.ts` | **Frontend Client:** `src/manager/services/managerApi.ts` (`37` unique paths)  
**Required Permission Profile:** `MANAGER` (`employee.read`, `attendance.read`, `leave.approve`, `task.create`, `task.assign`, `task.update`, `project.manage`, `report.view`) + department-level permission flags from `manager_departments` (`can_create_projects`, `can_approve_leaves`, `can_approve_attendance_corrections`, `can_view_project_budgets`).

- **Security Guards (`4`):** `GET /payroll` (`403`), `PUT /payroll/:id` (`403`), `POST /accounts` (`403`), `PUT /attendance/:id` (`403`).
- **Overview, Prefs, Search & Dept (`5`):** `GET /overview?range=`, `PUT /preferences` (`manager_preferences`), `GET /search`, `GET /department`, `PUT /department` (`department_details`).
- **Team Leaders & Employees (`5`):** `GET /team-leaders`, `POST /team-leaders/:tlId/feedback`, `POST /team-leaders/reports/:reportId/feedback`, `GET /employees`, `GET /employees/:employeeId` (department-scoped; excludes private PII & salary).
- **Projects, Tasks & Workload (`7`):** `GET /projects`, `POST /projects`, `PATCH /projects/:projectId`, `GET /tasks`, `POST /tasks`, `PATCH /tasks/:taskId`, `GET /workload`.
- **Attendance & Leaves (`4`):** `GET /attendance`, `POST /attendance/corrections/:id/review`, `GET /leaves`, `POST /leaves/:id/review`.
- **Performance, Comms, Reports, Issues, Budget, Self (`18`):** `GET /performance`, `POST /performance/goals`, `GET /communications`, `POST /communications/announcements`, `POST /communications/meetings`, `POST /communications/messages`, `GET /reports/export`, `GET /issues`, `POST /issues`, `POST /issues/:id/escalate`, `GET /budget`, `POST /budget/requests`, `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `PUT /notifications/preferences`, `GET /profile`, `PUT /profile` (restricted fields enforced).

---

## 7. Role 6: Team Leader Dashboard (`/api/team-leader/*` — `54` Routes, `requireTeamLeader`)

**Legacy File:** `server/routes/teamLeaderRoutes.ts` | **Frontend Client:** `src/teamLeader/services/teamLeaderApi.ts` (`41` unique paths)  
**Required Permission Profile:** `TEAM_LEADER` (`employee.read`, `attendance.read`, `task.create`, `task.assign`, `task.update`, `report.view`) + team flags from `teams` (`can_approve_attendance_corrections`, `can_approve_leaves`).

- **Security Guards (`4`):** `PUT /payroll/:id` (`403`), `PUT /employees/:id/designation` (`403`), `PUT /attendance/:id` (`403`), `PUT /resources/assets/:id` (`403`).
- **Overview, Search & Team (`4`):** `GET /overview`, `GET /search`, `GET /team`, `GET /team/members/:employeeId` (scoped to `scope.memberEmployeeIds`).
- **Tasks, Projects & Goals (`11`):** `GET/POST /tasks`, `PATCH /tasks/:taskId`, `POST /tasks/:taskId/review` (`task_review_history`, `task_comments`), `GET/POST /projects`, `PATCH /projects/:projectId`, `POST /projects/:projectId/milestones`, `GET/POST /goals`, `PATCH /goals/:goalId`.
- **Attendance, Leaves, Performance, Training, Recognition (`10`):** `GET /attendance`, `POST /attendance/corrections/:id/review`, `GET /leaves`, `POST /leaves/:id/review`, `GET /performance`, `POST /performance/reviews`, `GET /training`, `POST /training/recommend`, `GET /recognition`, `POST /recognition`.
- **Comms, Meetings, Docs, Issues, Resources, Escalations, Reports, Self (`25`):** `GET /communications`, `POST /communications/messages`, `POST /communications/announcements`, `GET/POST /meetings`, `POST /meetings/:meetingId/action-items`, `GET/POST /documents`, `GET /documents/:id/download`, `GET/POST /issues`, `PATCH /issues/:id`, `GET/POST /resources`, `GET/POST /escalations`, `GET/POST /reports`, `GET /reports/export`, `GET/PUT /profile`, `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `PUT /notifications/preferences`.

---

## 8. Role 7: Employee Dashboard (`/api/employee/*` — `79` Routes across 7 Files, `requireEmployee`)

**Legacy Files & Frontend Client:** `src/employee/services/employeeApi.ts` (`65` unique paths)

| Route File | Count | Scope / Endpoints | Core Tables |
| --- | ---: | --- | --- |
| `dashboardRoutes.ts` | 3 | `GET /overview`, `PUT /preferences`, `GET /search` | `employees`, `departments`, `dashboard_preferences`, `attendance_records`, `tasks`, `projects`, `leave_balances`, `goals_okrs`, `notifications` |
| `attendanceRoutes.ts` | 9 | `GET /`, `POST /login`, `POST /logout`, `POST /breaks/start`, `POST /breaks/end`, `POST /corrections`, `GET /shifts`, `POST /shifts/request`, `GET /export` | `attendance_records`, `attendance_breaks`, `attendance_corrections`, `attendance_audit_logs`, `employee_shifts`, `shifts`, `shift_change_requests` |
| `workRoutes.ts` | 6 | `GET /tasks`, `PATCH /tasks/:taskId`, `GET /projects`, `POST /projects/:projectId/discussions`, `GET /work-reports`, `POST /work-reports` | `tasks`, `task_comments`, `projects`, `project_members`, `project_milestones`, `project_discussions`, `work_reports` |
| `leaveCalendarRoutes.ts` | 8 | `GET /leaves`, `POST /leaves`, `POST /leaves/:id/approve` (`403`), `POST /leaves/:id/cancel`, `GET /calendar`, `PATCH /calendar/:eventId/rsvp`, `GET /meetings`, `PATCH /meetings/:meetingId/rsvp` | `leave_balances`, `leave_policies`, `leave_applications`, `calendar_events`, `meetings`, `meeting_participants` |
| `financeServicesRoutes.ts` | 11 | `GET /payroll`, `PUT /payroll/:id` (`403`), `GET /payroll/:id/payslip-document`, `POST /payroll/tax-declarations`, `POST /payroll/queries`, `GET/POST /expenses`, `PUT /expenses/:id`, `GET /expenses/export`, `GET/POST /travel` | `payroll_records`, `tax_declarations`, `payroll_queries`, `expenses`, `travel_requests` |
| `peopleCommsRoutes.ts` | 11 | `GET/PUT /profile` (`RESTRICTED_HR_FIELDS` blocked `403`), `GET /announcements`, `GET/POST /messages`, `PATCH /messages/:id/read`, `GET /directory` (privacy-filtered), `GET/POST /documents`, `POST /documents/:id/acknowledge`, `GET /documents/:id/download` | `employees`, `departments`, `announcements`, `messages`, `documents` |
| `growthSupportRoutes.ts` | 31 | `performance/*` (4), `learning/*` (4), `recognition` (1), `assets/*` (3 incl `PUT /assets/:id` `403`), `it-requests` (2), `lifecycle/*` (3), `surveys/*` (2), `notifications/*` (4), `support/*` (4), `planner/*` (4) | `goals_okrs`, `performance_reviews`, `courses`, `employee_learning`, `employee_skills`, `mentorship_requests`, `recognitions`, `company_assets`, `asset_requests`, `it_requests`, `onboarding_items`, `offboarding_requests`, `surveys`, `survey_responses`, `wellbeing_resources`, `notifications`, `notification_preferences`, `support_tickets`, `support_ticket_replies`, `personal_notes` |

---

## 9. Missing Functionality & Cross-Portal Gaps

1. **`ADMIN` Portal (`0` routes):** `backend/prisma/seed.ts` defines `ADMIN` (`system.manage`, `role.assign`, `employee.deactivate`, `audit.read`, `employee.create`), but neither `server/routes/` nor `src/` has Admin routes or UI.
2. **HR/Admin Employee Account Creation (`POST /api/hr/employees` or `/api/admin/users`):** Not yet implemented in legacy routes.
3. **10 Empty Normalized Phase-1 Tables:** `attendance`, `attendance_adjustments`, `budgets`, `designations`, `employee_documents`, `leave_approvals`, `leave_types`, `password_invitations`, `payroll`, `task_assignments` exist in PostgreSQL with `0` rows, while all active UI/routes use the `99` migrated parity tables (`attendance_records`, `attendance_corrections`, `documents`, `leave_policies`, `leave_applications`, `payroll_records`, `department_details`).
4. **Pagination / Rate-Scoping on Large Lists:** Directory, HR employees, CEO workforce, and finance lists currently return full result sets without server-side pagination.

---

## 10. Security Risks, Dependencies & Implementation Sequence

- **Security Risks:** See `PHASE2_RBAC_SECURITY_AUDIT.md` (notably `POST /team-leader/meetings/:meetingId/action-items` missing meeting ownership verification, unescaped HTML/CSV report exports, unvalidated `Number(req.params.id)` vs `UUID` params, and HR `PUT /employees/:id` lacking privileged-target protections).
- **Dependencies:** Requires upgraded `backend/src/middleware/auth.ts` (hydrating `employeeId`, `departmentId`, `fullName`, `roles`, `permissions` from PostgreSQL) and `z.string().uuid()` param validation.
- **Recommended Implementation Sequence:**
  1. Auth (`/api/auth/*`) + shared middleware/helpers (audit log, scope loaders, safe CSV/HTML escaping).
  2. Employee (`79` routes) — primary self-service & daily attendance/task baseline.
  3. Team Leader (`54` routes) & Manager (`43` routes) — hierarchical team/department scopes.
  4. HR (`34` routes + employee provisioning) & Finance (`19` routes) — payroll/lifecycle/budget controls.
  5. PDO (`26` routes) & CEO (`28` routes) + optional Admin (`role.assign` / `audit.read` / `system.manage`).

## 11. Verification Status

- Legacy route inventory extracted and verified directly from `server/routes/*.ts` (`290` routes): **PASS**
- Port 5000 dashboard routes on `backend/`: **NOT TESTED** (not yet ported)
