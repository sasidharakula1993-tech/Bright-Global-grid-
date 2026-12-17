# Bright Grid Global — Stage 6A: Source SQLite Database & Backup Audit

**Audit Mode:** Strictly read-only inspection (`sql.js` in-memory load). **Zero modifications to SQLite files.**

## 1. File Integrity & Backup Parity Verification

| Property | Live Source (`server/data/brightgrid.sqlite`) | Backup (`server/data/backups/brightgrid-pre-supabase-backup.sqlite`) | Status |
| --- | --- | --- | :---: |
| **Exists** | `true` | `true` | **PASS** |
| **File Size** | `724,992 bytes` | `724,992 bytes` | **PASS** |
| **SHA-256** | `2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207` | `2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207` | **PASS (Byte-for-Byte Match: true)** |
| **`PRAGMA integrity_check`** | `ok` | `ok` | **PASS** |
| **`PRAGMA foreign_key_check`** | `0` violations | `0` violations | **PASS** |
| **Total Tables** | `99` | `99` | **PASS** |
| **Non-Empty / Empty Tables** | `81` non-empty / `18` empty | `81` / `18` | **PASS** |
| **Total Rows** | `308` | `308` (`0` per-table diffs) | **PASS** |

## 2. User Accounts & Legacy Credential Audit (No Secrets Displayed)

- **Total Users:** `10` (`10` active, `0` inactive, `8` MFA enabled)
- **Email Uniqueness:** `0` exact duplicates, `0` case-insensitive duplicates
- **Scrypt Format Verification:** `10/10` users match valid 128-hex `password_hash` + 32-hex `password_salt` (`0` invalid/missing)
- **Legacy Algorithm (`server/utils/crypto.ts`):** `crypto.scryptSync(password, salt, 64)` → compatible with `backend/src/utils/password.ts` `encodeLegacyScryptCredential(saltHex, hashHex)` (`$legacy-scrypt$<saltHex>$<hashHex>`) and transparent Argon2id upgrade on first login.
- **Role Distribution (7 active roles; `0` ADMIN user):** `ceo` (`1`), `employee` (`2`), `finance` (`1`), `hr` (`1`), `manager` (`2`), `pdo` (`1`), `team_leader` (`2`)
- **Sessions & Login History:** `33` sessions (`33/33` native 36-char UUIDs), `33` login_history rows, `10` 1:1 employees.

## 3. Complete 99-Table Inventory & Sensitivity Classification

