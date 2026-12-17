# Bright Grid Global — Stage 6A: Foreign Key, Circular Dependency & Deterministic ID Mapping

## 1. Deterministic Primary Key & UUIDv5 Strategy

- **Algorithm:** RFC 4122 UUIDv5 using standard DNS namespace `6ba7b810-9dad-11d1-80b4-00c04fd430c8`:
  `id = uuidv5("bgg:<table>:<sqlite_integer_id>")`
- **Native UUID Preservation (`sessions`):** All `33/33` rows in `sessions` already store valid 36-character UUID primary keys (`TEXT`). These **must be preserved verbatim** (not re-hashed to UUIDv5) so `audit_logs.entity_id` (`entity_type = 'session'`, `33` rows) remains referentially valid.
- **1:1 Extension Tables Sharing Parent Primary Key (`8` Tables):** These tables have no independent `id` column; their PK is the parent FK and MUST map using the **parent table's** UUIDv5 key:
  - `dashboard_preferences.employee_id` → `uuidv5("bgg:employees:<employee_id>")`
  - `employee_probation_records.employee_id` → `uuidv5("bgg:employees:<employee_id>")`
  - `finance_salary_structures.employee_id` → `uuidv5("bgg:employees:<employee_id>")`
  - `manager_preferences.employee_id` → `uuidv5("bgg:employees:<employee_id>")`
  - `notification_preferences.employee_id` → `uuidv5("bgg:employees:<employee_id>")`
  - `department_details.department_id` → `uuidv5("bgg:departments:<department_id>")`
  - `task_tl_details.task_id` → `uuidv5("bgg:tasks:<task_id>")`
  - `team_projects.project_id` → `uuidv5("bgg:projects:<project_id>")`
- **Derived Join Table (`user_roles`):** `id = uuidv5("bgg:user_roles:<sqlite_user_id>:<ROLE_NAME>")` linking `uuidv5("bgg:users:<sqlite_user_id>")` to the seeded `roles.id`.

### Sample Deterministic User ID Mappings (`users`, No Credentials Printed)

| SQLite `users.id` | Legacy Role | Target RBAC Role | Active | Deterministic Target UUIDv5 (`bgg:users:<id>`) |
| ---: | --- | --- | :---: | --- |
| 1 | `employee` | `EMPLOYEE` | `true` | `ee45f724-9308-5308-92f9-1d9d94f9f784` |
| 2 | `employee` | `EMPLOYEE` | `true` | `a45e7d35-c7bb-578a-b593-56625c9c8ad1` |
| 3 | `hr` | `HR` | `true` | `f55c15ac-37f6-5740-a5f9-c0fd1f43587a` |
| 4 | `ceo` | `CEO` | `true` | `c0e723c3-b2ab-5299-bcea-39ffd5162bb8` |
| 5 | `team_leader` | `TEAM_LEADER` | `true` | `f1e2531e-85fa-5335-b9a3-98b2dcf0574d` |
| 6 | `team_leader` | `TEAM_LEADER` | `true` | `28cac25e-c845-5f39-9342-3668b34a32cd` |
| 7 | `manager` | `MANAGER` | `true` | `2b37d251-a7c7-5f7b-89cb-15ff3ba04162` |
| 8 | `manager` | `MANAGER` | `true` | `26f423ba-dbb5-5a50-b523-750a69349063` |
| 9 | `finance` | `FINANCE` | `true` | `2a896deb-7a91-5564-bd05-10f1c6dc4188` |
| 10 | `pdo` | `PDO` | `true` | `bd864244-c796-5445-9ad7-77ba3090d7bb` |

## 2. Indirect & Non-FK Reference Columns Requiring Translation

| Table.Column | Target UUID Reference | Live SQLite State | ETL Rule |
| --- | --- | --- | --- |
| `messages.department_id` | `departments.id` | `1` non-null row (`1`) | Map nullable int → `uuidv5("bgg:departments:<id>")` |
| `task_activity_logs.actor_employee_id` | `employees.id` | `5/5` rows non-null | Map nullable int → `uuidv5("bgg:employees:<id>")` |
| `job_openings.created_by_employee_id` | `employees.id` | `2/2` rows (`3`) | Map int → `uuidv5("bgg:employees:<id>")` |
| `salary_coordination_requests.requested_by_employee_id` | `employees.id` | `0` rows | Map int → `uuidv5("bgg:employees:<id>")` |
| `audit_logs.user_id` & `audit_logs.employee_id` | `users.id` / `employees.id` | `33/33` rows non-null | Also populate `actor_user_id = user_id`, `details = details_json` |
| `audit_logs.entity_id` | String ref (`session` UUID) | `33/33` `entity_type="session"`, len `36` | Preserve string if UUID; translate if numeric int in future |
| `leave_applications.parent_leave_id` | `leave_applications.id` | `0` non-null rows | Two-pass or parent lookup if non-null |
| `finance_payments.related_entity_id` | Nullable UUID | `1` row (`null`) | Preserve `null` (or map if present) |
| `manager_escalations.issue_id` | `team_issues.id` | `0` rows | Map nullable int → `uuidv5("bgg:team_issues:<id>")` |
| `tasks.created_by` | `employees.id` (nullable) | Not in SQLite `tasks` | Set `null` (or resolve `assigned_by` name safely) |

