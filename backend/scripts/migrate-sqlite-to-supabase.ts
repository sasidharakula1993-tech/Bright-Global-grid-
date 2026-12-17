import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import dotenv from 'dotenv';
import { Prisma, PrismaClient } from '@prisma/client';
import { encodeLegacyScryptCredential } from '../src/utils/password.js';

// ============================================================================
// STAGE 6C EXECUTION GUARD
// Dry-run remains mandatory unless BOTH --execute and --confirm-stage-6c are passed.
// ============================================================================
const STAGE_6B_WRITE_LOCKED = true;

export const EXPECTED_SOURCE_SHA256 =
  '2e8e5c515e733134fed1d39ab72d42327c500be35bb6491697c8cfb9723f0207';
export const EXPECTED_SOURCE_BYTES = 724992;
export const UUIDV5_DNS_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PARENT_KEY_EXTENSION_TABLES: Readonly<Record<string, string>> = {
  dashboard_preferences: 'employees',
  employee_probation_records: 'employees',
  finance_salary_structures: 'employees',
  manager_preferences: 'employees',
  notification_preferences: 'employees',
  department_details: 'departments',
  task_tl_details: 'tasks',
  team_projects: 'projects',
};

export const TABLE_DEPENDENCY_TIERS: readonly (readonly string[])[] = [
  // Tier 1 (15 root tables)
  [
    'appraisal_cycles',
    'ceo_strategic_goals',
    'courses',
    'departments',
    'finance_payments',
    'finance_payroll_cycles',
    'finance_revenue_entries',
    'finance_tax_compliance',
    'finance_vendors',
    'leave_policies',
    'meetings',
    'shifts',
    'surveys',
    'users',
    'wellbeing_resources',
  ],
  // Tier 2 (8 tables; user_roles derived separately after users + roles inspection)
  [
    'announcements',
    'department_details',
    'employees',
    'finance_invoices',
    'job_openings',
    'login_history',
    'projects',
    'sessions',
  ],
  // Tier 3 (54 tables)
  [
    'attendance_records',
    'audit_logs',
    'calendar_events',
    'candidates',
    'ceo_executive_decisions',
    'company_assets',
    'dashboard_preferences',
    'department_budget_requests',
    'department_goals',
    'designation_history',
    'documents',
    'employee_learning',
    'employee_probation_records',
    'employee_shifts',
    'employee_skills',
    'expenses',
    'finance_salary_structures',
    'goals_okrs',
    'it_requests',
    'leave_applications',
    'leave_balances',
    'manager_departments',
    'manager_escalations',
    'manager_preferences',
    'meeting_participants',
    'mentorship_requests',
    'messages',
    'notification_preferences',
    'notifications',
    'offboarding_requests',
    'onboarding_items',
    'payroll_queries',
    'payroll_records',
    'pdo_budget_requests',
    'pdo_defects',
    'pdo_project_assignments',
    'pdo_tech_docs',
    'performance_reviews',
    'personal_notes',
    'project_discussions',
    'project_members',
    'project_milestones',
    'project_proposals',
    'recognitions',
    'salary_coordination_requests',
    'shift_change_requests',
    'support_tickets',
    'survey_responses',
    'tasks',
    'tax_declarations',
    'team_leader_feedback',
    'teams',
    'travel_requests',
    'work_reports',
  ],
  // Tier 4 (21 tables)
  [
    'asset_requests',
    'attendance_audit_logs',
    'attendance_breaks',
    'attendance_corrections',
    'meeting_action_items',
    'pdo_qa_reviews',
    'recognition_recommendations',
    'support_ticket_replies',
    'task_activity_logs',
    'task_comments',
    'task_review_history',
    'task_tl_details',
    'team_documents',
    'team_escalations',
    'team_goals',
    'team_issues',
    'team_members',
    'team_projects',
    'team_reports',
    'team_resource_requests',
    'training_recommendations',
  ],
  // Tier 5 (1 table)
  ['team_issue_comments'],
];

export const ENUM_MAPPINGS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'employees.employment_status': {
    Active: 'ACTIVE',
    Probation: 'PROBATION',
    'On Leave': 'ON_LEAVE',
    Resigned: 'RESIGNED',
    Terminated: 'TERMINATED',
  },
  'expenses.status': {
    Draft: 'DRAFT',
    Submitted: 'SUBMITTED',
    'Under Review': 'UNDER_REVIEW',
    Approved: 'APPROVED',
    Rejected: 'REJECTED',
    Paid: 'PAID',
  },
  'leave_applications.status': {
    Pending: 'PENDING',
    Approved: 'APPROVED',
    Rejected: 'REJECTED',
    Cancelled: 'CANCELLED',
  },
  'projects.status': {
    Planning: 'PLANNING',
    Active: 'ACTIVE',
    'On Hold': 'ON_HOLD',
    Completed: 'COMPLETED',
    Cancelled: 'CANCELLED',
  },
  'tasks.priority': {
    Low: 'LOW',
    Medium: 'MEDIUM',
    High: 'HIGH',
    Critical: 'CRITICAL',
  },
  'tasks.status': {
    New: 'NEW',
    Accepted: 'ACCEPTED',
    'To Do': 'TODO',
    'In Progress': 'IN_PROGRESS',
    'On Hold': 'ON_HOLD',
    Submitted: 'SUBMITTED',
    'Under Review': 'UNDER_REVIEW',
    'Rework Required': 'REWORK_REQUIRED',
    Completed: 'COMPLETED',
    Blocked: 'BLOCKED',
    Overdue: 'OVERDUE',
    Cancelled: 'CANCELLED',
  },
};

export const EXPECTED_RBAC_PERMISSIONS: Readonly<Record<string, number>> = {
  ADMIN: 19,
  CEO: 7,
  HR: 7,
  FINANCE: 5,
  PDO: 5,
  MANAGER: 8,
  TEAM_LEADER: 6,
  EMPLOYEE: 3,
};

// Indirect or non-FK UUID columns in SQLite tables mapped to UUID in PostgreSQL
const EXTRA_ID_FK_MAPPINGS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  audit_logs: {
    user_id: 'users',
    actor_user_id: 'users',
    employee_id: 'employees',
  },
  attendance_audit_logs: {
    actor_user_id: 'users',
  },
  messages: {
    department_id: 'departments',
  },
  job_openings: {
    created_by_employee_id: 'employees',
  },
  salary_coordination_requests: {
    requested_by_employee_id: 'employees',
  },
  task_activity_logs: {
    actor_employee_id: 'employees',
  },
  leave_applications: {
    parent_leave_id: 'leave_applications',
  },
  manager_escalations: {
    issue_id: 'team_issues',
  },
  expenses: {
    approved_by: 'employees',
  },
  work_reports: {
    reviewed_by: 'employees',
  },
};

interface SqlJsStatement {
  bind(params?: unknown[]): boolean;
  step(): boolean;
  getAsObject(): Record<string, unknown>;
  free(): void;
}

interface SqlJsDatabase {
  prepare(sql: string): SqlJsStatement;
  close(): void;
}

export interface ValidationFailure {
  sourceTable: string;
  sourceRecordId: string;
  targetTable: string;
  fieldName: string;
  reason: string;
  recommendedCorrection: string;
}

export interface FileVerificationResult {
  path: string;
  exists: boolean;
  sizeBytes: number;
  sha256: string;
  integrityCheck: string[];
  foreignKeyViolations: number;
  tableCount: number;
  nonEmptyTableCount: number;
  emptyTableCount: number;
  totalRows: number;
}

export interface TargetInspectionResult {
  connected: boolean;
  database: string;
  schema: string;
  version: string;
  tableCount: number;
  enumCount: number;
  indexCount: number;
  pkCount: number;
  fkCount: number;
  migrationsApplied: string[];
  rbac: {
    roles: number;
    permissions: number;
    rolePermissions: number;
    orphanRolePermissions: number;
    duplicateRoles: number;
    duplicatePermissions: number;
  };
  perRolePermissions: Array<{ roleName: string; isPrivileged: boolean; permissionCount: number }>;
  roleIdByName: Map<string, string>;
  nonEmptyNonRbacTables: Array<{ tableName: string; rowCount: number }>;
  selectQueriesExecuted: number;
  writeQueriesBlocked: number;
}

export interface CircularResolutionOp {
  table: string;
  targetId: string;
  field: string;
  resolvedTargetId: string;
  sourceValue: unknown;
}

export interface TableReconciliationRow {
  sqliteTable: string;
  targetTable: string;
  tier: number;
  sourceCount: number;
  plannedCount: number;
  validCount: number;
  invalidCount: number;
  status: 'READY' | 'FAILED';
}

export interface TimestampFallbackAudit {
  table: string;
  sourceRecordId: string;
  strategy: string;
  resolvedIso: string;
  hasNativeSourceUpdatedAt: boolean;
  requiresReview: boolean;
}