| # | SQLite Table | Columns | Rows | Empty? | Sensitivity Classification |
| ---: | --- | ---: | ---: | :---: | --- |
| 1 | `announcements` | 8 | 3 | Data | Standard Operational |
| 2 | `appraisal_cycles` | 7 | 1 | Data | Standard Operational |
| 3 | `asset_requests` | 8 | 0 | Empty | Standard Operational |
| 4 | `attendance_audit_logs` | 8 | 0 | Empty | MEDIUM — Immutable attendance change snapshots |
| 5 | `attendance_breaks` | 9 | 0 | Empty | Standard Operational |
| 6 | `attendance_corrections` | 11 | 1 | Data | MEDIUM — Time correction reasons & approver logs |
| 7 | `attendance_records` | 21 | 7 | Data | MEDIUM — Work hours, locations, remarks, server timestamps |
| 8 | `audit_logs` | 9 | 33 | Data | HIGH — Security & system audit log details |
| 9 | `calendar_events` | 11 | 3 | Data | Standard Operational |
| 10 | `candidates` | 14 | 2 | Data | MEDIUM — Applicant PII, resumes, interview notes, offered salary |
| 11 | `ceo_executive_decisions` | 8 | 0 | Empty | Standard Operational |
| 12 | `ceo_strategic_goals` | 12 | 3 | Data | Standard Operational |
| 13 | `company_assets` | 10 | 3 | Data | Standard Operational |
| 14 | `courses` | 7 | 2 | Data | Standard Operational |
| 15 | `dashboard_preferences` | 4 | 1 | Data | Standard Operational |
| 16 | `department_budget_requests` | 9 | 1 | Data | Standard Operational |
| 17 | `department_details` | 7 | 2 | Data | Standard Operational |
| 18 | `department_goals` | 10 | 2 | Data | Standard Operational |
| 19 | `departments` | 5 | 4 | Data | Standard Operational |
| 20 | `designation_history` | 10 | 1 | Data | Standard Operational |
| 21 | `documents` | 11 | 6 | Data | MEDIUM — Personal/company documents & acknowledgements |
| 22 | `employee_learning` | 7 | 1 | Data | Standard Operational |
| 23 | `employee_probation_records` | 4 | 1 | Data | Standard Operational |
| 24 | `employee_shifts` | 6 | 2 | Data | Standard Operational |
| 25 | `employee_skills` | 8 | 2 | Data | Standard Operational |
| 26 | `employees` | 27 | 10 | Data | HIGH — PII (DOB, phone, personal email, address, emergency contacts) |
| 27 | `expenses` | 15 | 2 | Data | MEDIUM — Reimbursements, amounts, receipts, payment methods |
| 28 | `finance_invoices` | 13 | 2 | Data | Standard Operational |
| 29 | `finance_payments` | 10 | 1 | Data | Standard Operational |
| 30 | `finance_payroll_cycles` | 11 | 1 | Data | Standard Operational |
| 31 | `finance_revenue_entries` | 7 | 1 | Data | Standard Operational |
| 32 | `finance_salary_structures` | 10 | 2 | Data | HIGH — Base salary, allowances, tax rate, bonuses |
| 33 | `finance_tax_compliance` | 8 | 1 | Data | Standard Operational |
| 34 | `finance_vendors` | 8 | 1 | Data | Standard Operational |
| 35 | `goals_okrs` | 11 | 1 | Data | Standard Operational |
| 36 | `it_requests` | 12 | 1 | Data | Standard Operational |
| 37 | `job_openings` | 12 | 2 | Data | Standard Operational |
| 38 | `leave_applications` | 18 | 2 | Data | LOW/MED — Leave dates, reasons, attachments, approvals |
| 39 | `leave_balances` | 7 | 16 | Data | Standard Operational |
| 40 | `leave_policies` | 6 | 8 | Data | Standard Operational |
| 41 | `login_history` | 7 | 33 | Data | HIGH — Auth audit trail, emails, IPs, user agents |
| 42 | `manager_departments` | 8 | 2 | Data | Standard Operational |
| 43 | `manager_escalations` | 10 | 0 | Empty | Standard Operational |
| 44 | `manager_preferences` | 3 | 1 | Data | Standard Operational |
| 45 | `meeting_action_items` | 9 | 1 | Data | Standard Operational |
| 46 | `meeting_participants` | 6 | 3 | Data | Standard Operational |
| 47 | `meetings` | 12 | 2 | Data | Standard Operational |
| 48 | `mentorship_requests` | 7 | 0 | Empty | Standard Operational |
| 49 | `messages` | 9 | 1 | Data | MEDIUM — Direct & channel employee communications |
| 50 | `notification_preferences` | 6 | 7 | Data | Standard Operational |
| 51 | `notifications` | 8 | 12 | Data | Standard Operational |
| 52 | `offboarding_requests` | 11 | 0 | Empty | MEDIUM — Resignations, exit dates, settlements |
| 53 | `onboarding_items` | 6 | 5 | Data | Standard Operational |
| 54 | `payroll_queries` | 8 | 0 | Empty | MEDIUM — Compensation inquiries & resolution notes |
| 55 | `payroll_records` | 16 | 4 | Data | HIGH — Compensation, tax, deductions, net salary, payslips |
| 56 | `pdo_budget_requests` | 10 | 1 | Data | Standard Operational |
| 57 | `pdo_defects` | 10 | 1 | Data | Standard Operational |
| 58 | `pdo_project_assignments` | 5 | 2 | Data | Standard Operational |
| 59 | `pdo_qa_reviews` | 10 | 1 | Data | Standard Operational |
| 60 | `pdo_tech_docs` | 8 | 1 | Data | Standard Operational |
| 61 | `performance_reviews` | 10 | 1 | Data | MEDIUM — Evaluations, self-assessments, manager feedback |
| 62 | `personal_notes` | 11 | 2 | Data | MEDIUM — Private employee notes/reminders |
| 63 | `project_discussions` | 6 | 1 | Data | Standard Operational |
| 64 | `project_members` | 6 | 3 | Data | Standard Operational |
| 65 | `project_milestones` | 6 | 3 | Data | Standard Operational |
| 66 | `project_proposals` | 17 | 1 | Data | Standard Operational |
| 67 | `projects` | 10 | 4 | Data | Standard Operational |
| 68 | `recognition_recommendations` | 9 | 0 | Empty | Standard Operational |
| 69 | `recognitions` | 8 | 2 | Data | Standard Operational |
| 70 | `salary_coordination_requests` | 9 | 0 | Empty | HIGH — Proposed salary changes & justifications |
| 71 | `sessions` | 8 | 33 | Data | CRITICAL — Active session token hashes, IP addresses, user agents |
| 72 | `shift_change_requests` | 9 | 0 | Empty | Standard Operational |
| 73 | `shifts` | 6 | 3 | Data | Standard Operational |
| 74 | `support_ticket_replies` | 6 | 0 | Empty | MEDIUM — Support conversation history |
| 75 | `support_tickets` | 12 | 1 | Data | MEDIUM — HR/IT employee support requests |
| 76 | `survey_responses` | 7 | 0 | Empty | Standard Operational |
| 77 | `surveys` | 6 | 2 | Data | Standard Operational |
| 78 | `task_activity_logs` | 7 | 5 | Data | Standard Operational |
| 79 | `task_comments` | 8 | 0 | Empty | Standard Operational |
| 80 | `task_review_history` | 7 | 0 | Empty | Standard Operational |
| 81 | `task_tl_details` | 11 | 5 | Data | Standard Operational |
| 82 | `tasks` | 20 | 5 | Data | Standard Operational |
| 83 | `tax_declarations` | 11 | 1 | Data | HIGH — Personal tax regime, 80C/80D/HRA exemptions, proofs |
| 84 | `team_documents` | 11 | 1 | Data | Standard Operational |
| 85 | `team_escalations` | 11 | 1 | Data | Standard Operational |
| 86 | `team_goals` | 12 | 1 | Data | Standard Operational |
| 87 | `team_issue_comments` | 5 | 0 | Empty | Standard Operational |
| 88 | `team_issues` | 14 | 1 | Data | Standard Operational |
| 89 | `team_leader_feedback` | 8 | 1 | Data | Standard Operational |
| 90 | `team_members` | 7 | 2 | Data | Standard Operational |
| 91 | `team_projects` | 6 | 3 | Data | Standard Operational |
| 92 | `team_reports` | 13 | 1 | Data | Standard Operational |
| 93 | `team_resource_requests` | 10 | 1 | Data | Standard Operational |
| 94 | `teams` | 9 | 2 | Data | Standard Operational |
| 95 | `training_recommendations` | 10 | 0 | Empty | Standard Operational |
| 96 | `travel_requests` | 18 | 1 | Data | Standard Operational |
| 97 | `users` | 8 | 10 | Data | CRITICAL — Credentials (scrypt hash & salt), email, role, MFA flag |
| 98 | `wellbeing_resources` | 6 | 2 | Data | Standard Operational |
| 99 | `work_reports` | 9 | 0 | Empty | Standard Operational |
