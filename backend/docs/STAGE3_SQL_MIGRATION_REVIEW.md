# Bright Grid Global — Stage 3 Step 1: Pre-Migration Backup & SQL Migration Review

> **Status:** PREPARATION COMPLETE — **NO DDL OR DML HAS BEEN EXECUTED ON SUPABASE.**
> Waiting for explicit user approval before applying any SQL, Prisma migration history registration, RBAC seeding, or data migration.

---

## 1. SQLite Source & Backup Verification Report

| Check | Source Database | Pre-Supabase Backup |
| --- | --- | --- |
| **File Path** | `server/data/brightgrid.sqlite` | `server/data/backups/brightgrid-pre-supabase-backup.sqlite` |
| **File Size** | `724,992` bytes | `724,992` bytes |
| **SHA-256** | `2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207` | `2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207` |
| **`PRAGMA integrity_check`** | `ok` | `ok` |
| **Table Count** | `99` | `99` |
| **Total Rows** | `308` (across `81` non-empty tables) | `308` |
| **Per-Table Count Diffs** | `0` (`exactByteMatch: true`) | `0` |

---

## 2. Generated PostgreSQL Migration Script (`migration.sql`)

- **Migration Folder:** `backend/prisma/migrations/20261215110000_init_bright_grid_global/migration.sql`
- **Migration Lock:** `backend/prisma/migrations/migration_lock.toml` (`provider = "postgresql"`)
- **Generated With:** `npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script --output prisma/migrations/20261215110000_init_bright_grid_global/migration.sql`
- **File Stats:** `104,732` bytes, `2,668` lines (`2,667` newline-terminated), UTF-8 without BOM

### DDL Inventory & Safety Inspection

| DDL Element | Count | Verification Summary |
| --- | ---: | --- |
| `CREATE SCHEMA IF NOT EXISTS "public"` | `1` | Safe idempotent schema guard |
| `CREATE TYPE ... AS ENUM` | `11` | `AccountStatus`, `EmploymentStatus`, `AttendanceStatus`, `AdjustmentStatus`, `LeaveStatus`, `TaskPriority`, `TaskStatus` (includes `NEW`, `ACCEPTED`, `ON_HOLD`, `SUBMITTED`, `REWORK_REQUIRED`, `CANCELLED`), `ProjectStatus`, `ReportStatus`, `PayrollStatus`, `ExpenseStatus` (includes `UNDER_REVIEW`) |
| `CREATE TABLE` | `113` | All `99` SQLite-parity tables + `14` Phase-1 normalized/RBAC tables (`UUID` PKs without requiring `pgcrypto`/`uuid-ossp`) |
| `CREATE UNIQUE INDEX` | `47` | Preserves all single/composite unique constraints including `leave_balances(employee_id, year, category)`, `tasks(task_code)`, `teams(team_code)` |
| `CREATE INDEX` | `92` | Preserves all regular and composite query indexes (`audit_logs`, `messages`, `tasks`, `team_members`, `attendance_records`, `payroll_records`, etc.) |
| `ALTER TABLE ... FOREIGN KEY` | `158` | `CASCADE`: `115`, `SET NULL`: `25`, `RESTRICT`: `18` |
| Destructive Operations (`DROP`, `TRUNCATE`, `DELETE`, `ALTER ... DROP`) | **`0`** | Clean greenfield creation script only |

