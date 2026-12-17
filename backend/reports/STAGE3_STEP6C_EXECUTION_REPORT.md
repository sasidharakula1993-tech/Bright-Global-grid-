# Bright Grid Global — Stage 6C: SQLite-to-Supabase ETL Execution Report

**Approved Source Mode:** Option B — Strictly migrated from verified backup baseline (`server/data/backups/brightgrid-pre-supabase-backup.sqlite`, SHA-256 `2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207`, `308` rows).  
**Command Executed:** `npx tsx scripts/migrate-sqlite-to-supabase.ts --execute --confirm-stage-6c --use-backup-baseline`  
**Execution Status:** **PASS (`passed: true`, exit code `0`)**

## 1. Execution Metrics

| Metric | Observed Result | Status |
| --- | ---: | :---: |
| Source Tables Loaded | `99` | **PASS** |
| Source Baseline Rows (`brightgrid-pre-supabase-backup.sqlite`) | `308` | **PASS** |
| SQLite Rows Inserted Atomically (`$transaction`) | `308` | **PASS** |
| Post-Migration PostgreSQL Parity Rows (`99` tables) | `308` | **PASS** |
| Derived `user_roles` Inserted | `10` | **PASS** |
| Pass 2 Circular Reference Updates Executed | `0` | **PASS** |
| Mismatched Tables (`99` source tables) | `0` | **PASS** |
| Seeded RBAC Preserved (`roles` / `permissions` / `role_permissions`) | `8 / 19 / 60` | **PASS** |
| Legacy Scrypt Users Preserved (`$legacy-scrypt$%`) | `10 / 10` | **PASS** |

## 2. Notes on Live SQLite vs. Backup Baseline

- Pre-execution guard initially halted when comparing live `brightgrid.sqlite` (`311` rows due to 1 login event on port `4000`: `+1 session`, `+1 login_history`, `+1 audit_logs`) against `brightgrid-pre-supabase-backup.sqlite` (`308` rows).
- Following explicit user confirmation of **Option B**, migration ran strictly against the immutable `308`-row backup baseline without touching `brightgrid.sqlite`, `brightgrid-pre-supabase-backup.sqlite`, frontend, `.env`, or port `4000`.
