# Bright Grid Global — Stage 6B: Data Validation & Transformation Report

## 1. Transformation Totals Verified in Dry-Run

| Validation Dimension | Result |
| --- | --- |
| **Deterministic UUIDv5 IDs Generated** | `253` (`0` collisions) |
| **Native Session UUIDs Preserved Verbatim** | `33` / `33` |
| **Parent-PK Extension Rows Preserved** | `22` across `8` extension tables |
| **Legacy Scrypt Users Validated** | `10` / `10` (`0` invalid, `0` ADMIN accounts in source) |
| **Enum Field Conversions Validated** | `28` across `6` columns (`0` invalid values) |
| **Boolean (`0/1`) Conversions Validated** | `186` (`0` invalid values) |
| **`@updatedAt` Records Validated** | `84` row timestamps across populated SQLite tables (`0` missing) |
| **Validation Failures (FK / Unique / Required / Format)** | **`0`** |

## 2. Deterministic User ID & RBAC Role Mapping Preview (No Credentials Printed)

| SQLite User ID | Legacy Role | Target RBAC Role | Active | Deterministic Target UUIDv5 |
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

## 3. `@updatedAt` Source & Fallback Resolution Across Populated Tables

| Table | Populated Rows | Native `updated_at`? | Strategy Applied | Review Flag |
| --- | ---: | :---: | --- | :---: |
| `ceo_strategic_goals` | 3 | Yes | Preserve source.updated_at | OK |
| `departments` | 4 | **No** | Fallback to source.created_at | OK |
| `finance_payroll_cycles` | 1 | Yes | Preserve source.updated_at | OK |
| `users` | 10 | **No** | Fallback to source.created_at | OK |
| `department_details` | 2 | Yes | Preserve source.updated_at | OK |
| `employees` | 10 | Yes | Preserve source.updated_at | OK |
| `projects` | 4 | **No** | Fallback to source.start_date | OK |
| `attendance_records` | 7 | Yes | Preserve source.updated_at | OK |
| `candidates` | 2 | Yes | Preserve source.updated_at | OK |
| `dashboard_preferences` | 1 | Yes | Preserve source.updated_at | OK |
| `expenses` | 2 | Yes | Preserve source.updated_at | OK |
| `finance_salary_structures` | 2 | Yes | Preserve source.updated_at | OK |
| `goals_okrs` | 1 | Yes | Preserve source.updated_at | OK |
| `it_requests` | 1 | Yes | Preserve source.updated_at | OK |
| `leave_applications` | 2 | Yes | Preserve source.updated_at | OK |
| `leave_balances` | 16 | **No** | Deterministic parent employees.updated_at (no native timestamp on leave_balances) | **Review Note** |
| `manager_preferences` | 1 | Yes | Preserve source.updated_at | OK |
| `pdo_defects` | 1 | Yes | Preserve source.updated_at | OK |
| `pdo_tech_docs` | 1 | Yes | Preserve source.updated_at | OK |
| `personal_notes` | 2 | Yes | Preserve source.updated_at | OK |
| `project_proposals` | 1 | Yes | Preserve source.updated_at | OK |
| `support_tickets` | 1 | Yes | Preserve source.updated_at | OK |
| `tasks` | 5 | Yes | Preserve source.updated_at | OK |
| `teams` | 2 | **No** | Fallback to source.created_at | OK |
| `team_goals` | 1 | Yes | Preserve source.updated_at | OK |
| `team_issues` | 1 | Yes | Preserve source.updated_at | OK |

> **Review Note on `leave_balances` (`16` rows):** `leave_balances` in SQLite has no timestamp column (`created_at` or `updated_at`). Per Stage 6B policy, the script derives a deterministic non-arbitrary fallback from each row's parent `employees.updated_at` timestamp (`0` `NOW()` calls used).

## 4. Circular FK & Audit Log Notes

- **Circular / Deferred FKs Tracked for Pass 2:** `0` non-null rows in current SQLite dataset (Pass 1 sets nullable circular columns to `NULL`; Pass 2 resolution logic unit-tested on synthetic manager graphs).
- **Audit Logs (`33` rows):** `actor_user_id` mapped via `bgg:users:<user_id>`, `employee_id` mapped via `bgg:employees:<employee_id>`, `entity_id` (`entity_type="session"`) preserved matching the `33` native session UUIDs, and `details` populated from validated `details_json`.
- **Invalid Records Found:** **`0`** (`failures: []`).
