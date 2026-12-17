# Bright Grid Global — Supabase PostgreSQL Migration Plan & 99-Table Mapping

**Prepared:** Before Phase 5 Live Execution (Planning & Schema Preparation Only)  
**Source Database:** `server/data/brightgrid.sqlite` (724,992 bytes, 99 tables, 308 total rows)  
**Safe Backup:** `server/data/backups/brightgrid-pre-supabase-backup.sqlite` (verified identical copy)  
**Target Database:** Supabase PostgreSQL via `backend/prisma/schema.prisma` (99/99 table parity achieved; **0 excluded tables**)

---

## 1. Complete 99-Table SQLite-to-PostgreSQL Mapping

Unmapped SQLite tables remaining: **0**

| # | SQLite Table | Rows | PostgreSQL Target (`@@map`) | Status | Migration Tier | Relationships & Transformation Notes |
| :---: | :--- | :---: | :--- | :--- | :---: | :--- |
| 1 | `announcements` | 3 | `announcements` | Mapped (Migrate) | Tier 5 | FKs: department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 2 | `appraisal_cycles` | 1 | `appraisal_cycles` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 3 | `asset_requests` | 0 | `asset_requests` | Mapped (Migrate) | Tier 5 | FKs: asset_id->company_assets, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 4 | `attendance_audit_logs` | 0 | `attendance_audit_logs` | Mapped (Migrate) | Tier 5 | FKs: actor_user_id->users, employee_id->employees. JSON columns (previous_data_json, new_data_json) -> Json |
| 5 | `attendance_breaks` | 0 | `attendance_breaks` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees, attendance_id->attendance_records. Direct 1:1 PK UUID v5 + columns |
| 6 | `attendance_corrections` | 1 | `attendance_adjustments` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees, attendance_id->attendance_records. Map requested times + attendance_id + employee_id->UUID |
| 7 | `attendance_records` | 7 | `attendance` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Map attendance_date TEXT->Date, login/logout TEXT->DateTime, employee_id->UUID |
| 8 | `audit_logs` | 33 | `audit_logs` | Mapped (Migrate) | Tier 5 | FKs: None. JSON columns (details_json) -> Json |
| 9 | `calendar_events` | 3 | `calendar_events` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 10 | `candidates` | 2 | `candidates` | Mapped (Migrate) | Tier 4 | FKs: job_id->job_openings. Direct 1:1 PK UUID v5 + columns |
| 11 | `ceo_executive_decisions` | 0 | `ceo_executive_decisions` | Mapped (Migrate) | Tier 5 | FKs: decided_by_employee_id->employees. Non-FK IDs mapped via UUID map: entity_id |
| 12 | `ceo_strategic_goals` | 3 | `ceo_strategic_goals` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 13 | `company_assets` | 3 | `company_assets` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 14 | `courses` | 2 | `courses` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 15 | `dashboard_preferences` | 1 | `dashboard_preferences` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees. JSON columns (hidden_widgets_json, pinned_shortcuts_json) -> Json |
| 16 | `department_budget_requests` | 1 | `department_budget_requests` | Mapped (Migrate) | Tier 5 | FKs: manager_employee_id->employees, department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 17 | `department_details` | 2 | `department_details` | Mapped (Migrate) | Tier 3 | FKs: department_id->departments. JSON columns (targets_json) -> Json |
| 18 | `department_goals` | 2 | `department_goals` | Mapped (Migrate) | Tier 5 | FKs: manager_employee_id->employees, department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 19 | `departments` | 4 | `departments` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 20 | `designation_history` | 1 | `designation_history` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 21 | `documents` | 6 | `employee_documents` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Map employee_id->UUID; preserve scope/category in document_type/storage_key |
| 22 | `employee_learning` | 1 | `employee_learning` | Mapped (Migrate) | Tier 5 | FKs: course_id->courses, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 23 | `employee_probation_records` | 1 | `employee_probation_records` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 24 | `employee_shifts` | 2 | `employee_shifts` | Mapped (Migrate) | Tier 3 | FKs: shift_id->shifts, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 25 | `employee_skills` | 2 | `employee_skills` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 26 | `employees` | 10 | `employees` | Mapped (Migrate) | Tier 2 (2-pass) | FKs: department_id->departments, user_id->users. Non-FK IDs mapped via UUID map: reporting_manager_id |
| 27 | `expenses` | 2 | `expenses` | Mapped (Migrate) | Tier 4 | FKs: project_id->projects, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 28 | `finance_invoices` | 2 | `finance_invoices` | Mapped (Migrate) | Tier 4 | FKs: vendor_id->finance_vendors. Direct 1:1 PK UUID v5 + columns |
| 29 | `finance_payments` | 1 | `finance_payments` | Mapped (Migrate) | Tier 5 | FKs: None. Non-FK IDs mapped via UUID map: related_entity_id |
| 30 | `finance_payroll_cycles` | 1 | `finance_payroll_cycles` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 31 | `finance_revenue_entries` | 1 | `finance_revenue_entries` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 32 | `finance_salary_structures` | 2 | `finance_salary_structures` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 33 | `finance_tax_compliance` | 1 | `finance_tax_compliance` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 34 | `finance_vendors` | 1 | `finance_vendors` | Mapped (Migrate) | Tier 1 | FKs: None. Non-FK IDs mapped via UUID map: tax_id |
| 35 | `goals_okrs` | 1 | `goals_okrs` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. JSON columns (key_results_json) -> Json |
| 36 | `it_requests` | 1 | `it_requests` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 37 | `job_openings` | 2 | `job_openings` | Mapped (Migrate) | Tier 3 | FKs: department_id->departments. Non-FK IDs mapped via UUID map: created_by_employee_id |
| 38 | `leave_applications` | 2 | `leave_applications` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Non-FK IDs mapped via UUID map: parent_leave_id |
| 39 | `leave_balances` | 16 | `leave_balances` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 40 | `leave_policies` | 8 | `leave_types` | Mapped (Migrate) | Tier 1 | FKs: None. Map category->name, annual_quota->annual_quota |
| 41 | `login_history` | 33 | `login_history` | Mapped (Migrate) | Tier 5 | FKs: user_id->users. Direct 1:1 PK UUID v5 + columns |
| 42 | `manager_departments` | 2 | `manager_departments` | Mapped (Migrate) | Tier 3 | FKs: department_id->departments, manager_employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 43 | `manager_escalations` | 0 | `manager_escalations` | Mapped (Migrate) | Tier 5 | FKs: manager_employee_id->employees, department_id->departments. Non-FK IDs mapped via UUID map: issue_id |
| 44 | `manager_preferences` | 1 | `manager_preferences` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 45 | `meeting_action_items` | 1 | `meeting_action_items` | Mapped (Migrate) | Tier 5 | FKs: team_id->teams, meeting_id->meetings. Direct 1:1 PK UUID v5 + columns |
| 46 | `meeting_participants` | 3 | `meeting_participants` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees, meeting_id->meetings. Direct 1:1 PK UUID v5 + columns |
| 47 | `meetings` | 2 | `meetings` | Mapped (Migrate) | Tier 4 | FKs: None. JSON columns (attachments_json) -> Json |
| 48 | `mentorship_requests` | 0 | `mentorship_requests` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 49 | `messages` | 1 | `messages` | Mapped (Migrate) | Tier 5 | FKs: recipient_employee_id->employees, sender_employee_id->employees. Non-FK IDs mapped via UUID map: department_id |
| 50 | `notification_preferences` | 7 | `notification_preferences` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 51 | `notifications` | 12 | `notifications` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 52 | `offboarding_requests` | 0 | `offboarding_requests` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 53 | `onboarding_items` | 5 | `onboarding_items` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 54 | `payroll_queries` | 0 | `payroll_queries` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 55 | `payroll_records` | 4 | `payroll` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Map pay_month+pay_year->pay_period (YYYY-MM), REAL->Decimal(12,2) |
| 56 | `pdo_budget_requests` | 1 | `pdo_budget_requests` | Mapped (Migrate) | Tier 5 | FKs: pdo_employee_id->employees, project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 57 | `pdo_defects` | 1 | `pdo_defects` | Mapped (Migrate) | Tier 5 | FKs: project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 58 | `pdo_project_assignments` | 2 | `pdo_project_assignments` | Mapped (Migrate) | Tier 3 | FKs: pdo_employee_id->employees, project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 59 | `pdo_qa_reviews` | 1 | `pdo_qa_reviews` | Mapped (Migrate) | Tier 5 | FKs: milestone_id->project_milestones, project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 60 | `pdo_tech_docs` | 1 | `pdo_tech_docs` | Mapped (Migrate) | Tier 5 | FKs: project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 61 | `performance_reviews` | 1 | `performance_reviews` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 62 | `personal_notes` | 2 | `personal_notes` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 63 | `project_discussions` | 1 | `project_discussions` | Mapped (Migrate) | Tier 5 | FKs: author_employee_id->employees, project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 64 | `project_members` | 3 | `project_members` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees, project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 65 | `project_milestones` | 3 | `project_milestones` | Mapped (Migrate) | Tier 4 | FKs: project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 66 | `project_proposals` | 1 | `project_proposals` | Mapped (Migrate) | Tier 4 | FKs: submitted_by_employee_id->employees, department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 67 | `projects` | 4 | `projects` | Mapped (Migrate) | Tier 3 | FKs: department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 68 | `recognition_recommendations` | 0 | `recognition_recommendations` | Mapped (Migrate) | Tier 5 | FKs: recommended_by_employee_id->employees, employee_id->employees, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 69 | `recognitions` | 2 | `recognitions` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 70 | `salary_coordination_requests` | 0 | `salary_coordination_requests` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Non-FK IDs mapped via UUID map: requested_by_employee_id |
| 71 | `sessions` | 33 | `sessions` | Mapped (Migrate) | Tier 5 | FKs: user_id->users. Direct 1:1 PK UUID v5 + columns |
| 72 | `shift_change_requests` | 0 | `shift_change_requests` | Mapped (Migrate) | Tier 5 | FKs: requested_shift_id->shifts, current_shift_id->shifts, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 73 | `shifts` | 3 | `shifts` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 74 | `support_ticket_replies` | 0 | `support_ticket_replies` | Mapped (Migrate) | Tier 5 | FKs: ticket_id->support_tickets. Direct 1:1 PK UUID v5 + columns |
| 75 | `support_tickets` | 1 | `support_tickets` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 76 | `survey_responses` | 0 | `survey_responses` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees, survey_id->surveys. Direct 1:1 PK UUID v5 + columns |
| 77 | `surveys` | 2 | `surveys` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 78 | `task_activity_logs` | 5 | `task_activity_logs` | Mapped (Migrate) | Tier 5 | FKs: task_id->tasks. Non-FK IDs mapped via UUID map: actor_employee_id |
| 79 | `task_comments` | 0 | `task_comments` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees, task_id->tasks. Direct 1:1 PK UUID v5 + columns |
| 80 | `task_review_history` | 0 | `task_review_history` | Mapped (Migrate) | Tier 5 | FKs: reviewer_employee_id->employees, task_id->tasks. Direct 1:1 PK UUID v5 + columns |
| 81 | `task_tl_details` | 5 | `task_tl_details` | Mapped (Migrate) | Tier 5 | FKs: team_id->teams, task_id->tasks. Direct 1:1 PK UUID v5 + columns |
| 82 | `tasks` | 5 | `tasks` | Mapped (Migrate) | Tier 4 | FKs: department_id->departments, project_id->projects, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 83 | `tax_declarations` | 1 | `tax_declarations` | Mapped (Migrate) | Tier 5 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 84 | `team_documents` | 1 | `team_documents` | Mapped (Migrate) | Tier 5 | FKs: project_id->projects, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 85 | `team_escalations` | 1 | `team_escalations` | Mapped (Migrate) | Tier 5 | FKs: submitted_by_employee_id->employees, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 86 | `team_goals` | 1 | `team_goals` | Mapped (Migrate) | Tier 5 | FKs: owner_employee_id->employees, team_id->teams. JSON columns (key_results_json) -> Json |
| 87 | `team_issue_comments` | 0 | `team_issue_comments` | Mapped (Migrate) | Tier 5 | FKs: issue_id->team_issues. Direct 1:1 PK UUID v5 + columns |
| 88 | `team_issues` | 1 | `team_issues` | Mapped (Migrate) | Tier 4 | FKs: owner_employee_id->employees, project_id->projects, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 89 | `team_leader_feedback` | 1 | `team_leader_feedback` | Mapped (Migrate) | Tier 5 | FKs: manager_employee_id->employees, team_leader_employee_id->employees, department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 90 | `team_members` | 2 | `team_members` | Mapped (Migrate) | Tier 3 | FKs: employee_id->employees, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 91 | `team_projects` | 3 | `team_projects` | Mapped (Migrate) | Tier 4 | FKs: created_by_employee_id->employees, team_id->teams, project_id->projects. Direct 1:1 PK UUID v5 + columns |
| 92 | `team_reports` | 1 | `team_reports` | Mapped (Migrate) | Tier 5 | FKs: submitted_by_employee_id->employees, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 93 | `team_resource_requests` | 1 | `team_resource_requests` | Mapped (Migrate) | Tier 5 | FKs: requested_by_employee_id->employees, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 94 | `teams` | 2 | `teams` | Mapped (Migrate) | Tier 3 | FKs: leader_employee_id->employees, department_id->departments. Direct 1:1 PK UUID v5 + columns |
| 95 | `training_recommendations` | 0 | `training_recommendations` | Mapped (Migrate) | Tier 5 | FKs: recommended_by_employee_id->employees, employee_id->employees, team_id->teams. Direct 1:1 PK UUID v5 + columns |
| 96 | `travel_requests` | 1 | `travel_requests` | Mapped (Migrate) | Tier 5 | FKs: project_id->projects, employee_id->employees. Direct 1:1 PK UUID v5 + columns |
| 97 | `users` | 10 | `users` | Mapped (Migrate) | Tier 2 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 98 | `wellbeing_resources` | 2 | `wellbeing_resources` | Mapped (Migrate) | Tier 1 | FKs: None. Direct 1:1 PK UUID v5 + columns |
| 99 | `work_reports` | 0 | `work_reports` | Mapped (Migrate) | Tier 4 | FKs: employee_id->employees. Direct 1:1 PK UUID v5 + columns |


