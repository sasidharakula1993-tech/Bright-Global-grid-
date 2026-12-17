# Bright Grid Global — Existing 10 Users Identity Mapping Report

**Date:** 2026-12-17  
**Baseline Verified Source:** `server/data/backups/brightgrid-pre-supabase-backup.sqlite` & Stage 6C/7 ETL deterministic UUIDv5 rules (`generateUuidV5('bgg:users:<sqliteId>')` with DNS namespace `6ba7b810-9dad-11d1-80b4-00c04fd430c8`).

---

## 1. Existing 10 Company Users & Deterministic UUID Mapping

| # | Email | Company UUID (`public.users.id`) | Employee UUID (`employees.id`) | Code | Role (`user_roles`) | Supabase Auth UUID | Status Before Execution |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | `alex.morgan@brightgridglobal.com` | `ee45f724-9308-5308-92f9-1d9d94f9f784` | `6e9f312b-911a-5a92-89df-d9353520c6ca` | `BGG-EMP-1042` | `EMPLOYEE` | *(not yet created)* | **NOT TESTED / BLOCKED** (missing `SUPABASE_*` env keys) |
| 2 | `priya.nair@brightgridglobal.com` | `a45e7d35-c7bb-578a-b593-56625c9c8ad1` | `5a09301f-1e5c-59ac-bd95-baa264e8dd85` | `BGG-EMP-1088` | `EMPLOYEE` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 3 | `hr@brightgridglobal.com` | `f55c15ac-37f6-5740-a5f9-c0fd1f43587a` | `6175ab9d-4cea-5ec7-8b66-e041dcc270a4` | `BGG-HR-0014` | `HR` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 4 | `ceo@brightgridglobal.com` | `c0e723c3-b2ab-5299-bcea-39ffd5162bb8` | `55cca30f-a312-5859-9e7a-6898fa6dfb24` | `BGG-EXEC-0001` | `CEO` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 5 | `sarah.jenkins@brightgridglobal.com` | `f1e2531e-85fa-5335-b9a3-98b2dcf0574d` | `43e17156-7943-5e27-8a72-4892c121b4e5` | `BGG-TL-0301` | `TEAM_LEADER` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 6 | `elena.rostova@brightgridglobal.com` | `28cac25e-c845-5f39-9342-3668b34a32cd` | `1f382342-a61e-5d0d-9598-297dbb110a0d` | `BGG-TL-0399` | `TEAM_LEADER` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 7 | `robert.miller@brightgridglobal.com` | `2b37d251-a7c7-5f7b-89cb-15ff3ba04162` | `24e56710-62b6-5e39-8076-074e7f6bbd86` | `BGG-MGR-0201` | `MANAGER` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 8 | `david.chen@brightgridglobal.com` | `26f423ba-dbb5-5a50-b523-750a69349063` | `03bd8cf3-c094-55d0-8dfb-ad67af60b4a5` | `BGG-MGR-0205` | `MANAGER` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 9 | `finance@brightgridglobal.com` | `2a896deb-7a91-5564-bd05-10f1c6dc4188` | `4443179b-e77e-5c30-a9d4-39078c6af5ae` | `BGG-FIN-0041` | `FINANCE` | *(not yet created)* | **NOT TESTED / BLOCKED** |
| 10 | `pdo@brightgridglobal.com` | `bd864244-c796-5445-9ad7-77ba3090d7bb` | `49b08771-9cd6-517f-9695-bc93f7ef249e` | `BGG-PDO-0101` | `PDO` | *(not yet created)* | **NOT TESTED / BLOCKED** |

---

## 2. Pre-Execution Pending-Invitation Plan Ready (`--mode=invited`)

- Implemented in `backend/scripts/link-existing-users-to-supabase-auth.ts`:
  - Checks live Supabase Auth (`gateway.listUsers()`) first to avoid duplicate registrations (`LINK_EXISTING_SUPABASE_UUID` if already present).
  - For unlinked users with `--mode=invited`, executes `inviteUserByEmail(email, { data: { full_name, employee_code }, redirectTo })` via Supabase Admin API (`SUPABASE_SERVICE_ROLE_KEY`), leaves `emailConfirmedAt` as `null`, stores the returned Supabase Auth UUID in `public.users.supabaseAuthUserId`, preserves `public.users.id`, `user_roles`, and `employees` unchanged, and records `SUPABASE_AUTH_IDENTITY_LINKED` in `public.audit_logs`.
  - When an invited user clicks the invitation link, establishes their password in Supabase, and signs in (`POST /api/auth/login`), `authService.ts` verifies `sbOutcome.user.emailConfirmedAt` is non-null and promotes `status` from `PENDING_INVITATION` -> `ACTIVE` alongside persisting `emailConfirmedAt`.
