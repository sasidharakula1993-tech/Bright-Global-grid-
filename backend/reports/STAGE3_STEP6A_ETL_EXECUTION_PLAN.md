# Bright Grid Global — Stage 6A: ETL Execution Strategy Plan (Planning Only)

> **No ETL or database writes were executed in Stage 6A.** This document specifies the blueprint for Stage 6B (`backend/scripts/migrate-sqlite-to-supabase.ts`).

## 1. End-to-End 16-Point Execution Strategy

1. **Pre-Migration Backup Verification:** Assert SHA-256 parity and `PRAGMA integrity_check = ok` on `brightgrid.sqlite` and `brightgrid-pre-supabase-backup.sqlite`; open SQLite strictly in memory / read-only mode.
2. **Target Database Preflight:** Verify `roles = 8`, `permissions = 19`, `role_permissions = 60`, `_prisma_migrations` synced, and `0` rows in all `110` non-RBAC application tables before live run.
3. **Parent-to-Child Ordering:** Execute inserts strictly across Tiers `1 → 2 → 3 → 4 → 5` (99 tables + `user_roles`).
4. **Circular FK Two-Pass Handling:** Insert `departments` (`head_employee_id = NULL`) in Tier 1, insert `employees` (`manager_id = NULL`, `reporting_manager_id = NULL`) in Tier 2 Pass 1, then run Pass 2 `UPDATE` for any non-null manager/extension parent references.
5. **Deterministic ID Mapping:** Use `uuidv5("bgg:<table>:<sqlite_id>")` for integer PKs/FKs; preserve `sessions.id` native UUIDs verbatim; use parent table UUIDv5 for the `8` 1:1 extension tables.
6. **Data Transformations:** Encode `users` scrypt credentials via `encodeLegacyScryptCredential(password_salt, password_hash)` (`$legacy-scrypt$...`); normalize `6` Title Case enum columns; cast `45` integer `0`/`1` flags to `Boolean`; parse `9` JSON strings; convert `114` DateTime/Date strings; pass explicit `updated_at` on all `27` SQLite-mapped `@updatedAt` tables.
7. **Batch Processing:** Given `308` total rows across `81` non-empty tables, process each table cleanly in deterministic PK order (`ORDER BY id` / parent PK) without splitting parent-child integrity.
8. **Transaction Boundaries:** Wrap the entire live ETL load (Tiers 1–5 + `user_roles` + Pass 2 updates) inside a single PostgreSQL `prisma.$transaction(..., { timeout: 60000 })` so partial writes roll back automatically on any error.
9. **Duplicate Prevention:** Because every primary key and unique constraint key is deterministic and target non-RBAC tables start at `0` rows, `upsert` / `ON CONFLICT DO NOTHING` guarantees zero duplicate rows.
10. **Retry & Idempotency:** Implement `--dry-run` mode (transforms & validates 100% of records in memory, rolls back/skips writes, outputs mapping counts) and idempotent `upsert` keyed by deterministic UUIDv5 PKs so re-runs converge cleanly.
11. **Failure Handling:** Abort immediately on any unhandled transformation error, missing parent FK, or invalid date/JSON/enum; log table name, source row ID, and sanitized reason (never passwords/hashes).
12. **Rollback Strategy:** Inside-transaction errors roll back automatically; if an executed transaction needs reversal before cutover, SQLite remains 100% untouched on port `4000` and non-RBAC tables can be cleared in reverse dependency order without touching `roles`/`permissions`/`role_permissions`.
13. **Post-Migration Row-Count Verification:** Run `STAGE3_RBAC_SEED_AND_VERIFICATION.sql` Part 2 verifying exact `row_diff = 0` for all `99` SQLite tables (`308` total rows) plus `user_roles = 10`.
14. **Foreign-Key Verification:** Verify `0` orphan references across `users ↔ employees`, `users ↔ user_roles`, `employees ↔ departments`, `tasks`, `projects`, `attendance_records`, and all child tables.
15. **Authentication Verification:** Verify `$legacy-scrypt$` prefix count = `10` in PostgreSQL (`0` plain/reset passwords), and in Stage 7 run `verifyAndUpgradePassword` against test/existing login flow.
16. **Final Source-to-Target Reconciliation:** Compare every table count, user role distribution, and RBAC permission linkage before approving any backend API cutover.

## 2. Table Execution Categorization

- **Direct Copy + UUIDv5 (+ Bool/Timestamp/Decimal/JSON Mapping):** `70` non-user/non-cycle/non-enum SQLite tables (`18` empty + `52` populated standard/extension tables).
- **Transformation-Heavy Tables:** `users` (scrypt consolidation + status + `updated_at = created_at`), `employees` (enum + two-pass), `expenses` (`Under Review`→`UNDER_REVIEW` + project FK), `leave_applications` (enum + dates + boolean), `projects` (enum + `updated_at`), `tasks` (2 enums + `updated_at`), `work_reports` (`submitted_at`), `audit_logs` (`actor_user_id` & `details` dual-fill), `messages` (nullable `recipient_employee_id` & `department_id`), `teams` (bool + `updated_at`), `leave_balances` (`updated_at`), `attendance_records` (server timestamps + bools).
- **Multi-Pass Tables:** `departments` (Tier 1), `employees` (Tier 2 Pass 1 & Pass 2), and `leave_applications` (self-ref `parent_leave_id` Pass 2 if populated).
- **Excluded / Separately Handled Tables (`14` Phase-1 Target-Only Tables):** `roles`, `permissions`, `role_permissions` (already seeded in Step 5A — **must NOT be wiped**); `user_roles` (`10` rows generated during ETL from `users.role`); `10` empty Phase-1 models (`password_invitations`, `designations`, `employee_documents`, `attendance`, `attendance_adjustments`, `leave_types`, `leave_approvals`, `task_assignments`, `payroll`, `budgets`) excluded from SQLite row copy and preserved at `0` rows.