> **Consolidated Core Mappings (5 Tables):** `attendance_records -> attendance`, `attendance_corrections -> attendance_adjustments`, `leave_policies -> leave_types`, `payroll_records -> payroll`, `documents -> employee_documents`. Every row and column is preserved; zero tables are silently dropped or excluded.
> **New RBAC & Budget Parity Tables in PostgreSQL:** `roles`, `permissions`, `user_roles`, `role_permissions`, `password_invitations`, `designations`, `leave_approvals`, `task_assignments`, `budgets`. Note: `budgets` is populated from `department_details` (`annual_budget_usd`, `utilized_budget_usd`), while `department_details` is also kept 1:1 for full Manager/CEO compatibility.

---

## 2. Data Migration & Deterministic ID Mapping Design

1. **Deterministic UUID v5 Generation:**
   - Every SQLite `INTEGER PRIMARY KEY AUTOINCREMENT` is converted deterministically into a PostgreSQL `UUID` using `uuidv5(namespace, "${sqliteTable}:${sqliteIntegerId}")`.
   - Composite/1:1 PK tables (`department_details`, `dashboard_preferences`, `manager_preferences`, `notification_preferences`, `employee_probation_records`, `finance_salary_structures`, `task_tl_details`, `team_projects`) reuse the mapped UUID of their parent `department_id`, `employee_id`, `task_id`, or `project_id`.
   - `sessions.id` (already a UUID/text string) is either preserved directly if valid UUID or converted via `uuidv5(namespace, "sessions:" + id)`.
