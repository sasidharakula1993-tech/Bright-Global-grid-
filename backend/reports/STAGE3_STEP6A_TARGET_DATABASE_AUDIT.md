# Bright Grid Global — Stage 6A: Target Supabase PostgreSQL & RBAC Audit

**Audit Mode:** Strictly read-only (`SELECT`-only queries via Prisma Client). **Zero database writes executed.**

## 1. Database Identity & Schema Objects

| Check | Expected | Observed Live Target | Status |
| --- | --- | --- | :---: |
| **Database & Schema** | `postgres` / `public` | `postgres` / `public` | **PASS** |
| **PostgreSQL Version** | `17.12` | `PostgreSQL 17.12 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit` | **PASS** |
| **Application Tables** | `113` | `113` | **PASS** |
| **Enum Types** | `11` | `11` | **PASS** |
| **Indexes (`public`, app)** | `252` | `252` (`113` PKs) | **PASS** |
| **Foreign Keys** | `158` | `158` | **PASS** |
| **`_prisma_migrations`** | `20261215110000_init_bright_grid_global` applied | `20261215110000_init_bright_grid_global` (`rolled_back_at: null`) | **PASS** |

## 2. RBAC Seed Verification

| RBAC Metric | Expected | Observed | Status |
| --- | ---: | ---: | :---: |
| Roles | `8` | `8` | **PASS** |
| Permissions | `19` | `19` | **PASS** |
| Role-Permission Mappings | `60` | `60` | **PASS** |
| Orphan `role_permissions` | `0` | `0` | **PASS** |
| Duplicate Role Names | `0` | `0` | **PASS** |
| Duplicate Permission Keys | `0` | `0` | **PASS** |

### Per-Role Permission Count Comparison

| Role | Privileged? | Expected Permissions | Observed Permissions | Status |
| --- | :---: | ---: | ---: | :---: |
| `ADMIN` | `true` | 19 | 19 | **PASS** |
| `CEO` | `true` | 7 | 7 | **PASS** |
| `EMPLOYEE` | `false` | 3 | 3 | **PASS** |
| `FINANCE` | `false` | 5 | 5 | **PASS** |
| `HR` | `false` | 7 | 7 | **PASS** |
| `MANAGER` | `false` | 8 | 8 | **PASS** |
| `PDO` | `false` | 5 | 5 | **PASS** |
| `TEAM_LEADER` | `false` | 6 | 6 | **PASS** |

## 3. Non-RBAC Application Table Inspection (`110` Tables Expected Empty)

- **Tables with `> 0` rows in Supabase `public` (`nonZeroTablesInSupabase`):** Only `3` tables (`permissions = 19`, `role_permissions = 60`, `roles = 8`).
- **Remaining `110` Application Tables:** Verified **`0` rows** in every single non-RBAC table — no unexpected records, stale tests, or conflicting data exist.
