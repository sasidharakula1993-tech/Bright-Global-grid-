# Bright Grid Global — Existing 10 Users Migration Plan

**Date:** 2026-12-17  
**Mode:** Planning Only — Requires Explicit User Approval Before Execution

---

## 1. Inventory of the 10 Existing Migrated Accounts

Inspected read-only from `server/data/backups/brightgrid-pre-supabase-backup.sqlite` (matching the verified `308`-row PostgreSQL ETL baseline; password hashes omitted):

| # | Corporate Email | Full Name | Employee Code | Role (`user_roles`) | `is_active` | Target Supabase Provider |
| ---: | --- | --- | --- | --- | :---: | --- |
| 1 | `alex.morgan@brightgridglobal.com` | Alex Morgan | `BGG-EMP-1042` | `EMPLOYEE` | `true` | Email |
| 2 | `priya.nair@brightgridglobal.com` | Priya Nair | `BGG-EMP-1088` | `EMPLOYEE` | `true` | Email |
| 3 | `hr@brightgridglobal.com` | Marcus Vance | `BGG-HR-0014` | `HR` | `true` | Email |
| 4 | `ceo@brightgridglobal.com` | Claire Bennett | `BGG-EXEC-0001` | `CEO` | `true` | Email |
| 5 | `sarah.jenkins@brightgridglobal.com` | Sarah Jenkins | `BGG-TL-0301` | `TEAM_LEADER` | `true` | Email |
| 6 | `elena.rostova@brightgridglobal.com` | Elena Rostova | `BGG-TL-0399` | `TEAM_LEADER` | `true` | Email |
| 7 | `robert.miller@brightgridglobal.com` | Robert Miller | `BGG-MGR-0201` | `MANAGER` | `true` | Email |
| 8 | `david.chen@brightgridglobal.com` | David Chen | `BGG-MGR-0205` | `MANAGER` | `true` | Email |
| 9 | `finance@brightgridglobal.com` | Olivia Grant | `BGG-FIN-0041` | `FINANCE` | `true` | Email |
| 10 | `pdo@brightgridglobal.com` | Nathaniel Cole | `BGG-PDO-0101` | `PDO` | `true` | Email |

> **Critical Observation:** None of the 10 legacy accounts holds the `ADMIN` role (`ADMIN = 0` in `user_roles`). If `/api/admin/*` portal operations are needed in production, an explicit administrator account provisioning approval must be included separately (since `HR` is blocked from creating `ADMIN`).

---

## 2. Schema Change Proposal (Prisma `public.users`)

To preserve all 10 existing `public.users.id` UUIDs and all 158 PostgreSQL foreign keys cleanly without cascading PK mutations:

```prisma
// Proposed additive nullable/default columns on model User (no drops/resets)
supabaseAuthUserId String?   @unique @map("supabase_auth_user_id") @db.Uuid
authProvider       String    @default("email") @map("auth_provider") @db.VarChar(32)
emailConfirmedAt   DateTime? @map("email_confirmed_at")
```

- **Why additive:** Preserves `employees`, `user_roles`, `sessions`, `audit_logs`, and `login_history` foreign keys untouched.
- **Uniqueness:** `@unique` on `supabase_auth_user_id` prevents one Supabase Auth UUID from linking to two company profiles.

---

## 3. Password Compatibility & Account Linking Strategy

- Legacy SQLite credentials (`$legacy-scrypt$...`) **cannot** be imported directly into Supabase GoTrue (`auth.users`). Plaintext passwords do not exist in the database and will **never** be recovered or logged.
- **Approved Safe Linking Sequence (Supabase Admin API Only — Never Raw SQL on `auth.users`):**
  1. **Dry-Run Preflight:** Check `public.users` (`10` rows) for duplicate/null emails and check `supabase.auth.admin.listUsers()` for any pre-existing `auth.users` collisions.
  2. **Create / Link via Admin API:** For each of the 10 users:
     - If no matching email exists in `auth.users`, call `supabase.auth.admin.createUser({ id: user.id, email: user.email, email_confirm: true, user_metadata: { full_name, employee_code }, app_metadata: { company_user_id: user.id, assigned_role: role } })` (or `inviteUserByEmail` if Pending Confirmation status is preferred). Passing `id: user.id` keeps `auth.users.id === public.users.id` when unclaimed, while `public.users.supabase_auth_user_id` still stores the authoritative returned Supabase UUID.
     - Persist `public.users.supabase_auth_user_id = createdAuthUser.id`, `auth_provider = 'email'`, `email_confirmed_at`, and set `status = 'PENDING_INVITATION'` (if awaiting user password set) OR `'ACTIVE'` if confirmed & reset links distributed.
     - Generate secure one-time password recovery links (`supabase.auth.admin.generateLink({ type: 'recovery', email })` or invitation emails) so every user establishes a fresh Supabase Auth password cleanly.
  3. **Audit Logging:** Record `SUPABASE_AUTH_IDENTITY_LINKED` in `public.audit_logs` per user.

---

## 4. Rollback Plan

1. **Zero Data Loss Guarantee:** Migration never deletes `public.users`, `employees`, `user_roles`, or `$legacy-scrypt$` hashes during transition.
2. **Rollback Steps if Cutover Aborts:**
   - Remove Supabase users created during the batch via `supabase.auth.admin.deleteUser(supabaseAuthUserId)` (guided by logged `audit_logs`).
   - Clear `UPDATE public.users SET supabase_auth_user_id = NULL, email_confirmed_at = NULL`.
   - Revert middleware toggle back to local JWT/Argon2id/scrypt auth or fallback SQL migration.