2. **Indirect & Non-FK Reference Translation:**
   - `employees.reporting_manager_id`: Null on Pass 1 insert; populated in Pass 2 using `empUuidMap.get(reporting_manager_id)`.
   - `leave_applications.parent_leave_id`: Sorted topologically (parent before extension) and mapped via `leaveUuidMap`.
   - `job_openings.created_by_employee_id`, `messages.department_id`, `salary_coordination_requests.requested_by_employee_id`, `task_activity_logs.actor_employee_id`, `manager_escalations.issue_id`: Translated using `empUuidMap` / `deptUuidMap` / `issueUuidMap`.
   - Polymorphic `entity_id` columns (`audit_logs.entity_id`, `ceo_executive_decisions.entity_id`, `finance_payments.related_entity_id`, `attendance_audit_logs.attendance_id`): Mapped through entity-type lookup (`project_proposal -> proposalMap`, `expense -> expenseMap`, `attendance -> attMap`, etc.) before writing UUID/string.
   - JSON columns (`attendance_audit_logs.previous_data_json`, `new_data_json`, `audit_logs.details_json`, `dashboard_preferences.*_json`, `department_details.targets_json`, `goals_okrs.key_results_json`, `team_goals.key_results_json`, `meetings.attachments_json`): Parsed cleanly via `JSON.parse` with fallback `[]` / `{}` into PostgreSQL `Json` (`jsonb`) and internal numeric IDs scrubbed/re-mapped where present.