### Key Nullability & Default Observations
- `messages.recipient_employee_id` is nullable (`UUID` without `NOT NULL`) for broadcast/channel messages.
- `documents.employee_id`, `calendar_events.employee_id`, `survey_responses.employee_id`, and `users.password_hash` are nullable as required.
- Tables with `@updatedAt` columns (`updated_at TIMESTAMP(3) NOT NULL`) have no SQL `DEFAULT`, so the ETL script must explicitly populate `updated_at` on `INSERT` (using SQLite's `updated_at`, `created_at`, or `NOW()`).

---

## 3. Prisma Migration History Synchronization Plan

**Important:** Executing `migration.sql` manually in Supabase SQL Editor creates the tables/types/indexes in `public`, **but does NOT automatically create or populate Prisma's `_prisma_migrations` table**.

If you execute `backend/prisma/migrations/20261215110000_init_bright_grid_global/migration.sql` manually via **Supabase SQL Editor**, synchronize Prisma immediately afterward from `backend/` using:

```powershell
Set-Location "d:\New folder\backend"
npx prisma migrate resolve --applied "20261215110000_init_bright_grid_global"
npx prisma migrate status
```

- `prisma migrate resolve --applied` creates `_prisma_migrations` (if absent) and records the exact SHA-256 checksum and timestamp of `20261215110000_init_bright_grid_global` as applied.
- `prisma migrate status` must report `Database schema is up to date!`.
- Alternatively, if you authorize CLI execution instead of manual SQL Editor, `npx prisma migrate deploy` executes `migration.sql` AND records `_prisma_migrations` atomically in one step.

---

## 4. RBAC Seed Plan (8 Roles & 19 Permissions)

Ready-to-review SQL script saved in `backend/docs/STAGE3_RBAC_SEED_AND_VERIFICATION.sql` (Part 1):
- **19 Permissions** across `employees`, `rbac`, `attendance`, `leave`, `tasks`, `finance`, `projects`, `reports`, `security`, and `admin`.
- **8 Roles:** `ADMIN` (privileged, all 19 permissions), `CEO` (privileged, 7 permissions), `HR` (7 permissions), `FINANCE` (5 permissions), `PDO` (5 permissions), `MANAGER` (8 permissions), `TEAM_LEADER` (6 permissions), `EMPLOYEE` (3 permissions).
- Uses deterministic RFC 4122 UUIDv5 IDs and `ON CONFLICT ... DO UPDATE` / `DO NOTHING` so re-running never fails or duplicates records.

---

## 5. Deterministic SQLite-to-PostgreSQL ETL Plan (`UUIDv5`)

1. **Deterministic ID Mapping:**
   - Generate UUIDv5 using RFC 4122 DNS namespace (`6ba7b810-9dad-11d1-80b4-00c04fd430c8`) keyed by `"bgg:<table_name>:<sqlite_integer_id>"`.
   - Preserve native 36-character UUID primary keys (`sessions.id`) directly.
   - Because every primary/foreign key resolves deterministically, re-running ETL (`ON CONFLICT DO NOTHING` / `upsert`) will never create duplicate records.
2. **Legacy Authentication Compatibility:**
   - Combine SQLite `users(password_salt, password_hash)` using `encodeLegacyScryptCredential(saltHex, hashHex)` -> `$legacy-scrypt$<saltHex>$<hashHex>` into `users.password_hash` (without reading or printing plaintext passwords).
   - Set `users.status = 'ACTIVE'` for `is_active = 1` (`'DEACTIVATED'` otherwise), preserve `users.role` and `users.is_active`, and insert matching `user_roles` rows linking each of the `10` users to their uppercase RBAC role (`CEO`, `EMPLOYEE`, `FINANCE`, `HR`, `MANAGER`, `PDO`, `TEAM_LEADER`).
3. **Value & Enum Normalizations:**
   - Convert SQLite integer flags (`0`/`1`) to PostgreSQL `Boolean`.
   - Normalize SQLite Title Case strings to uppercase Prisma enums: `employment_status` (`ACTIVE`), `expenses.status` (`UNDER_REVIEW`, `PAID`, etc.), `leave_applications.status` (`APPROVED`, `PENDING`, etc.), `projects.status` (`ACTIVE`, `PLANNING`), `tasks.priority` (`HIGH`, `CRITICAL`, `MEDIUM`), `tasks.status` (`NEW`, `ACCEPTED`, `IN_PROGRESS`, `SUBMITTED`, `COMPLETED`, etc.).
   - Convert SQLite JSON `TEXT` columns (`details_json`, `key_results_json`, `attachments_json`, `targets_json`, `hidden_widgets_json`, `pinned_shortcuts_json`) via `JSON.parse()` with `{}`/`[]` fallback.
4. **Topological 5-Tier Load Order (158 FKs + Self-Ref Cycle Resolution):**
   - **Tier 1 (15 root tables):** `appraisal_cycles`, `ceo_strategic_goals`, `courses`, `departments` *(with `head_employee_id = NULL`)*, `finance_payments`, `finance_payroll_cycles`, `finance_revenue_entries`, `finance_tax_compliance`, `finance_vendors`, `leave_policies`, `meetings`, `shifts`, `surveys`, `users`, `wellbeing_resources`
   - **Tier 2 (8 tables):** `announcements`, `department_details`, `employees` *(Pass 1 with `manager_id = NULL`, `reporting_manager_id = NULL`, followed by Pass 2 `UPDATE` for non-null manager links)*, `finance_invoices`, `job_openings`, `login_history`, `projects`, `sessions`
   - **Tier 3 (54 tables):** `attendance_records`, `audit_logs`, `calendar_events`, `candidates`, `ceo_executive_decisions`, `company_assets`, `dashboard_preferences`, `department_budget_requests`, `department_goals`, `designation_history`, `documents`, `employee_learning`, `employee_probation_records`, `employee_shifts`, `employee_skills`, `expenses`, `finance_salary_structures`, `goals_okrs`, `it_requests`, `leave_applications`, `leave_balances`, `manager_departments`, `manager_escalations`, `manager_preferences`, `meeting_participants`, `mentorship_requests`, `messages`, `notification_preferences`, `notifications`, `offboarding_requests`, `onboarding_items`, `payroll_queries`, `payroll_records`, `pdo_budget_requests`, `pdo_defects`, `pdo_project_assignments`, `pdo_tech_docs`, `performance_reviews`, `personal_notes`, `project_discussions`, `project_members`, `project_milestones`, `project_proposals`, `recognitions`, `salary_coordination_requests`, `shift_change_requests`, `support_tickets`, `survey_responses`, `tasks`, `tax_declarations`, `team_leader_feedback`, `teams`, `travel_requests`, `work_reports`
   - **Tier 4 (21 tables):** `asset_requests`, `attendance_audit_logs`, `attendance_breaks`, `attendance_corrections`, `meeting_action_items`, `pdo_qa_reviews`, `recognition_recommendations`, `support_ticket_replies`, `task_activity_logs`, `task_comments`, `task_review_history`, `task_tl_details`, `team_documents`, `team_escalations`, `team_goals`, `team_issues`, `team_members`, `team_projects`, `team_reports`, `team_resource_requests`, `training_recommendations`
   - **Tier 5 (1 table):** `team_issue_comments`
5. **Post-ETL Verification:**
   - Execute Part 2 & Part 3 of `backend/docs/STAGE3_RBAC_SEED_AND_VERIFICATION.sql` confirming exact `0` `row_diff` across all 99 tables (`308` rows total), 8 seeded roles, `$legacy-scrypt$` user credentials, and `0` missing employee/RBAC links.

---

## 6. Remaining Risks & Blockers

1. **Manual SQL Editor Desync Risk:** Running `migration.sql` in Supabase SQL Editor without running `npx prisma migrate resolve --applied "20261215110000_init_bright_grid_global"` afterward would leave `_prisma_migrations` empty and block future `prisma migrate deploy` calls.
2. **Indirect Reference Columns (`entity_id`, JSON blobs):** `audit_logs.entity_id` currently stores 36-char session UUIDs (`entity_type = 'session'`) and needs no integer translation; `finance_payments.related_entity_id` and `manager_escalations.issue_id` should be translated during ETL if non-null.
3. **`ADMIN` Account Bootstrap:** SQLite contains `10` active users across `7` roles (`ceo`, `employee`, `finance`, `hr`, `manager`, `pdo`, `team_leader`) and `0` `ADMIN` users; an `ADMIN` user can be provisioned securely after cutover without affecting migrated accounts.
4. **Live Cutover Still Deferred:** Existing website frontend (`src/`) and Express SQLite server (port `4000`) continue running unchanged until post-migration acceptance tests pass.