export interface DryRunReport {
  mode: 'DRY_RUN';
  writeLockActive: boolean;
  sourceVerification: FileVerificationResult;
  backupVerification: FileVerificationResult;
  sourceEqualsBackup: boolean;
  targetInspection: Omit<TargetInspectionResult, 'roleIdByName'>;
  dependencyPlan: {
    tiersCount: number;
    tierSizes: number[];
    totalPlannedTables: number;
  };
  idMappingSummary: {
    totalGeneratedIds: number;
    nativeSessionUuidsPreserved: number;
    parentKeyExtensionsPreserved: number;
    collisionsDetected: number;
    sampleUserMappings: Array<{
      sqliteUserId: number;
      uuidv5: string;
      role: string;
      targetRbacRole: string;
      isActive: boolean;
    }>;
  };
  credentialAudit: {
    totalUsers: number;
    legacyScryptEncodedCount: number;
    invalidCredentialCount: number;
    adminAccountsInSource: number;
  };
  circularResolutions: CircularResolutionOp[];
  derivedUserRolesCount: number;
  enumConversionsCount: number;
  booleanConversionsCount: number;
  updatedAtAudits: TimestampFallbackAudit[];
  reconciliation: TableReconciliationRow[];
  totalSourceRows: number;
  totalPlannedRows: number;
  totalValidRows: number;
  totalInvalidRows: number;
  failures: ValidationFailure[];
  passed: boolean;
}

// ============================================================================
// SELECT-ONLY POSTGRES GUARD
// ============================================================================
export function assertSelectOnlySql(sql: string): void {
  const trimmed = sql.trim();
  if (!/^SELECT\b/i.test(trimmed)) {
    throw new Error(`ReadOnlyGuard blocked non-SELECT SQL statement: "${trimmed.slice(0, 48)}..."`);
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|UPSERT|MERGE|TRUNCATE|DROP|ALTER|CREATE|GRANT|REVOKE|COPY|CALL)\b/i;
  if (forbidden.test(trimmed)) {
    throw new Error(`ReadOnlyGuard blocked prohibited SQL keyword in statement: "${trimmed.slice(0, 64)}..."`);
  }
}

export async function executeSelectOnly<T>(
  prisma: PrismaClient,
  sql: string,
  counters: { selectQueriesExecuted: number }
): Promise<T[]> {
  assertSelectOnlySql(sql);
  counters.selectQueriesExecuted += 1;
  return prisma.$queryRawUnsafe<T[]>(sql);
}

// ============================================================================
// CORE DETERMINISTIC HELPERS (PURE & TESTABLE)
// ============================================================================
function parseUuidBytes(uuid: string): Buffer {
  const hex = uuid.replace(/-/g, '');
  if (hex.length !== 32) {
    throw new Error(`Invalid UUID namespace: ${uuid}`);
  }
  return Buffer.from(hex, 'hex');
}

const DNS_NAMESPACE_BYTES = parseUuidBytes(UUIDV5_DNS_NAMESPACE);

export function generateUuidV5(name: string, namespaceBytes: Buffer = DNS_NAMESPACE_BYTES): string {
  const hash = crypto.createHash('sha1').update(namespaceBytes).update(name, 'utf8').digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // Version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variant RFC 4122
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function normalizeEnums(
  table: string,
  column: string,
  rawValue: unknown
): string {
  const key = `${table}.${column}`;
  const map = ENUM_MAPPINGS[key];
  if (!map) {
    throw new Error(`No explicit enum mapping registered for ${key}`);
  }
  const strVal = String(rawValue ?? '').trim();
  const mapped = map[strVal];
  if (!mapped) {
    throw new Error(`Unsupported enum value "${strVal}" for ${key}`);
  }
  return mapped;
}

export function normalizeBooleans(
  rawValue: unknown,
  nullable: boolean,
  contextLabel: string
): boolean | null {
  if (rawValue === null || rawValue === undefined) {
    if (nullable) return null;
    throw new Error(`Unexpected NULL for non-nullable boolean ${contextLabel}`);
  }
  if (typeof rawValue === 'boolean') return rawValue;
  if (typeof rawValue === 'number') {
    if (rawValue === 0) return false;
    if (rawValue === 1) return true;
  }
  throw new Error(`Invalid SQLite boolean value "${String(rawValue)}" for ${contextLabel}`);
}

export function parseIsoTimestamp(rawValue: unknown, contextLabel: string): Date {
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
    throw new Error(`Missing timestamp for ${contextLabel}`);
  }
  const str = String(rawValue).trim();
  // Support YYYY-MM-DD cleanly in UTC
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(str) ? `${str}T00:00:00.000Z` : str;
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) {
    throw new Error(`Unparseable date/timestamp "${str}" for ${contextLabel}`);
  }
  return new Date(ms);
}

export function normalizeTimestamps(
  table: string,
  row: Record<string, unknown>,
  employeeUpdatedAtMap: Map<number, Date>
): { updatedAt: Date; audit: TimestampFallbackAudit } {
  const recId = String(row.id ?? row.employee_id ?? row.department_id ?? row.task_id ?? row.project_id ?? '?');

  if (row.updated_at !== undefined && row.updated_at !== null && String(row.updated_at).trim() !== '') {
    const dt = parseIsoTimestamp(row.updated_at, `${table}.updated_at`);
    return {
      updatedAt: dt,
      audit: {
        table,
        sourceRecordId: recId,
        strategy: 'Preserve source.updated_at',
        resolvedIso: dt.toISOString(),
        hasNativeSourceUpdatedAt: true,
        requiresReview: false,
      },
    };
  }

  if (table === 'users' || table === 'departments' || table === 'teams') {
    const dt = parseIsoTimestamp(row.created_at, `${table}.created_at`);
    return {
      updatedAt: dt,
      audit: {
        table,
        sourceRecordId: recId,
        strategy: 'Fallback to source.created_at',
        resolvedIso: dt.toISOString(),
        hasNativeSourceUpdatedAt: false,
        requiresReview: false,
      },
    };
  }

  if (table === 'work_reports') {
    const dt = parseIsoTimestamp(row.submitted_at, `${table}.submitted_at`);
    return {
      updatedAt: dt,
      audit: {
        table,
        sourceRecordId: recId,
        strategy: 'Fallback to source.submitted_at',
        resolvedIso: dt.toISOString(),
        hasNativeSourceUpdatedAt: false,
        requiresReview: false,
      },
    };
  }

  if (table === 'projects') {
    const dt = parseIsoTimestamp(row.start_date, `${table}.start_date`);
    return {
      updatedAt: dt,
      audit: {
        table,
        sourceRecordId: recId,
        strategy: 'Fallback to source.start_date',
        resolvedIso: dt.toISOString(),
        hasNativeSourceUpdatedAt: false,
        requiresReview: false,
      },
    };
  }

  if (table === 'leave_balances') {
    const empId = Number(row.employee_id);
    const parentEmpUpdatedAt = employeeUpdatedAtMap.get(empId);
    if (parentEmpUpdatedAt) {
      return {
        updatedAt: parentEmpUpdatedAt,
        audit: {
          table,
          sourceRecordId: recId,
          strategy: 'Deterministic parent employees.updated_at (no native timestamp on leave_balances)',
          resolvedIso: parentEmpUpdatedAt.toISOString(),
          hasNativeSourceUpdatedAt: false,
          requiresReview: true,
        },
      };
    }
    throw new Error(`No defensible source timestamp exists for leave_balances row ${recId}`);
  }

  throw new Error(`Missing updated_at fallback policy for table ${table}`);
}

export function encodeLegacyCredentials(
  saltHex: unknown,
  hashHex: unknown,
  userIdForError: unknown
): string {
  const salt = String(saltHex ?? '').trim();
  const hash = String(hashHex ?? '').trim();
  if (!/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(hash)) {
    throw new Error(`Invalid legacy scrypt credential format for SQLite user id=${String(userIdForError)}`);
  }
  return encodeLegacyScryptCredential(salt, hash);
}

