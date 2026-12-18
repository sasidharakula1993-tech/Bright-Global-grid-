import { z } from 'zod';

/**
 * Strict UUID validator for all PostgreSQL UUID primary and foreign key parameters.
 * Prevents silent conversion to numeric IDs.
 */
export const uuidSchema = z.string().uuid('Invalid UUID identifier format');

export const UuidParamSchema = z.object({
  id: uuidSchema,
});

export const EmployeeIdParamSchema = z.object({
  employeeId: uuidSchema,
});

export const SessionIdParamSchema = z.object({
  sessionId: uuidSchema,
});

export const NotificationIdParamSchema = z.object({
  id: z.union([z.literal('all'), uuidSchema]),
});

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const SearchQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(60).optional().default('all'),
  department: z.string().trim().max(120).optional().default('All'),
});

export const DateRangeQuerySchema = z.object({
  range: z.enum(['today', 'week', 'month', 'quarter', 'all']).optional().default('month'),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'startDate must be YYYY-MM-DD')
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'endDate must be YYYY-MM-DD')
    .optional(),
});

export function buildPaginationMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function getDateCutoff(range: string): string | null {
  const now = new Date();
  if (range === 'today') return now.toISOString().slice(0, 10);
  if (range === 'week') {
    now.setDate(now.getDate() - 7);
    return now.toISOString().slice(0, 10);
  }
  if (range === 'month') {
    now.setMonth(now.getMonth() - 1);
    return now.toISOString().slice(0, 10);
  }
  if (range === 'quarter') {
    now.setMonth(now.getMonth() - 3);
    return now.toISOString().slice(0, 10);
  }
  return null;
}

export function resolveDateWindow(
  range: string,
  customStart?: string,
  customEnd?: string,
): { start: string; end: string } {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const end = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : today;
  if (customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart)) {
    return { start: customStart, end };
  }
  if (range === 'today') return { start: today, end: today };
  const d = new Date(now);
  if (range === 'week') {
    d.setDate(d.getDate() - 7);
    return { start: d.toISOString().slice(0, 10), end };
  }
  if (range === 'quarter') {
    d.setDate(d.getDate() - 90);
    return { start: d.toISOString().slice(0, 10), end };
  }
  if (range === 'all') {
    return { start: '2000-01-01', end };
  }
  d.setDate(d.getDate() - 30);
  return { start: d.toISOString().slice(0, 10), end };
}

