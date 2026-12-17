# Bright Grid Global — Stage 6B: ETL Dry-Run Execution Report

**Command Executed:** `npx tsx scripts/migrate-sqlite-to-supabase.ts --dry-run` (from `backend/`)  
**Execution Outcome:** **PASS (`passed: true`, exit code `0`)**  
**Write Operations Executed:** **`0`** (`writeLockActive: true`, `selectQueriesExecuted: 7`, `writeQueriesExecuted: 0`)

## 1. Source & Backup Validation

- **Source SQLite (`brightgrid.sqlite`):** `724,992 bytes`, SHA-256 `2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207`, `integrity_check: ok`, `0` FK violations, `99` tables (`81` non-empty / `18` empty), `308` total rows.
- **Backup SQLite:** Exact byte-for-byte parity (`sourceEqualsBackup: true`).

## 2. Target PostgreSQL Inspection (`SELECT`-Only)

- **Identity & Version:** `postgres/public`, `PostgreSQL 17.12 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit`
- **Schema Objects:** `113` tables, `11` enums, `252` indexes, `113` PKs, `158` FKs
- **RBAC Preserved:** `8` roles, `19` permissions, `60` mappings, `0` orphans/duplicates; `0` non-empty non-RBAC tables.

## 3. Complete 99-Table Reconciliation (`308 / 308` Source Records Planned & Valid)

| SQLite Table | Tier | Source Count | Planned Count | Valid | Invalid | Status |
| --- | ---: | ---: | ---: | ---: | ---: | :---: |
| `announcements` | 2 | 3 | 3 | 3 | 0 | **READY** |
| `appraisal_cycles` | 1 | 1 | 1 | 1 | 0 | **READY** |
| `asset_requests` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `attendance_audit_logs` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `attendance_breaks` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `attendance_corrections` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `attendance_records` | 3 | 7 | 7 | 7 | 0 | **READY** |
| `audit_logs` | 3 | 33 | 33 | 33 | 0 | **READY** |
| `calendar_events` | 3 | 3 | 3 | 3 | 0 | **READY** |
| `candidates` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `ceo_executive_decisions` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `ceo_strategic_goals` | 1 | 3 | 3 | 3 | 0 | **READY** |
| `company_assets` | 3 | 3 | 3 | 3 | 0 | **READY** |
| `courses` | 1 | 2 | 2 | 2 | 0 | **READY** |
| `dashboard_preferences` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `department_budget_requests` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `department_details` | 2 | 2 | 2 | 2 | 0 | **READY** |
| `department_goals` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `departments` | 1 | 4 | 4 | 4 | 0 | **READY** |
| `designation_history` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `documents` | 3 | 6 | 6 | 6 | 0 | **READY** |
| `employee_learning` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `employee_probation_records` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `employee_shifts` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `employee_skills` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `employees` | 2 | 10 | 10 | 10 | 0 | **READY** |
| `expenses` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `finance_invoices` | 2 | 2 | 2 | 2 | 0 | **READY** |
| `finance_payments` | 1 | 1 | 1 | 1 | 0 | **READY** |
| `finance_payroll_cycles` | 1 | 1 | 1 | 1 | 0 | **READY** |
| `finance_revenue_entries` | 1 | 1 | 1 | 1 | 0 | **READY** |
| `finance_salary_structures` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `finance_tax_compliance` | 1 | 1 | 1 | 1 | 0 | **READY** |
| `finance_vendors` | 1 | 1 | 1 | 1 | 0 | **READY** |
| `goals_okrs` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `it_requests` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `job_openings` | 2 | 2 | 2 | 2 | 0 | **READY** |
| `leave_applications` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `leave_balances` | 3 | 16 | 16 | 16 | 0 | **READY** |
| `leave_policies` | 1 | 8 | 8 | 8 | 0 | **READY** |
| `login_history` | 2 | 33 | 33 | 33 | 0 | **READY** |
| `manager_departments` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `manager_escalations` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `manager_preferences` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `meeting_action_items` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `meeting_participants` | 3 | 3 | 3 | 3 | 0 | **READY** |
| `meetings` | 1 | 2 | 2 | 2 | 0 | **READY** |
| `mentorship_requests` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `messages` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `notification_preferences` | 3 | 7 | 7 | 7 | 0 | **READY** |
| `notifications` | 3 | 12 | 12 | 12 | 0 | **READY** |
| `offboarding_requests` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `onboarding_items` | 3 | 5 | 5 | 5 | 0 | **READY** |
| `payroll_queries` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `payroll_records` | 3 | 4 | 4 | 4 | 0 | **READY** |
| `pdo_budget_requests` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `pdo_defects` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `pdo_project_assignments` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `pdo_qa_reviews` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `pdo_tech_docs` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `performance_reviews` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `personal_notes` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `project_discussions` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `project_members` | 3 | 3 | 3 | 3 | 0 | **READY** |
| `project_milestones` | 3 | 3 | 3 | 3 | 0 | **READY** |
| `project_proposals` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `projects` | 2 | 4 | 4 | 4 | 0 | **READY** |
| `recognition_recommendations` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `recognitions` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `salary_coordination_requests` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `sessions` | 2 | 33 | 33 | 33 | 0 | **READY** |
| `shift_change_requests` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `shifts` | 1 | 3 | 3 | 3 | 0 | **READY** |
| `support_ticket_replies` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `support_tickets` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `survey_responses` | 3 | 0 | 0 | 0 | 0 | **READY** |
| `surveys` | 1 | 2 | 2 | 2 | 0 | **READY** |
| `task_activity_logs` | 4 | 5 | 5 | 5 | 0 | **READY** |
| `task_comments` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `task_review_history` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `task_tl_details` | 4 | 5 | 5 | 5 | 0 | **READY** |
| `tasks` | 3 | 5 | 5 | 5 | 0 | **READY** |
| `tax_declarations` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `team_documents` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `team_escalations` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `team_goals` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `team_issue_comments` | 5 | 0 | 0 | 0 | 0 | **READY** |
| `team_issues` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `team_leader_feedback` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `team_members` | 4 | 2 | 2 | 2 | 0 | **READY** |
| `team_projects` | 4 | 3 | 3 | 3 | 0 | **READY** |
| `team_reports` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `team_resource_requests` | 4 | 1 | 1 | 1 | 0 | **READY** |
| `teams` | 3 | 2 | 2 | 2 | 0 | **READY** |
| `training_recommendations` | 4 | 0 | 0 | 0 | 0 | **READY** |
| `travel_requests` | 3 | 1 | 1 | 1 | 0 | **READY** |
| `users` | 1 | 10 | 10 | 10 | 0 | **READY** |
| `wellbeing_resources` | 1 | 2 | 2 | 2 | 0 | **READY** |
| `work_reports` | 3 | 0 | 0 | 0 | 0 | **READY** |

**Totals:** `99` SQLite tables | Source: **`308`** | Planned: **`308`** | Valid: **`308`** | Invalid: **`0`**

### Separately Accounted Target Records (Not Counted as Original SQLite Source Rows)
- **Derived `user_roles` Mappings (In Memory Only):** `10` rows linking the `10` active users to seeded PostgreSQL role UUIDs
- **Pre-Existing RBAC Seed Records (Preserved Untouched):** `8` `roles`, `19` `permissions`, `60` `role_permissions`