3. **Idempotent / Repeatable Reruns (No Duplicates):**
   - Every table migration runs via Prisma `upsert` keyed on its deterministic UUID `id` (or unique composite key like `(employeeId, attendanceDate)`, `(departmentId, fiscalYear)`, `userId+roleId`), wrapped in database transactions per tier. Rerunning the migration script updates or no-ops cleanly with zero duplicate rows.

---

## 3. Authentication Compatibility (SQLite `scrypt` -> PostgreSQL `Argon2id`)

- **Verified Existing Implementation:** `server/utils/crypto.ts` uses Node `crypto.scryptSync(password, saltHex, 64)` stored across `users.password_hash` + `users.password_salt` (not PBKDF2).
- **Zero-Downtime Migration Strategy (Implemented & Tested in `backend/src/utils/password.ts`):**
  1. During SQLite -> PostgreSQL migration, `users.password_hash` receives `$legacy-scrypt$<saltHex>$<hashHex>` without touching or resetting any password.
  2. All 10 existing accounts retain valid login immediately; zero plaintext passwords are ever exported or stored.
  3. `verifyAndUpgradePassword()` verifies `$legacy-scrypt$` using timing-safe `scryptSync`, and on first valid login transparently re-hashes with **Argon2id** (`argon2id`) and updates `users.password_hash`.
  4. New accounts created by Admin/HR use `password_invitations` (SHA-256 hashed one-time setup tokens) + Argon2id, never plaintext passwords.

