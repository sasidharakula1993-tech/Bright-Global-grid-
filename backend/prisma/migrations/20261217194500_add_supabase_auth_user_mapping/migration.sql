-- Additive non-destructive migration linking public.users to Supabase Auth (auth.users UUID)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "supabase_auth_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "auth_provider" VARCHAR(32) NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS "email_confirmed_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "users_supabase_auth_user_id_key"
  ON "users"("supabase_auth_user_id");