// ============================================================================
// SQLITE SOURCE LOADING & INTEGRITY VERIFICATION
// ============================================================================
function querySqliteAll(db: SqlJsDatabase, sql: string): Record<string, unknown>[] {
  const stmt = db.prepare(sql);
  const rows: Record<string, unknown>[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export async function loadSQLiteSource(
  sqlitePath: string,
  rootProjectDir: string
): Promise<{
  db: SqlJsDatabase;
  bytes: number;
  sha256: string;
}> {
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`SQLite file missing: ${sqlitePath}`);
  }
  const buf = fs.readFileSync(sqlitePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const requireRoot = createRequire(path.join(rootProjectDir, 'package.json'));
  const initSqlJs = requireRoot('sql.js') as () => Promise<{
    Database: new (data: Uint8Array) => SqlJsDatabase;
  }>;
  const SQL = await initSqlJs();
  const db = new SQL.Database(buf);
  return { db, bytes: buf.length, sha256 };
}

export function verifySourceIntegrity(
  db: SqlJsDatabase,
  filePath: string,
  sizeBytes: number,
  sha256: string
): {
  summary: FileVerificationResult;
  tables: string[];
  rowsByTable: Map<string, Record<string, unknown>[]>;
} {
  const integrityRows = querySqliteAll(db, 'PRAGMA integrity_check');
  const integrityCheck = integrityRows.map((r) => String(Object.values(r)[0]));
  if (integrityCheck.length !== 1 || integrityCheck[0] !== 'ok') {
    throw new Error(`SQLite PRAGMA integrity_check failed for ${filePath}: ${integrityCheck.join(', ')}`);
  }

  const fkRows = querySqliteAll(db, 'PRAGMA foreign_key_check');
  const tables = querySqliteAll(
    db,
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
  ).map((r) => String(r.name));

  const rowsByTable = new Map<string, Record<string, unknown>[]>();
  let totalRows = 0;
  let nonEmptyTableCount = 0;
  let emptyTableCount = 0;

  for (const tbl of tables) {
    const rows = querySqliteAll(db, `SELECT * FROM "${tbl}"`);
    rowsByTable.set(tbl, rows);
    totalRows += rows.length;
    if (rows.length > 0) nonEmptyTableCount += 1;
    else emptyTableCount += 1;
  }

  return {
    summary: {
      path: filePath,
      exists: true,
      sizeBytes,
      sha256,
      integrityCheck,
      foreignKeyViolations: fkRows.length,
      tableCount: tables.length,
      nonEmptyTableCount,
      emptyTableCount,
      totalRows,
    },
    tables,
    rowsByTable,
  };
}

export async function verifySourceBackup(
  backupPath: string,
  rootProjectDir: string,
  expectedSourceSha: string,
  expectedSourceBytes: number
): Promise<FileVerificationResult> {
  const loaded = await loadSQLiteSource(backupPath, rootProjectDir);
  try {
    const verified = verifySourceIntegrity(loaded.db, backupPath, loaded.bytes, loaded.sha256);
    if (loaded.sha256 !== expectedSourceSha || loaded.bytes !== expectedSourceBytes) {
      throw new Error(
        `Backup mismatch against source: backup(${loaded.bytes}B, ${loaded.sha256}) vs source(${expectedSourceBytes}B, ${expectedSourceSha})`
      );
    }
    return verified.summary;
  } finally {
    loaded.db.close();
  }
}

// ============================================================================
// POSTGRESQL TARGET READ-ONLY INSPECTION
// ============================================================================
export async function inspectPostgresTarget(prisma: PrismaClient): Promise<TargetInspectionResult> {
  const counters = { selectQueriesExecuted: 0, writeQueriesBlocked: 0 };

  const metaRows = await executeSelectOnly<{ db: string; schema_name: string; ver: string }>(
    prisma,
    `SELECT current_database() AS db, current_schema() AS schema_name, version() AS ver`,
    counters
  );
  const meta = metaRows[0];
  if (!meta || meta.db !== 'postgres' || meta.schema_name !== 'public') {
    throw new Error(`Unexpected target PostgreSQL database/schema: ${JSON.stringify(meta)}`);
  }

  const objCountsRows = await executeSelectOnly<{
    app_tables: number;
    enums: number;
    app_indexes: number;
    app_pks: number;
    app_fks: number;
  }>(
    prisma,
    `SELECT
      (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations') AS app_tables,
      (SELECT COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e') AS enums,
      (SELECT COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public' AND tablename <> '_prisma_migrations') AS app_indexes,
      (SELECT COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'PRIMARY KEY' AND table_name <> '_prisma_migrations') AS app_pks,
      (SELECT COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY') AS app_fks`,
    counters
  );
  const objCounts = objCountsRows[0];
  if (objCounts.app_tables !== 113 || objCounts.enums !== 11) {
    throw new Error(`Target schema mismatch: expected 113 tables & 11 enums, got ${objCounts.app_tables} & ${objCounts.enums}`);
  }

  const migRows = await executeSelectOnly<{ migration_name: string }>(
    prisma,
    `SELECT migration_name FROM "_prisma_migrations" WHERE rolled_back_at IS NULL AND finished_at IS NOT NULL ORDER BY started_at`,
    counters
  );
  const migrationsApplied = migRows.map((r) => r.migration_name);
  if (!migrationsApplied.includes('20261215110000_init_bright_grid_global')) {
    throw new Error('Expected Prisma migration 20261215110000_init_bright_grid_global is not marked applied.');
  }

  const rbacRows = await executeSelectOnly<{
    roles: number;
    permissions: number;
    role_permissions: number;
    orphan_rp: number;
    dup_roles: number;
    dup_perms: number;
  }>(
    prisma,
    `SELECT
      (SELECT COUNT(*)::int FROM "roles") AS roles,
      (SELECT COUNT(*)::int FROM "permissions") AS permissions,
      (SELECT COUNT(*)::int FROM "role_permissions") AS role_permissions,
      (SELECT COUNT(*)::int FROM "role_permissions" rp WHERE NOT EXISTS (SELECT 1 FROM "roles" r WHERE r."id" = rp."role_id") OR NOT EXISTS (SELECT 1 FROM "permissions" p WHERE p."id" = rp."permission_id")) AS orphan_rp,
      (SELECT COUNT(*)::int FROM (SELECT "name" FROM "roles" GROUP BY "name" HAVING COUNT(*) > 1) a) AS dup_roles,
      (SELECT COUNT(*)::int FROM (SELECT "permission_key" FROM "permissions" GROUP BY "permission_key" HAVING COUNT(*) > 1) b) AS dup_perms`,
    counters
  );
  const rbac = rbacRows[0];
  if (rbac.roles !== 8 || rbac.permissions !== 19 || rbac.role_permissions !== 60 || rbac.orphan_rp !== 0) {
    throw new Error(`RBAC check failed: ${JSON.stringify(rbac)}`);
  }

  const roleDetails = await executeSelectOnly<{
    id: string;
    name: string;
    is_privileged: boolean;
    permission_count: number;
  }>(
    prisma,
    `SELECT r."id"::text AS id, r."name" AS name, r."is_privileged" AS is_privileged, COUNT(rp."permission_id")::int AS permission_count
     FROM "roles" r
     LEFT JOIN "role_permissions" rp ON rp."role_id" = r."id"
     GROUP BY r."id", r."name", r."is_privileged"
     ORDER BY r."name"`,
    counters
  );

  const roleIdByName = new Map<string, string>();
  const perRolePermissions = roleDetails.map((rd) => {
    roleIdByName.set(rd.name, rd.id);
    if (EXPECTED_RBAC_PERMISSIONS[rd.name] !== rd.permission_count) {
      throw new Error(
        `Unexpected permission count for role ${rd.name}: got ${rd.permission_count}, expected ${EXPECTED_RBAC_PERMISSIONS[rd.name]}`
      );
    }
    return { roleName: rd.name, isPrivileged: rd.is_privileged, permissionCount: rd.permission_count };
  });

  const pubTables = await executeSelectOnly<{ table_name: string }>(
    prisma,
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations' ORDER BY table_name`,
    counters
  );
  const unionSql = pubTables
    .map((t) => `SELECT '${t.table_name}'::text AS table_name, COUNT(*)::int AS row_count FROM "public"."${t.table_name}"`)
    .join(' UNION ALL ');
  const tableCounts = await executeSelectOnly<{ table_name: string; row_count: number }>(
    prisma,
    `SELECT table_name, row_count FROM (${unionSql}) AS c ORDER BY table_name`,
    counters
  );

  const RBAC_TABLES = new Set(['roles', 'permissions', 'role_permissions']);
  const nonEmptyNonRbacTables = tableCounts
    .filter((r) => !RBAC_TABLES.has(r.table_name) && r.row_count > 0)
    .map((r) => ({ tableName: r.table_name, rowCount: r.row_count }));

  if (nonEmptyNonRbacTables.length > 0) {
    throw new Error(
      `Unexpected pre-existing records in non-RBAC PostgreSQL tables: ${JSON.stringify(nonEmptyNonRbacTables)}`
    );
  }

  return {
    connected: true,
    database: meta.db,
    schema: meta.schema_name,
    version: meta.ver,
    tableCount: objCounts.app_tables,
    enumCount: objCounts.enums,
    indexCount: objCounts.app_indexes,
    pkCount: objCounts.app_pks,
    fkCount: objCounts.app_fks,
    migrationsApplied,
    rbac: {
      roles: rbac.roles,
      permissions: rbac.permissions,
      rolePermissions: rbac.role_permissions,
      orphanRolePermissions: rbac.orphan_rp,
      duplicateRoles: rbac.dup_roles,
      duplicatePermissions: rbac.dup_perms,
    },
    perRolePermissions,
    roleIdByName,
    nonEmptyNonRbacTables,
    selectQueriesExecuted: counters.selectQueriesExecuted,
    writeQueriesBlocked: counters.writeQueriesBlocked,
  };
}

// ============================================================================
// DEPENDENCY PLAN, ID MAPPING & RECORD TRANSFORMATION
// ============================================================================
export function buildTableDependencyPlan(sqliteTables: string[]): {
  tiers: readonly (readonly string[])[];
  tierByTable: Map<string, number>;
} {
  const tierByTable = new Map<string, number>();
  TABLE_DEPENDENCY_TIERS.forEach((tier, idx) => {
    for (const tbl of tier) {
      tierByTable.set(tbl, idx + 1);
    }
  });
  for (const tbl of sqliteTables) {
    if (!tierByTable.has(tbl)) {
      throw new Error(`SQLite table "${tbl}" is missing from TABLE_DEPENDENCY_TIERS`);
    }
  }
  return { tiers: TABLE_DEPENDENCY_TIERS, tierByTable };
}

export interface BuiltUuidMapping {
  pkByTable: Map<string, Map<string, string>>;
  totalGeneratedIds: number;
  nativeSessionUuidsPreserved: number;
  parentKeyExtensionsPreserved: number;
  collisionsDetected: number;
}

export function buildUuidMapping(rowsByTable: Map<string, Record<string, unknown>[]>): BuiltUuidMapping {
  const pkByTable = new Map<string, Map<string, string>>();
  const seenGlobalUuids = new Map<string, string>();
  let totalGeneratedIds = 0;
  let nativeSessionUuidsPreserved = 0;
  let parentKeyExtensionsPreserved = 0;
  let collisionsDetected = 0;

  for (const [table, rows] of rowsByTable.entries()) {
    const tableMap = new Map<string, string>();
    pkByTable.set(table, tableMap);

    for (const row of rows) {
      if (table === 'sessions') {
        const rawId = String(row.id ?? '').trim();
        if (!UUID_REGEX.test(rawId)) {
          throw new Error(`Session record has non-UUID id (length=${rawId.length})`);
        }
        tableMap.set(rawId, rawId);
        nativeSessionUuidsPreserved += 1;
        seenGlobalUuids.set(rawId, `${table}:${rawId}`);
        continue;
      }

      if (table in PARENT_KEY_EXTENSION_TABLES) {
        const parentTable = PARENT_KEY_EXTENSION_TABLES[table];
        const fkCol =
          parentTable === 'employees'
            ? 'employee_id'
            : parentTable === 'departments'
              ? 'department_id'
              : parentTable === 'tasks'
                ? 'task_id'
                : 'project_id';
        const rawParentId = String(row[fkCol] ?? '');
        const mappedParent = generateUuidV5(`bgg:${parentTable}:${rawParentId}`);
        tableMap.set(rawParentId, mappedParent);
        parentKeyExtensionsPreserved += 1;
        continue;
      }

      const rawId = String(row.id ?? '');
      const uuid = generateUuidV5(`bgg:${table}:${rawId}`);
      const existingOwner = seenGlobalUuids.get(uuid);
      if (existingOwner) {
        collisionsDetected += 1;
      } else {
        seenGlobalUuids.set(uuid, `${table}:${rawId}`);
      }
      tableMap.set(rawId, uuid);
      totalGeneratedIds += 1;
    }
  }

  return {
    pkByTable,
    totalGeneratedIds,
    nativeSessionUuidsPreserved,
    parentKeyExtensionsPreserved,
    collisionsDetected,
  };
}

interface PrismaModelMeta {
  model: Prisma.DMMF.Model;
  tableName: string;
  fieldByDbCol: Map<string, Prisma.DMMF.Field>;
}

function buildPrismaMetadata(): {
  byTable: Map<string, PrismaModelMeta>;
  byModelName: Map<string, PrismaModelMeta>;
} {
  const byTable = new Map<string, PrismaModelMeta>();
  const byModelName = new Map<string, PrismaModelMeta>();
  for (const m of Prisma.dmmf.datamodel.models) {
    const tableName = m.dbName || m.name;
    const fieldByDbCol = new Map<string, Prisma.DMMF.Field>();
    for (const f of m.fields) {
      if (f.kind === 'scalar' || f.kind === 'enum') {
        fieldByDbCol.set(f.dbName || f.name, f);
      }
    }
    const entry = { model: m, tableName, fieldByDbCol };
    byTable.set(tableName, entry);
    byModelName.set(m.name, entry);
  }
  return { byTable, byModelName };
}

function getModelFks(
  meta: PrismaModelMeta,
  byModelName: Map<string, PrismaModelMeta>
): Array<{ fromCol: string; targetTable: string; toCol: string }> {
  const fks: Array<{ fromCol: string; targetTable: string; toCol: string }> = [];
  for (const rf of meta.model.fields) {
    if (rf.kind === 'object' && rf.relationFromFields && rf.relationFromFields.length > 0) {
      const targetMeta = byModelName.get(rf.type);
      if (!targetMeta) continue;
      rf.relationFromFields.forEach((fn, idx) => {
        const fromField = meta.model.fields.find((sf) => sf.name === fn);
        const toFieldName = rf.relationToFields?.[idx];
        const toField = targetMeta.model.fields.find((tf) => tf.name === toFieldName);
        if (fromField && toField) {
          fks.push({
            fromCol: fromField.dbName || fromField.name,
            targetTable: targetMeta.tableName,
            toCol: toField.dbName || toField.name,
          });
        }
      });
    }
  }
  return fks;
}

export function transformRecords(
  rowsByTable: Map<string, Record<string, unknown>[]>,
  idMapping: BuiltUuidMapping,
  roleIdByName: Map<string, string>
): {
  plannedByTable: Map<string, Array<Record<string, unknown>>>;
  circularOps: CircularResolutionOp[];
  derivedUserRoles: Array<Record<string, unknown>>;
  updatedAtAudits: TimestampFallbackAudit[];
  enumConversionsCount: number;
  booleanConversionsCount: number;
  failures: ValidationFailure[];
} {
  const { byTable, byModelName } = buildPrismaMetadata();
  const plannedByTable = new Map<string, Array<Record<string, unknown>>>();
  const circularOps: CircularResolutionOp[] = [];
  const derivedUserRoles: Array<Record<string, unknown>> = [];
  const updatedAtAudits: TimestampFallbackAudit[] = [];
  const failures: ValidationFailure[] = [];
  let enumConversionsCount = 0;
  let booleanConversionsCount = 0;

  // Build parent employee updated_at map for leave_balances fallback
  const employeeUpdatedAtMap = new Map<number, Date>();
  for (const empRow of rowsByTable.get('employees') ?? []) {
    if (empRow.id !== undefined && empRow.updated_at) {
      employeeUpdatedAtMap.set(Number(empRow.id), parseIsoTimestamp(empRow.updated_at, 'employees.updated_at'));
    }
  }

  for (const tier of TABLE_DEPENDENCY_TIERS) {
    for (const table of tier) {
      const sourceRows = rowsByTable.get(table) ?? [];
      const meta = byTable.get(table);
      if (!meta) {
        failures.push({
          sourceTable: table,
          sourceRecordId: '*',
          targetTable: table,
          fieldName: '*',
          reason: 'No matching Prisma model found',
          recommendedCorrection: 'Verify schema.prisma @@map definitions',
        });
        continue;
      }

      const fks = getModelFks(meta, byModelName);
      const extraFks = EXTRA_ID_FK_MAPPINGS[table] ?? {};
      const fkTargetByCol = new Map<string, string>();
      for (const fk of fks) fkTargetByCol.set(fk.fromCol, fk.targetTable);
      for (const [col, targetTbl] of Object.entries(extraFks)) fkTargetByCol.set(col, targetTbl);

      const transformedRows: Array<Record<string, unknown>> = [];

      for (const row of sourceRows) {
        const recIdStr = String(
          row.id ?? row.employee_id ?? row.department_id ?? row.task_id ?? row.project_id ?? '?'
        );
        const out: Record<string, unknown> = {};

        try {
          // Determine PK first
          if (table === 'sessions') {
            out.id = String(row.id);
          } else if (table in PARENT_KEY_EXTENSION_TABLES) {
            const parentTable = PARENT_KEY_EXTENSION_TABLES[table];
            const pkField =
              parentTable === 'employees'
                ? 'employee_id'
                : parentTable === 'departments'
                  ? 'department_id'
                  : parentTable === 'tasks'
                    ? 'task_id'
                    : 'project_id';
            const mapped = idMapping.pkByTable.get(parentTable)?.get(String(row[pkField] ?? ''));
            if (!mapped) {
              throw new Error(`Missing parent UUIDv5 for ${parentTable}:${String(row[pkField])}`);
            }
            out[pkField] = mapped;
          } else {
            const mappedPk = idMapping.pkByTable.get(table)?.get(String(row.id ?? ''));
            if (!mappedPk) {
              throw new Error(`Missing UUIDv5 PK for ${table}:${String(row.id)}`);
            }
            out.id = mappedPk;
          }

          // Map each target field in Prisma model
          for (const [colName, field] of meta.fieldByDbCol.entries()) {
            if (colName in out) continue;

            // Special handling: users
            if (table === 'users') {
              if (colName === 'password_hash') {
                out.password_hash = encodeLegacyCredentials(row.password_salt, row.password_hash, row.id);
                continue;
              }
              if (colName === 'status') {
                out.status = Number(row.is_active) === 1 ? 'ACTIVE' : 'DEACTIVATED';
                continue;
              }
              if (colName === 'last_login_at') {
                out.last_login_at = null;
                continue;
              }
            }

            // Special handling: audit_logs dual columns (actor_user_id = user_id UUID, details = details_json)
            if (table === 'audit_logs') {
              if (colName === 'actor_user_id') {
                out.actor_user_id =
                  row.user_id === null || row.user_id === undefined
                    ? null
                    : idMapping.pkByTable.get('users')?.get(String(row.user_id)) ?? null;
                continue;
              }
              if (colName === 'details') {
                out.details = JSON.parse(String(row.details_json ?? '{}'));
                continue;
              }
              if (colName === 'entity_id') {
                const et = String(row.entity_type ?? '');
                const eid = String(row.entity_id ?? '');
                if (et === 'session' && UUID_REGEX.test(eid)) {
                  out.entity_id = eid;
                } else if (/^\d+$/.test(eid) && idMapping.pkByTable.has(et)) {
                  out.entity_id = idMapping.pkByTable.get(et)?.get(eid) ?? eid;
                } else {
                  out.entity_id = eid;
                }
                continue;
              }
            }

            // Special handling: @updatedAt explicit timestamp
            if (field.isUpdatedAt) {
              const { updatedAt, audit } = normalizeTimestamps(table, row, employeeUpdatedAtMap);
              out[colName] = updatedAt;
              updatedAtAudits.push(audit);
              continue;
            }

            // Special handling: projects.created_at & tasks.created_at fallback when absent in SQLite
            if ((table === 'projects' || table === 'tasks') && colName === 'created_at' && row.created_at === undefined) {
              const fallbackCol = table === 'projects' ? row.start_date : row.assigned_date;
              out.created_at = parseIsoTimestamp(fallbackCol, `${table}.created_at`);
              continue;
            }

            // Special handling: circular / nullable indirect FK staging
            const isCircularOrDeferredFk =
              (table === 'departments' && colName === 'head_employee_id') ||
              (table === 'employees' && (colName === 'manager_id' || colName === 'reporting_manager_id')) ||
              (table === 'leave_applications' && colName === 'parent_leave_id') ||
              (table === 'finance_payments' && colName === 'related_entity_id') ||
              (table === 'manager_escalations' && colName === 'issue_id');

            if (isCircularOrDeferredFk) {
              const rawVal = row[colName];
              out[colName] = null; // Pass 1 holds NULL safely
              if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== '') {
                const targetTbl =
                  fkTargetByCol.get(colName) ||
                  (colName === 'head_employee_id' ? 'employees' : undefined);
                if (targetTbl) {
                  const mapped = idMapping.pkByTable.get(targetTbl)?.get(String(rawVal));
                  if (!mapped) {
                    throw new Error(`Unresolved circular/deferred FK ${table}.${colName} -> ${targetTbl}:${String(rawVal)}`);
                  }
                  circularOps.push({
                    table,
                    targetId: String(out.id),
                    field: colName,
                    resolvedTargetId: mapped,
                    sourceValue: rawVal,
                  });
                } else if (UUID_REGEX.test(String(rawVal))) {
                  circularOps.push({
                    table,
                    targetId: String(out.id),
                    field: colName,
                    resolvedTargetId: String(rawVal),
                    sourceValue: rawVal,
                  });
                } else {
                  throw new Error(`Unmappable deferred reference ${table}.${colName}=${String(rawVal)}`);
                }
              }
              continue;
            }

            // FK translation for standard & indirect columns
            const fkTargetTable = fkTargetByCol.get(colName);
            if (fkTargetTable) {
              const rawVal = row[colName];
              if (rawVal === null || rawVal === undefined) {
                if (field.isRequired) {
                  throw new Error(`Missing required FK value for ${table}.${colName}`);
                }
                out[colName] = null;
              } else {
                const mapped = idMapping.pkByTable.get(fkTargetTable)?.get(String(rawVal));
                if (!mapped) {
                  throw new Error(
                    `Orphan FK reference: ${table}.${colName}=${String(rawVal)} not found in ${fkTargetTable}`
                  );
                }
                out[colName] = mapped;
              }
              continue;
            }

            // Missing Phase-1 optional columns not present in SQLite
            if (!(colName in row)) {
              if (field.isRequired && !field.hasDefaultValue) {
                throw new Error(`Missing required column ${table}.${colName} in SQLite source`);
              }
              if (field.hasDefaultValue) {
                out[colName] = field.default;
              } else {
                out[colName] = null;
              }
              continue;
            }

            const rawVal = row[colName];

            // Type-specific conversions
            if (field.kind === 'enum') {
              out[colName] = normalizeEnums(table, colName, rawVal);
              enumConversionsCount += 1;
            } else if (field.type === 'Boolean') {
              out[colName] = normalizeBooleans(rawVal, !field.isRequired, `${table}.${colName}`);
              booleanConversionsCount += 1;
            } else if (field.type === 'DateTime') {
              if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') {
                if (field.isRequired) {
                  throw new Error(`Null/empty required DateTime ${table}.${colName}`);
                }
                out[colName] = null;
              } else {
                out[colName] = parseIsoTimestamp(rawVal, `${table}.${colName}`);
              }
            } else if (field.type === 'Json') {
              const str = rawVal === null || rawVal === undefined ? '{}' : String(rawVal);
              out[colName] = JSON.parse(str);
            } else if (field.type === 'Decimal') {
              if (rawVal === null || rawVal === undefined) {
                if (field.isRequired) {
                  throw new Error(`Missing required Decimal ${table}.${colName}`);
                }
                out[colName] = null;
              } else {
                const num = Number(rawVal);
                if (Number.isNaN(num)) {
                  throw new Error(`Invalid numeric Decimal "${String(rawVal)}" for ${table}.${colName}`);
                }
                out[colName] = num;
              }
            } else if (field.type === 'Int') {
              if (rawVal === null || rawVal === undefined) {
                if (field.isRequired) {
                  throw new Error(`Missing required Int ${table}.${colName}`);
                }
                out[colName] = null;
              } else {
                const num = Number(rawVal);
                if (!Number.isInteger(num)) {
                  throw new Error(`Non-integer Int "${String(rawVal)}" for ${table}.${colName}`);
                }
                out[colName] = num;
              }
            } else {
              // String / scalar fallback
              out[colName] = rawVal === undefined ? null : rawVal;
            }
          }

          transformedRows.push(out);

          // Derived user_roles payload for each user (in memory only)
          if (table === 'users') {
            const roleUpper = String(row.role ?? '').trim().toUpperCase();
            const pgRoleId = roleIdByName.get(roleUpper);
            if (!pgRoleId) {
              throw new Error(`No seeded PostgreSQL role ID found for legacy role "${roleUpper}"`);
            }
            const userCreatedAt = parseIsoTimestamp(row.created_at, 'users.created_at');
            derivedUserRoles.push({
              id: generateUuidV5(`bgg:user_roles:${String(row.id)}:${roleUpper}`),
              user_id: out.id,
              role_id: pgRoleId,
              assigned_by: null,
              assigned_at: userCreatedAt,
            });
          }
        } catch (err) {
          failures.push({
            sourceTable: table,
            sourceRecordId: recIdStr,
            targetTable: table,
            fieldName: '*',
            reason: err instanceof Error ? err.message : String(err),
            recommendedCorrection: 'Fix invalid source datum or transformation mapping before Stage 6C',
          });
        }
      }

      plannedByTable.set(table, transformedRows);
    }
  }

  return {
    plannedByTable,
    circularOps,
    derivedUserRoles,
    updatedAtAudits,
    enumConversionsCount,
    booleanConversionsCount,
    failures,
  };
}

