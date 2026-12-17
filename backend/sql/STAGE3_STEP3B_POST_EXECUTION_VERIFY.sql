-- ============================================================================
-- BRIGHT GRID GLOBAL — STAGE 3, STEP 3B POST-EXECUTION VERIFICATION SQL
-- Strictly READ-ONLY (SELECT queries only). Run after executing schema DDL.
-- Expected targets:
--   * 113 tables in public schema
--   * 11 enum types in public schema
--   * 252 total indexes in public schema (113 PK + 47 UNIQUE + 92 regular)
--   * 158 foreign key constraints in public schema
-- ============================================================================

-- 1. High-level object count check with PASS / FAIL verdict
SELECT
  metric,
  expected_count,
  actual_count,
  CASE WHEN actual_count = expected_count THEN 'PASS' ELSE 'FAIL' END AS status
FROM (
  SELECT
    'public_tables'::text AS metric,
    113::bigint AS expected_count,
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE')::bigint AS actual_count
  UNION ALL
  SELECT
    'public_enums'::text,
    11::bigint,
    (SELECT COUNT(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e')::bigint
  UNION ALL
  SELECT
    'total_public_indexes'::text,
    252::bigint,
    (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public')::bigint
  UNION ALL
  SELECT
    'primary_key_constraints'::text,
    113::bigint,
    (SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'PRIMARY KEY')::bigint
  UNION ALL
  SELECT
    'foreign_key_constraints'::text,
    158::bigint,
    (SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY')::bigint
) AS summary;

-- 2. Verify all 11 PostgreSQL Enum types and label counts
SELECT
  t.typname AS enum_name,
  COUNT(e.enumlabel) AS label_count,
  array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public' AND t.typtype = 'e'
GROUP BY t.typname
ORDER BY t.typname;

-- 3. Verify unique vs non-unique index breakdown (expected: 160 unique [113 PK + 47 unique] + 92 non-unique = 252)
SELECT
  COUNT(*) AS total_indexes,
  COUNT(*) FILTER (WHERE indexdef ILIKE 'CREATE UNIQUE INDEX%') AS unique_and_pk_indexes,
  COUNT(*) FILTER (WHERE indexdef NOT ILIKE 'CREATE UNIQUE INDEX%') AS regular_indexes
FROM pg_indexes
WHERE schemaname = 'public';

-- 4. Verify FK delete rule breakdown (expected: 115 CASCADE, 25 SET NULL, 18 RESTRICT = 158)
SELECT
  rc.delete_rule,
  COUNT(*) AS fk_count
FROM information_schema.referential_constraints rc
WHERE rc.constraint_schema = 'public'
GROUP BY rc.delete_rule
ORDER BY rc.delete_rule;

-- 5. List all created public tables alphabetically (should return 113 rows)
SELECT
  ROW_NUMBER() OVER (ORDER BY table_name) AS row_num,
  table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