export function toUpperRole(role: string): string {
  return role.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function toLowerRole(role: string): string {
  return role.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

const VERCEL_PROJECT_PREVIEW_RE = /^https:\/\/bright-global-grid(?:-[a-z0-9-]+)?\.vercel\.app$/i;

export function isAllowedOrigin(origin: string | undefined, allowedOrigins: string[]): boolean {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  if (VERCEL_PROJECT_PREVIEW_RE.test(origin)) return true;
  return false;
}

const ENUM_DISPLAY_OVERRIDES: Record<string, string> = {
  WORK_FROM_HOME: 'Work From Home',
  IN_PROGRESS: 'In Progress',
  ON_HOLD: 'On Hold',
  UNDER_REVIEW: 'Under Review',
  REWORK_REQUIRED: 'Rework Required',
  CHANGES_REQUESTED: 'Changes Requested',
  ON_LEAVE: 'On Leave',
  HALF_DAY: 'Half Day',
  PENDING_INVITATION: 'Pending Invitation',
};

export function fromPrismaEnum(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  const upper = value.trim().toUpperCase();
  if (ENUM_DISPLAY_OVERRIDES[upper]) {
    return ENUM_DISPLAY_OVERRIDES[upper];
  }
  return upper
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

export function toPrismaEnum(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function toNum(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function toIsoDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function toIsoDateTime(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export interface AuthUserDtoInput {
  userId: string;
  employeeId: string | null;
  employeeCode: string | null;
  fullName: string;
  email: string;
  assignedRole: string;
  roles?: string[];
  permissions?: string[];
}

export interface AuthUserDto {
  id: string;
  employeeId: string | null;
  employeeCode: string | null;
  name: string;
  email: string;
  assignedRole: string;
  roles?: string[];
  permissions?: string[];
}

/**
 * Preserves the exact top-level user DTO contract expected by the React frontend.
 */
export function serializeAuthUser(input: AuthUserDtoInput, includeRbacArrays = false): AuthUserDto {
  const base: AuthUserDto = {
    id: input.userId,
    employeeId: input.employeeId,
    employeeCode: input.employeeCode,
    name: input.fullName || input.email,
    email: input.email,
    assignedRole: toLowerRole(input.assignedRole),
  };

  if (includeRbacArrays) {
    base.roles = input.roles ?? [];
    base.permissions = input.permissions ?? [];
  }

  return base;
}

export interface SessionRecordInput {
  id: string;
  userAgent: string;
  ipAddress: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export function serializeSessionRow(session: SessionRecordInput, currentSessionId: string) {
  return {
    id: session.id,
    user_agent: session.userAgent,
    ip_address: session.ipAddress,
    expires_at: session.expiresAt.toISOString(),
    revoked_at: session.revokedAt ? session.revokedAt.toISOString() : null,
    created_at: session.createdAt.toISOString(),
    isCurrent: session.id === currentSessionId,
  };
}

export interface LoginHistoryRecordInput {
  id: string;
  status: string;
  ipAddress: string;
  userAgent: string;
  createdAt: Date;
}

export function serializeLoginHistoryRow(entry: LoginHistoryRecordInput) {
  return {
    id: entry.id,
    status: entry.status,
    ip_address: entry.ipAddress,
    user_agent: entry.userAgent,
    created_at: entry.createdAt.toISOString(),
  };
}

export function serializeNotification(n: {
  id: string;
  employeeId: string;
  type: string;
  title: string;
  message: string;
  linkModule: string;
  category: string;
  isRead: boolean;
  createdAt: Date;
}) {
  return {
    id: n.id,
    employee_id: n.employeeId,
    type: n.type,
    title: n.title,
    message: n.message,
    link_module: n.linkModule,
    category: n.category,
    is_read: n.isRead ? 1 : 0,
    created_at: n.createdAt.toISOString(),
  };
}

export function serializeEmployeeSelfProfile(
  e: {
    id: string;
    employeeCode: string;
    fullName: string;
    avatarUrl: string;
    dob: string;
    phone: string;
    personalEmail: string;
    workEmail: string;
    address: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    emergencyContactRelation: string;
    departmentId: string;
    designation: string;
    employmentType: string;
    joiningDate: Date;
    reportingManagerName: string;
    workLocation: string;
    grade: string;
    employmentStatus: string;
    workExperienceYears: unknown;
    privacyShowPhone: boolean;
    privacyShowEmail: boolean;
    department?: { name: string; code?: string } | null;
  },
) {
  return {
    id: e.id,
    employee_code: e.employeeCode,
    full_name: e.fullName,
    avatar_url: e.avatarUrl,
    dob: e.dob,
    phone: e.phone,
    personal_email: e.personalEmail,
    work_email: e.workEmail,
    address: e.address,
    emergency_contact_name: e.emergencyContactName,
    emergency_contact_phone: e.emergencyContactPhone,
    emergency_contact_relation: e.emergencyContactRelation,
    department_id: e.departmentId,
    department_name: e.department?.name ?? '',
    ...(e.department?.code ? { department_code: e.department.code } : {}),
    designation: e.designation,
    employment_type: e.employmentType,
    joining_date: toIsoDate(e.joiningDate),
    reporting_manager_name: e.reportingManagerName,
    work_location: e.workLocation,
    grade: e.grade,
    employment_status: fromPrismaEnum(e.employmentStatus),
    work_experience_years: toNum(e.workExperienceYears),
    privacy_show_phone: e.privacyShowPhone ? 1 : 0,
    privacy_show_email: e.privacyShowEmail ? 1 : 0,
  };
}

export function formatSuccessEnvelope<T>(data: T, message = 'OK') {
  return {
    success: true,
    message,
    data,
  };
}

export function formatErrorEnvelope(code: string, message: string, details?: unknown) {
  return {
    success: false,
    message,
    error: {
      code,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

export interface WorkSessionDto {
  status: 'IDLE' | 'ACTIVE' | 'COMPLETED';
  active: boolean;
  attendanceId: string | null;
  attendanceDate: string;
  startedAt: string | null;
  endedAt: string | null;
  breakMinutes: number;
  priorSeconds: number;
  sessionSeconds: number;
  workedSeconds: number;
  totalWorkMinutes: number;
  shiftTargetSeconds: number;
  workLocation: string | null;
}

export interface AttendanceRecordSerializerInput {
  id: string;
  employeeId: string;
  attendanceDate: string;
  reportedLoginTime: string;
  loginLocation: string;
  loginRemarks: string;
  loginServerSubmittedAt: Date | string;
  reportedLogoutTime: string | null;
  eodWorkSummary: string | null;
  logoutRemarks: string | null;
  logoutServerSubmittedAt: Date | string | null;
  totalWorkMinutes: number;
  totalBreakMinutes: number;
  status: string;
  isLate: boolean;
  isEarlyDeparture: boolean;
  isHalfDay: boolean;
  overtimeMinutes: number;
  isHolidayWork: boolean;
  employee?: {
    fullName: string;
    employeeCode: string;
    department?: { name: string } | null;
  } | null;
}

function toUtcIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/**
 * Computes active or completed one-click work session state strictly from server timestamps.
 */
export function buildWorkSessionState(
  record: AttendanceRecordSerializerInput | null | undefined,
  now = new Date(),
  fallbackDate?: string,
  shiftTargetSeconds = 8 * 3600,
): WorkSessionDto {
  const today = fallbackDate ?? now.toISOString().slice(0, 10);
  if (!record) {
    return {
      status: 'IDLE',
      active: false,
      attendanceId: null,
      attendanceDate: today,
      startedAt: null,
      endedAt: null,
      breakMinutes: 0,
      priorSeconds: 0,
      sessionSeconds: 0,
      workedSeconds: 0,
      totalWorkMinutes: 0,
      shiftTargetSeconds,
      workLocation: null,
    };
  }

  const startMs = new Date(record.loginServerSubmittedAt).getTime();
  const startedAtIso = Number.isFinite(startMs) ? new Date(startMs).toISOString() : null;
  const breakMinutes = Number(record.totalBreakMinutes ?? 0);
  const priorSeconds = Math.max(0, Number(record.totalWorkMinutes ?? 0) * 60);
  const isClosed = Boolean(record.reportedLogoutTime || record.logoutServerSubmittedAt);

  if (!isClosed && Number.isFinite(startMs)) {
    const grossSeconds = Math.max(0, Math.floor((now.getTime() - startMs) / 1000));
    const sessionSeconds =
      priorSeconds > 0 ? grossSeconds : Math.max(0, grossSeconds - breakMinutes * 60);
    const workedSeconds = priorSeconds + sessionSeconds;
    return {
      status: 'ACTIVE',
      active: true,
      attendanceId: record.id,
      attendanceDate: record.attendanceDate,
      startedAt: startedAtIso,
      endedAt: null,
      breakMinutes,
      priorSeconds,
      sessionSeconds,
      workedSeconds,
      totalWorkMinutes: Math.floor(workedSeconds / 60),
      shiftTargetSeconds,
      workLocation: record.loginLocation,
    };
  }

  const endedAtIso = toUtcIsoString(record.logoutServerSubmittedAt);
  const endMs = endedAtIso ? new Date(endedAtIso).getTime() : NaN;
  const isOneClick =
    record.loginRemarks.includes('One-click Start Work') ||
    Boolean(record.logoutRemarks?.includes('One-click End Work'));
  const lastSegmentSeconds =
    isOneClick && Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(0, Math.floor((endMs - startMs) / 1000))
      : 0;
  const singleSessionSeconds =
    isOneClick && Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(0, lastSegmentSeconds - breakMinutes * 60)
      : priorSeconds;
  const workedSeconds = Math.max(priorSeconds, singleSessionSeconds);

  return {
    status: 'COMPLETED',
    active: false,
    attendanceId: record.id,
    attendanceDate: record.attendanceDate,
    startedAt: startedAtIso,
    endedAt: endedAtIso,
    breakMinutes,
    priorSeconds: Math.max(0, workedSeconds - singleSessionSeconds),
    sessionSeconds: lastSegmentSeconds || workedSeconds,
    workedSeconds,
    totalWorkMinutes: Number(record.totalWorkMinutes ?? 0),
    shiftTargetSeconds,
    workLocation: record.loginLocation,
  };
}

/**
 * Serializes AttendanceRecord with both existing camelCase properties and UI snake_case fields,
 * including server timestamps and missing-checkout detection for team/management reporting.
 */
export function serializeAttendanceRecord<T extends AttendanceRecordSerializerInput>(
  r: T,
  todayIso = new Date().toISOString().slice(0, 10),
) {
  const loginIso = toUtcIsoString(r.loginServerSubmittedAt) ?? '';
  const logoutIso = toUtcIsoString(r.logoutServerSubmittedAt);
  const isClosed = Boolean(r.reportedLogoutTime || logoutIso);
  const missingCheckout = !isClosed && r.attendanceDate < todayIso;
  const activeSession = !isClosed && r.attendanceDate === todayIso;

  return {
    ...r,
    attendance_date: r.attendanceDate,
    reported_login_time: r.reportedLoginTime,
    login_location: r.loginLocation,
    login_remarks: r.loginRemarks,
    login_server_submitted_at: loginIso,
    reported_logout_time: r.reportedLogoutTime,
    eod_work_summary: r.eodWorkSummary,
    logout_remarks: r.logoutRemarks,
    logout_server_submitted_at: logoutIso,
    total_work_minutes: r.totalWorkMinutes,
    total_break_minutes: r.totalBreakMinutes,
    is_late: r.isLate ? 1 : 0,
    is_early_departure: r.isEarlyDeparture ? 1 : 0,
    is_half_day: r.isHalfDay ? 1 : 0,
    overtime_minutes: r.overtimeMinutes,
    is_holiday_work: r.isHolidayWork ? 1 : 0,
    startedAt: loginIso,
    endedAt: logoutIso,
    activeSession,
    missingCheckout,
    missing_checkout: missingCheckout,
    ...(r.employee
      ? {
          employee_name: r.employee.fullName,
          employee_code: r.employee.employeeCode,
          ...(r.employee.department ? { department_name: r.employee.department.name } : {}),
        }
      : {}),
  };
}

export function serializeAttendanceBreak<
  T extends {
    id: string;
    attendanceId: string;
    employeeId: string;
    breakStart: Date | string;
    breakEnd: Date | string | null;
    durationMinutes: number;
    breakType: string;
    notes: string;
  },
>(b: T) {
  const startIso = toUtcIsoString(b.breakStart) ?? '';
  const endIso = toUtcIsoString(b.breakEnd);
  return {
    ...b,
    attendance_id: b.attendanceId,
    employee_id: b.employeeId,
    break_start: startIso.slice(11, 16) || startIso,
    break_end: endIso ? endIso.slice(11, 16) || endIso : null,
    duration_minutes: b.durationMinutes,
    break_type: b.breakType,
  };
}

export function serializeAttendanceCorrection<
  T extends {
    id: string;
    attendanceId: string | null;
    employeeId: string;
    attendanceDate: string;
    requestedLoginTime: string | null;
    requestedLogoutTime: string | null;
    reason: string;
    status: string;
    approverName: string;
    reviewedAt: Date | string | null;
    createdAt: Date | string;
    employee?: { fullName: string; employeeCode?: string | null } | null;
    attendance?: { reportedLoginTime: string; reportedLogoutTime: string | null } | null;
  },
>(c: T) {
  return {
    ...c,
    attendance_id: c.attendanceId,
    employee_id: c.employeeId,
    attendance_date: c.attendanceDate,
    requested_login_time: c.requestedLoginTime,
    requested_logout_time: c.requestedLogoutTime,
    approver_name: c.approverName,
    reviewed_at: toUtcIsoString(c.reviewedAt),
    created_at: toUtcIsoString(c.createdAt),
    ...(c.employee
      ? {
          employee_name: c.employee.fullName,
          ...(c.employee.employeeCode ? { employee_code: c.employee.employeeCode } : {}),
        }
      : {}),
    ...(c.attendance
      ? {
          original_login_time: c.attendance.reportedLoginTime,
          original_logout_time: c.attendance.reportedLogoutTime,
        }
      : {}),
  };
}

export function serializeAttendanceAuditLog<
  T extends {
    id: string;
    attendanceId: string | null;
    action: string;
    createdAt: Date | string;
  },
>(a: T) {
  return {
    ...a,
    attendance_id: a.attendanceId,
    created_at: toUtcIsoString(a.createdAt),
  };
}