## 3. Circular & Self-Referential Foreign Keys Analysis

1. **`departments` ↔ `employees` Mutual Cycle:**
   - `employees.department_id -> departments.id` (`NOT NULL`, `ON DELETE RESTRICT`)
   - `departments.head_employee_id -> employees.id` (`NULL`, `ON DELETE SET NULL`)
   - **Resolution:** Pass 1 inserts `departments` in Tier 1 with `head_employee_id = NULL` (SQLite only stores `head_name`). Pass 1 inserts `employees` in Tier 2 referencing Tier 1 `departments.id`. Optionally Pass 2 links `departments.head_employee_id` by matching `head_name` if unambiguous.
2. **`employees` Self-Referential FKs (`manager_id`, `reporting_manager_id`):**
   - Both reference `employees.id` (`NULL`, `ON DELETE SET NULL`). Currently `0` non-null `reporting_manager_id` rows in SQLite.
   - **Resolution:** Pass 1 inserts all `employees` with `manager_id = NULL, reporting_manager_id = NULL`; Pass 2 updates non-null `reporting_manager_id` (and mirrors `manager_id`) once all employee rows exist.

## 4. 5-Tier FK Topological Insertion Order (`99` Tables)

- **Tier 1 (`15` root tables):** `appraisal_cycles`, `ceo_strategic_goals`, `courses`, `departments` *(Pass 1: `head_employee_id = NULL`)*, `finance_payments`, `finance_payroll_cycles`, `finance_revenue_entries`, `finance_tax_compliance`, `finance_vendors`, `leave_policies`, `meetings`, `shifts`, `surveys`, `users`, `wellbeing_resources`
- **Tier 2 (`8` tables + `user_roles`):** `announcements`, `department_details`, `employees` *(Pass 1 null managers → Pass 2 update)*, `user_roles` *(derived from `users.role`)*, `finance_invoices`, `job_openings`, `login_history`, `projects`, `sessions`
- **Tier 3 (`54` tables):** `attendance_records`, `audit_logs`, `calendar_events`, `candidates`, `ceo_executive_decisions`, `company_assets`, `dashboard_preferences`, `department_budget_requests`, `department_goals`, `designation_history`, `documents`, `employee_learning`, `employee_probation_records`, `employee_shifts`, `employee_skills`, `expenses`, `finance_salary_structures`, `goals_okrs`, `it_requests`, `leave_applications`, `leave_balances`, `manager_departments`, `manager_escalations`, `manager_preferences`, `meeting_participants`, `mentorship_requests`, `messages`, `notification_preferences`, `notifications`, `offboarding_requests`, `onboarding_items`, `payroll_queries`, `payroll_records`, `pdo_budget_requests`, `pdo_defects`, `pdo_project_assignments`, `pdo_tech_docs`, `performance_reviews`, `personal_notes`, `project_discussions`, `project_members`, `project_milestones`, `project_proposals`, `recognitions`, `salary_coordination_requests`, `shift_change_requests`, `support_tickets`, `survey_responses`, `tasks`, `tax_declarations`, `team_leader_feedback`, `teams`, `travel_requests`, `work_reports`
- **Tier 4 (`21` tables):** `asset_requests`, `attendance_audit_logs`, `attendance_breaks`, `attendance_corrections`, `meeting_action_items`, `pdo_qa_reviews`, `recognition_recommendations`, `support_ticket_replies`, `task_activity_logs`, `task_comments`, `task_review_history`, `task_tl_details`, `team_documents`, `team_escalations`, `team_goals`, `team_issues`, `team_members`, `team_projects`, `team_reports`, `team_resource_requests`, `training_recommendations`
- **Tier 5 (`1` table):** `team_issue_comments`