export function resolveCircularReferences(
  plannedByTable: Map<string, Array<Record<string, unknown>>>,
  circularOps: CircularResolutionOp[]
): ValidationFailure[] {
  const failures: ValidationFailure[] = [];
  const { byTable, byModelName } = buildPrismaMetadata();

  for (const op of circularOps) {
    const tableRows = plannedByTable.get(op.table) ?? [];
    const targetRow = tableRows.find((r) => r.id === op.targetId);
    if (!targetRow) {
      failures.push({
        sourceTable: op.table,
        sourceRecordId: String(op.sourceValue),
        targetTable: op.table,
        fieldName: op.field,
        reason: `Pass 2 row ${op.targetId} missing in planned dataset`,
        recommendedCorrection: 'Ensure Pass 1 succeeded for parent row',
      });
      continue;
    }

    const meta = byTable.get(op.table);
    const fks = meta ? getModelFks(meta, byModelName) : [];
    const fk = fks.find((x) => x.fromCol === op.field);
    if (fk) {
      const refRows = plannedByTable.get(fk.targetTable) ?? [];
      const refExists = refRows.some((rr) => rr[fk.toCol] === op.resolvedTargetId);
      if (!refExists) {
        failures.push({
          sourceTable: op.table,
          sourceRecordId: String(op.sourceValue),
          targetTable: op.table,
          fieldName: op.field,
          reason: `Pass 2 referenced parent ${fk.targetTable}.${fk.toCol}=${op.resolvedTargetId} missing`,
          recommendedCorrection: 'Verify parent record exists in source SQLite dataset',
        });
        continue;
      }
    }

    targetRow[op.field] = op.resolvedTargetId;
  }

  return failures;
}

