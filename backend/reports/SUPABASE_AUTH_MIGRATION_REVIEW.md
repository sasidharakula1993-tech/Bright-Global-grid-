# Bright Grid Global — Supabase Auth Migration Review

**Date:** 2026-12-17  
**Migration Name:** `20261217194500_add_supabase_auth_user_mapping`  
**File:** `backend/prisma/migrations/20261217194500_add_supabase_auth_user_mapping/migration.sql`  
**Execution Status in Production Supabase PostgreSQL:** **PENDING / NOT APPLIED YET** (confirmed via `npx prisma migrate status`: `"Following migration have not yet been applied: 20261217194500_add_supabase_auth_user_mapping"`).

---

## 1. Exact Reviewed Migration SQL

```sql
-- Additive non-destructive migration linking public.users to Supabase Auth (auth.users UUID)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "supabase_auth_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "auth_provider" VARCHAR(32) NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS "email_confirmed_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "users_supabase_auth_user_id_key"
  ON "users"("supabase_auth_user_id");
```

---

## 2. Prisma Schema Diff (`backend/prisma/schema.prisma`)

```prisma
model User {
  id                 String        @id @default(uuid()) @db.Uuid
  email              String        @unique @db.VarChar(255)
  supabaseAuthUserId String?       @unique @map("supabase_auth_user_id") @db.Uuid
  authProvider       String        @default("email") @map("auth_provider") @db.VarChar(32)
  emailConfirmedAt   DateTime?     @map("email_confirmed_at")
  // Stores Argon2id hashes or migrated SQLite scrypt credentials encoded as $legacy-scrypt$<saltHex>$<hashHex>
  passwordHash       String?       @map("password_hash")
```

- **Prisma Validation:** `npx prisma validate` — **PASS**
- **Prisma Client Generation:** `npx prisma generate` (`v6.19.3`) — **PASS**

---

## 3. Non-Destructive Safety Verification

- Existing `public.users.id` UUIDs: **Preserved untouched**.
- Existing `password_hash` (`$legacy-scrypt$...`): **Preserved untouched**.
- Existing `158` foreign keys (`employees`, `user_roles`, `sessions`, `audit_logs`, `login_history`, etc.): **Preserved untouched**.
- Zero `DROP`, `TRUNCATE`, `DELETE`, or `users` table recreation.
- Nullability: Both `supabase_auth_user_id` and `email_confirmed_at` are nullable, allowing safe zero-downtime deployment before existing 10 users accept invitations; PostgreSQL unique index allows multiple `NULL` values while enforcing 1:1 uniqueness once linked.

---

## 4. Rollback Plan

If this migration needs to be reverted before or after execution:

```sql
DROP INDEX IF EXISTS "users_supabase_auth_user_id_key";
ALTER TABLE "users"
  DROP COLUMN IF EXISTS "email_confirmed_at",
  DROP COLUMN IF EXISTS "auth_provider",
  DROP COLUMN IF EXISTS "supabase_auth_user_id";
```

*(Note: Never drop these columns while production traffic depends on `supabase_auth_user_id` lookups unless rolling back application code concurrently.)*
