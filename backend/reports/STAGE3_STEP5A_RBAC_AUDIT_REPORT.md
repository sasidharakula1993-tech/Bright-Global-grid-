# Bright Grid Global — Stage 3, Step 5A: RBAC Seed Audit & Manual SQL Report

**Audit Date:** 2026-12-15  
**Execution Mode:** Read-only offline audit & SQL preparation — **Zero database writes, zero `prisma db seed` / ETL / migration executions.**

---

## 1. Files Inspected

1. `d:\New folder\backend\prisma\schema.prisma` (`Role`, `Permission`, `UserRole`, `RolePermission` models, lines 134–185)
2. `d:\New folder\backend\prisma\seed.ts` (authoritative `PERMISSIONS` array & `ROLE_DEFINITIONS` array, lines 6–134)
3. `d:\New folder\backend\docs\STAGE3_RBAC_SEED_AND_VERIFICATION.sql` (`19` permissions, `8` roles, `60` mappings, Part 1)
4. `d:\New folder\backend\prisma\migrations\20261215110000_init_bright_grid_global\migration.sql` (unique indexes and FK constraints on `roles`, `permissions`, `role_permissions`)
5. `d:\New folder\server\data\brightgrid.sqlite` *(read-only user role distribution inspection)*

---

## 2. Expected vs. Actual RBAC Counts (`seed.ts` vs. Prepared SQL)

| RBAC Entity | Expected | `seed.ts` | `STAGE3_RBAC_SEED_AND_VERIFICATION.sql` | `STAGE3_STEP5A_RBAC_SEED_MANUAL.sql` | Status |
| --- | ---: | ---: | ---: | ---: | :---: |
| **Roles** | `8` | `8` | `8` | `8` | **PASS** |
| **Permissions** | `19` | `19` | `19` | `19` | **PASS** |
| **Role-Permission Mappings** | `60` | `60` | `60` | `60` | **PASS** |
| `permDiffs` / `roleDiffs` | `0` | `—` | `0` | `0` | **PASS** |
| `missingPairs` / `extraPairs` | `0` | `—` | `0` | `0` | **PASS** |

### Per-Role Mapping Breakdown (`60` Total)
- `ADMIN` (`is_privileged: true`): **`19`** permissions
- `CEO` (`is_privileged: true`): **`7`** (`employee.read`, `attendance.read`, `leave.approve`, `project.manage`, `payroll.read`, `report.view`, `audit.read`)
- `HR` (`is_privileged: false`): **`7`** (`employee.create`, `employee.read`, `employee.update`, `attendance.read`, `leave.create`, `leave.approve`, `report.view`)
- `FINANCE` (`is_privileged: false`): **`5`** (`employee.read`, `payroll.read`, `payroll.manage`, `expense.manage`, `report.view`)
- `PDO` (`is_privileged: false`): **`5`** (`project.manage`, `task.create`, `task.assign`, `task.update`, `report.view`)
- `MANAGER` (`is_privileged: false`): **`8`** (`employee.read`, `attendance.read`, `leave.approve`, `task.create`, `task.assign`, `task.update`, `project.manage`, `report.view`)
- `TEAM_LEADER` (`is_privileged: false`): **`6`** (`employee.read`, `attendance.read`, `task.create`, `task.assign`, `task.update`, `report.view`)
- `EMPLOYEE` (`is_privileged: false`): **`3`** (`attendance.update`, `leave.create`, `task.update`)

### Legacy SQLite User Role Mapping Plan (Step 6 Reference Only — No Users Inserted in Step 5)
Existing SQLite `users` (`10` active accounts): `CEO` (`1`), `EMPLOYEE` (`2`), `FINANCE` (`1`), `HR` (`1`), `MANAGER` (`2`), `PDO` (`1`), `TEAM_LEADER` (`2`). `ADMIN` (`0` accounts — not auto-created).

---

## 3. UUIDv5 & Uniqueness Audit