export function validateForeignKeys(
  plannedByTable: Map<string, Array<Record<string, unknown>>>,
  roleIdByName: Map<string, string>,
  derivedUserRoles: Array<Record<string, unknown>>
): ValidationFailure[] {
  const failures: ValidationFailure[] = [];
  const { byTable, byModelName } = buildPrismaMetadata();

  const existingRoleIds = new Set(roleIdByName.values());

  for (const [table, rows] of plannedByTable.entries()) {
    const meta = byTable.get(table);
    if (!meta) continue;
    const fks = getModelFks(meta, byModelName);

    for (const row of rows) {
      for (const fk of fks) {
        const val = row[fk.fromCol];
        if (val === null || val === undefined) continue;
        const targetRows = plannedByTable.get(fk.targetTable) ?? [];
        const match = targetRows.some((tr) => tr[fk.toCol] === val);
        if (!match) {
          failures.push({
            sourceTable: table,
            sourceRecordId: String(row.id ?? row.employee_id ?? '?'),
            targetTable: table,
            fieldName: fk.fromCol,
            reason: `Unresolved FK to ${fk.targetTable}.${fk.toCol}=${String(val)}`,
            recommendedCorrection: 'Verify dependency tier ordering and parent records',
          });
        }
      }
    }
  }

  // Validate derived user_roles FKs
  const userIds = new Set((plannedByTable.get('users') ?? []).map((u) => String(u.id)));
  for (const ur of derivedUserRoles) {
    if (!userIds.has(String(ur.user_id))) {
      failures.push({
        sourceTable: 'users',
        sourceRecordId: String(ur.user_id),
        targetTable: 'user_roles',
        fieldName: 'user_id',
        reason: 'Derived user_role references missing user_id',
        recommendedCorrection: 'Ensure users rows are planned before user_roles',
      });
    }
    if (!existingRoleIds.has(String(ur.role_id))) {
      failures.push({
        sourceTable: 'users',
        sourceRecordId: String(ur.user_id),
        targetTable: 'user_roles',
        fieldName: 'role_id',
        reason: 'Derived user_role references unknown seeded role_id',
        recommendedCorrection: 'Verify Stage 5A RBAC seed roles',
      });
    }
  }

  return failures;
}