---

## 4. Safe Migration Sequence, Prisma Commands & Rollback Plan

### Approved Sequence (Only Executed After Your Phase 5 Approval + `backend/.env`)
1. Configure `backend/.env` locally (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`). Verify `server/data/brightgrid.sqlite` & backup integrity.
2. Run development migration against Supabase PostgreSQL:
   ```bash
   npx prisma migrate dev --name init_99_tables
   ```
   *(For staging/production deployment, use `npx prisma migrate deploy` — never `prisma migrate reset` or `--force-reset`.)*
3. Seed the 8 roles (`ADMIN`, `CEO`, `HR`, `FINANCE`, `PDO`, `MANAGER`, `TEAM_LEADER`, `EMPLOYEE`), 19 RBAC permissions, and `role_permissions` idempotently via `npm run prisma:seed`.
4. Bootstrap an initial `ADMIN` user via secure CLI prompt / password invitation (no hardcoded production password).
5. Run non-destructive data migrator in 5 dependency tiers (**Tier 1** reference/budgets -> **Tier 2** users/roles/employees -> **Tier 3** teams/projects/details -> **Tier 4** tasks/attendance/leaves/payroll/expenses -> **Tier 5** child logs/docs/messages/reviews).
6. Run post-migration verifier comparing exact SQLite vs PostgreSQL row counts across all 99 tables + FK orphan scan + `GET /api/health`.

### Rollback & Recovery Procedure
- **Live Website Isolation:** Existing `server/` + `server/data/brightgrid.sqlite` remains untouched on port `4000` throughout Phase 5 & migration testing. Instant rollback simply keeps Vite `/api` proxy pointed at port `4000` (zero downtime).
- **PostgreSQL / Supabase Recovery:** Take a Supabase snapshot/PITR checkpoint before Tier 1; if migration aborts mid-tier, per-tier Prisma transactions roll back automatically, and a targeted non-destructive repair or pre-migration Supabase backup restore resets only the staging Supabase project without ever touching `brightgrid.sqlite`.

---

## 5. Testing Plan (8 Roles, Counts, FK Integrity & API Parity)

1. **Record-Count Parity Test:** Automated script asserts `pgCount(target) >= sqliteCount(source)` for every single one of the 99 SQLite tables (expected: `308+` migrated rows across all populated tables, `0` orphan foreign keys, `0` duplicate emails/employee codes).
2. **Auth & Account Migration Tests:** Verify all 10 migrated accounts authenticate cleanly via existing credentials using `verifyAndUpgradePassword`, transparently upgrading `$legacy-scrypt$` -> `$argon2id$`, plus Cookie `HttpOnly` + CSRF origin validation.
3. **8-Role Positive & Negative RBAC Matrix:**
   - **ADMIN:** Can create employees, assign roles including privileged roles, view audit logs & system settings; cannot leak raw secrets.
   - **CEO:** Can view company analytics, approve proposals/budgets/escalations; blocked (`403`) from Finance direct payment execution or Admin role changes.
   - **HR:** Can create/edit employees, recruitment, onboarding, documents, leave coordination; **blocked (`403`)** from assigning `ADMIN` or `CEO` roles or executing payroll payments.
   - **FINANCE:** Can run payroll cycles, manage salaries, approve/pay expenses, manage invoices/vendors/budgets; blocked from HR/Admin account elevation.
   - **PDO:** Scoped strictly to assigned projects (`403` on unassigned projects); blocked from self-approving proposals/budgets.
   - **MANAGER:** Scoped strictly to assigned departments; blocked from cross-department data or Finance payroll mutation.
   - **TEAM_LEADER:** Scoped strictly to assigned teams; blocked from directly editing employee-reported clock-ins or salaries.
   - **EMPLOYEE:** Scoped strictly to self records (`403` on other employees' payroll/attendance/tasks); blocked from self-approving leaves.
4. **End-to-End Frontend Parity & Build:** Run full Vitest suite, `npx tsc --noEmit`, `npm run build`, and live browser/API smoke verification before cutting Vite proxy over.

---

## 6. Unresolved Risks Identified

1. **Missing Live Supabase Credentials (`backend/.env`):** `DATABASE_URL` and `DIRECT_URL` are not yet configured locally; no live PostgreSQL connection or `prisma migrate dev` has executed yet.
2. **Legacy `ADMIN` Account Absence in SQLite:** Existing SQLite contains 10 users across 7 roles (`employee`..`ceo`) with no `ADMIN` user; an explicit Admin bootstrap procedure is required during Phase 5 seeding.
3. **Polymorphic `audit_logs.entity_id` / `finance_payments.related_entity_id`:** In SQLite some audit rows store numeric IDs as strings (`"1"`) or composite codes; migration must convert matching IDs to deterministic UUIDs and preserve unlinked legacy string identifiers cleanly without failing FK constraints.
4. **Row-Level Security (RLS) if Client Direct Access Is Added:** Current architecture keeps all DB access server-side via Prisma over `DATABASE_URL` (recommended). If Supabase client SDK direct browser access is ever enabled later, strict RLS policies must be authored before exposing `SUPABASE_ANON_KEY`.