- **Deterministic Algorithm:** RFC 4122 UUIDv5 (DNS namespace `6ba7b810-9dad-11d1-80b4-00c04fd430c8`) keyed by:
  - `bgg:permissions:<permission_key>` (`19` unique UUIDs)
  - `bgg:roles:<role_name>` (`8` unique UUIDs)
  - `bgg:role_permissions:<role_name>:<permission_key>` (`60` unique UUIDs)
- **Collision Check:** **`0` collisions** across all `87` UUIDv5 identifiers (`19 + 8 + 60`), and namespace prefix separation avoids collisions with SQLite table row IDs (`bgg:<table>:<sqlite_id>`).
- **Unique Indexes Verified in `migration.sql`:**
  - `permissions_permission_key_key` on `permissions("permission_key")` — **PASS**
  - `roles_name_key` on `roles("name")` — **PASS**
  - `role_permissions_role_id_permission_id_key` on `role_permissions("role_id", "permission_id")` — **PASS**

---

## 4. Foreign Key & Idempotency Audit

- **Execution Order:** Permissions (`19`) → Roles (`8`) → Role-Permission Mappings (`60`) inside `BEGIN; ... COMMIT;` (all pure `INSERT`s; 100% transaction-compatible).
- **FK Constraints Verified (`migration.sql`):**
  - `role_permissions_role_id_fkey` (`role_id -> roles.id ON DELETE CASCADE`) — **PASS**
  - `role_permissions_permission_id_fkey` (`permission_id -> permissions.id ON DELETE CASCADE`) — **PASS**
- **Idempotency & Existing-Record Preservation:**
  - `permissions` uses `ON CONFLICT ("permission_key") DO UPDATE SET "module" = EXCLUDED."module", "description" = EXCLUDED."description"` (preserves existing primary `id` UUID if present).
  - `roles` uses `ON CONFLICT ("name") DO UPDATE SET "description" = EXCLUDED."description", "is_privileged" = EXCLUDED."is_privileged", "updated_at" = NOW()` (preserves existing primary `id` UUID).
  - `role_permissions` resolves parent `"id"`s via `JOIN` on `roles("name")` & `permissions("permission_key")` and uses `ON CONFLICT ("role_id", "permission_id") DO NOTHING`, guaranteeing zero duplicate rows and zero FK errors on re-run.
  - Note on `seed.ts` behavior: `backend/prisma/seed.ts` also upserts `4` default departments (`ENG`, `HR`, `FIN`, `PDO`) and `3` `leave_types`; **Step 5A SQL intentionally scopes ONLY to RBAC (`roles`, `permissions`, `role_permissions`)** so Step 6 ETL loads SQLite `departments` cleanly without conflicting department codes.

---

## 5. Manual SQL Artifact Details

- **SQL File Path:** [STAGE3_STEP5A_RBAC_SEED_MANUAL.sql](file:///d:/New%20folder/backend/reports/STAGE3_STEP5A_RBAC_SEED_MANUAL.sql)
- **File Size / Lines:** `31,363` bytes, `144` lines (UTF-8 without BOM)
- **SHA-256:** `e5133cc8e1a80a46efefc5c027d9e2434c3c9c5b7585dfca6c54268b83c46404`
- **Verification Queries Included (`Step 4A` & `Step 4B`):** `SELECT`-only summary checking `roles = 8`, `permissions = 19`, `role_permissions = 60`, `0` orphans, `0` duplicates, and per-role permission breakdown.

---

## 6. Unresolved Issues

- **None (`0` unresolved issues / blockers).**

---

## 7. Final Verdict

# **`READY FOR MANUAL REVIEW`**

**Stopped cleanly after preparing [STAGE3_STEP5A_RBAC_SEED_MANUAL.sql](file:///d:/New%20folder/backend/reports/STAGE3_STEP5A_RBAC_SEED_MANUAL.sql) and this audit report (`d:\New folder\backend\reports\STAGE3_STEP5A_RBAC_AUDIT_REPORT.md`). Waiting for explicit approval before executing any database write.**