export function validateUniqueConstraints(
  plannedByTable: Map<string, Array<Record<string, unknown>>>,
  derivedUserRoles: Array<Record<string, unknown>>
): ValidationFailure[] {
  const failures: ValidationFailure[] = [];
  const { byTable } = buildPrismaMetadata();

  for (const [table, rows] of plannedByTable.entries()) {
    const meta = byTable.get(table);
    if (!meta) continue;

    // Collect single-column uniques, @id, and composite @@unique
    const uniqueSets: string[][] = [];
    for (const f of meta.model.fields) {
      if ((f.kind === 'scalar' || f.kind === 'enum') && (f.isId || f.isUnique)) {
        uniqueSets.push([f.dbName || f.name]);
      }
    }
    for (const uf of meta.model.uniqueFields ?? []) {
      const dbCols = uf.map((fn) => {
        const f = meta.model.fields.find((sf) => sf.name === fn);
        return f?.dbName || fn;
      });
      uniqueSets.push(dbCols);
    }

    for (const cols of uniqueSets) {
      const seen = new Set<string>();
      for (const row of rows) {
        const vals = cols.map((c) => row[c]);
        // PostgreSQL treats multiple NULLs in composite/nullable UNIQUE keys as distinct unless NULLS NOT DISTINCT
        if (vals.some((v) => v === null || v === undefined)) continue;
        const key = vals.map((v) => String(v).toLowerCase()).join('|');
        if (seen.has(key)) {
          failures.push({
            sourceTable: table,
            sourceRecordId: String(row.id ?? '?'),
            targetTable: table,
            fieldName: cols.join(', '),
            reason: `Duplicate unique key value(s) detected in planned dataset`,
            recommendedCorrection: 'Resolve duplicate key before migration',
          });
        } else {
          seen.add(key);
        }
      }
    }
  }

  // Check derived user_roles (user_id, role_id) uniqueness
  const urSeen = new Set<string>();
  for (const ur of derivedUserRoles) {
    const k = `${String(ur.user_id)}|${String(ur.role_id)}`;
    if (urSeen.has(k)) {
      failures.push({
        sourceTable: 'users',
        sourceRecordId: String(ur.user_id),
        targetTable: 'user_roles',
        fieldName: 'user_id, role_id',
        reason: 'Duplicate user_role assignment',
        recommendedCorrection: 'Ensure one role mapping per SQLite user',
      });
    }
    urSeen.add(k);
  }

  return failures;
}

export function validateRequiredFields(
  plannedByTable: Map<string, Array<Record<string, unknown>>>
): ValidationFailure[] {
  const failures: ValidationFailure[] = [];
  const { byTable } = buildPrismaMetadata();

  for (const [table, rows] of plannedByTable.entries()) {
    const meta = byTable.get(table);
    if (!meta) continue;
    for (const row of rows) {
      for (const [colName, field] of meta.fieldByDbCol.entries()) {
        if (!field.isRequired) continue;
        const val = row[colName];
        if (val === undefined || val === null) {
          failures.push({
            sourceTable: table,
            sourceRecordId: String(row.id ?? row.employee_id ?? '?'),
            targetTable: table,
            fieldName: colName,
            reason: `Required field "${colName}" is null or undefined in transformed payload`,
            recommendedCorrection: 'Provide required value or verified deterministic fallback',
          });
        }
      }
    }
  }

  return failures;
}

export function buildMigrationPayload(
  sqliteTables: string[],
  rowsByTable: Map<string, Record<string, unknown>[]>,
  roleIdByName: Map<string, string>,
  tierByTable: Map<string, number>
) {
  const idMapping = buildUuidMapping(rowsByTable);
  const transformed = transformRecords(rowsByTable, idMapping, roleIdByName);
  const circularFailures = resolveCircularReferences(transformed.plannedByTable, transformed.circularOps);
  const fkFailures = validateForeignKeys(transformed.plannedByTable, roleIdByName, transformed.derivedUserRoles);
  const uniqueFailures = validateUniqueConstraints(transformed.plannedByTable, transformed.derivedUserRoles);
  const requiredFailures = validateRequiredFields(transformed.plannedByTable);

  const allFailures = [
    ...transformed.failures,
    ...circularFailures,
    ...fkFailures,
    ...uniqueFailures,
    ...requiredFailures,
  ];

  const reconciliation: TableReconciliationRow[] = sqliteTables.map((tbl) => {
    const sourceCount = (rowsByTable.get(tbl) ?? []).length;
    const plannedCount = (transformed.plannedByTable.get(tbl) ?? []).length;
    const tableFailures = allFailures.filter((f) => f.sourceTable === tbl).length;
    const validCount = Math.max(0, plannedCount - tableFailures);
    return {
      sqliteTable: tbl,
      targetTable: tbl,
      tier: tierByTable.get(tbl) ?? 0,
      sourceCount,
      plannedCount,
      validCount,
      invalidCount: sourceCount - validCount,
      status: tableFailures === 0 && plannedCount === sourceCount ? 'READY' : 'FAILED',
    };
  });

  return {
    idMapping,
    ...transformed,
    reconciliation,
    allFailures,
  };
}

export function generateMigrationReport(params: {
  sourceVerification: FileVerificationResult;
  backupVerification: FileVerificationResult;
  targetInspection: TargetInspectionResult;
  rowsByTable: Map<string, Record<string, unknown>[]>;
  payload: ReturnType<typeof buildMigrationPayload>;
}): DryRunReport {
  const { sourceVerification, backupVerification, targetInspection, rowsByTable, payload } = params;
  const { roleIdByName: _omit, ...targetWithoutMap } = targetInspection;

  const userRows = rowsByTable.get('users') ?? [];
  const plannedUsers = payload.plannedByTable.get('users') ?? [];
  const sampleUserMappings = userRows.map((u, idx) => ({
    sqliteUserId: Number(u.id),
    uuidv5: String(plannedUsers[idx]?.id ?? ''),
    role: String(u.role),
    targetRbacRole: String(u.role).toUpperCase(),
    isActive: Number(u.is_active) === 1,
  }));

  const legacyScryptEncodedCount = plannedUsers.filter((pu) =>
    String(pu.password_hash ?? '').startsWith('$legacy-scrypt$')
  ).length;
  const adminAccountsInSource = userRows.filter((u) => String(u.role).toUpperCase() === 'ADMIN').length;

  const totalSourceRows = sourceVerification.totalRows;
  const totalPlannedRows = payload.reconciliation.reduce((acc, r) => acc + r.plannedCount, 0);
  const totalValidRows = payload.reconciliation.reduce((acc, r) => acc + r.validCount, 0);
  const totalInvalidRows = payload.reconciliation.reduce((acc, r) => acc + r.invalidCount, 0);

  return {
    mode: 'DRY_RUN',
    writeLockActive: STAGE_6B_WRITE_LOCKED,
    sourceVerification,
    backupVerification,
    sourceEqualsBackup:
      sourceVerification.sha256 === backupVerification.sha256 &&
      sourceVerification.sizeBytes === backupVerification.sizeBytes,
    targetInspection: targetWithoutMap,
    dependencyPlan: {
      tiersCount: TABLE_DEPENDENCY_TIERS.length,
      tierSizes: TABLE_DEPENDENCY_TIERS.map((t) => t.length),
      totalPlannedTables: TABLE_DEPENDENCY_TIERS.reduce((acc, t) => acc + t.length, 0),
    },
    idMappingSummary: {
      totalGeneratedIds: payload.idMapping.totalGeneratedIds,
      nativeSessionUuidsPreserved: payload.idMapping.nativeSessionUuidsPreserved,
      parentKeyExtensionsPreserved: payload.idMapping.parentKeyExtensionsPreserved,
      collisionsDetected: payload.idMapping.collisionsDetected,
      sampleUserMappings,
    },
    credentialAudit: {
      totalUsers: userRows.length,
      legacyScryptEncodedCount,
      invalidCredentialCount: userRows.length - legacyScryptEncodedCount,
      adminAccountsInSource,
    },
    circularResolutions: payload.circularOps,
    derivedUserRolesCount: payload.derivedUserRoles.length,
    enumConversionsCount: payload.enumConversionsCount,
    booleanConversionsCount: payload.booleanConversionsCount,
    updatedAtAudits: payload.updatedAtAudits,
    reconciliation: payload.reconciliation,
    totalSourceRows,
    totalPlannedRows,
    totalValidRows,
    totalInvalidRows,
    failures: payload.allFailures,
    passed:
      payload.allFailures.length === 0 &&
      payload.idMapping.collisionsDetected === 0 &&
      totalPlannedRows === totalSourceRows &&
      totalInvalidRows === 0,
  };
}

