# Bright Grid Global — Stage 3, Step 3: Supabase Schema Execution Guide

**Target Project:** Supabase PostgreSQL (`postgres` database, `public` schema)  
**Reviewed Migration File:** `backend/prisma/migrations/20261215110000_init_bright_grid_global/migration.sql`  
**Reviewed SHA-256:** `850890b8704b6cc8e71eee334c170fb719c58022d692b6a3e4e1b173ee0b162b`  
**Step 2 Audit Status:** `1. READY FOR MANUAL SQL EXECUTION`

---

## 1. Execution Prerequisites (Verified Before Execution)

1. Preflight check passed with **`0` tables**, **`0` enums**, **`0` indexes**, **`0` constraints**, and **`_prisma_migrations` absent** in Supabase `public` schema.
2. SQLite source (`server/data/brightgrid.sqlite`) and backup (`server/data/backups/brightgrid-pre-supabase-backup.sqlite`) match byte-for-byte (`724,992` bytes, `99` tables, `308` rows).
3. No `migration.sql` edits were made after Stage 3 Step 2 approval (`2,667` content lines, `104,732` bytes, UTF-8 without BOM).

---

## 2. Supabase SQL Editor Execution Instructions

Open **Supabase Dashboard → SQL Editor → New query** for the Bright Grid Global project (`db.gfspzgdzvepnyoealdlr.supabase.co`).

### Option A — Single-Block Transactional Execution (Recommended for Clean Greenfield DB)
Because `migration.sql` contains `2,667` lines without an outer `BEGIN; ... COMMIT;`, wrapping it cleanly ensures atomic all-or-nothing execution:
1. Paste `BEGIN;` at the top.
2. Paste the complete contents of `backend/prisma/migrations/20261215110000_init_bright_grid_global/migration.sql` (`lines 1–2667`).
3. Paste `COMMIT;` at the bottom.
4. Click **Run**.

### Option B — Execute in 6 Manageable Sections (Strict Order Required)
If pasting in smaller batches inside Supabase SQL Editor, execute these exact statement-boundary sections **in exact order A → F**:

| Section | Contents | Exact Line Range in `migration.sql` |
| --- | --- | --- |
| **Section A** | `CREATE SCHEMA` + `11` `CREATE TYPE ... AS ENUM` definitions | Lines `1` – `36` |
| **Section B** | `CREATE TABLE` batch 1 (tables `1`–`38`: `users` through `leave_applications`) | Lines `37` – `653` |
| **Section C** | `CREATE TABLE` batch 2 (tables `39`–`76`: `leave_approvals` through `support_ticket_replies`) | Lines `654` – `1208` |
| **Section D** | `CREATE TABLE` batch 3 (tables `77`–`113`: `support_tickets` through `ceo_executive_decisions`) | Lines `1209` – `1777` |
| **Section E** | `139` Index statements (`47` `CREATE UNIQUE INDEX` + `92` `CREATE INDEX`) | Lines `1778` – `2194` |
| **Section F** | `158` `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` statements | Lines `2195` – `2667` |

> **Do not run RBAC seed SQL or ETL in Step 3.** Schema DDL only.

---

## 3. Expected Results After Execution

| Object Category | Expected Count in `public` |
| --- | ---: |
| Tables (`BASE TABLE`) | **`113`** |
| PostgreSQL Enums (`typtype = 'e'`) | **`11`** |
| Unique Indexes (`CREATE UNIQUE INDEX`) | **`47`** |
| Non-Unique Indexes (`CREATE INDEX`) | **`92`** |
| Primary Key Constraints | **`113`** |
| Foreign Key Constraints | **`158`** (`115` `CASCADE`, `25` `SET NULL`, `18` `RESTRICT`) |
| Destructive Ops Executed | **`0`** |

*(Total `pg_indexes` rows in `public` = `113` PK indexes + `47` unique indexes + `92` regular indexes = **`252`**.)*

---

## 4. Read-Only Post-Execution Verification Queries (`SELECT` Only)

Run these queries in Supabase SQL Editor (or via approved read-only Prisma verification) immediately after DDL execution:

```sql
-- 1. Verify table, enum, index, and FK counts
SELECT
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS public_tables_count,
  (SELECT COUNT(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e') AS public_enums_count,
  (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public') AS total_public_indexes,
  (SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'PRIMARY KEY') AS pk_constraints,
  (SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY') AS fk_constraints;

-- 2. List all 11 enums
SELECT t.typname AS enum_name, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS values
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public'
GROUP BY t.typname
ORDER BY t.typname;

-- 3. List all 113 created tables
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
```

---

## 5. Failure Handling, Rollback Limitations & Recovery

- **PostgreSQL / SQL Editor Behavior:** DDL in PostgreSQL is transactional *only if wrapped in `BEGIN; ... COMMIT;`* (Option A) or executed as a single implicit transaction block. If you use Option B across 6 separate runs and a later section fails, objects from earlier completed sections remain in `public`.
- **Recovery Before Proceeding to Step 4:**
  1. Never run `npx prisma migrate resolve --applied` on a partial or failed execution.
  2. Inspect the exact failing statement/error in SQL Editor.
  3. Because the preflight verified the target `public` schema started completely empty (`0` tables, `0` user data) and SQLite remains untouched, if a partial manual DDL run must be reset cleanly before retry, run cleanup ONLY after confirming zero production/migrated data exists in Supabase:
     - Inspect remaining objects (`information_schema.tables`), resolve the cause, and re-run cleanly only after explicit review.

---

## 6. Required Next Step After Verification: Step 4 Prisma Migration History Synchronization

Manual execution in Supabase SQL Editor **does not create or update `_prisma_migrations`**.

Immediately after verifying all `113` tables, `11` enums, `252` indexes, and `158` FKs exist in Supabase `public`:
1. Proceed to **Stage 3, Step 4**.
2. Run inside `d:\New folder\backend`:
   ```powershell
   npx prisma migrate resolve --applied "20261215110000_init_bright_grid_global"
   npx prisma migrate status
   ```
3. Confirm `prisma migrate status` reports **`Database schema is up to date!`** before proceeding to Step 5 (RBAC Seed).