export async function runDryRun(options?: {
  rootDir?: string;
  outJsonPath?: string;
  useBackupBaseline?: boolean;
}): Promise<DryRunReport> {
  const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rootDir = options?.rootDir ?? path.resolve(backendDir, '..');
  dotenv.config({ path: path.join(backendDir, '.env'), override: true });

  const backupPath = path.join(rootDir, 'server', 'data', 'backups', 'brightgrid-pre-supabase-backup.sqlite');
  const sourcePath = options?.useBackupBaseline
    ? backupPath
    : path.join(rootDir, 'server', 'data', 'brightgrid.sqlite');

  const loadedSource = await loadSQLiteSource(sourcePath, rootDir);
  let prisma: PrismaClient | null = null;

  try {
    const sourceAudit = verifySourceIntegrity(
      loadedSource.db,
      sourcePath,
      loadedSource.bytes,
      loadedSource.sha256
    );
    if (
      options?.useBackupBaseline &&
      (loadedSource.sha256 !== EXPECTED_SOURCE_SHA256 || loadedSource.bytes !== EXPECTED_SOURCE_BYTES)
    ) {
      throw new Error(`Backup baseline SHA-256 mismatch: ${loadedSource.sha256}`);
    }
    const backupSummary = await verifySourceBackup(
      backupPath,
      rootDir,
      loadedSource.sha256,
      loadedSource.bytes
    );

    const { tiers: _tiers, tierByTable } = buildTableDependencyPlan(sourceAudit.tables);

    prisma = new PrismaClient();
    const targetInspection = await inspectPostgresTarget(prisma);

    const payload = buildMigrationPayload(
      sourceAudit.tables,
      sourceAudit.rowsByTable,
      targetInspection.roleIdByName,
      tierByTable
    );

    const report = generateMigrationReport({
      sourceVerification: sourceAudit.summary,
      backupVerification: backupSummary,
      targetInspection,
      rowsByTable: sourceAudit.rowsByTable,
      payload,
    });

    if (options?.outJsonPath) {
      fs.writeFileSync(options.outJsonPath, JSON.stringify(report, null, 2), 'utf8');
    }

    return report;
  } finally {
    loadedSource.db.close();
    if (prisma) {
      await prisma.$disconnect();
    }
  }
}

export interface LiveExecutionResult {
  mode: 'LIVE_EXECUTE';
  passed: boolean;
  sourceVerification: FileVerificationResult;
  backupVerification: FileVerificationResult;
  sourceRows: number;
  insertedByTable: Record<string, number>;
  totalInsertedSqliteRows: number;
  insertedUserRolesCount: number;
  pass2CircularUpdatesCount: number;
  postMigrationPgCounts: Array<{ tableName: string; sqliteCount: number; pgCount: number; match: boolean }>;
  postMigrationTotalPgRows: number;
  rbacCheck: {
    roles: number;
    permissions: number;
    rolePermissions: number;
    userRoles: number;
    orphanUserRoles: number;
    usersWithoutEmployee: number;
    usersWithoutRole: number;
    legacyScryptUsers: number;
  };
}

type PrismaDelegateLike = {
  createMany: (args: { data: Array<Record<string, unknown>>; skipDuplicates?: boolean }) => Promise<{ count: number }>;
  update: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
};

function getDelegateName(modelName: string): string {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

function toPrismaCreateInput(
  meta: PrismaModelMeta,
  dbColRow: Record<string, unknown>
): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const [colName, field] of meta.fieldByDbCol.entries()) {
    if (!(colName in dbColRow)) continue;
    const val = dbColRow[colName];
    if (field.type === 'Json' && val === null) {
      input[field.name] = Prisma.JsonNull;
    } else {
      input[field.name] = val;
    }
  }
  return input;
}

export async function runLiveExecution(options?: {
  rootDir?: string;
  outJsonPath?: string;
  useBackupBaseline?: boolean;
}): Promise<LiveExecutionResult> {
  const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rootDir = options?.rootDir ?? path.resolve(backendDir, '..');
  dotenv.config({ path: path.join(backendDir, '.env'), override: true });

  const backupPath = path.join(rootDir, 'server', 'data', 'backups', 'brightgrid-pre-supabase-backup.sqlite');
  const sourcePath = options?.useBackupBaseline
    ? backupPath
    : path.join(rootDir, 'server', 'data', 'brightgrid.sqlite');

  const loadedSource = await loadSQLiteSource(sourcePath, rootDir);
  let prisma: PrismaClient | null = null;

  try {
    const sourceAudit = verifySourceIntegrity(
      loadedSource.db,
      sourcePath,
      loadedSource.bytes,
      loadedSource.sha256
    );
    if (
      options?.useBackupBaseline &&
      (loadedSource.sha256 !== EXPECTED_SOURCE_SHA256 || loadedSource.bytes !== EXPECTED_SOURCE_BYTES)
    ) {
      throw new Error(`Backup baseline SHA-256 mismatch: ${loadedSource.sha256}`);
    }
    const backupSummary = await verifySourceBackup(
      backupPath,
      rootDir,
      loadedSource.sha256,
      loadedSource.bytes
    );

    const { tierByTable } = buildTableDependencyPlan(sourceAudit.tables);

    prisma = new PrismaClient();
    const targetInspection = await inspectPostgresTarget(prisma);

    const payload = buildMigrationPayload(
      sourceAudit.tables,
      sourceAudit.rowsByTable,
      targetInspection.roleIdByName,
      tierByTable
    );

    if (
      payload.allFailures.length > 0 ||
      payload.idMapping.collisionsDetected > 0
    ) {
      throw new Error(
        `Pre-execution payload validation failed (${payload.allFailures.length} failures, ${payload.idMapping.collisionsDetected} collisions).`
      );
    }

    const { byTable } = buildPrismaMetadata();

    // Verify all Prisma delegates exist before opening transaction
    const prismaRecord = prisma as unknown as Record<string, PrismaDelegateLike>;
    for (const tier of TABLE_DEPENDENCY_TIERS) {
      for (const tbl of tier) {
        const meta = byTable.get(tbl);
        if (!meta) throw new Error(`Missing Prisma metadata for ${tbl}`);
        const del = getDelegateName(meta.model.name);
        if (typeof prismaRecord[del]?.createMany !== 'function') {
          throw new Error(`Missing Prisma delegate createMany for ${tbl} (${del})`);
        }
      }
    }
    if (typeof prismaRecord.userRole?.createMany !== 'function') {
      throw new Error('Missing Prisma delegate createMany for user_roles (userRole)');
    }

    const insertedByTable: Record<string, number> = {};
    let totalInsertedSqliteRows = 0;
    let insertedUserRolesCount = 0;
    let pass2CircularUpdatesCount = 0;

    await prisma.$transaction(
      async (tx) => {
        const txRecord = tx as unknown as Record<string, PrismaDelegateLike>;

        // Insert Tiers 1..5 in strict topological dependency order
        for (let tIdx = 0; tIdx < TABLE_DEPENDENCY_TIERS.length; tIdx += 1) {
          const tier = TABLE_DEPENDENCY_TIERS[tIdx];
          for (const tbl of tier) {
            const plannedRows = payload.plannedByTable.get(tbl) ?? [];
            if (plannedRows.length === 0) {
              insertedByTable[tbl] = 0;
              continue;
            }
            const meta = byTable.get(tbl)!;
            const delegateName = getDelegateName(meta.model.name);
            const prismaData = plannedRows.map((r) => toPrismaCreateInput(meta, r));
            const res = await txRecord[delegateName].createMany({
              data: prismaData,
              skipDuplicates: true,
            });
            insertedByTable[tbl] = res.count;
            totalInsertedSqliteRows += res.count;
          }

          // Immediately after Tier 1 (users) and Tier 2 (employees, etc.), insert derived user_roles
          if (tIdx === 0 && payload.derivedUserRoles.length > 0) {
            const urData = payload.derivedUserRoles.map((ur) => ({
              id: ur.id,
              userId: ur.user_id,
              roleId: ur.role_id,
              assignedBy: ur.assigned_by,
              assignedAt: ur.assigned_at,
            }));
            const urRes = await txRecord.userRole.createMany({
              data: urData,
              skipDuplicates: true,
            });
            insertedUserRolesCount = urRes.count;
          }
        }

        // Pass 2: Resolve any circular/deferred references
        for (const op of payload.circularOps) {
          const meta = byTable.get(op.table)!;
          const delegateName = getDelegateName(meta.model.name);
          const fieldMeta = meta.fieldByDbCol.get(op.field);
          if (!fieldMeta) {
            throw new Error(`Missing Prisma field metadata for ${op.table}.${op.field}`);
          }
          await txRecord[delegateName].update({
            where: { id: op.targetId },
            data: { [fieldMeta.name]: op.resolvedTargetId },
          });
          pass2CircularUpdatesCount += 1;
        }
      },
      { maxWait: 15000, timeout: 120000 }
    );

    // Post-transaction SELECT-only verification of all 99 migrated tables + RBAC + integrity
    const counters = { selectQueriesExecuted: 0 };
    const unionSql = sourceAudit.tables
      .map((t) => `SELECT '${t}'::text AS table_name, COUNT(*)::int AS row_count FROM "public"."${t}"`)
      .join(' UNION ALL ');
    const pgCountRows = await executeSelectOnly<{ table_name: string; row_count: number }>(
      prisma,
      `SELECT table_name, row_count FROM (${unionSql}) AS c ORDER BY table_name`,
      counters
    );

    const pgCountMap = new Map(pgCountRows.map((r) => [r.table_name, r.row_count]));
    const postMigrationPgCounts = sourceAudit.tables.map((t) => {
      const sqliteCount = (sourceAudit.rowsByTable.get(t) ?? []).length;
      const pgCount = pgCountMap.get(t) ?? -1;
      return {
        tableName: t,
        sqliteCount,
        pgCount,
        match: sqliteCount === pgCount,
      };
    });
    const postMigrationTotalPgRows = postMigrationPgCounts.reduce((acc, r) => acc + r.pgCount, 0);

    const rbacVerifyRows = await executeSelectOnly<{
      roles: number;
      permissions: number;
      role_permissions: number;
      user_roles: number;
      orphan_user_roles: number;
      users_without_employee: number;
      users_without_role: number;
      legacy_scrypt_users: number;
    }>(
      prisma,
      `SELECT
        (SELECT COUNT(*)::int FROM "roles") AS roles,
        (SELECT COUNT(*)::int FROM "permissions") AS permissions,
        (SELECT COUNT(*)::int FROM "role_permissions") AS role_permissions,
        (SELECT COUNT(*)::int FROM "user_roles") AS user_roles,
        (SELECT COUNT(*)::int FROM "user_roles" ur WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = ur."user_id") OR NOT EXISTS (SELECT 1 FROM "roles" r WHERE r."id" = ur."role_id")) AS orphan_user_roles,
        (SELECT COUNT(*)::int FROM "users" u WHERE NOT EXISTS (SELECT 1 FROM "employees" e WHERE e."user_id" = u."id")) AS users_without_employee,
        (SELECT COUNT(*)::int FROM "users" u WHERE NOT EXISTS (SELECT 1 FROM "user_roles" ur WHERE ur."user_id" = u."id")) AS users_without_role,
        (SELECT COUNT(*)::int FROM "users" WHERE "password_hash" LIKE '$legacy-scrypt$%') AS legacy_scrypt_users`,
      counters
    );
    const rv = rbacVerifyRows[0];

    const passed =
      postMigrationPgCounts.every((c) => c.match) &&
      postMigrationTotalPgRows === sourceAudit.summary.totalRows &&
      rv.roles === 8 &&
      rv.permissions === 19 &&
      rv.role_permissions === 60 &&
      rv.user_roles === 10 &&
      rv.orphan_user_roles === 0 &&
      rv.users_without_employee === 0 &&
      rv.users_without_role === 0 &&
      rv.legacy_scrypt_users === 10;

    const result: LiveExecutionResult = {
      mode: 'LIVE_EXECUTE',
      passed,
      sourceVerification: sourceAudit.summary,
      backupVerification: backupSummary,
      sourceRows: sourceAudit.summary.totalRows,
      insertedByTable,
      totalInsertedSqliteRows,
      insertedUserRolesCount,
      pass2CircularUpdatesCount,
      postMigrationPgCounts,
      postMigrationTotalPgRows,
      rbacCheck: {
        roles: rv.roles,
        permissions: rv.permissions,
        rolePermissions: rv.role_permissions,
        userRoles: rv.user_roles,
        orphanUserRoles: rv.orphan_user_roles,
        usersWithoutEmployee: rv.users_without_employee,
        usersWithoutRole: rv.users_without_role,
        legacyScryptUsers: rv.legacy_scrypt_users,
      },
    };

    if (options?.outJsonPath) {
      fs.writeFileSync(options.outJsonPath, JSON.stringify(result, null, 2), 'utf8');
    }

    return result;
  } finally {
    loadedSource.db.close();
    if (prisma) {
      await prisma.$disconnect();
    }
  }
}

// ============================================================================
// CLI ENTRYPOINT — REQUIRES --dry-run OR (--execute --confirm-stage-6c)
// ============================================================================
async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isExecute = args.includes('--execute');
  const hasConfirm = args.includes('--confirm-stage-6c');
  const useBackupBaseline = args.includes('--use-backup-baseline');
  const outArg = args.find((a) => a.startsWith('--json-out='));
  const outJsonPath = outArg ? outArg.slice('--json-out='.length) : undefined;

  if (isDryRun && isExecute) {
    console.error('[SAFETY STOP] Cannot pass both --dry-run and --execute.');
    process.exit(1);
  }

  if (!isDryRun && !(isExecute && hasConfirm)) {
    console.error(
      '[STAGE 6B SAFETY STOP] Refusing execution: --dry-run flag is mandatory unless both --execute and --confirm-stage-6c are explicitly passed.'
    );
    process.exit(1);
  }

  if (isExecute && hasConfirm) {
    const res = await runLiveExecution({ outJsonPath, useBackupBaseline });
    console.log(
      JSON.stringify(
        {
          mode: res.mode,
          useBackupBaseline,
          passed: res.passed,
          sourceRows: res.sourceRows,
          totalInsertedSqliteRows: res.totalInsertedSqliteRows,
          postMigrationTotalPgRows: res.postMigrationTotalPgRows,
          insertedUserRolesCount: res.insertedUserRolesCount,
          pass2CircularUpdatesCount: res.pass2CircularUpdatesCount,
          rbacCheck: res.rbacCheck,
          mismatchedTables: res.postMigrationPgCounts.filter((c) => !c.match),
        },
        null,
        2
      )
    );
    if (!res.passed) {
      process.exit(2);
    }
    return;
  }

  if (!STAGE_6B_WRITE_LOCKED) {
    throw new Error('Unexpected write lock state in dry-run.');
  }

  const report = await runDryRun({ outJsonPath, useBackupBaseline });
  console.log(
    JSON.stringify(
      {
        mode: report.mode,
        writeLockActive: report.writeLockActive,
        passed: report.passed,
        sourceTables: report.sourceVerification.tableCount,
        sourceRows: report.totalSourceRows,
        plannedRows: report.totalPlannedRows,
        validRows: report.totalValidRows,
        invalidRows: report.totalInvalidRows,
        derivedUserRolesCount: report.derivedUserRolesCount,
        collisionsDetected: report.idMappingSummary.collisionsDetected,
        nativeSessionUuidsPreserved: report.idMappingSummary.nativeSessionUuidsPreserved,
        parentKeyExtensionsPreserved: report.idMappingSummary.parentKeyExtensionsPreserved,
        legacyScryptEncodedCount: report.credentialAudit.legacyScryptEncodedCount,
        enumConversionsCount: report.enumConversionsCount,
        booleanConversionsCount: report.booleanConversionsCount,
        updatedAtAuditsCount: report.updatedAtAudits.length,
        selectQueriesExecuted: report.targetInspection.selectQueriesExecuted,
        writeQueriesExecuted: 0,
        failuresCount: report.failures.length,
        failures: report.failures,
      },
      null,
      2
    )
  );

  if (!report.passed) {
    process.exit(2);
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  main().catch((err) => {
    const safeMsg = String(err instanceof Error ? err.message : err)
      .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, 'postgresql://[REDACTED]')
      .replace(/password=[^\s&;"'`]+/gi, 'password=[REDACTED]');
    console.error('[Stage 6B Dry-Run Error]', safeMsg);
    process.exit(1);
  });
}
