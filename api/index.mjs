// Bundled ESM Serverless Entrypoint for Vercel Functions

// backend/api/index.ts
import crypto12 from "node:crypto";

// backend/src/config/env.ts
import { z } from "zod";
var postgresUriSchema = z.string().min(1, "PostgreSQL connection string is required").refine((val) => val.startsWith("postgres://") || val.startsWith("postgresql://"), {
  message: "Must be a valid PostgreSQL URI (postgresql:// or postgres://)"
});
var EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5e3),
  DATABASE_URL: postgresUriSchema,
  DIRECT_URL: postgresUriSchema.optional(),
  SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  SUPABASE_ANON_KEY: z.string().optional().default(""),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(""),
  AUTH_PROVIDER: z.enum(["hybrid", "supabase", "local"]).default("hybrid"),
  PASSWORD_RESET_REDIRECT_URL: z.string().url().optional().or(z.literal("")),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters for secure signing"),
  JWT_EXPIRES_IN: z.string().default("12h"),
  COOKIE_NAME: z.string().min(1).default("bgg_v1_session"),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:5173")
});
function loadEnv(source = process.env) {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid backend environment configuration: ${issues}`);
  }
  return parsed.data;
}

// backend/src/config/prisma.ts
import { PrismaClient } from "@prisma/client";

// backend/src/middleware/requestLogger.ts
import crypto from "node:crypto";
var SENSITIVE_PATTERNS = [
  [/postgres(?:ql)?:\/\/[^\s'"]+/gi, "postgresql://[REDACTED]"],
  [/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]"],
  [/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, "[JWT_REDACTED]"],
  [/(password|secret|token|apikey|cookie)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]"]
];
function sanitizeLogText(input) {
  const raw = input instanceof Error ? input.message : String(input ?? "Unknown error");
  let clean = raw.slice(0, 400);
  for (const [pattern, replacement] of SENSITIVE_PATTERNS) {
    clean = clean.replace(pattern, replacement);
  }
  return clean;
}
var diagnostics = {
  startedAtMs: Date.now(),
  totalRequests: 0,
  serverErrors5xx: 0,
  dbUnavailable503: 0,
  slowRequests: 0,
  errorCategories: {}
};
function recordDiagnosticError(category, statusCode) {
  if (statusCode >= 500) {
    diagnostics.serverErrors5xx += 1;
  }
  if (statusCode === 503) {
    diagnostics.dbUnavailable503 += 1;
  }
  diagnostics.errorCategories[category] = (diagnostics.errorCategories[category] ?? 0) + 1;
}
function getDiagnosticsSnapshot() {
  return {
    uptimeSeconds: Math.floor((Date.now() - diagnostics.startedAtMs) / 1e3),
    totalRequests: diagnostics.totalRequests,
    serverErrors5xx: diagnostics.serverErrors5xx,
    dbUnavailable503: diagnostics.dbUnavailable503,
    slowRequests: diagnostics.slowRequests,
    errorCategories: { ...diagnostics.errorCategories }
  };
}
function emitStructuredErrorLog(entry) {
  if (process.env.NODE_ENV === "test") return;
  console.error(
    JSON.stringify({
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      level: entry.statusCode >= 500 ? "error" : "warn",
      service: "bright-grid-global-api",
      requestId: entry.requestId,
      method: entry.method,
      endpoint: entry.path,
      status: entry.statusCode,
      durationMs: entry.durationMs ?? null,
      errorCategory: entry.errorCategory,
      message: sanitizeLogText(entry.message)
    })
  );
}
function requestContextMiddleware(req, res, next) {
  const incomingId = typeof req.headers["x-request-id"] === "string" && req.headers["x-request-id"].trim() ? req.headers["x-request-id"].trim().slice(0, 64) : crypto.randomUUID();
  req.requestId = incomingId;
  res.setHeader("X-Request-Id", incomingId);
  const startedAt = Date.now();
  diagnostics.totalRequests += 1;
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    if (durationMs >= 1500) {
      diagnostics.slowRequests += 1;
      if (process.env.NODE_ENV !== "test") {
        console.warn(
          JSON.stringify({
            timestamp: (/* @__PURE__ */ new Date()).toISOString(),
            level: "warn",
            service: "bright-grid-global-api",
            requestId: incomingId,
            method: req.method,
            endpoint: req.path,
            status: res.statusCode,
            durationMs,
            errorCategory: "SLOW_REQUEST"
          })
        );
      }
    }
  });
  next();
}

// backend/src/config/prisma.ts
var TRANSIENT_PRISMA_CODES = /* @__PURE__ */ new Set([
  "P1001",
  // Can't reach database server
  "P1002",
  // Database server timed out
  "P1008",
  // Operations timed out
  "P1017",
  // Server has closed the connection
  "P2024",
  // Timed out fetching a new connection from the connection pool
  "P2028"
  // Transaction API error / timeout
]);
function isTransientDatabaseError(err) {
  if (!err || typeof err !== "object") return false;
  const candidate = err;
  const code = typeof candidate.code === "string" ? candidate.code : "";
  const name = typeof candidate.name === "string" ? candidate.name : "";
  const message = typeof candidate.message === "string" ? candidate.message.toLowerCase() : "";
  if (TRANSIENT_PRISMA_CODES.has(code)) return true;
  if (name === "PrismaClientInitializationError" || name === "PrismaClientRustPanicError") {
    return true;
  }
  return message.includes("timed out fetching a new connection") || message.includes("unable to start a transaction") || message.includes("can't reach database server") || message.includes("server has closed the connection") || message.includes("econnreset") || message.includes("etimedout");
}
function buildRuntimeDatabaseUrl(rawUrl) {
  if (!rawUrl || !rawUrl.includes(":6543")) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has("pgbouncer")) parsed.searchParams.set("pgbouncer", "true");
    if (!parsed.searchParams.has("connection_limit")) parsed.searchParams.set("connection_limit", "10");
    if (!parsed.searchParams.has("pool_timeout")) parsed.searchParams.set("pool_timeout", "20");
    if (!parsed.searchParams.has("connect_timeout")) parsed.searchParams.set("connect_timeout", "15");
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}
function getPrismaClient() {
  if (!globalThis.__bggPrismaClient) {
    const runtimeUrl = buildRuntimeDatabaseUrl(process.env.DATABASE_URL);
    globalThis.__bggPrismaClient = new PrismaClient({
      ...runtimeUrl ? { datasources: { db: { url: runtimeUrl } } } : {},
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
      transactionOptions: {
        maxWait: 1e4,
        timeout: 15e3
      }
    });
  }
  return globalThis.__bggPrismaClient;
}
async function withDbReadRetry(operation, maxAttempts = 2) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isTransientDatabaseError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const jitterMs = 120 * attempt + Math.floor(Math.random() * 80);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
    }
  }
  throw lastError;
}
async function checkDatabaseConnectivity(client, timeoutMs = 4500) {
  const start = Date.now();
  let timer;
  try {
    await Promise.race([
      client.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Database health check timed out")), timeoutMs);
      })
    ]);
    return {
      connected: true,
      latencyMs: Date.now() - start
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      error: sanitizeLogText(err)
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// backend/src/app.ts
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import rateLimit2 from "express-rate-limit";

// backend/src/routes/healthRoutes.ts
import { Router } from "express";
function createHealthRouter(prisma) {
  const router = Router();
  router.get("/", async (req, res) => {
    const dbCheck = await checkDatabaseConnectivity(prisma);
    const metrics = getDiagnosticsSnapshot();
    if (!dbCheck.connected) {
      res.status(503).json({
        success: false,
        message: "Backend is running, but PostgreSQL database connectivity failed.",
        requestId: req.requestId,
        data: {
          service: "Bright Grid Global Enterprise API",
          status: "degraded",
          database: "disconnected",
          latencyMs: dbCheck.latencyMs,
          uptimeSeconds: metrics.uptimeSeconds,
          metrics: {
            totalRequests: metrics.totalRequests,
            serverErrors5xx: metrics.serverErrors5xx,
            dbUnavailable503: metrics.dbUnavailable503,
            slowRequests: metrics.slowRequests
          }
        },
        error: {
          code: "DATABASE_UNAVAILABLE",
          details: "PostgreSQL health probe failed"
        }
      });
      return;
    }
    res.status(200).json({
      success: true,
      message: "Backend and PostgreSQL database are healthy.",
      requestId: req.requestId,
      data: {
        service: "Bright Grid Global Enterprise API",
        status: "ok",
        database: "connected",
        latencyMs: dbCheck.latencyMs,
        uptimeSeconds: metrics.uptimeSeconds,
        metrics: {
          totalRequests: metrics.totalRequests,
          serverErrors5xx: metrics.serverErrors5xx,
          dbUnavailable503: metrics.dbUnavailable503,
          slowRequests: metrics.slowRequests
        },
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      }
    });
  });
  return router;
}

// backend/src/routes/v1/index.ts
import { Router as Router15 } from "express";

// backend/src/middleware/auth.ts
import crypto2 from "node:crypto";
import jwt from "jsonwebtoken";

// backend/src/utils/dto.ts
import { z as z2 } from "zod";
var uuidSchema = z2.string().uuid("Invalid UUID identifier format");
var UuidParamSchema = z2.object({
  id: uuidSchema
});
var EmployeeIdParamSchema = z2.object({
  employeeId: uuidSchema
});
var SessionIdParamSchema = z2.object({
  sessionId: uuidSchema
});
var NotificationIdParamSchema = z2.object({
  id: z2.union([z2.literal("all"), uuidSchema])
});
var PaginationQuerySchema = z2.object({
  page: z2.coerce.number().int().min(1).default(1),
  limit: z2.coerce.number().int().min(1).max(100).default(50)
});
var SearchQuerySchema = PaginationQuerySchema.extend({
  q: z2.string().trim().max(120).optional().default(""),
  category: z2.string().trim().max(60).optional().default("all"),
  department: z2.string().trim().max(120).optional().default("All")
});
var DateRangeQuerySchema = z2.object({
  range: z2.enum(["today", "week", "month", "quarter", "all"]).optional().default("month"),
  startDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD").optional(),
  endDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD").optional()
});
function buildPaginationMeta(total, page, limit) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit))
  };
}
function getDateCutoff(range) {
  const now = /* @__PURE__ */ new Date();
  if (range === "today") return now.toISOString().slice(0, 10);
  if (range === "week") {
    now.setDate(now.getDate() - 7);
    return now.toISOString().slice(0, 10);
  }
  if (range === "month") {
    now.setMonth(now.getMonth() - 1);
    return now.toISOString().slice(0, 10);
  }
  if (range === "quarter") {
    now.setMonth(now.getMonth() - 3);
    return now.toISOString().slice(0, 10);
  }
  return null;
}
function resolveDateWindow(range, customStart, customEnd) {
  const now = /* @__PURE__ */ new Date();
  const today = now.toISOString().slice(0, 10);
  const end = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : today;
  if (customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart)) {
    return { start: customStart, end };
  }
  if (range === "today") return { start: today, end: today };
  const d = new Date(now);
  if (range === "week") {
    d.setDate(d.getDate() - 7);
    return { start: d.toISOString().slice(0, 10), end };
  }
  if (range === "quarter") {
    d.setDate(d.getDate() - 90);
    return { start: d.toISOString().slice(0, 10), end };
  }
  if (range === "all") {
    return { start: "2000-01-01", end };
  }
  d.setDate(d.getDate() - 30);
  return { start: d.toISOString().slice(0, 10), end };
}
function toUpperRole(role) {
  return role.trim().toUpperCase().replace(/[\s-]+/g, "_");
}
function toLowerRole(role) {
  return role.trim().toLowerCase().replace(/[\s-]+/g, "_");
}
var VERCEL_PROJECT_PREVIEW_RE = /^https:\/\/bright-global-grid(?:-[a-z0-9-]+)?\.vercel\.app$/i;
function isAllowedOrigin(origin, allowedOrigins) {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  if (VERCEL_PROJECT_PREVIEW_RE.test(origin)) return true;
  return false;
}
var ENUM_DISPLAY_OVERRIDES = {
  WORK_FROM_HOME: "Work From Home",
  IN_PROGRESS: "In Progress",
  ON_HOLD: "On Hold",
  UNDER_REVIEW: "Under Review",
  REWORK_REQUIRED: "Rework Required",
  CHANGES_REQUESTED: "Changes Requested",
  ON_LEAVE: "On Leave",
  HALF_DAY: "Half Day",
  PENDING_INVITATION: "Pending Invitation"
};
function fromPrismaEnum(value) {
  if (typeof value !== "string" || !value) return "";
  const upper = value.trim().toUpperCase();
  if (ENUM_DISPLAY_OVERRIDES[upper]) {
    return ENUM_DISPLAY_OVERRIDES[upper];
  }
  return upper.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" ");
}
function toPrismaEnum(value) {
  return value.trim().toUpperCase().replace(/[\s-]+/g, "_");
}
function toNum(value, fallback = 0) {
  if (value === null || value === void 0) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function toIsoDate(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}
function serializeAuthUser(input, includeRbacArrays = false) {
  const base = {
    id: input.userId,
    employeeId: input.employeeId,
    employeeCode: input.employeeCode,
    name: input.fullName || input.email,
    email: input.email,
    assignedRole: toLowerRole(input.assignedRole)
  };
  if (includeRbacArrays) {
    base.roles = input.roles ?? [];
    base.permissions = input.permissions ?? [];
  }
  return base;
}
function serializeSessionRow(session, currentSessionId) {
  return {
    id: session.id,
    user_agent: session.userAgent,
    ip_address: session.ipAddress,
    expires_at: session.expiresAt.toISOString(),
    revoked_at: session.revokedAt ? session.revokedAt.toISOString() : null,
    created_at: session.createdAt.toISOString(),
    isCurrent: session.id === currentSessionId
  };
}
function serializeLoginHistoryRow(entry) {
  return {
    id: entry.id,
    status: entry.status,
    ip_address: entry.ipAddress,
    user_agent: entry.userAgent,
    created_at: entry.createdAt.toISOString()
  };
}
function serializeNotification(n) {
  return {
    id: n.id,
    employee_id: n.employeeId,
    type: n.type,
    title: n.title,
    message: n.message,
    link_module: n.linkModule,
    category: n.category,
    is_read: n.isRead ? 1 : 0,
    created_at: n.createdAt.toISOString()
  };
}
function serializeEmployeeSelfProfile(e) {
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
    department_name: e.department?.name ?? "",
    ...e.department?.code ? { department_code: e.department.code } : {},
    designation: e.designation,
    employment_type: e.employmentType,
    joining_date: toIsoDate(e.joiningDate),
    reporting_manager_name: e.reportingManagerName,
    work_location: e.workLocation,
    grade: e.grade,
    employment_status: fromPrismaEnum(e.employmentStatus),
    work_experience_years: toNum(e.workExperienceYears),
    privacy_show_phone: e.privacyShowPhone ? 1 : 0,
    privacy_show_email: e.privacyShowEmail ? 1 : 0
  };
}
function toUtcIsoString(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}
function buildWorkSessionState(record, now = /* @__PURE__ */ new Date(), fallbackDate, shiftTargetSeconds = 8 * 3600) {
  const today = fallbackDate ?? now.toISOString().slice(0, 10);
  if (!record) {
    return {
      status: "IDLE",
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
      workLocation: null
    };
  }
  const startMs = new Date(record.loginServerSubmittedAt).getTime();
  const startedAtIso = Number.isFinite(startMs) ? new Date(startMs).toISOString() : null;
  const breakMinutes = Number(record.totalBreakMinutes ?? 0);
  const priorSeconds = Math.max(0, Number(record.totalWorkMinutes ?? 0) * 60);
  const isClosed = Boolean(record.reportedLogoutTime || record.logoutServerSubmittedAt);
  if (!isClosed && Number.isFinite(startMs)) {
    const grossSeconds = Math.max(0, Math.floor((now.getTime() - startMs) / 1e3));
    const sessionSeconds = priorSeconds > 0 ? grossSeconds : Math.max(0, grossSeconds - breakMinutes * 60);
    const workedSeconds2 = priorSeconds + sessionSeconds;
    return {
      status: "ACTIVE",
      active: true,
      attendanceId: record.id,
      attendanceDate: record.attendanceDate,
      startedAt: startedAtIso,
      endedAt: null,
      breakMinutes,
      priorSeconds,
      sessionSeconds,
      workedSeconds: workedSeconds2,
      totalWorkMinutes: Math.floor(workedSeconds2 / 60),
      shiftTargetSeconds,
      workLocation: record.loginLocation
    };
  }
  const endedAtIso = toUtcIsoString(record.logoutServerSubmittedAt);
  const endMs = endedAtIso ? new Date(endedAtIso).getTime() : NaN;
  const isOneClick = record.loginRemarks.includes("One-click Start Work") || Boolean(record.logoutRemarks?.includes("One-click End Work"));
  const lastSegmentSeconds = isOneClick && Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, Math.floor((endMs - startMs) / 1e3)) : 0;
  const singleSessionSeconds = isOneClick && Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, lastSegmentSeconds - breakMinutes * 60) : priorSeconds;
  const workedSeconds = Math.max(priorSeconds, singleSessionSeconds);
  return {
    status: "COMPLETED",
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
    workLocation: record.loginLocation
  };
}
function serializeAttendanceRecord(r, todayIso = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  const loginIso = toUtcIsoString(r.loginServerSubmittedAt) ?? "";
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
    ...r.employee ? {
      employee_name: r.employee.fullName,
      employee_code: r.employee.employeeCode,
      ...r.employee.department ? { department_name: r.employee.department.name } : {}
    } : {}
  };
}
function serializeAttendanceBreak(b) {
  const startIso = toUtcIsoString(b.breakStart) ?? "";
  const endIso = toUtcIsoString(b.breakEnd);
  return {
    ...b,
    attendance_id: b.attendanceId,
    employee_id: b.employeeId,
    break_start: startIso.slice(11, 16) || startIso,
    break_end: endIso ? endIso.slice(11, 16) || endIso : null,
    duration_minutes: b.durationMinutes,
    break_type: b.breakType
  };
}
function serializeAttendanceCorrection(c) {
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
    ...c.employee ? {
      employee_name: c.employee.fullName,
      ...c.employee.employeeCode ? { employee_code: c.employee.employeeCode } : {}
    } : {},
    ...c.attendance ? {
      original_login_time: c.attendance.reportedLoginTime,
      original_logout_time: c.attendance.reportedLogoutTime
    } : {}
  };
}
function serializeAttendanceAuditLog(a) {
  return {
    ...a,
    attendance_id: a.attendanceId,
    created_at: toUtcIsoString(a.createdAt)
  };
}

// backend/src/utils/errors.ts
var AppError = class extends Error {
  statusCode;
  code;
  details;
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
};
var ValidationError = class extends AppError {
  constructor(message = "Validation failed", details) {
    super(422, "VALIDATION_ERROR", message, details);
  }
};
var UnauthorizedError = class extends AppError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHORIZED", message);
  }
};
var ForbiddenError = class extends AppError {
  constructor(message = "Forbidden: insufficient role or permission scope") {
    super(403, "FORBIDDEN", message);
  }
};
var NotFoundError = class extends AppError {
  constructor(message = "Requested resource was not found") {
    super(404, "NOT_FOUND", message);
  }
};
var ConflictError = class extends AppError {
  constructor(message = "Resource conflict") {
    super(409, "CONFLICT", message);
  }
};

// backend/src/middleware/auth.ts
function hashJwtToken(token) {
  return crypto2.createHash("sha256").update(token).digest("hex");
}
function extractOriginFromReferer(referer) {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}
function loadUserRbacFromGraph(user) {
  const roleSet = /* @__PURE__ */ new Set();
  const permSet = /* @__PURE__ */ new Set();
  let isPrivilegedRole = false;
  for (const ur of user.userRoles ?? []) {
    if (!ur?.role?.name) continue;
    const upperRole = toUpperRole(ur.role.name);
    roleSet.add(upperRole);
    if (ur.role.isPrivileged) {
      isPrivilegedRole = true;
    }
    for (const rp of ur.role.rolePermissions ?? []) {
      if (rp?.permission?.permissionKey) {
        permSet.add(rp.permission.permissionKey);
      }
    }
  }
  const roles = Array.from(roleSet);
  const permissions = Array.from(permSet);
  const primaryRole = roles[0] ? toLowerRole(roles[0]) : toLowerRole(user.role || "employee");
  return {
    roles,
    permissions,
    isPrivilegedRole,
    assignedRole: primaryRole
  };
}
function createAuthMiddleware(options) {
  const authenticate = async (req, _res, next) => {
    const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
    const cookieToken = req.cookies?.[options.cookieName];
    if (!cookieToken && bearerToken && options.supabaseGateway) {
      try {
        const sbUser = await options.supabaseGateway.getUser(bearerToken);
        if (!sbUser) {
          next(new UnauthorizedError("Invalid or expired Supabase access token."));
          return;
        }
        const prismaClient = options.prisma;
        const dbUser = prismaClient.user ? await prismaClient.user.findUnique({
          where: { supabaseAuthUserId: sbUser.id },
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            status: true,
            mfaEnabled: true,
            employee: { select: { id: true, employeeCode: true, fullName: true, departmentId: true } },
            userRoles: {
              select: {
                role: {
                  select: {
                    name: true,
                    isPrivileged: true,
                    rolePermissions: { select: { permission: { select: { permissionKey: true } } } }
                  }
                }
              }
            }
          }
        }) : null;
        if (!dbUser || !dbUser.isActive || dbUser.status !== "ACTIVE") {
          next(new UnauthorizedError("User account is not linked, inactive, or suspended."));
          return;
        }
        const rbac = loadUserRbacFromGraph(dbUser);
        req.userAuth = {
          userId: dbUser.id,
          supabaseAuthUserId: sbUser.id,
          sessionId: `supabase:${sbUser.id}`,
          email: dbUser.email,
          assignedRole: rbac.assignedRole,
          roles: rbac.roles,
          permissions: rbac.permissions,
          isPrivilegedRole: rbac.isPrivilegedRole,
          employeeId: dbUser.employee?.id ?? null,
          employeeCode: dbUser.employee?.employeeCode ?? null,
          departmentId: dbUser.employee?.departmentId ?? null,
          fullName: dbUser.employee?.fullName ?? dbUser.email
        };
        next();
        return;
      } catch (err) {
        next(err);
        return;
      }
    }
    const token = cookieToken;
    if (!token || typeof token !== "string") {
      next(new UnauthorizedError("Authentication cookie missing. Please sign in."));
      return;
    }
    let decoded;
    try {
      decoded = jwt.verify(token, options.jwtSecret);
    } catch {
      next(new UnauthorizedError("Session token expired or invalid."));
      return;
    }
    if (!decoded?.sub || !decoded?.sessionId || !uuidSchema.safeParse(decoded.sub).success || !uuidSchema.safeParse(decoded.sessionId).success) {
      next(new UnauthorizedError("Invalid authentication session payload."));
      return;
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) {
      const origin = req.headers.origin;
      const refererOrigin = extractOriginFromReferer(
        typeof req.headers.referer === "string" ? req.headers.referer : void 0
      );
      if (origin && !isAllowedOrigin(origin, options.allowedOrigins)) {
        next(new ForbiddenError("CSRF origin verification failed."));
        return;
      }
      if (!origin && refererOrigin && !isAllowedOrigin(refererOrigin, options.allowedOrigins)) {
        next(new ForbiddenError("CSRF referer verification failed."));
        return;
      }
    }
    try {
      const session = await options.prisma.session.findUnique({
        where: { id: decoded.sessionId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              role: true,
              isActive: true,
              status: true,
              mfaEnabled: true,
              employee: {
                select: {
                  id: true,
                  employeeCode: true,
                  fullName: true,
                  departmentId: true
                }
              },
              userRoles: {
                select: {
                  role: {
                    select: {
                      name: true,
                      isPrivileged: true,
                      rolePermissions: {
                        select: {
                          permission: {
                            select: {
                              permissionKey: true
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      });
      const expectedTokenHash = hashJwtToken(token);
      if (!session || session.userId !== decoded.sub || session.tokenHash !== expectedTokenHash || session.revokedAt !== null) {
        next(new UnauthorizedError("Session is invalid or has been revoked."));
        return;
      }
      if (session.expiresAt.getTime() <= Date.now()) {
        next(new UnauthorizedError("Session has expired. Please sign in again."));
        return;
      }
      const user = session.user;
      if (!user || !user.isActive || user.status !== "ACTIVE") {
        next(new UnauthorizedError("User account is inactive or suspended."));
        return;
      }
      const rbac = loadUserRbacFromGraph(user);
      req.userAuth = {
        userId: user.id,
        sessionId: session.id,
        email: user.email,
        assignedRole: rbac.assignedRole,
        roles: rbac.roles,
        permissions: rbac.permissions,
        isPrivilegedRole: rbac.isPrivilegedRole,
        employeeId: user.employee?.id ?? null,
        employeeCode: user.employee?.employeeCode ?? null,
        departmentId: user.employee?.departmentId ?? null,
        fullName: user.employee?.fullName ?? user.email
      };
      next();
    } catch (err) {
      next(err);
    }
  };
  const requireRole = (...allowedRoles) => {
    const normalizedAllowed = allowedRoles.map(toUpperRole);
    return (req, _res, next) => {
      if (!req.userAuth) {
        next(new UnauthorizedError());
        return;
      }
      const hasRole = req.userAuth.roles.some((r) => normalizedAllowed.includes(toUpperRole(r)));
      if (!hasRole) {
        next(new ForbiddenError(`Required role missing (${normalizedAllowed.join(" or ")}).`));
        return;
      }
      next();
    };
  };
  const requirePermission = (...requiredPerms) => {
    return (req, _res, next) => {
      if (!req.userAuth) {
        next(new UnauthorizedError());
        return;
      }
      const userPerms = new Set(req.userAuth.permissions);
      const hasAll = requiredPerms.every((perm) => userPerms.has(perm));
      if (!hasAll) {
        next(new ForbiddenError(`Missing required permission(s): ${requiredPerms.join(", ")}`));
        return;
      }
      next();
    };
  };
  return {
    authenticate,
    requireRole,
    requireRoles: requireRole,
    requirePermission,
    requirePermissions: requirePermission
  };
}
function assertCanAssignRole(actorRoles, targetRole) {
  const upperActorRoles = actorRoles.map(toUpperRole);
  const targetUpper = toUpperRole(targetRole.name);
  const isActorAdmin = upperActorRoles.includes("ADMIN");
  if (!isActorAdmin && (targetRole.isPrivileged || targetUpper === "ADMIN" || targetUpper === "CEO")) {
    throw new ForbiddenError(
      `Forbidden: Role '${targetUpper}' is privileged and can only be assigned by an ADMIN.`
    );
  }
}

// backend/src/services/supabaseAuthClient.ts
import { createClient } from "@supabase/supabase-js";
function mapSupabaseUser(user) {
  const appMeta = user.app_metadata ?? {};
  return {
    id: user.id,
    email: (user.email ?? "").toLowerCase(),
    provider: typeof appMeta.provider === "string" ? appMeta.provider : "email",
    emailConfirmedAt: user.email_confirmed_at ?? null,
    lastSignInAt: user.last_sign_in_at ?? null,
    bannedUntil: user.banned_until ?? null,
    appMetadata: appMeta,
    userMetadata: user.user_metadata ?? {}
  };
}
function createSupabaseAuthGateway(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  const timedFetch = async (input, init) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12e3);
    if (init?.signal) {
      if (init.signal.aborted) controller.abort();
      else init.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  };
  const clientOptions = {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    },
    global: {
      fetch: timedFetch
    }
  };
  const publicClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, clientOptions);
  const adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, clientOptions);
  return {
    enabled: true,
    async signInWithPassword(email, password) {
      try {
        const { data, error } = await publicClient.auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          return { user: null, errorMessage: error?.message ?? "Invalid Supabase credentials." };
        }
        return {
          user: mapSupabaseUser(data.user),
          accessToken: data.session?.access_token
        };
      } catch (err) {
        return {
          user: null,
          errorMessage: err instanceof Error ? err.message : "Supabase authentication request failed."
        };
      }
    },
    async getUser(accessToken) {
      try {
        const { data, error } = await publicClient.auth.getUser(accessToken);
        if (error || !data.user) return null;
        return mapSupabaseUser(data.user);
      } catch {
        return null;
      }
    },
    async createUser(input) {
      const { data, error } = await adminClient.auth.admin.createUser({
        ...input.id ? { id: input.id } : {},
        email: input.email,
        password: input.password,
        email_confirm: input.emailConfirm,
        user_metadata: input.userMetadata ?? {},
        app_metadata: input.appMetadata ?? {}
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Failed to provision user in Supabase Auth.");
      }
      return mapSupabaseUser(data.user);
    },
    async inviteUserByEmail(email, options) {
      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: options?.data,
        redirectTo: options?.redirectTo
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Failed to invite user via Supabase Auth.");
      }
      return mapSupabaseUser(data.user);
    },
    async generateRecoveryLink(email, redirectTo) {
      const { data, error } = await adminClient.auth.admin.generateLink({
        type: "recovery",
        email,
        options: redirectTo ? { redirectTo } : void 0
      });
      if (error) {
        throw new Error(error.message);
      }
      return { actionLink: data?.properties?.action_link };
    },
    async resetPasswordForEmail(email, redirectTo) {
      const { error } = await publicClient.auth.resetPasswordForEmail(
        email,
        redirectTo ? { redirectTo } : void 0
      );
      if (error) {
        throw new Error(error.message);
      }
    },
    async updateUserPassword(supabaseAuthUserId, newPassword) {
      const { error } = await adminClient.auth.admin.updateUserById(supabaseAuthUserId, {
        password: newPassword
      });
      if (error) {
        throw new Error(error.message);
      }
    },
    async banUser(supabaseAuthUserId, durationHours = 876e3) {
      const { error } = await adminClient.auth.admin.updateUserById(supabaseAuthUserId, {
        ban_duration: `${durationHours}h`
      });
      if (error) {
        throw new Error(error.message);
      }
    },
    async unbanUser(supabaseAuthUserId) {
      const { error } = await adminClient.auth.admin.updateUserById(supabaseAuthUserId, {
        ban_duration: "none"
      });
      if (error) {
        throw new Error(error.message);
      }
    },
    async deleteUser(supabaseAuthUserId) {
      const { error } = await adminClient.auth.admin.deleteUser(supabaseAuthUserId);
      if (error) {
        throw new Error(error.message);
      }
    },
    async listUsers(page = 1, perPage = 100) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
      if (error) {
        throw new Error(error.message);
      }
      return (data?.users ?? []).map(mapSupabaseUser);
    }
  };
}

// backend/src/routes/v1/adminRoutes.ts
import { Router as Router2 } from "express";
import { z as z4 } from "zod";

// backend/src/middleware/validate.ts
function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new ValidationError(
          "Request body validation failed",
          parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
        )
      );
      return;
    }
    req.body = parsed.data;
    next();
  };
}
function validateQuery(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      next(
        new ValidationError(
          "Query parameter validation failed",
          parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
        )
      );
      return;
    }
    req.query = parsed.data;
    next();
  };
}
function validateParams(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      next(
        new ValidationError(
          "Route parameter validation failed",
          parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
        )
      );
      return;
    }
    req.params = parsed.data;
    next();
  };
}

// backend/src/services/auditService.ts
async function writeAuditLog(prisma, params) {
  const detailsJson = params.details ?? {};
  await prisma.auditLog.create({
    data: {
      userId: params.userId ?? null,
      actorUserId: params.userId ?? null,
      employeeId: params.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId),
      details: detailsJson,
      detailsJson,
      ipAddress: params.ipAddress ?? "127.0.0.1"
    }
  });
}

// backend/src/services/employeeProvisioningService.ts
import { z as z3 } from "zod";

// backend/src/utils/password.ts
import crypto3 from "node:crypto";
import { hash as argon2Hash, verify as argon2Verify, Algorithm } from "@node-rs/argon2";
var LEGACY_SCRYPT_PREFIX = "$legacy-scrypt$";
async function hashPasswordArgon2id(plainPassword) {
  return argon2Hash(plainPassword, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });
}
async function verifyAndUpgradePassword(plainPassword, storedHash) {
  if (!storedHash || !plainPassword) {
    return { valid: false, needsUpgradeToArgon2id: false };
  }
  if (storedHash.startsWith(LEGACY_SCRYPT_PREFIX)) {
    const rest = storedHash.slice(LEGACY_SCRYPT_PREFIX.length);
    const parts = rest.split("$");
    if (parts.length !== 2) {
      return { valid: false, needsUpgradeToArgon2id: false };
    }
    const [saltHex, expectedHex] = parts;
    const derived = crypto3.scryptSync(plainPassword, saltHex, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length || !crypto3.timingSafeEqual(derived, expected)) {
      return { valid: false, needsUpgradeToArgon2id: false };
    }
    const upgradedHash = await hashPasswordArgon2id(plainPassword);
    return {
      valid: true,
      needsUpgradeToArgon2id: true,
      upgradedHash
    };
  }
  try {
    const valid = await argon2Verify(storedHash, plainPassword);
    return { valid, needsUpgradeToArgon2id: false };
  } catch {
    return { valid: false, needsUpgradeToArgon2id: false };
  }
}

// backend/src/services/employeeProvisioningService.ts
var ProvisionEmployeeSchema = z3.object({
  email: z3.string().trim().email("Valid corporate email is required."),
  password: z3.string().min(8, "Initial password must be at least 8 characters.").optional(),
  inviteOnly: z3.boolean().optional().default(false),
  fullName: z3.string().trim().min(2).max(160),
  employeeCode: z3.string().trim().min(2).max(32),
  departmentId: uuidSchema,
  roleName: z3.string().trim().min(2).max(64).default("EMPLOYEE"),
  designation: z3.string().trim().min(2).max(120),
  employmentType: z3.string().trim().max(80).optional().default("Full-Time Permanent"),
  employmentStatus: z3.enum(["ACTIVE", "PROBATION"]).optional().default("ACTIVE"),
  joiningDate: z3.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reportingManagerName: z3.string().trim().max(160).optional().default(""),
  workLocation: z3.string().trim().max(120).optional().default("Headquarters"),
  grade: z3.string().trim().max(32).optional().default("L1"),
  phone: z3.string().trim().max(40).optional().default("")
});
async function provisionEmployeeAccount(prisma, actor, input, ipAddress, options = {}) {
  const email = input.email.trim().toLowerCase();
  const upperRole = toUpperRole(input.roleName);
  const employeeCode = input.employeeCode.trim().toUpperCase();
  const [role, department, existingUser, existingCode] = await Promise.all([
    prisma.role.findUnique({ where: { name: upperRole }, select: { id: true, name: true, isPrivileged: true } }),
    prisma.department.findUnique({ where: { id: input.departmentId }, select: { id: true, name: true } }),
    prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } }),
    prisma.employee.findFirst({ where: { OR: [{ employeeCode }, { workEmail: email }] }, select: { id: true } })
  ]);
  if (!role) {
    throw new NotFoundError(`RBAC role '${upperRole}' was not found.`);
  }
  assertCanAssignRole(actor.roles, role);
  if (!department) {
    throw new NotFoundError("Target department was not found.");
  }
  if (existingUser || existingCode) {
    throw new ConflictError("An account or employee record with this email or employee code already exists.");
  }
  const useSupabase = Boolean(options.supabaseGateway);
  if (!input.inviteOnly && !input.password) {
    throw new ValidationError("Initial password must be at least 8 characters unless inviteOnly is true.");
  }
  let supabaseAuthUserId = null;
  let emailConfirmedAt = null;
  let passwordHash = null;
  if (useSupabase && options.supabaseGateway) {
    if (input.inviteOnly) {
      const invited = await options.supabaseGateway.inviteUserByEmail(email, {
        data: { full_name: input.fullName, employee_code: employeeCode },
        redirectTo: options.inviteRedirectUrl
      });
      supabaseAuthUserId = invited.id;
      emailConfirmedAt = invited.emailConfirmedAt ? new Date(invited.emailConfirmedAt) : null;
    } else {
      const created = await options.supabaseGateway.createUser({
        email,
        password: input.password,
        emailConfirm: true,
        userMetadata: { full_name: input.fullName, employee_code: employeeCode },
        appMetadata: { assigned_role: upperRole }
      });
      supabaseAuthUserId = created.id;
      emailConfirmedAt = created.emailConfirmedAt ? new Date(created.emailConfirmedAt) : /* @__PURE__ */ new Date();
    }
  } else {
    passwordHash = await hashPasswordArgon2id(input.password);
  }
  const joinDate = input.joiningDate ? /* @__PURE__ */ new Date(`${input.joiningDate}T00:00:00Z`) : /* @__PURE__ */ new Date();
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          supabaseAuthUserId,
          authProvider: "email",
          emailConfirmedAt,
          passwordHash,
          role: toLowerRole(role.name),
          isActive: true,
          status: input.inviteOnly ? "PENDING_INVITATION" : "ACTIVE",
          mfaEnabled: false
        }
      });
      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: role.id,
          assignedBy: actor.userId
        }
      });
      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          employeeCode,
          fullName: input.fullName,
          workEmail: email,
          phone: input.phone,
          departmentId: department.id,
          designation: input.designation,
          employmentType: input.employmentType,
          reportingManagerName: input.reportingManagerName,
          joiningDate: joinDate,
          workLocation: input.workLocation,
          grade: input.grade,
          employmentStatus: input.employmentStatus
        },
        include: { department: { select: { name: true, code: true } } }
      });
      if (input.employmentStatus === "PROBATION") {
        await tx.employeeProbationRecord.create({
          data: {
            employeeId: employee.id,
            isUnderProbation: true,
            probationEndDate: new Date(joinDate.getTime() + 90 * 864e5).toISOString().slice(0, 10),
            reviewStatus: "Scheduled"
          }
        });
      }
      const policies = await tx.leavePolicy.findMany();
      for (const p of policies) {
        await tx.leaveBalance.create({
          data: {
            employeeId: employee.id,
            year: currentYear,
            category: p.category,
            allocatedDays: p.annualQuota,
            usedDays: 0,
            pendingDays: 0
          }
        });
      }
      await tx.notificationPreference.create({
        data: {
          employeeId: employee.id,
          emailEnabled: true,
          inAppEnabled: true,
          attendanceReminders: true,
          taskAlerts: true,
          payrollAlerts: true
        }
      });
      await writeAuditLog(tx, {
        userId: actor.userId,
        employeeId: actor.employeeId,
        action: "EMPLOYEE_PROVISIONED",
        entityType: "employee",
        entityId: employee.id,
        details: {
          employeeCode,
          departmentId: department.id,
          assignedRole: role.name,
          employmentStatus: input.employmentStatus
        },
        ipAddress
      });
      return { user, employee };
    });
  } catch (err) {
    if (supabaseAuthUserId && options.supabaseGateway) {
      await options.supabaseGateway.deleteUser(supabaseAuthUserId).catch(() => {
      });
    }
    throw err;
  }
  return {
    user: {
      id: result.user.id,
      supabaseAuthUserId: result.user.supabaseAuthUserId ?? null,
      email: result.user.email,
      assignedRole: result.user.role,
      status: result.user.status,
      isActive: result.user.isActive,
      authProvider: result.user.authProvider ?? "email"
    },
    employee: serializeEmployeeSelfProfile(result.employee)
  };
}
var ALLOWED_EMPLOYMENT_STATUSES = /* @__PURE__ */ new Set([
  "ACTIVE",
  "PROBATION",
  "ON_LEAVE",
  "RESIGNED",
  "TERMINATED"
]);
function parseEmploymentStatus(raw) {
  const mapped = toPrismaEnum(raw);
  if (!ALLOWED_EMPLOYMENT_STATUSES.has(mapped)) {
    throw new ValidationError("Invalid employment status value.");
  }
  return mapped;
}

// backend/src/routes/v1/adminRoutes.ts
var AssignRoleBodySchema = z4.object({
  roleId: uuidSchema
});
var UserIdParamSchema = z4.object({
  userId: uuidSchema
});
function createAdminRouter(prisma, authMiddleware, supabaseGateway) {
  const router = Router2();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("ADMIN"));
  router.get("/overview", requirePermission("system.manage", "audit.read"), async (_req, res, next) => {
    try {
      const now = /* @__PURE__ */ new Date();
      const [
        totalUsers,
        activeUsers,
        totalEmployees,
        totalDepartments,
        totalRoles,
        totalPermissions,
        totalRolePermissions,
        activeSessions,
        recentAuditLogs
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isActive: true, status: "ACTIVE" } }),
        prisma.employee.count(),
        prisma.department.count(),
        prisma.role.count(),
        prisma.permission.count(),
        prisma.rolePermission.count(),
        prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
        prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 })
      ]);
      res.json({
        summaryCards: {
          totalUsers,
          activeUsers,
          totalEmployees,
          totalDepartments,
          totalRoles,
          totalPermissions,
          totalRolePermissions,
          activeSessions
        },
        recentAuditLogs
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/users", requirePermission("employee.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [total, users] = await Promise.all([
        prisma.user.count(),
        prisma.user.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            status: true,
            mfaEnabled: true,
            lastLoginAt: true,
            createdAt: true,
            employee: {
              select: {
                id: true,
                employeeCode: true,
                fullName: true,
                designation: true,
                department: { select: { id: true, name: true } }
              }
            },
            userRoles: {
              select: {
                role: { select: { id: true, name: true, isPrivileged: true } }
              }
            }
          }
        })
      ]);
      res.json({
        users: users.map((u) => ({
          id: u.id,
          email: u.email,
          primary_role: u.role,
          is_active: u.isActive,
          status: u.status,
          mfa_enabled: u.mfaEnabled,
          last_login_at: u.lastLoginAt?.toISOString() ?? null,
          employee: u.employee,
          roles: u.userRoles.map((ur) => ur.role)
        })),
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/roles", requirePermission("role.assign"), async (_req, res, next) => {
    try {
      const [roles, permissions] = await Promise.all([
        prisma.role.findMany({
          orderBy: { name: "asc" },
          include: {
            _count: { select: { userRoles: true } },
            rolePermissions: { include: { permission: { select: { id: true, permissionKey: true, module: true } } } }
          }
        }),
        prisma.permission.findMany({ orderBy: { permissionKey: "asc" } })
      ]);
      res.json({ roles, permissions });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/users/:userId/roles",
    requirePermission("role.assign"),
    validateParams(UserIdParamSchema),
    validateBody(AssignRoleBodySchema),
    async (req, res, next) => {
      try {
        const { userId } = req.params;
        const { roleId } = req.body;
        const [targetUser, targetRole] = await Promise.all([
          prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
          prisma.role.findUnique({ where: { id: roleId }, select: { id: true, name: true, isPrivileged: true } })
        ]);
        if (!targetUser) throw new NotFoundError("User account not found.");
        if (!targetRole) throw new NotFoundError("Role definition not found.");
        assertCanAssignRole(req.userAuth.roles, targetRole);
        await prisma.$transaction(async (tx) => {
          await tx.userRole.upsert({
            where: { userId_roleId: { userId, roleId } },
            create: { userId, roleId, assignedBy: req.userAuth.userId },
            update: { assignedBy: req.userAuth.userId }
          });
          await tx.user.update({
            where: { id: userId },
            data: { role: toLowerRole(targetRole.name) }
          });
          await writeAuditLog(tx, {
            userId: req.userAuth.userId,
            employeeId: req.userAuth.employeeId,
            action: "ADMIN_ROLE_ASSIGNED",
            entityType: "user_role",
            entityId: userId,
            details: { roleId, roleName: targetRole.name },
            ipAddress: req.ip
          });
        });
        res.json({ ok: true, assignedRole: targetRole.name });
      } catch (err) {
        next(err);
      }
    }
  );
  router.get("/audit-logs", requirePermission("audit.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [total, logs] = await Promise.all([
        prisma.auditLog.count(),
        prisma.auditLog.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: "desc" }
        })
      ]);
      res.json({
        auditLogs: logs,
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/auth-users", requirePermission("employee.read", "audit.read"), async (_req, res, next) => {
    try {
      const [dbUsers, sbUsers] = await Promise.all([
        prisma.user.findMany({
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            email: true,
            supabaseAuthUserId: true,
            authProvider: true,
            emailConfirmedAt: true,
            role: true,
            isActive: true,
            status: true,
            lastLoginAt: true,
            employee: { select: { id: true, employeeCode: true, fullName: true } },
            userRoles: { select: { role: { select: { name: true } } } }
          }
        }),
        supabaseGateway ? supabaseGateway.listUsers(1, 500).catch(() => []) : Promise.resolve([])
      ]);
      const sbById = new Map(sbUsers.map((u) => [u.id, u]));
      const sbByEmail = new Map(sbUsers.map((u) => [u.email, u]));
      const identities = dbUsers.map((u) => {
        const linked = (u.supabaseAuthUserId ? sbById.get(u.supabaseAuthUserId) : void 0) ?? sbByEmail.get(u.email.toLowerCase());
        const confirmedAt = linked?.emailConfirmedAt ?? (u.emailConfirmedAt ? u.emailConfirmedAt.toISOString() : null);
        return {
          companyUserId: u.id,
          supabaseAuthUserId: u.supabaseAuthUserId ?? linked?.id ?? null,
          email: u.email,
          provider: linked?.provider ?? u.authProvider ?? "email",
          confirmationStatus: confirmedAt ? "Confirmed" : "Pending",
          emailConfirmedAt: confirmedAt,
          accountStatus: u.status,
          isActive: u.isActive,
          assignedRole: u.userRoles[0]?.role.name ?? u.role,
          employeeCode: u.employee?.employeeCode ?? null,
          fullName: u.employee?.fullName ?? null,
          lastSignInAt: linked?.lastSignInAt ?? (u.lastLoginAt ? u.lastLoginAt.toISOString() : null),
          isLinked: Boolean(u.supabaseAuthUserId)
        };
      });
      res.json({ users: identities, supabaseConnected: Boolean(supabaseGateway) });
    } catch (err) {
      next(err);
    }
  });
  router.post("/employees", requirePermission("employee.create", "role.assign"), validateBody(ProvisionEmployeeSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const provisioned = await provisionEmployeeAccount(prisma, req.userAuth, body, req.ip || "127.0.0.1", {
        supabaseGateway
      });
      res.status(201).json(provisioned);
    } catch (err) {
      next(err);
    }
  });
  router.patch("/employees/:id/status", requirePermission("employee.update"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const nextStatus = parseEmploymentStatus(String(req.body?.employmentStatus ?? ""));
      const existing = await prisma.employee.findUnique({ where: { id }, select: { id: true, employmentStatus: true } });
      if (!existing) throw new NotFoundError("Employee not found.");
      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: { employmentStatus: nextStatus },
          include: { department: { select: { name: true, code: true } } }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: req.userAuth.employeeId,
          action: "ADMIN_EMPLOYEE_STATUS_UPDATED",
          entityType: "employee",
          entityId: id,
          details: { from: existing.employmentStatus, to: nextStatus },
          ipAddress: req.ip
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });
  router.post("/employees/:id/deactivate", requirePermission("employee.deactivate"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const reason = String(req.body?.reason ?? "Administrative Deactivation").trim();
      const existing = await prisma.employee.findUnique({
        where: { id },
        select: { id: true, userId: true, user: { select: { supabaseAuthUserId: true } } }
      });
      if (!existing) throw new NotFoundError("Employee not found.");
      if (id === req.userAuth?.employeeId || existing.userId === req.userAuth?.userId) {
        throw new ForbiddenError("Self-deactivation of the currently authenticated administrator account is prohibited.");
      }
      await prisma.$transaction(async (tx) => {
        await tx.employee.update({ where: { id }, data: { employmentStatus: "TERMINATED" } });
        await tx.user.update({ where: { id: existing.userId }, data: { isActive: false, status: "DEACTIVATED" } });
        await tx.session.updateMany({ where: { userId: existing.userId, revokedAt: null }, data: { revokedAt: /* @__PURE__ */ new Date() } });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: req.userAuth.employeeId,
          action: "ADMIN_EMPLOYEE_DEACTIVATED",
          entityType: "employee",
          entityId: id,
          details: { userId: existing.userId, reason, supabaseBanned: Boolean(existing.user?.supabaseAuthUserId && supabaseGateway) },
          ipAddress: req.ip
        });
      });
      if (existing.user?.supabaseAuthUserId && supabaseGateway) {
        await supabaseGateway.banUser(existing.user.supabaseAuthUserId).catch(() => {
        });
      }
      res.json({ ok: true, deactivated: true });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/authRoutes.ts
import { Router as Router3 } from "express";
import { z as z5 } from "zod";

// backend/src/middleware/rateLimiters.ts
import rateLimit from "express-rate-limit";
function createAuthRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 6e4,
    max: options.max ?? 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many authentication attempts. Please wait a minute before retrying.",
      error: { code: "RATE_LIMITED" }
    }
  });
}

// backend/src/services/authService.ts
import crypto4 from "node:crypto";
import jwt2 from "jsonwebtoken";
function createAuthService(prismaClient, config) {
  const prisma = prismaClient;
  const writeAudit = async (client, params) => {
    await client.auditLog.create({
      data: {
        userId: params.userId,
        actorUserId: params.userId,
        employeeId: params.employeeId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        details: params.details,
        detailsJson: params.details,
        ipAddress: params.ipAddress
      }
    });
  };
  const login = async (input) => {
    const email = input.email.trim().toLowerCase();
    const userAgent = input.userAgent.slice(0, 250);
    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive"
        }
      },
      select: {
        id: true,
        email: true,
        supabaseAuthUserId: true,
        passwordHash: true,
        role: true,
        isActive: true,
        status: true,
        mfaEnabled: true,
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            departmentId: true
          }
        },
        userRoles: {
          select: {
            role: {
              select: {
                name: true,
                isPrivileged: true,
                rolePermissions: {
                  select: {
                    permission: {
                      select: {
                        permissionKey: true
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });
    const useSupabaseAuth = Boolean(user) && config.authProvider !== "local" && Boolean(config.supabaseGateway) && (Boolean(user?.supabaseAuthUserId) || config.authProvider === "supabase");
    const isPendingInvitationEligible = Boolean(
      user && user.isActive && user.status === "PENDING_INVITATION" && useSupabaseAuth
    );
    if (!user || !user.isActive || user.status !== "ACTIVE" && !isPendingInvitationEligible) {
      await prisma.loginHistory.create({
        data: {
          userId: user?.id ?? null,
          email,
          status: user ? "FAILED_INACTIVE_ACCOUNT" : "FAILED_INVALID_CREDENTIALS",
          ipAddress: input.ipAddress,
          userAgent
        }
      });
      throw new UnauthorizedError("Invalid email address or password.");
    }
    let upgradedArgonHash;
    let shouldUpgradeArgon = false;
    let activatedConfirmedAt = null;
    if (useSupabaseAuth && config.supabaseGateway) {
      const sbOutcome = await config.supabaseGateway.signInWithPassword(email, input.password);
      const identityMismatch = Boolean(user.supabaseAuthUserId) && sbOutcome.user?.id !== user.supabaseAuthUserId;
      const unconfirmedPending = isPendingInvitationEligible && !sbOutcome.user?.emailConfirmedAt;
      if (!sbOutcome.user || identityMismatch || unconfirmedPending) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            email,
            status: unconfirmedPending ? "FAILED_UNCONFIRMED_INVITATION" : "FAILED_INVALID_CREDENTIALS",
            ipAddress: input.ipAddress,
            userAgent
          }
        });
        throw new UnauthorizedError(
          unconfirmedPending ? "Please accept your Supabase email invitation and confirm your address before signing in." : "Invalid email address or password."
        );
      }
      if (isPendingInvitationEligible && sbOutcome.user.emailConfirmedAt) {
        activatedConfirmedAt = new Date(sbOutcome.user.emailConfirmedAt);
      }
    } else {
      const pwOutcome = await verifyAndUpgradePassword(input.password, user.passwordHash);
      if (!pwOutcome.valid) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            email,
            status: "FAILED_INVALID_CREDENTIALS",
            ipAddress: input.ipAddress,
            userAgent
          }
        });
        throw new UnauthorizedError("Invalid email address or password.");
      }
      shouldUpgradeArgon = pwOutcome.needsUpgradeToArgon2id;
      upgradedArgonHash = pwOutcome.upgradedHash;
    }
    const rbac = loadUserRbacFromGraph(user);
    if (rbac.roles.length === 0) {
      throw new ForbiddenError("Access denied: no active RBAC role is assigned to this account.");
    }
    if (input.requestedRole) {
      const requestedUpper = toUpperRole(input.requestedRole);
      if (!rbac.roles.includes(requestedUpper)) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            email,
            status: "BLOCKED_ROLE_MISMATCH",
            ipAddress: input.ipAddress,
            userAgent
          }
        });
        return {
          status: "role_mismatch",
          assignedRole: rbac.assignedRole,
          message: `Access denied: your account is verified for the ${toUpperRole(rbac.assignedRole)} portal, not ${requestedUpper}.`
        };
      }
    }
    const rememberMe = Boolean(input.rememberMe);
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1e3 : 12 * 60 * 60 * 1e3;
    const sessionId = crypto4.randomUUID();
    const expiresIn = rememberMe ? "7d" : config.jwtExpiresIn;
    const token = jwt2.sign(
      {
        sub: user.id,
        sessionId,
        email: user.email
      },
      config.jwtSecret,
      { expiresIn }
    );
    const tokenHash = hashJwtToken(token);
    const expiresAt = new Date(Date.now() + ttlMs);
    const now = /* @__PURE__ */ new Date();
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: now,
          ...activatedConfirmedAt ? { status: "ACTIVE", emailConfirmedAt: activatedConfirmedAt } : {},
          ...shouldUpgradeArgon && upgradedArgonHash ? { passwordHash: upgradedArgonHash } : {}
        }
      });
      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          tokenHash,
          userAgent,
          ipAddress: input.ipAddress,
          expiresAt
        }
      });
      await tx.loginHistory.create({
        data: {
          userId: user.id,
          email,
          status: "SUCCESS",
          ipAddress: input.ipAddress,
          userAgent
        }
      });
      await writeAudit(tx, {
        userId: user.id,
        employeeId: user.employee?.id ?? null,
        action: "LOGIN_SUCCESS",
        entityType: "session",
        entityId: sessionId,
        details: {
          role: toLowerRole(rbac.assignedRole),
          rememberMe,
          upgradedToArgon2id: shouldUpgradeArgon,
          authProvider: useSupabaseAuth ? "supabase" : "local"
        },
        ipAddress: input.ipAddress
      });
    });
    const userDto = serializeAuthUser({
      userId: user.id,
      employeeId: user.employee?.id ?? null,
      employeeCode: user.employee?.employeeCode ?? null,
      fullName: user.employee?.fullName ?? user.email,
      email: user.email,
      assignedRole: rbac.assignedRole
    });
    return {
      status: "authenticated",
      token,
      ttlMs,
      user: userDto,
      message: `Authenticated as ${userDto.name}.`
    };
  };
  const logout = async (rawToken, ipAddress) => {
    if (!rawToken) return;
    const tokenHash = hashJwtToken(rawToken);
    await prisma.$transaction(async (tx) => {
      const existing = await tx.session.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, revokedAt: true }
      });
      await tx.session.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: /* @__PURE__ */ new Date() }
      });
      if (existing && !existing.revokedAt) {
        await writeAudit(tx, {
          userId: existing.userId,
          employeeId: null,
          action: "LOGOUT",
          entityType: "session",
          entityId: existing.id,
          details: {},
          ipAddress
        });
      }
    });
  };
  const getSessions = async (userId, currentSessionId) => {
    const [sessions, history, userRow] = await Promise.all([
      prisma.session.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          userAgent: true,
          ipAddress: true,
          expiresAt: true,
          revokedAt: true,
          createdAt: true
        }
      }),
      prisma.loginHistory.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          status: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true
        }
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { mfaEnabled: true }
      })
    ]);
    return {
      currentSessionId,
      mfaEnabled: Boolean(userRow?.mfaEnabled),
      sessions: sessions.map((s) => serializeSessionRow(s, currentSessionId)),
      loginHistory: history.map(serializeLoginHistoryRow)
    };
  };
  const revokeSession = async (userId, employeeId, targetSessionId, ipAddress) => {
    const res = await prisma.$transaction(async (tx) => {
      const updated = await tx.session.updateMany({
        where: {
          id: targetSessionId,
          userId,
          revokedAt: null
        },
        data: { revokedAt: /* @__PURE__ */ new Date() }
      });
      if (updated.count === 0) {
        throw new NotFoundError("Session not found or already revoked.");
      }
      await writeAudit(tx, {
        userId,
        employeeId,
        action: "SESSION_REVOKED",
        entityType: "session",
        entityId: targetSessionId,
        details: {},
        ipAddress
      });
      return updated;
    });
    return res;
  };
  const changePassword = async (auth, currentPassword, newPassword, ipAddress) => {
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      select: { id: true, supabaseAuthUserId: true, passwordHash: true, mfaEnabled: true }
    });
    if (!user) {
      throw new UnauthorizedError("Account not found.");
    }
    if (config.authProvider !== "local" && config.supabaseGateway && user.supabaseAuthUserId) {
      const sbCheck = await config.supabaseGateway.signInWithPassword(auth.email, currentPassword);
      if (!sbCheck.user || sbCheck.user.id !== user.supabaseAuthUserId) {
        throw new UnauthorizedError("Current password is incorrect.");
      }
      await config.supabaseGateway.updateUserPassword(user.supabaseAuthUserId, newPassword);
    } else {
      const pwCheck = await verifyAndUpgradePassword(currentPassword, user.passwordHash);
      if (!pwCheck.valid) {
        throw new UnauthorizedError("Current password is incorrect.");
      }
    }
    const nextHash = await hashPasswordArgon2id(newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.userId },
        data: { passwordHash: user.supabaseAuthUserId ? null : nextHash }
      });
      await tx.session.updateMany({
        where: {
          userId: auth.userId,
          id: { not: auth.sessionId },
          revokedAt: null
        },
        data: { revokedAt: /* @__PURE__ */ new Date() }
      });
      await writeAudit(tx, {
        userId: auth.userId,
        employeeId: auth.employeeId,
        action: "PASSWORD_CHANGED",
        entityType: "user",
        entityId: auth.userId,
        details: { revokedOtherSessions: true },
        ipAddress
      });
    });
  };
  const requestPasswordReset = async (email, ipAddress) => {
    const normalizedEmail = email.trim().toLowerCase();
    let dispatchMode = "audit_only";
    if (config.authProvider !== "local" && config.supabaseGateway) {
      try {
        await config.supabaseGateway.resetPasswordForEmail(normalizedEmail, config.passwordResetRedirectUrl || void 0);
        dispatchMode = "supabase_auth";
      } catch {
        dispatchMode = "supabase_auth_suppressed";
      }
    }
    await writeAudit(prisma, {
      userId: null,
      employeeId: null,
      action: "PASSWORD_RESET_REQUESTED",
      entityType: "user",
      entityId: normalizedEmail,
      details: { dispatchMode },
      ipAddress
    });
  };
  return {
    login,
    logout,
    getSessions,
    revokeSession,
    changePassword,
    requestPasswordReset
  };
}

// backend/src/routes/v1/authRoutes.ts
var VALID_REQUESTED_ROLES = /* @__PURE__ */ new Set([
  "employee",
  "team_leader",
  "hr",
  "manager",
  "finance",
  "pdo",
  "ceo",
  "admin"
]);
var LoginBodySchema = z5.object({
  email: z5.string().trim().email("A valid email address is required."),
  password: z5.string().min(1, "Password is required."),
  rememberMe: z5.boolean().optional().default(false),
  requestedRole: z5.string().trim().optional().refine((val) => !val || VALID_REQUESTED_ROLES.has(toLowerRole(val)), {
    message: "Invalid requested login role."
  })
});
var ForgotPasswordBodySchema = z5.object({
  email: z5.string().trim().email("Please provide a valid email address.")
});
var ChangePasswordBodySchema = z5.object({
  currentPassword: z5.string().min(1, "Current password is required."),
  newPassword: z5.string().min(8, "New password must be at least 8 characters.")
});
function createAuthRouter({
  env,
  prisma,
  authMiddleware,
  authRateLimiter,
  supabaseGateway
}) {
  const router = Router3();
  const authService = createAuthService(prisma, {
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    authProvider: env.AUTH_PROVIDER,
    supabaseGateway,
    passwordResetRedirectUrl: env.PASSWORD_RESET_REDIRECT_URL || void 0
  });
  const loginLimiter = authRateLimiter ?? createAuthRateLimiter();
  router.post("/login", loginLimiter, validateBody(LoginBodySchema), async (req, res, next) => {
    try {
      const { email, password, rememberMe, requestedRole } = req.body;
      const outcome = await authService.login({
        email,
        password,
        rememberMe,
        requestedRole,
        ipAddress: req.ip || "127.0.0.1",
        userAgent: String(req.headers["user-agent"] ?? "Unknown Browser")
      });
      if (outcome.status === "role_mismatch") {
        res.status(403).json({
          success: false,
          assignedRole: outcome.assignedRole,
          message: outcome.message
        });
        return;
      }
      res.cookie(env.COOKIE_NAME, outcome.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: env.COOKIE_SECURE,
        path: "/",
        maxAge: outcome.ttlMs
      });
      res.status(200).json({
        user: outcome.user,
        message: outcome.message
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/me", authMiddleware.authenticate, (req, res) => {
    const auth = req.userAuth;
    res.status(200).json({
      user: serializeAuthUser(auth, true)
    });
  });
  router.post("/logout", async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[env.COOKIE_NAME];
      await authService.logout(typeof rawToken === "string" ? rawToken : void 0, req.ip || "127.0.0.1");
      res.clearCookie(env.COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: env.COOKIE_SECURE,
        path: "/"
      });
      res.status(200).json({ message: "Signed out cleanly." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/forgot-password", loginLimiter, validateBody(ForgotPasswordBodySchema), async (req, res, next) => {
    try {
      const { email } = req.body;
      await authService.requestPasswordReset(email, req.ip || "127.0.0.1");
      res.status(200).json({
        message: "If an active Bright Grid Global account matches that email, password recovery instructions have been queued."
      });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/change-password",
    authMiddleware.authenticate,
    validateBody(ChangePasswordBodySchema),
    async (req, res, next) => {
      try {
        const { currentPassword, newPassword } = req.body;
        await authService.changePassword(req.userAuth, currentPassword, newPassword, req.ip || "127.0.0.1");
        res.status(200).json({ message: "Password updated successfully." });
      } catch (err) {
        next(err);
      }
    }
  );
  router.get("/sessions", authMiddleware.authenticate, async (req, res, next) => {
    try {
      const data = await authService.getSessions(req.userAuth.userId, req.userAuth.sessionId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/sessions/:sessionId/revoke",
    authMiddleware.authenticate,
    validateParams(SessionIdParamSchema),
    async (req, res, next) => {
      try {
        const { sessionId } = req.params;
        await authService.revokeSession(
          req.userAuth.userId,
          req.userAuth.employeeId,
          sessionId,
          req.ip || "127.0.0.1"
        );
        res.status(200).json({ message: "Session revoked successfully." });
      } catch (err) {
        next(err);
      }
    }
  );
  return router;
}

// backend/src/routes/v1/ceoRoutes.ts
import crypto5 from "node:crypto";
import { Router as Router4 } from "express";
import { z as z6 } from "zod";

// backend/src/services/scopeService.ts
function requireEmployeeId(req) {
  const empId = req.userAuth?.employeeId;
  if (!empId) {
    throw new ForbiddenError("Forbidden: Active employee profile linkage is required for this portal.");
  }
  return empId;
}
async function getAuthorizedTeamScope(prisma, leaderEmployeeId) {
  const teams = await prisma.team.findMany({
    where: { leaderEmployeeId },
    include: {
      department: { select: { name: true } },
      members: { select: { employeeId: true } }
    },
    orderBy: { createdAt: "asc" }
  });
  const memberSet = /* @__PURE__ */ new Set();
  const mappedTeams = teams.map((t) => {
    for (const m of t.members) {
      memberSet.add(m.employeeId);
    }
    return {
      id: t.id,
      team_code: t.teamCode,
      name: t.name,
      department_id: t.departmentId,
      department_name: t.department.name,
      leader_employee_id: t.leaderEmployeeId,
      description: t.description,
      can_approve_attendance_corrections: t.canApproveAttendanceCorrections ? 1 : 0,
      can_approve_leaves: t.canApproveLeaves ? 1 : 0,
      created_at: t.createdAt.toISOString()
    };
  });
  return {
    teams: mappedTeams,
    teamIds: teams.map((t) => t.id),
    memberEmployeeIds: Array.from(memberSet),
    canApproveLeaves: teams.some((t) => t.canApproveLeaves),
    canApproveAttendanceCorrections: teams.some((t) => t.canApproveAttendanceCorrections)
  };
}
async function getAuthorizedManagerScope(prisma, managerEmployeeId) {
  const assignments = await prisma.managerDepartment.findMany({
    where: { managerEmployeeId },
    include: {
      department: {
        select: {
          id: true,
          name: true,
          code: true,
          headName: true
        }
      }
    },
    orderBy: { departmentId: "asc" }
  });
  const departmentIds = assignments.map((a) => a.departmentId);
  if (departmentIds.length === 0) {
    return {
      departments: [],
      departmentIds: [],
      teamIds: [],
      teamLeaderIds: [],
      employeeIds: [],
      permissions: {
        canCreateProjects: false,
        canApproveLeaves: false,
        canApproveAttendanceCorrections: false,
        canViewProjectBudgets: false
      }
    };
  }
  const [teams, employees] = await Promise.all([
    prisma.team.findMany({
      where: { departmentId: { in: departmentIds } },
      select: { id: true, leaderEmployeeId: true }
    }),
    prisma.employee.findMany({
      where: { departmentId: { in: departmentIds } },
      select: { id: true }
    })
  ]);
  return {
    departments: assignments.map((a) => ({
      id: a.department.id,
      name: a.department.name,
      code: a.department.code,
      head_name: a.department.headName,
      can_create_projects: a.canCreateProjects ? 1 : 0,
      can_approve_leaves: a.canApproveLeaves ? 1 : 0,
      can_approve_attendance_corrections: a.canApproveAttendanceCorrection ? 1 : 0,
      can_view_project_budgets: a.canViewProjectBudgets ? 1 : 0
    })),
    departmentIds,
    teamIds: teams.map((t) => t.id),
    teamLeaderIds: Array.from(new Set(teams.map((t) => t.leaderEmployeeId))),
    employeeIds: employees.map((e) => e.id),
    permissions: {
      canCreateProjects: assignments.some((a) => a.canCreateProjects),
      canApproveLeaves: assignments.some((a) => a.canApproveLeaves),
      canApproveAttendanceCorrections: assignments.some((a) => a.canApproveAttendanceCorrection),
      canViewProjectBudgets: assignments.some((a) => a.canViewProjectBudgets)
    }
  };
}
async function isPdoAssignedToProject(prisma, pdoEmployeeId, projectId) {
  const found = await prisma.pdoProjectAssignment.findFirst({
    where: { pdoEmployeeId, projectId },
    select: { id: true }
  });
  return Boolean(found);
}

// backend/src/utils/exportSecurity.ts
var HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "/": "&#x2F;"
};
function escapeHtml(value) {
  if (value === null || value === void 0) {
    return "";
  }
  return String(value).replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}
var FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/;
function sanitizeCsvCell(value) {
  if (value === null || value === void 0) {
    return '""';
  }
  let text = String(value);
  if (FORMULA_TRIGGER_RE.test(text)) {
    text = `'${text}`;
  }
  const escapedQuotes = text.replace(/"/g, '""');
  return `"${escapedQuotes}"`;
}
function buildSafeCsv(headers, rows) {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(","));
  return [headerLine, ...dataLines].join("\n");
}
function validateExportFormat(format) {
  const normalized = String(format ?? "csv").trim().toLowerCase();
  if (normalized !== "csv" && normalized !== "html") {
    throw new ValidationError("Unsupported export format. Allowed formats: csv, html.");
  }
  return normalized;
}
var ALLOWED_EXPORT_CONTENT_TYPES = /* @__PURE__ */ new Map([
  ["csv", "text/csv; charset=utf-8"],
  ["html", "text/html; charset=utf-8"],
  ["txt", "text/plain; charset=utf-8"]
]);
function getSafeExportContentType(kind) {
  const contentType = ALLOWED_EXPORT_CONTENT_TYPES.get(kind);
  if (!contentType) {
    throw new ValidationError("Unsupported export content type.");
  }
  return contentType;
}
function sanitizeExportFilename(rawBaseName, ext) {
  const cleanBase = rawBaseName.trim().replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.{2,}/g, "_").replace(/^[._-]+/, "") || "bright-grid-export";
  const stripped = cleanBase.replace(/\.(csv|html|txt)$/i, "");
  return `${stripped}.${ext}`;
}
function sendSafeExport(res, options) {
  const contentType = getSafeExportContentType(options.format);
  const safeFilename = sanitizeExportFilename(options.filenameBase, options.format);
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (options.format === "html") {
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
  }
  res.status(200).send(options.content);
}

// backend/src/routes/v1/ceoRoutes.ts
var CreateDepartmentSchema = z6.object({
  code: z6.string().trim().min(2).max(24),
  name: z6.string().trim().min(2).max(120),
  mission: z6.string().trim().max(500).optional().default(""),
  annualBudgetUsd: z6.coerce.number().min(0).optional().default(1e5)
});
var PatchDepartmentSchema = z6.object({
  mission: z6.string().trim().max(500).optional(),
  status: z6.string().trim().min(2).max(40).optional()
});
var PatchReportingSchema = z6.object({
  reportingManagerName: z6.string().trim().min(2).max(160)
});
var CreateProjectSchema = z6.object({
  name: z6.string().trim().min(2).max(160),
  description: z6.string().trim().max(2e3).optional(),
  departmentId: uuidSchema,
  managerName: z6.string().trim().max(160).optional(),
  startDate: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
var PatchProjectSchema = z6.object({
  status: z6.string().trim().min(2).max(40).optional(),
  progressPercent: z6.coerce.number().int().min(0).max(100).optional()
});
var CreateGoalSchema = z6.object({
  title: z6.string().trim().min(2).max(200),
  pillar: z6.string().trim().max(120).optional(),
  category: z6.string().trim().max(120).optional(),
  targetValue: z6.coerce.number().positive(),
  unit: z6.string().trim().max(40).optional().default("%"),
  targetQuarter: z6.string().trim().max(40).optional(),
  targetDate: z6.string().trim().max(40).optional()
});
var PatchGoalSchema = z6.object({
  currentValue: z6.coerce.number().min(0).optional(),
  status: z6.string().trim().min(2).max(40).optional()
});
var ApprovalParamsSchema = z6.object({
  kind: z6.enum(["proposal", "pdo-request", "dept-budget", "escalation"]),
  id: uuidSchema
});
var ApprovalBodySchema = z6.object({
  decision: z6.enum(["Approved", "Rejected"]).default("Approved"),
  rationale: z6.string().trim().max(1e3).optional().default("")
});
var PatchRiskIssueSchema = z6.object({
  status: z6.enum(["Open", "Investigating", "In Progress", "Blocked", "Resolved", "Closed"]).default("Resolved")
});
var CreateAnnouncementSchema = z6.object({
  title: z6.string().trim().min(2).max(200),
  body: z6.string().trim().max(3e3).optional(),
  summary: z6.string().trim().max(3e3).optional(),
  scope: z6.enum(["Company", "News", "Notice"]).optional().default("Company")
});
var CreateMeetingSchema = z6.object({
  title: z6.string().trim().min(2).max(200),
  agenda: z6.string().trim().max(1e3).optional().default("Executive review"),
  startDatetime: z6.string().trim().min(4).max(60),
  endDatetime: z6.string().trim().min(4).max(60).optional(),
  location: z6.string().trim().max(200).optional().default("Executive Boardroom")
});
var PatchProfileSchema = z6.object({
  phone: z6.string().trim().max(40).optional(),
  workLocation: z6.string().trim().max(120).optional()
});
var ALLOWED_PROJECT_STATUSES = /* @__PURE__ */ new Set(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]);
function toProjectStatus(raw) {
  const mapped = toPrismaEnum(raw);
  if (!ALLOWED_PROJECT_STATUSES.has(mapped)) {
    throw new ValidationError("Invalid project status value.");
  }
  return mapped;
}
function createCeoRouter(prisma, authMiddleware) {
  const router = Router4();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("CEO"));
  router.get("/overview", requirePermission("report.view"), validateQuery(DateRangeQuerySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { range } = req.query;
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const cutoff = getDateCutoff(range);
      const [
        profile,
        totalEmployees,
        activeDepartments,
        projects,
        todayAttendance,
        revEntries,
        custInvoices
      ] = await withDbReadRetry(
        () => Promise.all([
          prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
          prisma.employee.count({ where: { employmentStatus: "ACTIVE" } }),
          prisma.department.count(),
          prisma.project.findMany({ select: { id: true, status: true, departmentId: true } }),
          prisma.attendanceRecord.findMany({ where: { attendanceDate: today }, distinct: ["employeeId"], select: { employeeId: true } }),
          prisma.financeRevenueEntry.aggregate({
            where: cutoff ? { recordedDate: { gte: cutoff } } : void 0,
            _sum: { amountUsd: true }
          }),
          prisma.financeInvoice.aggregate({
            where: { invoiceType: "Customer", status: "Paid", ...cutoff ? { issueDate: { gte: cutoff } } : {} },
            _sum: { totalUsd: true }
          })
        ])
      );
      const [
        vendorInvoices,
        approvedExpenses,
        deptDetails,
        pendingProposals,
        pendingPdoReqs,
        pendingDeptBudgets,
        pendingEsc
      ] = await withDbReadRetry(
        () => Promise.all([
          prisma.financeInvoice.aggregate({
            where: { invoiceType: "Vendor", status: "Paid", ...cutoff ? { issueDate: { gte: cutoff } } : {} },
            _sum: { totalUsd: true }
          }),
          prisma.expense.aggregate({
            where: { status: { in: ["APPROVED", "PAID"] }, ...cutoff ? { expenseDate: { gte: /* @__PURE__ */ new Date(`${cutoff}T00:00:00Z`) } } : {} },
            _sum: { amount: true }
          }),
          prisma.departmentDetail.findMany(),
          prisma.projectProposal.count({ where: { status: "Submitted for Approval" } }),
          prisma.pdoBudgetRequest.count({ where: { status: "Pending Approval" } }),
          prisma.departmentBudgetRequest.count({ where: { status: { startsWith: "Pending" } } }),
          prisma.managerEscalation.count({ where: { status: { notIn: ["Resolved", "Closed"] } } })
        ])
      );
      const [
        strategicGoalsOnTrack,
        criticalIssuesOpen,
        tasks,
        departments,
        recentAudit,
        recentDecisions,
        notifications
      ] = await withDbReadRetry(
        () => Promise.all([
          prisma.ceoStrategicGoal.count({ where: { status: "On Track" } }),
          prisma.teamIssue.count({ where: { status: { notIn: ["Resolved", "Closed"] } } }),
          prisma.task.findMany({ select: { departmentId: true, status: true } }),
          prisma.department.findMany({ orderBy: { name: "asc" }, include: { departmentDetail: true, employees: { where: { employmentStatus: "ACTIVE" }, select: { id: true } } } }),
          prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { action: true, entityType: true, entityId: true, createdAt: true } }),
          prisma.ceoExecutiveDecision.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { entityType: true, entityId: true, decision: true, decidedByName: true, createdAt: true } }),
          prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 10 })
        ])
      );
      const activeProjects = projects.filter((p) => ["ACTIVE", "PLANNING"].includes(p.status)).length;
      const completedProjects = projects.filter((p) => p.status === "COMPLETED").length;
      const overallAttendancePct = totalEmployees > 0 ? Math.round(todayAttendance.length / totalEmployees * 100) : 0;
      const companyRevenue = toNum(revEntries._sum.amountUsd) + toNum(custInvoices._sum.totalUsd);
      const companyExpenses = toNum(approvedExpenses._sum.amount) + toNum(vendorInvoices._sum.totalUsd);
      const annualBudgetTotal = deptDetails.reduce((s, d) => s + toNum(d.annualBudgetUsd), 0);
      const utilizedBudgetTotal = deptDetails.reduce((s, d) => s + toNum(d.utilizedBudgetUsd), 0);
      const availableBudget = Math.max(0, annualBudgetTotal - utilizedBudgetTotal);
      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.status === "COMPLETED").length;
      const inProgressTasks = tasks.filter((t) => ["IN_PROGRESS", "ACCEPTED", "SUBMITTED", "UNDER_REVIEW"].includes(t.status)).length;
      const overdueTasks = tasks.filter((t) => t.status === "OVERDUE").length;
      const taskCompletionRate = totalTasks > 0 ? Math.round(completedTasks / totalTasks * 100) : 0;
      const projCountMap = /* @__PURE__ */ new Map();
      const projStatusMap = /* @__PURE__ */ new Map();
      for (const p of projects) {
        projCountMap.set(p.departmentId, (projCountMap.get(p.departmentId) ?? 0) + 1);
        const label = fromPrismaEnum(p.status);
        projStatusMap.set(label, (projStatusMap.get(label) ?? 0) + 1);
      }
      const taskTotalMap = /* @__PURE__ */ new Map();
      const taskDoneMap = /* @__PURE__ */ new Map();
      for (const t of tasks) {
        taskTotalMap.set(t.departmentId, (taskTotalMap.get(t.departmentId) ?? 0) + 1);
        if (t.status === "COMPLETED") {
          taskDoneMap.set(t.departmentId, (taskDoneMap.get(t.departmentId) ?? 0) + 1);
        }
      }
      res.json({
        range,
        profile: profile ? { ...serializeEmployeeSelfProfile(profile), currentDate: today } : null,
        summaryCards: {
          totalEmployees,
          activeDepartments,
          activeProjects,
          completedProjects,
          overallAttendancePct,
          companyRevenue,
          companyExpenses,
          availableBudget,
          annualBudgetTotal,
          utilizedBudgetTotal,
          pendingExecutiveApprovals: pendingProposals + pendingPdoReqs + pendingDeptBudgets + pendingEsc,
          strategicGoalsOnTrack,
          criticalIssuesOpen,
          taskCompletionRate
        },
        charts: {
          projectStatusBreakdown: Array.from(projStatusMap.entries()).map(([status, count]) => ({ status, count })),
          taskBreakdown: { completed: completedTasks, inProgress: inProgressTasks, overdue: overdueTasks, total: totalTasks }
        },
        deptAnalytics: departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          headcount: d.employees.length,
          project_count: projCountMap.get(d.id) ?? 0,
          tasks_completed: taskDoneMap.get(d.id) ?? 0,
          total_tasks: taskTotalMap.get(d.id) ?? 0,
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd)
        })),
        recentAudit: recentAudit.map((a) => ({
          action: a.action,
          entity_type: a.entityType,
          entity_id: a.entityId,
          created_at: a.createdAt.toISOString()
        })),
        recentDecisions: recentDecisions.map((d) => ({
          entity_type: d.entityType,
          entity_id: d.entityId,
          decision: d.decision,
          decided_by_name: d.decidedByName,
          created_at: d.createdAt.toISOString()
        })),
        notifications: notifications.map(serializeNotification)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/search", requirePermission("employee.read"), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q } = req.query;
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const [employees, departments, projects, goals] = await Promise.all([
        prisma.employee.findMany({
          where: {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { employeeCode: { contains: q, mode: "insensitive" } },
              { designation: { contains: q, mode: "insensitive" } }
            ]
          },
          take: 5,
          select: { id: true, fullName: true, designation: true }
        }),
        prisma.department.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } }
            ]
          },
          take: 4,
          select: { id: true, name: true, code: true }
        }),
        prisma.project.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } }
            ]
          },
          take: 5,
          select: { id: true, name: true, code: true }
        }),
        prisma.ceoStrategicGoal.findMany({
          where: {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { pillar: { contains: q, mode: "insensitive" } }
            ]
          },
          take: 4,
          select: { id: true, title: true, goalCode: true }
        })
      ]);
      res.json({
        results: [
          ...employees.map((e) => ({ kind: "Workforce", title: e.fullName, subtitle: e.designation, module: "workforce" })),
          ...departments.map((d) => ({ kind: "Department", title: d.name, subtitle: d.code, module: "departments" })),
          ...projects.map((p) => ({ kind: "Project", title: p.name, subtitle: p.code, module: "projects" })),
          ...goals.map((g) => ({ kind: "Strategic Goal", title: g.title, subtitle: g.goalCode, module: "goals" }))
        ]
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/finance/execute-payment", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Payment execution is exclusively controlled by the Finance Portal workflow."));
  });
  router.get("/departments", requirePermission("employee.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [total, departments, leadership] = await Promise.all([
        prisma.department.count(),
        prisma.department.findMany({
          orderBy: { name: "asc" },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            departmentDetail: true,
            _count: { select: { employees: true, projects: true } }
          }
        }),
        prisma.employee.findMany({
          where: { user: { role: { in: ["manager", "team_leader", "hr", "finance", "pdo"] } } },
          include: {
            department: { select: { name: true } },
            user: { select: { role: true } }
          },
          orderBy: { fullName: "asc" }
        })
      ]);
      res.json({
        departments: departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          head_name: d.headName,
          mission: d.departmentDetail?.mission ?? "",
          status: d.departmentDetail?.status ?? "Active",
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd),
          headcount: d._count.employees,
          project_count: d._count.projects
        })),
        leadership: leadership.map((l) => ({
          id: l.id,
          employee_code: l.employeeCode,
          full_name: l.fullName,
          designation: l.designation,
          department_name: l.department.name,
          role: l.user.role
        })),
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/departments", requirePermission("project.manage"), validateBody(CreateDepartmentSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { code, name, mission, annualBudgetUsd } = req.body;
      const upperCode = code.toUpperCase();
      const existing = await prisma.department.findFirst({
        where: { OR: [{ code: upperCode }, { name }] },
        select: { id: true }
      });
      if (existing) {
        throw new ConflictError("A department with that code or name already exists.");
      }
      const dept = await prisma.$transaction(async (tx) => {
        const created = await tx.department.create({
          data: {
            code: upperCode,
            name,
            headName: req.userAuth.fullName
          }
        });
        await tx.departmentDetail.create({
          data: {
            departmentId: created.id,
            mission: mission || `${name} strategic operations`,
            targetsJson: [],
            status: "Active",
            annualBudgetUsd,
            utilizedBudgetUsd: 0
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "CEO_DEPARTMENT_CREATED",
          entityType: "department",
          entityId: created.id,
          details: { code: upperCode, name, annualBudgetUsd },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({ department: dept });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/departments/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchDepartmentSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const { mission, status } = req.body;
      const dept = await prisma.department.findUnique({ where: { id }, select: { id: true } });
      if (!dept) {
        throw new NotFoundError("Department not found.");
      }
      await prisma.$transaction(async (tx) => {
        await tx.departmentDetail.upsert({
          where: { departmentId: id },
          create: {
            departmentId: id,
            mission: mission ?? "",
            targetsJson: [],
            status: status ?? "Active",
            annualBudgetUsd: 1e5,
            utilizedBudgetUsd: 0
          },
          update: {
            ...mission ? { mission } : {},
            ...status ? { status } : {}
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "CEO_DEPARTMENT_UPDATED",
          entityType: "department",
          entityId: id,
          details: { mission, status },
          ipAddress: req.ip
        });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/workforce", requirePermission("employee.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const todayDate = /* @__PURE__ */ new Date(`${today}T00:00:00Z`);
      const [total, employees, presentTodayRows, onLeaveTodayRows] = await Promise.all([
        prisma.employee.count(),
        prisma.employee.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }],
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            designation: true,
            employmentType: true,
            joiningDate: true,
            reportingManagerName: true,
            workLocation: true,
            employmentStatus: true,
            department: { select: { name: true } },
            user: { select: { role: true } }
          }
        }),
        prisma.attendanceRecord.findMany({ where: { attendanceDate: today }, distinct: ["employeeId"], select: { employeeId: true } }),
        prisma.leaveRequest.findMany({
          where: { status: "APPROVED", startDate: { lte: todayDate }, endDate: { gte: todayDate } },
          distinct: ["employeeId"],
          select: { employeeId: true }
        })
      ]);
      res.json({
        employees: employees.map((e) => ({
          id: e.id,
          employee_code: e.employeeCode,
          full_name: e.fullName,
          designation: e.designation,
          employment_type: e.employmentType,
          joining_date: toIsoDate(e.joiningDate),
          reporting_manager_name: e.reportingManagerName,
          work_location: e.workLocation,
          employment_status: fromPrismaEnum(e.employmentStatus),
          department_name: e.department.name,
          role: e.user.role
        })),
        stats: {
          total,
          presentToday: presentTodayRows.length,
          onLeaveToday: onLeaveTodayRows.length
        },
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/workforce/:employeeId/reporting", requirePermission("employee.read"), validateParams(EmployeeIdParamSchema), validateBody(PatchReportingSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { employeeId } = req.params;
      const { reportingManagerName } = req.body;
      const target = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
      if (!target) {
        throw new NotFoundError("Employee not found.");
      }
      await prisma.$transaction(async (tx) => {
        await tx.employee.update({
          where: { id: employeeId },
          data: { reportingManagerName }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: "CEO_REPORTING_LINE_UPDATED",
          entityType: "employee",
          entityId: employeeId,
          details: { reportingManagerName },
          ipAddress: req.ip
        });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/projects", requirePermission("project.manage"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [total, projects, proposals, departments] = await Promise.all([
        prisma.project.count(),
        prisma.project.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { endDate: "asc" },
          include: { department: { select: { name: true } } }
        }),
        prisma.projectProposal.findMany({
          orderBy: { createdAt: "desc" },
          take: 50,
          include: {
            department: { select: { name: true } },
            submittedBy: { select: { fullName: true } }
          }
        }),
        prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
      ]);
      res.json({
        projects: projects.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          description: p.description,
          department_id: p.departmentId,
          department_name: p.department.name,
          manager_name: p.managerName,
          start_date: toIsoDate(p.startDate),
          end_date: toIsoDate(p.endDate),
          status: fromPrismaEnum(p.status),
          progress_percent: p.progressPercent
        })),
        proposals: proposals.map((pr) => ({
          id: pr.id,
          proposal_code: pr.proposalCode,
          title: pr.title,
          department_id: pr.departmentId,
          department_name: pr.department.name,
          submitted_by_employee_id: pr.submittedByEmployeeId,
          submitted_by_name: pr.submittedBy.fullName,
          estimated_budget_usd: toNum(pr.estimatedBudgetUsd),
          start_date: pr.startDate,
          target_end_date: pr.targetEndDate,
          status: pr.status,
          created_at: pr.createdAt.toISOString()
        })),
        departments,
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/projects", requirePermission("project.manage"), validateBody(CreateProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const dept = await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } });
      if (!dept) {
        throw new NotFoundError("Department not found.");
      }
      const code = `PRJ-EXEC-${crypto5.randomInt(100, 9999)}`;
      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            code,
            name: body.name,
            description: body.description || body.name,
            departmentId: body.departmentId,
            managerName: body.managerName || req.userAuth.fullName,
            startDate: /* @__PURE__ */ new Date(`${body.startDate}T00:00:00Z`),
            endDate: /* @__PURE__ */ new Date(`${body.endDate}T00:00:00Z`),
            status: "ACTIVE",
            progressPercent: 0
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "CEO_STRATEGIC_PROJECT_LAUNCHED",
          entityType: "project",
          entityId: created.id,
          details: { code, name: body.name },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({ project });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/projects/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const body = req.body;
      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError("Project not found.");
      }
      const status = body.status ? toProjectStatus(body.status) : existing.status;
      const progressPercent = body.progressPercent ?? existing.progressPercent;
      const updated = await prisma.$transaction(async (tx) => {
        const p = await tx.project.update({
          where: { id },
          data: { status, progressPercent }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "CEO_PROJECT_STATUS_UPDATED",
          entityType: "project",
          entityId: id,
          details: { status, progressPercent },
          ipAddress: req.ip
        });
        return p;
      });
      res.json({ project: updated });
    } catch (err) {
      next(err);
    }
  });
  router.get("/financial-oversight", requirePermission("payroll.read", "report.view"), async (_req, res, next) => {
    try {
      const [departments, payrollCycles, invoices, revenueEntries] = await Promise.all([
        prisma.department.findMany({ include: { departmentDetail: true }, orderBy: { name: "asc" } }),
        prisma.financePayrollCycle.findMany({ orderBy: [{ payYear: "desc" }, { payMonth: "desc" }], take: 24 }),
        prisma.financeInvoice.findMany({ orderBy: { issueDate: "desc" }, take: 50 }),
        prisma.financeRevenueEntry.findMany({ orderBy: { recordedDate: "desc" }, take: 50 })
      ]);
      res.json({
        deptBudgets: departments.map((d) => ({
          name: d.name,
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd)
        })),
        payrollCycles: payrollCycles.map((c) => ({
          id: c.id,
          cycle_code: c.cycleCode,
          pay_month: c.payMonth,
          pay_year: c.payYear,
          status: c.status,
          total_gross_usd: toNum(c.totalGrossUsd),
          total_net_usd: toNum(c.totalNetUsd),
          approved_by: c.approvedBy
        })),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoice_number: inv.invoiceNumber,
          invoice_type: inv.invoiceType,
          party_name: inv.partyName,
          issue_date: inv.issueDate,
          due_date: inv.dueDate,
          total_usd: toNum(inv.totalUsd),
          status: inv.status
        })),
        revenueEntries: revenueEntries.map((r) => ({
          id: r.id,
          source_name: r.sourceName,
          category: r.category,
          amount_usd: toNum(r.amountUsd),
          recorded_date: r.recordedDate
        }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/goals", requirePermission("report.view"), async (_req, res, next) => {
    try {
      const goals = await prisma.ceoStrategicGoal.findMany({ orderBy: { createdAt: "desc" } });
      res.json({
        goals: goals.map((g) => ({
          id: g.id,
          goal_code: g.goalCode,
          title: g.title,
          pillar: g.pillar,
          owner_name: g.ownerName,
          target_value: toNum(g.targetValue),
          current_value: toNum(g.currentValue),
          unit: g.unit,
          target_quarter: g.targetQuarter,
          status: g.status
        }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/goals", requirePermission("project.manage"), validateBody(CreateGoalSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const goalCode = `GOAL-CEO-${crypto5.randomInt(100, 9999)}`;
      const goal = await prisma.ceoStrategicGoal.create({
        data: {
          goalCode,
          title: body.title,
          pillar: body.pillar || body.category || "Growth & Strategy",
          ownerName: req.userAuth.fullName,
          targetValue: body.targetValue,
          currentValue: 0,
          unit: body.unit,
          targetQuarter: body.targetQuarter || body.targetDate || "Q4 2026",
          status: "On Track"
        }
      });
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/goals/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchGoalSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const existing = await prisma.ceoStrategicGoal.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError("Strategic goal not found.");
      }
      const goal = await prisma.ceoStrategicGoal.update({
        where: { id },
        data: {
          currentValue: body.currentValue ?? existing.currentValue,
          status: body.status ?? existing.status
        }
      });
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  });
  router.delete("/goals/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const existing = await prisma.ceoStrategicGoal.findUnique({ where: { id }, select: { id: true } });
      if (!existing) {
        throw new NotFoundError("Strategic goal not found.");
      }
      await prisma.ceoStrategicGoal.delete({ where: { id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/approvals", requirePermission("report.view"), async (_req, res, next) => {
    try {
      const [proposals, pdoRequests, deptBudgetRequests, escalations, decisions] = await Promise.all([
        prisma.projectProposal.findMany({ orderBy: { createdAt: "desc" }, include: { department: { select: { name: true } }, submittedBy: { select: { fullName: true } } } }),
        prisma.pdoBudgetRequest.findMany({ orderBy: { createdAt: "desc" }, include: { project: { select: { name: true } }, pdoEmployee: { select: { fullName: true } } } }),
        prisma.departmentBudgetRequest.findMany({ orderBy: { createdAt: "desc" }, include: { department: { select: { name: true } }, manager: { select: { fullName: true } } } }),
        prisma.managerEscalation.findMany({ orderBy: { createdAt: "desc" }, include: { department: { select: { name: true } }, manager: { select: { fullName: true } } } }),
        prisma.ceoExecutiveDecision.findMany({ orderBy: { createdAt: "desc" }, take: 20 })
      ]);
      res.json({
        proposals: proposals.map((p) => ({ ...p, department_name: p.department.name, submitted_by_name: p.submittedBy.fullName, estimated_budget_usd: toNum(p.estimatedBudgetUsd) })),
        pdoRequests: pdoRequests.map((r) => ({ ...r, project_name: r.project.name, requester_name: r.pdoEmployee.fullName, amount_usd: toNum(r.amountUsd) })),
        deptBudgetRequests: deptBudgetRequests.map((b) => ({ ...b, department_name: b.department.name, manager_name: b.manager.fullName, amount_usd: toNum(b.amountUsd) })),
        escalations: escalations.map((e) => ({ ...e, department_name: e.department.name, manager_name: e.manager.fullName })),
        decisions
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/approvals/:kind/:id", requirePermission("project.manage"), validateParams(ApprovalParamsSchema), validateBody(ApprovalBodySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { kind, id } = req.params;
      const { decision, rationale } = req.body;
      const actorName = req.userAuth.fullName;
      await prisma.$transaction(async (tx) => {
        if (kind === "proposal") {
          const prop = await tx.projectProposal.findUnique({ where: { id } });
          if (!prop) throw new NotFoundError("Proposal not found.");
          await tx.projectProposal.update({
            where: { id },
            data: { status: decision, approvedBy: actorName, decisionNotes: rationale }
          });
          if (decision === "Approved") {
            const code = `PRJ-${(/* @__PURE__ */ new Date()).getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
            const proj = await tx.project.upsert({
              where: { code },
              create: {
                code,
                name: prop.title,
                description: prop.objectives,
                departmentId: prop.departmentId,
                managerName: actorName,
                startDate: /* @__PURE__ */ new Date(`${prop.startDate}T00:00:00Z`),
                endDate: /* @__PURE__ */ new Date(`${prop.targetEndDate}T00:00:00Z`),
                status: "PLANNING",
                progressPercent: 0
              },
              update: {}
            });
            await tx.pdoProjectAssignment.upsert({
              where: { projectId_pdoEmployeeId: { projectId: proj.id, pdoEmployeeId: prop.submittedByEmployeeId } },
              create: { projectId: proj.id, pdoEmployeeId: prop.submittedByEmployeeId, assignedBy: actorName },
              update: {}
            });
          }
          await tx.ceoExecutiveDecision.create({
            data: { entityType: "project_proposal", entityId: id, decision, rationale, decidedByEmployeeId: empId, decidedByName: actorName }
          });
        } else if (kind === "pdo-request") {
          const reqRow = await tx.pdoBudgetRequest.findUnique({ where: { id }, select: { id: true } });
          if (!reqRow) throw new NotFoundError("PDO request not found.");
          await tx.pdoBudgetRequest.update({ where: { id }, data: { status: decision, reviewedBy: actorName } });
          await tx.ceoExecutiveDecision.create({
            data: { entityType: "pdo_budget_request", entityId: id, decision, rationale, decidedByEmployeeId: empId, decidedByName: actorName }
          });
        } else if (kind === "dept-budget") {
          const reqRow = await tx.departmentBudgetRequest.findUnique({ where: { id } });
          if (!reqRow) throw new NotFoundError("Department budget request not found.");
          await tx.departmentBudgetRequest.update({ where: { id }, data: { status: decision } });
          if (decision === "Approved") {
            await tx.departmentDetail.updateMany({
              where: { departmentId: reqRow.departmentId },
              data: { annualBudgetUsd: { increment: reqRow.amountUsd } }
            });
          }
          await tx.ceoExecutiveDecision.create({
            data: { entityType: "department_budget_request", entityId: id, decision, rationale, decidedByEmployeeId: empId, decidedByName: actorName }
          });
        } else {
          const esc = await tx.managerEscalation.findUnique({ where: { id }, select: { id: true } });
          if (!esc) throw new NotFoundError("Escalation not found.");
          const nextStatus = decision === "Approved" ? "Resolved" : "Closed";
          await tx.managerEscalation.update({ where: { id }, data: { status: nextStatus } });
          await tx.ceoExecutiveDecision.create({
            data: { entityType: "manager_escalation", entityId: id, decision: nextStatus, rationale, decidedByEmployeeId: empId, decidedByName: actorName }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: `CEO_DECISION_${kind.toUpperCase()}`,
          entityType: kind,
          entityId: id,
          details: { decision, rationale },
          ipAddress: req.ip
        });
      });
      res.json({ ok: true, decision });
    } catch (err) {
      next(err);
    }
  });
  router.get("/risks", requirePermission("report.view"), async (_req, res, next) => {
    try {
      const [issues, escalations] = await Promise.all([
        prisma.teamIssue.findMany({
          orderBy: { createdAt: "desc" },
          include: { team: { include: { department: { select: { name: true } } } } }
        }),
        prisma.managerEscalation.findMany({
          orderBy: { createdAt: "desc" },
          include: { department: { select: { name: true } }, manager: { select: { fullName: true } } }
        })
      ]);
      res.json({
        issues: issues.map((i) => ({ ...i, department_name: i.team.department.name })),
        escalations: escalations.map((e) => ({ ...e, department_name: e.department.name, manager_name: e.manager.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/risks/issue/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchRiskIssueSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const { status } = req.body;
      const existing = await prisma.teamIssue.findUnique({ where: { id }, select: { id: true } });
      if (!existing) {
        throw new NotFoundError("Risk / issue not found.");
      }
      await prisma.$transaction(async (tx) => {
        await tx.teamIssue.update({ where: { id }, data: { status } });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "CEO_RISK_STATUS_UPDATED",
          entityType: "team_issue",
          entityId: id,
          details: { status },
          ipAddress: req.ip
        });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/communication", requirePermission("report.view"), async (_req, res, next) => {
    try {
      const [announcements, meetings] = await Promise.all([
        prisma.announcement.findMany({
          where: { OR: [{ scope: { in: ["Company", "News", "Notice"] } }, { departmentId: null }] },
          orderBy: { publishedAt: "desc" },
          take: 20
        }),
        prisma.meeting.findMany({ orderBy: { startDatetime: "asc" }, take: 20 })
      ]);
      res.json({ announcements, meetings });
    } catch (err) {
      next(err);
    }
  });
  router.post("/announcements", requirePermission("report.view"), validateBody(CreateAnnouncementSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const text = (body.body || body.summary || "").trim();
      if (!text) {
        throw new ValidationError("Announcement body is required.");
      }
      const announcement = await prisma.announcement.create({
        data: {
          title: body.title,
          body: text,
          scope: body.scope,
          authorName: `${req.userAuth.fullName} (CEO)`,
          isPinned: true
        }
      });
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  });
  router.post("/meetings", requirePermission("report.view"), validateBody(CreateMeetingSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const meeting = await prisma.$transaction(async (tx) => {
        const created = await tx.meeting.create({
          data: {
            title: body.title,
            agenda: body.agenda,
            organizerName: req.userAuth.fullName,
            organizerEmail: req.userAuth.email,
            startDatetime: body.startDatetime,
            endDatetime: body.endDatetime || body.startDatetime,
            location: body.location,
            status: "Scheduled"
          }
        });
        await tx.meetingParticipant.create({
          data: {
            meetingId: created.id,
            employeeId: empId,
            participantName: req.userAuth.fullName,
            rsvpStatus: "Accepted"
          }
        });
        return created;
      });
      res.status(201).json({ meeting });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/export", requirePermission("report.view"), async (req, res, next) => {
    try {
      const kind = String(req.query.kind ?? "Executive Company Summary");
      const format = validateExportFormat(req.query.format ?? "csv");
      const departments = await prisma.department.findMany({
        orderBy: { name: "asc" },
        include: {
          departmentDetail: true,
          _count: { select: { employees: true, projects: true } }
        }
      });
      if (format === "html") {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL \u2014 ${escapeHtml(kind)}</h1>
          <p>Executive Export by ${escapeHtml(req.userAuth.fullName)}</p>
          <table><tr><th>Code</th><th>Department</th><th>Employees</th><th>Projects</th><th>Annual Budget (USD)</th><th>Utilized (USD)</th></tr>
          ${departments.map(
          (d) => `<tr><td>${escapeHtml(d.code)}</td><td>${escapeHtml(d.name)}</td><td>${d._count.employees}</td><td>${d._count.projects}</td><td>${toNum(d.departmentDetail?.annualBudgetUsd)}</td><td>${toNum(d.departmentDetail?.utilizedBudgetUsd)}</td></tr>`
        ).join("")}
          </table></body></html>`;
        sendSafeExport(res, { format: "html", filenameBase: "bgg-executive-report", content: html });
        return;
      }
      const csv = buildSafeCsv(
        ["Code", "Department", "Employees", "Projects", "AnnualBudgetUSD", "UtilizedBudgetUSD"],
        departments.map((d) => [
          d.code,
          d.name,
          d._count.employees,
          d._count.projects,
          toNum(d.departmentDetail?.annualBudgetUsd),
          toNum(d.departmentDetail?.utilizedBudgetUsd)
        ])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bgg-executive-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 });
      res.json({ notifications: rows.map(serializeNotification) });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({
        where: id === "all" ? { employeeId: empId } : { id, employeeId: empId },
        data: { isRead: true }
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [profile, loginHistory, auditTrail] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.loginHistory.findMany({ where: { userId: req.userAuth.userId }, orderBy: { createdAt: "desc" }, take: 10 }),
        prisma.auditLog.findMany({ where: { userId: req.userAuth.userId }, orderBy: { createdAt: "desc" }, take: 12 })
      ]);
      res.json({
        profile: profile ? serializeEmployeeSelfProfile(profile) : null,
        loginHistory,
        auditTrail
      });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/profile", validateBody(PatchProfileSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { phone, workLocation } = req.body;
      const updated = await prisma.employee.update({
        where: { id: empId },
        data: {
          ...phone !== void 0 ? { phone } : {},
          ...workLocation !== void 0 ? { workLocation } : {}
        },
        include: { department: { select: { name: true, code: true } } }
      });
      res.json({ profile: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/employeeRoutes.ts
import { Router as Router7 } from "express";
import { z as z9 } from "zod";

// backend/src/routes/v1/employeeAttendanceRoutes.ts
import { Router as Router5 } from "express";
import { z as z7 } from "zod";
function parseTimeToMinutes(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}
function calculateWorkMinutes(loginTime, logoutTime, breakMinutes, isNightShift) {
  const start = parseTimeToMinutes(loginTime);
  const end = parseTimeToMinutes(logoutTime);
  if (start === null || end === null) return null;
  let span = end - start;
  if (span < 0 && isNightShift) {
    span += 24 * 60;
  }
  if (span <= 0) return null;
  return Math.max(0, span - breakMinutes);
}
var ManualLoginSchema = z7.object({
  attendanceDate: z7.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid attendance date (YYYY-MM-DD) is required."),
  manualLoginTime: z7.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Valid manual login time (HH:MM) is required."),
  workLocation: z7.enum(["Office", "Remote", "Hybrid", "Other"]),
  remarks: z7.string().trim().max(500).optional().default("")
});
var ManualLogoutSchema = z7.object({
  attendanceDate: z7.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid attendance date (YYYY-MM-DD) is required."),
  manualLogoutTime: z7.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Valid manual logout time (HH:MM) is required."),
  eodSummary: z7.string().trim().min(1, "End-of-Day Work Summary is required.").max(2e3),
  remarks: z7.string().trim().max(500).optional().default("")
});
var BreakStartSchema = z7.object({
  attendanceDate: z7.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  breakStart: z7.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Valid break start time (HH:MM) is required."),
  breakType: z7.string().trim().max(40).optional().default("Standard Break"),
  notes: z7.string().trim().max(500).optional().default("")
});
var BreakEndSchema = z7.object({
  breakId: uuidSchema,
  breakEnd: z7.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Valid break end time (HH:MM) is required.")
});
var CorrectionSchema = z7.object({
  attendanceDate: z7.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Attendance date (YYYY-MM-DD) is required."),
  requestedLoginTime: z7.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable().optional(),
  requestedLogoutTime: z7.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable().optional(),
  reason: z7.string().trim().min(2, "Correction reason is required.").max(1e3)
}).refine((d) => Boolean(d.requestedLoginTime || d.requestedLogoutTime), {
  message: "Provide at least one requested login or logout time."
});
var ShiftRequestSchema = z7.object({
  requestedShiftId: uuidSchema,
  effectiveDate: z7.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z7.string().trim().min(2).max(500)
});
var StartWorkSchema = z7.object({
  workLocation: z7.enum(["Office", "Remote", "Hybrid", "Other"]).optional(),
  remarks: z7.string().trim().max(500).optional().default("")
}).optional().default({});
var EndWorkSchema = z7.object({
  eodSummary: z7.string().trim().max(2e3).optional().default(""),
  remarks: z7.string().trim().max(500).optional().default("")
}).optional().default({});
function createEmployeeAttendanceRouter(prisma, authMiddleware) {
  const router = Router5();
  const { requirePermission } = authMiddleware;
  router.get("/", validateQuery(PaginationQuerySchema.extend({ view: z7.enum(["all", "daily", "weekly", "monthly"]).optional().default("all") })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { view, page, limit } = req.query;
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      let dateWhere = {};
      if (view === "daily") dateWhere = { attendanceDate: today };
      else if (view === "weekly") {
        const d = /* @__PURE__ */ new Date();
        d.setDate(d.getDate() - 7);
        dateWhere = { attendanceDate: { gte: d.toISOString().slice(0, 10) } };
      } else if (view === "monthly") {
        dateWhere = { attendanceDate: { startsWith: today.slice(0, 7) } };
      }
      const [total, records, breaks, corrections, auditLogs, activeShift, todayRecord] = await Promise.all([
        prisma.attendanceRecord.count({ where: { employeeId: empId, ...dateWhere } }),
        prisma.attendanceRecord.findMany({
          where: { employeeId: empId, ...dateWhere },
          orderBy: { attendanceDate: "desc" },
          skip: (page - 1) * limit,
          take: limit
        }),
        prisma.attendanceBreak.findMany({ where: { employeeId: empId }, orderBy: { serverCreatedAt: "desc" }, take: 40 }),
        prisma.attendanceCorrection.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 30 }),
        prisma.attendanceAuditLog.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 40 }),
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true }, orderBy: { effectiveFrom: "desc" } }),
        prisma.attendanceRecord.findUnique({ where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } } })
      ]);
      const serializedRecords = records.map((r) => serializeAttendanceRecord(r, today));
      const missingLogoutDates = serializedRecords.filter((r) => r.missingCheckout).map((r) => r.attendanceDate);
      res.json({
        records: serializedRecords,
        breaks: breaks.map(serializeAttendanceBreak),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        auditLogs: auditLogs.map(serializeAttendanceAuditLog),
        activeShift: activeShift ? {
          ...activeShift.shift,
          start_time: activeShift.shift.startTime,
          end_time: activeShift.shift.endTime,
          grace_minutes: activeShift.shift.graceMinutes,
          is_night_shift: activeShift.shift.isNightShift ? 1 : 0,
          effective_from: activeShift.effectiveFrom
        } : null,
        workSession: buildWorkSessionState(todayRecord, /* @__PURE__ */ new Date(), today),
        missingLogoutDates,
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/login", requirePermission("attendance.update"), validateBody(ManualLoginSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { attendanceDate, manualLoginTime, workLocation, remarks } = req.body;
      const loginMins = parseTimeToMinutes(manualLoginTime);
      const existing = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate } },
        select: { id: true }
      });
      if (existing) {
        throw new ConflictError(
          `An employee-reported login entry already exists for ${attendanceDate}. Submit a controlled attendance correction request if an adjustment is needed.`
        );
      }
      const [activeShift, holiday] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.calendarEvent.findFirst({
          where: { isCompanyWide: true, eventType: "Company Holiday", startDatetime: { startsWith: attendanceDate } },
          select: { id: true }
        })
      ]);
      const shiftStartMins = parseTimeToMinutes(activeShift?.shift.startTime ?? "09:00") ?? 540;
      const grace = activeShift?.shift.graceMinutes ?? 15;
      const isLate = loginMins > shiftStartMins + grace;
      const serverSubmittedAt = /* @__PURE__ */ new Date();
      const record = await prisma.$transaction(async (tx) => {
        const created = await tx.attendanceRecord.create({
          data: {
            employeeId: empId,
            attendanceDate,
            reportedLoginTime: manualLoginTime,
            loginLocation: workLocation,
            loginRemarks: remarks,
            loginServerSubmittedAt: serverSubmittedAt,
            status: "Checked In (Employee-Reported)",
            isLate,
            isHolidayWork: Boolean(holiday)
          }
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: created.id,
            employeeId: empId,
            action: "MANUAL_LOGIN_SUBMITTED",
            previousDataJson: {},
            newDataJson: {
              attendanceDate,
              reportedLoginTime: manualLoginTime,
              workLocation,
              isLate
            },
            actorUserId: req.userAuth.userId
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "ATTENDANCE_MANUAL_LOGIN",
          entityType: "attendance",
          entityId: created.id,
          details: { attendanceDate, reportedLoginTime: manualLoginTime, workLocation },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({
        record: serializeAttendanceRecord(record),
        workSession: buildWorkSessionState(record),
        message: "Employee-reported login time saved with separate server submission timestamp."
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/logout", requirePermission("attendance.update"), validateBody(ManualLogoutSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { attendanceDate, manualLogoutTime, eodSummary, remarks } = req.body;
      const record = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate } }
      });
      if (!record) {
        throw new NotFoundError(`No login record found for ${attendanceDate}. Please submit your manual login time first.`);
      }
      if (record.reportedLogoutTime) {
        throw new ConflictError(`Manual logout time was already recorded for ${attendanceDate}. Use an attendance correction request to modify it.`);
      }
      const [activeShift, breakAgg] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.attendanceBreak.aggregate({ where: { attendanceId: record.id, employeeId: empId }, _sum: { durationMinutes: true } })
      ]);
      const isNightShift = Boolean(activeShift?.shift.isNightShift);
      const breakMinutes = breakAgg._sum.durationMinutes ?? record.totalBreakMinutes ?? 0;
      const netWorkMinutes = calculateWorkMinutes(record.reportedLoginTime, manualLogoutTime, breakMinutes, isNightShift);
      if (netWorkMinutes === null) {
        throw new ValidationError(`Invalid logout time (${manualLogoutTime}): logout time must be later than reported login time (${record.reportedLoginTime}).`);
      }
      const shiftEndMins = parseTimeToMinutes(activeShift?.shift.endTime ?? "18:00") ?? 1080;
      const logoutMins = parseTimeToMinutes(manualLogoutTime);
      const isEarlyDeparture = !isNightShift && logoutMins < shiftEndMins - 15;
      const isHalfDay = netWorkMinutes < 270;
      const overtimeMinutes = Math.max(0, netWorkMinutes - 480);
      const finalStatus = isHalfDay ? "Half-Day (Employee-Reported)" : "Present (Employee-Reported)";
      const now = /* @__PURE__ */ new Date();
      const updated = await prisma.$transaction(async (tx) => {
        const nextRow = await tx.attendanceRecord.update({
          where: { id: record.id },
          data: {
            reportedLogoutTime: manualLogoutTime,
            eodWorkSummary: eodSummary,
            logoutRemarks: remarks,
            logoutServerSubmittedAt: now,
            totalWorkMinutes: netWorkMinutes,
            totalBreakMinutes: breakMinutes,
            status: finalStatus,
            isEarlyDeparture,
            isHalfDay,
            overtimeMinutes
          }
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: record.id,
            employeeId: empId,
            action: "MANUAL_LOGOUT_SUBMITTED",
            previousDataJson: { reportedLoginTime: record.reportedLoginTime, status: record.status },
            newDataJson: { reportedLogoutTime: manualLogoutTime, totalWorkMinutes: netWorkMinutes, status: finalStatus },
            actorUserId: req.userAuth.userId
          }
        });
        return nextRow;
      });
      res.json({
        record: serializeAttendanceRecord(updated),
        workSession: buildWorkSessionState(updated),
        message: "Employee-reported logout time linked and daily working duration calculated."
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/work-session", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const now = /* @__PURE__ */ new Date();
      const today = now.toISOString().slice(0, 10);
      const todayRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } }
      });
      res.json({ workSession: buildWorkSessionState(todayRecord, now, today) });
    } catch (err) {
      next(err);
    }
  });
  router.post("/start-work", requirePermission("attendance.update"), validateBody(StartWorkSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { workLocation, remarks } = req.body ?? {};
      const now = /* @__PURE__ */ new Date();
      const today = now.toISOString().slice(0, 10);
      const startTimeHhmm = now.toISOString().slice(11, 16);
      const existing = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } }
      });
      const isClosedExisting = Boolean(
        existing && (existing.reportedLogoutTime || existing.logoutServerSubmittedAt)
      );
      if (existing && !isClosedExisting) {
        throw new ConflictError(
          `An active work session is already running for ${today}. End your current session before starting a new one.`
        );
      }
      const [profile, activeShift, holiday] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, select: { workLocation: true } }),
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.calendarEvent.findFirst({
          where: { isCompanyWide: true, eventType: "Company Holiday", startDatetime: { startsWith: today } },
          select: { id: true }
        })
      ]);
      const resolvedLocation = workLocation ?? existing?.loginLocation ?? profile?.workLocation ?? "Office";
      const resolvedRemarks = remarks ? `One-click Start Work \u2014 ${remarks}` : "One-click Start Work";
      const shiftStartMins = parseTimeToMinutes(activeShift?.shift.startTime ?? "09:00") ?? 540;
      const grace = activeShift?.shift.graceMinutes ?? 15;
      const loginMins = now.getUTCHours() * 60 + now.getUTCMinutes();
      const isLate = existing ? existing.isLate : loginMins > shiftStartMins + grace;
      const created = await prisma.$transaction(async (tx) => {
        const row = existing ? await tx.attendanceRecord.update({
          where: { id: existing.id },
          data: {
            loginLocation: resolvedLocation,
            loginRemarks: resolvedRemarks,
            loginServerSubmittedAt: now,
            reportedLogoutTime: null,
            logoutServerSubmittedAt: null,
            status: "Work In Progress"
          }
        }) : await tx.attendanceRecord.create({
          data: {
            employeeId: empId,
            attendanceDate: today,
            reportedLoginTime: startTimeHhmm,
            loginLocation: resolvedLocation,
            loginRemarks: resolvedRemarks,
            loginServerSubmittedAt: now,
            status: "Work In Progress",
            isLate,
            isHolidayWork: Boolean(holiday)
          }
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: row.id,
            employeeId: empId,
            action: existing ? "ONE_CLICK_RESUME_WORK" : "ONE_CLICK_START_WORK",
            previousDataJson: existing ? { priorMinutes: existing.totalWorkMinutes, previousLogoutTime: existing.reportedLogoutTime } : {},
            newDataJson: {
              attendanceDate: today,
              startedAt: now.toISOString(),
              workLocation: resolvedLocation,
              isLate
            },
            actorUserId: req.userAuth.userId
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: existing ? "ATTENDANCE_RESUME_WORK" : "ATTENDANCE_START_WORK",
          entityType: "attendance",
          entityId: row.id,
          details: { attendanceDate: today, startedAt: now.toISOString(), workLocation: resolvedLocation },
          ipAddress: req.ip
        });
        return row;
      });
      res.status(existing ? 200 : 201).json({
        record: serializeAttendanceRecord(created, today),
        workSession: buildWorkSessionState(created, now, today),
        message: existing ? "Login time restarted. Countdown timer is running and accumulating to today\u2019s total." : "Login time started. Countdown timer is running."
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/end-work", requirePermission("attendance.update"), validateBody(EndWorkSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { eodSummary, remarks } = req.body ?? {};
      const now = /* @__PURE__ */ new Date();
      const today = now.toISOString().slice(0, 10);
      const endTimeHhmm = now.toISOString().slice(11, 16);
      const todayRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } }
      });
      let openRecord = todayRecord && !todayRecord.reportedLogoutTime && !todayRecord.logoutServerSubmittedAt ? todayRecord : null;
      if (!openRecord && !todayRecord) {
        const cutoffMs = now.getTime() - 20 * 60 * 60 * 1e3;
        const recentOpen = await prisma.attendanceRecord.findFirst({
          where: {
            employeeId: empId,
            reportedLogoutTime: null,
            logoutServerSubmittedAt: null
          },
          orderBy: { loginServerSubmittedAt: "desc" }
        });
        if (recentOpen && recentOpen.loginServerSubmittedAt.getTime() >= cutoffMs) {
          openRecord = recentOpen;
        }
      }
      if (!openRecord) {
        if (todayRecord && (todayRecord.reportedLogoutTime || todayRecord.logoutServerSubmittedAt)) {
          throw new ConflictError(`Work session for ${today} has already been completed.`);
        }
        throw new NotFoundError("No active work session found. Click Start Work to begin tracking.");
      }
      const [activeShift, breaksForRecord] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.attendanceBreak.findMany({ where: { attendanceId: openRecord.id, employeeId: empId } })
      ]);
      const priorMinutes = Number(openRecord.totalWorkMinutes ?? 0);
      let segmentBreakMinutes = 0;
      const openBreakIds = [];
      for (const b of breaksForRecord) {
        if (priorMinutes > 0 && b.breakStart.getTime() < openRecord.loginServerSubmittedAt.getTime()) {
          continue;
        }
        if (b.breakEnd) {
          segmentBreakMinutes += Number(b.durationMinutes ?? 0);
        } else {
          const extraMins = Math.max(0, Math.floor((now.getTime() - b.breakStart.getTime()) / 6e4));
          segmentBreakMinutes += extraMins;
          openBreakIds.push({ id: b.id, extraMins });
        }
      }
      if (breaksForRecord.length === 0 && priorMinutes === 0) {
        segmentBreakMinutes = Number(openRecord.totalBreakMinutes ?? 0);
      }
      const breakMinutes = priorMinutes > 0 ? Number(openRecord.totalBreakMinutes ?? 0) + segmentBreakMinutes : segmentBreakMinutes;
      const grossSeconds = Math.max(0, Math.floor((now.getTime() - openRecord.loginServerSubmittedAt.getTime()) / 1e3));
      const segmentNetSeconds = Math.max(0, grossSeconds - segmentBreakMinutes * 60);
      const workedSeconds = priorMinutes * 60 + segmentNetSeconds;
      const netWorkMinutes = Math.floor(workedSeconds / 60);
      const isNightShift = Boolean(activeShift?.shift.isNightShift);
      const shiftEndMins = parseTimeToMinutes(activeShift?.shift.endTime ?? "18:00") ?? 1080;
      const logoutMins = now.getUTCHours() * 60 + now.getUTCMinutes();
      const isEarlyDeparture = !isNightShift && netWorkMinutes >= 60 && logoutMins < shiftEndMins - 15;
      const isHalfDay = netWorkMinutes < 270;
      const overtimeMinutes = Math.max(0, netWorkMinutes - 480);
      const finalStatus = isHalfDay ? "Half-Day (Completed)" : "Completed";
      const resolvedRemarks = remarks ? `One-click End Work \u2014 ${remarks}` : "One-click End Work";
      const resolvedEodSummary = eodSummary || openRecord.eodWorkSummary || "Completed work session";
      const updated = await prisma.$transaction(async (tx) => {
        for (const ob of openBreakIds) {
          await tx.attendanceBreak.update({
            where: { id: ob.id },
            data: { breakEnd: now, durationMinutes: ob.extraMins }
          });
        }
        const nextRow = await tx.attendanceRecord.update({
          where: { id: openRecord.id },
          data: {
            reportedLogoutTime: endTimeHhmm,
            eodWorkSummary: resolvedEodSummary,
            logoutRemarks: resolvedRemarks,
            logoutServerSubmittedAt: now,
            totalWorkMinutes: netWorkMinutes,
            totalBreakMinutes: breakMinutes,
            status: finalStatus,
            isEarlyDeparture,
            isHalfDay,
            overtimeMinutes
          }
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: openRecord.id,
            employeeId: empId,
            action: "ONE_CLICK_END_WORK",
            previousDataJson: {
              startedAt: openRecord.loginServerSubmittedAt.toISOString(),
              status: openRecord.status
            },
            newDataJson: {
              endedAt: now.toISOString(),
              workedSeconds,
              totalWorkMinutes: netWorkMinutes,
              status: finalStatus
            },
            actorUserId: req.userAuth.userId
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "ATTENDANCE_END_WORK",
          entityType: "attendance",
          entityId: openRecord.id,
          details: { endedAt: now.toISOString(), workedSeconds, totalWorkMinutes: netWorkMinutes },
          ipAddress: req.ip
        });
        return nextRow;
      });
      res.json({
        record: serializeAttendanceRecord(updated, today),
        workSession: { ...buildWorkSessionState(updated, now, today), workedSeconds },
        workedSeconds,
        message: "Work session ended and daily attendance hours saved."
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/breaks/start", requirePermission("attendance.update"), validateBody(BreakStartSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const attendanceDate = body.attendanceDate ?? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const record = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate } },
        select: { id: true }
      });
      if (!record) {
        throw new ValidationError(`Please submit manual login time for ${attendanceDate} before recording breaks.`);
      }
      const openBreak = await prisma.attendanceBreak.findFirst({
        where: { attendanceId: record.id, employeeId: empId, breakEnd: null },
        select: { id: true }
      });
      if (openBreak) {
        throw new ConflictError("An active break is already open. End it before starting another.");
      }
      const [hh, mm] = body.breakStart.split(":").map(Number);
      const breakStartDate = /* @__PURE__ */ new Date(`${attendanceDate}T00:00:00Z`);
      breakStartDate.setUTCHours(hh, mm, 0, 0);
      const breakRecord = await prisma.attendanceBreak.create({
        data: {
          attendanceId: record.id,
          employeeId: empId,
          breakStart: breakStartDate,
          breakType: body.breakType,
          notes: body.notes
        }
      });
      res.status(201).json({ breakRecord });
    } catch (err) {
      next(err);
    }
  });
  router.post("/breaks/end", requirePermission("attendance.update"), validateBody(BreakEndSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { breakId, breakEnd } = req.body;
      const endMins = parseTimeToMinutes(breakEnd);
      const brk = await prisma.attendanceBreak.findFirst({ where: { id: breakId, employeeId: empId } });
      if (!brk || brk.breakEnd) {
        throw new NotFoundError("Open break record not found.");
      }
      const startMins = brk.breakStart.getUTCHours() * 60 + brk.breakStart.getUTCMinutes();
      if (endMins <= startMins) {
        throw new ValidationError("Break end time must be after break start time.");
      }
      const duration = endMins - startMins;
      const breakEndDate = new Date(brk.breakStart);
      const [hh, mm] = breakEnd.split(":").map(Number);
      breakEndDate.setUTCHours(hh, mm, 0, 0);
      const result = await prisma.$transaction(async (tx) => {
        const updatedBreak = await tx.attendanceBreak.update({
          where: { id: brk.id },
          data: { breakEnd: breakEndDate, durationMinutes: duration }
        });
        const totalAgg = await tx.attendanceBreak.aggregate({
          where: { attendanceId: brk.attendanceId },
          _sum: { durationMinutes: true }
        });
        const totalBreakMinutes = totalAgg._sum.durationMinutes ?? 0;
        await tx.attendanceRecord.update({
          where: { id: brk.attendanceId },
          data: { totalBreakMinutes }
        });
        return { breakRecord: updatedBreak, totalBreakMinutes };
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });
  router.post("/corrections", requirePermission("attendance.update"), validateBody(CorrectionSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const existingRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: body.attendanceDate } },
        select: { id: true }
      });
      const correction = await prisma.$transaction(async (tx) => {
        const created = await tx.attendanceCorrection.create({
          data: {
            attendanceId: existingRecord?.id ?? null,
            employeeId: empId,
            attendanceDate: body.attendanceDate,
            requestedLoginTime: body.requestedLoginTime ?? null,
            requestedLogoutTime: body.requestedLogoutTime ?? null,
            reason: body.reason,
            status: "Pending",
            approverName: "Reporting Manager / HR"
          }
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: existingRecord?.id ?? null,
            employeeId: empId,
            action: "CORRECTION_REQUESTED",
            previousDataJson: {},
            newDataJson: body,
            actorUserId: req.userAuth.userId
          }
        });
        return created;
      });
      res.status(201).json({
        correction,
        message: "Attendance correction request submitted for manager/HR approval."
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/shifts", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [shifts, activeShift, requests] = await Promise.all([
        prisma.shift.findMany({ orderBy: { name: "asc" } }),
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.shiftChangeRequest.findMany({
          where: { employeeId: empId },
          include: { currentShift: { select: { name: true } }, requestedShift: { select: { name: true } } },
          orderBy: { createdAt: "desc" }
        })
      ]);
      res.json({
        shifts,
        activeShift,
        requests: requests.map((r) => ({ ...r, current_shift_name: r.currentShift.name, requested_shift_name: r.requestedShift.name }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/shifts/request", requirePermission("attendance.update"), validateBody(ShiftRequestSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const [activeShift, requestedShift] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, orderBy: { effectiveFrom: "desc" } }),
        prisma.shift.findUnique({ where: { id: body.requestedShiftId }, select: { id: true } })
      ]);
      if (!activeShift) throw new ValidationError("No active shift assignment found.");
      if (!requestedShift) throw new NotFoundError("Requested shift was not found.");
      const requestRow = await prisma.shiftChangeRequest.create({
        data: {
          employeeId: empId,
          currentShiftId: activeShift.shiftId,
          requestedShiftId: body.requestedShiftId,
          effectiveDate: body.effectiveDate,
          reason: body.reason,
          status: "Pending"
        }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.get("/export", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.attendanceRecord.findMany({ where: { employeeId: empId }, orderBy: { attendanceDate: "desc" } });
      const csv = buildSafeCsv(
        ["Date", "EmployeeReportedLogin", "Location", "LoginServerTimestamp", "EmployeeReportedLogout", "LogoutServerTimestamp", "WorkMinutes", "BreakMinutes", "Status"],
        rows.map((r) => [
          r.attendanceDate,
          r.reportedLoginTime,
          r.loginLocation,
          r.loginServerSubmittedAt.toISOString(),
          r.reportedLogoutTime ?? "",
          r.logoutServerSubmittedAt ? r.logoutServerSubmittedAt.toISOString() : "",
          r.totalWorkMinutes,
          r.totalBreakMinutes,
          r.status
        ])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bright-grid-attendance-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/employeeWorkflowRoutes.ts
import crypto6 from "node:crypto";
import { Router as Router6 } from "express";
import { z as z8 } from "zod";
var ALLOWED_DOC_EXTENSIONS = /\.(pdf|docx?|xlsx?|csv|png|jpe?g|txt)$/i;
var CreateLeaveSchema = z8.object({
  category: z8.string().trim().min(2).max(80),
  startDate: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isHalfDay: z8.boolean().optional().default(false),
  reason: z8.string().trim().min(2).max(1e3),
  remarks: z8.string().trim().max(500).optional().default(""),
  attachmentName: z8.string().trim().max(200).optional().default(""),
  isExtension: z8.boolean().optional().default(false),
  parentLeaveId: uuidSchema.nullable().optional()
});
var PatchTaskSchema = z8.object({
  action: z8.enum(["accept", "start", "hold", "update_progress", "submit_review", "request_extension", "add_note"]),
  progressPercent: z8.coerce.number().int().min(0).max(100).optional(),
  note: z8.string().trim().max(2e3).optional().default(""),
  attachmentName: z8.string().trim().max(200).optional().default(""),
  extensionRequestedDate: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  extensionReason: z8.string().trim().max(1e3).optional()
});
var CreateWorkReportSchema = z8.object({
  reportType: z8.enum(["Daily", "Weekly", "Monthly"]).default("Daily"),
  periodStart: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z8.string().trim().min(2).max(3e3),
  accomplishments: z8.string().trim().min(2).max(3e3),
  blockers: z8.string().trim().max(2e3).optional().default("")
});
var CreateExpenseSchema = z8.object({
  expenseDate: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z8.string().trim().min(2).max(80),
  amount: z8.coerce.number().positive(),
  description: z8.string().trim().min(2).max(1e3),
  projectId: uuidSchema.nullable().optional(),
  receiptName: z8.string().trim().max(200).optional().default(""),
  paymentMethod: z8.string().trim().max(80).optional().default("Personal Card Reimbursement"),
  asDraft: z8.boolean().optional().default(false)
});
var CreateTravelSchema = z8.object({
  purpose: z8.string().trim().min(2).max(500),
  destination: z8.string().trim().min(2).max(200),
  departureDate: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  estimatedBudget: z8.coerce.number().positive(),
  projectId: uuidSchema.nullable().optional(),
  travelPreference: z8.string().trim().max(120).optional().default(""),
  accommodationRequest: z8.string().trim().max(200).optional().default(""),
  supportingDocName: z8.string().trim().max(200).optional().default("")
});
function createEmployeeWorkflowRouter(prisma, authMiddleware) {
  const router = Router6();
  const { requirePermission } = authMiddleware;
  router.post("/leaves", requirePermission("leave.create"), validateBody(CreateLeaveSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const start = /* @__PURE__ */ new Date(`${body.startDate}T00:00:00Z`);
      const end = /* @__PURE__ */ new Date(`${body.endDate}T00:00:00Z`);
      if (end.getTime() < start.getTime()) {
        throw new ValidationError("End date cannot be earlier than start date.");
      }
      const daysDiff = Math.floor((end.getTime() - start.getTime()) / 864e5) + 1;
      const totalDays = body.isHalfDay ? 0.5 : daysDiff;
      const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
      const [balance, emp] = await Promise.all([
        prisma.leaveBalance.findFirst({ where: { employeeId: empId, year: currentYear, category: body.category } }),
        prisma.employee.findUnique({ where: { id: empId }, select: { reportingManagerName: true } })
      ]);
      if (balance && body.category !== "Unpaid Leave") {
        const remaining = toNum(balance.allocatedDays) - toNum(balance.usedDays) - toNum(balance.pendingDays);
        if (totalDays > remaining) {
          throw new ValidationError(`Insufficient ${body.category} balance (${remaining} day(s) remaining after pending requests).`);
        }
      }
      const application = await prisma.$transaction(async (tx) => {
        const created = await tx.leaveRequest.create({
          data: {
            employeeId: empId,
            category: body.category,
            startDate: start,
            endDate: end,
            isHalfDay: body.isHalfDay,
            totalDays,
            reason: body.reason,
            remarks: body.remarks,
            attachmentName: body.attachmentName,
            status: "PENDING",
            approverName: emp?.reportingManagerName || "Reporting Manager",
            approverRole: "Reporting Manager / HR",
            isExtension: body.isExtension,
            parentLeaveId: body.parentLeaveId ?? null
          }
        });
        if (balance) {
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: { pendingDays: { increment: totalDays } }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "LEAVE_APPLIED",
          entityType: "leave_application",
          entityId: created.id,
          details: { category: body.category, startDate: body.startDate, endDate: body.endDate, totalDays },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({
        application: {
          ...application,
          status: fromPrismaEnum(application.status),
          start_date: toIsoDate(application.startDate),
          end_date: toIsoDate(application.endDate),
          total_days: toNum(application.totalDays)
        }
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/leaves/:id/cancel", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const leave = await prisma.leaveRequest.findFirst({ where: { id, employeeId: empId } });
      if (!leave) throw new NotFoundError("Leave application not found.");
      if (leave.status !== "PENDING") {
        throw new ValidationError(`Only pending leave requests can be cancelled (current status: ${fromPrismaEnum(leave.status)}).`);
      }
      const year = (/* @__PURE__ */ new Date()).getFullYear();
      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.leaveRequest.update({ where: { id }, data: { status: "CANCELLED" } });
        const bal = await tx.leaveBalance.findFirst({ where: { employeeId: empId, year, category: leave.category } });
        if (bal) {
          await tx.leaveBalance.update({
            where: { id: bal.id },
            data: { pendingDays: Math.max(0, toNum(bal.pendingDays) - toNum(leave.totalDays)) }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "LEAVE_CANCELLED",
          entityType: "leave_application",
          entityId: id,
          details: {},
          ipAddress: req.ip
        });
        return resRow;
      });
      res.json({ application: { ...updated, status: fromPrismaEnum(updated.status) } });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/calendar/:eventId/rsvp", validateParams(z8.object({ eventId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { eventId } = req.params;
      const rsvpStatus = z8.enum(["Accepted", "Declined", "Confirmed"]).parse(req.body?.rsvpStatus);
      const existing = await prisma.calendarEvent.findFirst({
        where: { id: eventId, OR: [{ employeeId: empId }, { isCompanyWide: true }] }
      });
      if (!existing) throw new NotFoundError("Calendar event not found.");
      const event = await prisma.calendarEvent.update({ where: { id: eventId }, data: { rsvpStatus } });
      res.json({ event });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/meetings/:meetingId/rsvp", validateParams(z8.object({ meetingId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { meetingId } = req.params;
      const rsvpStatus = z8.enum(["Accepted", "Declined", "Reschedule Requested"]).parse(req.body?.rsvpStatus);
      const rescheduleReason = String(req.body?.rescheduleReason ?? "").trim();
      if (rsvpStatus === "Reschedule Requested" && !rescheduleReason) {
        throw new ValidationError("Please provide a reason or preferred window for rescheduling.");
      }
      const participant = await prisma.meetingParticipant.findFirst({ where: { meetingId, employeeId: empId } });
      if (!participant) throw new NotFoundError("Meeting invitation not found for this employee.");
      const updated = await prisma.meetingParticipant.update({
        where: { id: participant.id },
        data: { rsvpStatus, rescheduleReason },
        include: { meeting: true }
      });
      res.json({ meeting: { ...updated.meeting, rsvp_status: updated.rsvpStatus, reschedule_reason: updated.rescheduleReason } });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/tasks/:taskId", requirePermission("task.update"), validateParams(z8.object({ taskId: uuidSchema })), validateBody(PatchTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { taskId } = req.params;
      const body = req.body;
      const task = await prisma.task.findFirst({ where: { id: taskId, employeeId: empId } });
      if (!task) throw new NotFoundError("Task not found for this employee.");
      let nextStatus = task.status;
      let nextProgress = body.progressPercent ?? task.progressPercent;
      switch (body.action) {
        case "accept":
          nextStatus = "ACCEPTED";
          break;
        case "start":
          nextStatus = "IN_PROGRESS";
          nextProgress = Math.max(10, nextProgress);
          break;
        case "hold":
          nextStatus = "ON_HOLD";
          break;
        case "update_progress":
          nextStatus = nextProgress === 100 ? "SUBMITTED" : "IN_PROGRESS";
          break;
        case "submit_review":
          nextStatus = "SUBMITTED";
          nextProgress = 100;
          break;
        case "request_extension":
          if (!body.extensionRequestedDate || !body.extensionReason) {
            throw new ValidationError("Extension date and reason are required.");
          }
          break;
        case "add_note":
          if (!body.note && !body.attachmentName) {
            throw new ValidationError("Note text or deliverable attachment name is required.");
          }
          break;
      }
      const result = await prisma.$transaction(async (tx) => {
        const updatedTask = body.action === "request_extension" ? await tx.task.update({
          where: { id: taskId },
          data: {
            extensionRequestedDate: /* @__PURE__ */ new Date(`${body.extensionRequestedDate}T00:00:00Z`),
            extensionReason: body.extensionReason,
            extensionStatus: "Pending Manager Approval"
          }
        }) : body.action === "add_note" ? task : await tx.task.update({
          where: { id: taskId },
          data: { status: nextStatus, progressPercent: nextProgress }
        });
        if (body.note || body.attachmentName) {
          await tx.taskComment.create({
            data: {
              taskId,
              employeeId: empId,
              authorName: req.userAuth.fullName,
              commentType: body.attachmentName ? "Deliverable" : "Work Note",
              content: body.note || `Uploaded deliverable: ${body.attachmentName}`,
              attachmentName: body.attachmentName
            }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: `TASK_${body.action.toUpperCase()}`,
          entityType: "task",
          entityId: taskId,
          details: { nextStatus, nextProgress },
          ipAddress: req.ip
        });
        const comments = await tx.taskComment.findMany({ where: { taskId }, orderBy: { createdAt: "desc" } });
        return { task: { ...updatedTask, status: fromPrismaEnum(updatedTask.status) }, comments };
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });
  router.post("/projects/:projectId/discussions", validateParams(z8.object({ projectId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { projectId } = req.params;
      const message = z8.string().trim().min(1, "Discussion message cannot be empty.").max(2e3).parse(req.body?.message);
      const membership = await prisma.projectMember.findFirst({ where: { projectId, employeeId: empId }, select: { id: true } });
      if (!membership) throw new ForbiddenError("Forbidden: you are not assigned to this project.");
      const discussion = await prisma.projectDiscussion.create({
        data: { projectId, authorEmployeeId: empId, authorName: req.userAuth.fullName, message }
      });
      res.status(201).json({ discussion });
    } catch (err) {
      next(err);
    }
  });
  router.post("/work-reports", validateBody(CreateWorkReportSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const report = await prisma.workReport.create({
        data: {
          employeeId: empId,
          reportType: body.reportType,
          periodStart: /* @__PURE__ */ new Date(`${body.periodStart}T00:00:00Z`),
          periodEnd: /* @__PURE__ */ new Date(`${body.periodEnd}T00:00:00Z`),
          summary: body.summary,
          accomplishments: body.accomplishments,
          blockers: body.blockers
        }
      });
      res.status(201).json({ report });
    } catch (err) {
      next(err);
    }
  });
  router.post("/payroll/tax-declarations", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        financialYear: z8.string().trim().min(4).max(20),
        regime: z8.string().trim().max(80).optional().default("Standard Itemized"),
        section80cAmount: z8.coerce.number().min(0).optional().default(0),
        section80dAmount: z8.coerce.number().min(0).optional().default(0),
        hraClaimed: z8.coerce.number().min(0).optional().default(0),
        otherExemptions: z8.coerce.number().min(0).optional().default(0),
        proofFileName: z8.string().trim().max(200).optional().default("")
      });
      const body = schema.parse(req.body);
      const declaration = await prisma.taxDeclaration.create({
        data: {
          employeeId: empId,
          financialYear: body.financialYear,
          regime: body.regime,
          section80cAmt: body.section80cAmount,
          section80dAmt: body.section80dAmount,
          hraClaimed: body.hraClaimed,
          otherExemptions: body.otherExemptions,
          proofFileName: body.proofFileName,
          status: "Submitted for Finance Review"
        }
      });
      res.status(201).json({ declaration });
    } catch (err) {
      next(err);
    }
  });
  router.post("/payroll/queries", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        payMonth: z8.string().trim().min(2).max(32),
        subject: z8.string().trim().min(2).max(200),
        description: z8.string().trim().min(2).max(2e3)
      });
      const body = schema.parse(req.body);
      const query = await prisma.payrollQuery.create({
        data: { employeeId: empId, ...body, status: "Open" }
      });
      res.status(201).json({ query });
    } catch (err) {
      next(err);
    }
  });
  router.post("/expenses", validateBody(CreateExpenseSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const expense = await prisma.expense.create({
        data: {
          employeeId: empId,
          projectId: body.projectId ?? null,
          expenseDate: /* @__PURE__ */ new Date(`${body.expenseDate}T00:00:00Z`),
          category: body.category,
          amount: body.amount,
          currency: "USD",
          description: body.description,
          receiptName: body.receiptName,
          paymentMethod: body.paymentMethod,
          status: body.asDraft ? "DRAFT" : "SUBMITTED"
        }
      });
      res.status(201).json({ expense: { ...expense, amount: toNum(expense.amount), status: fromPrismaEnum(expense.status) } });
    } catch (err) {
      next(err);
    }
  });
  router.put("/expenses/:id", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.expense.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError("Expense claim not found.");
      if (existing.status !== "DRAFT") throw new ValidationError("Only Draft expense claims can be edited.");
      const schema = z8.object({
        category: z8.string().trim().min(2).max(80),
        amount: z8.coerce.number().positive(),
        description: z8.string().trim().min(2).max(1e3),
        submitNow: z8.boolean().optional().default(false)
      });
      const body = schema.parse(req.body);
      const expense = await prisma.expense.update({
        where: { id },
        data: {
          category: body.category,
          amount: body.amount,
          description: body.description,
          status: body.submitNow ? "SUBMITTED" : "DRAFT"
        }
      });
      res.json({ expense: { ...expense, amount: toNum(expense.amount), status: fromPrismaEnum(expense.status) } });
    } catch (err) {
      next(err);
    }
  });
  router.post("/travel", validateBody(CreateTravelSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (body.returnDate < body.departureDate) {
        throw new ValidationError("Return date cannot be before departure date.");
      }
      const requestRow = await prisma.travelRequest.create({
        data: {
          employeeId: empId,
          projectId: body.projectId ?? null,
          purpose: body.purpose,
          destination: body.destination,
          departureDate: body.departureDate,
          returnDate: body.returnDate,
          estimatedBudget: body.estimatedBudget,
          travelPreference: body.travelPreference,
          accommodationRequest: body.accommodationRequest,
          supportingDocName: body.supportingDocName,
          status: "Submitted",
          approvalStatus: "Pending Manager & Travel Desk Approval",
          itineraryNotes: "Pending booking authorization (not yet confirmed).",
          bookingConfirmed: false,
          settlementStatus: "Not Started"
        }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.post("/messages", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        recipientEmployeeId: uuidSchema.nullable().optional(),
        channelName: z8.string().trim().max(80).optional().default("Direct"),
        subject: z8.string().trim().min(1).max(200),
        body: z8.string().trim().min(1).max(4e3)
      });
      const body = schema.parse(req.body);
      const messageRecord = await prisma.message.create({
        data: {
          channelName: body.channelName,
          senderEmployeeId: empId,
          recipientEmployeeId: body.recipientEmployeeId ?? null,
          departmentId: req.userAuth.departmentId,
          subject: body.subject,
          body: body.body,
          isRead: false
        }
      });
      res.status(201).json({ messageRecord });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/messages/:id/read", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.message.updateMany({ where: { id, recipientEmployeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.post("/documents", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        title: z8.string().trim().min(2).max(200),
        category: z8.string().trim().max(80).optional().default("Certificates"),
        fileName: z8.string().trim().min(3).max(200),
        expiryDate: z8.string().trim().max(32).nullable().optional()
      });
      const body = schema.parse(req.body);
      if (!ALLOWED_DOC_EXTENSIONS.test(body.fileName)) {
        throw new ValidationError("Unsupported file type. Allowed extensions: .pdf, .doc, .docx, .xls, .xlsx, .csv, .png, .jpg, .txt.");
      }
      const document = await prisma.document.create({
        data: {
          employeeId: empId,
          title: body.title,
          category: body.category,
          scope: "Personal",
          fileName: body.fileName,
          version: "1.0",
          expiryDate: body.expiryDate ?? null,
          requiresAck: false
        }
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });
  router.post("/documents/:id/acknowledge", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const doc = await prisma.document.findUnique({ where: { id } });
      if (!doc || doc.scope === "Personal" && doc.employeeId !== empId) {
        throw new NotFoundError("Authorized document not found.");
      }
      const document = await prisma.document.update({ where: { id }, data: { acknowledgedAt: /* @__PURE__ */ new Date() } });
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });
  router.post("/performance/goals", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        cycle: z8.string().trim().max(80).optional().default(`Q2 ${(/* @__PURE__ */ new Date()).getFullYear()}`),
        objectiveTitle: z8.string().trim().min(2).max(200),
        keyResults: z8.array(z8.any()).optional().default([]),
        deadline: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        isDraft: z8.boolean().optional().default(true)
      });
      const body = schema.parse(req.body);
      const goal = await prisma.goalOkr.create({
        data: {
          employeeId: empId,
          cycle: body.cycle,
          objectiveTitle: body.objectiveTitle,
          keyResultsJson: body.keyResults,
          progressPercent: 0,
          deadline: body.deadline,
          status: body.isDraft ? "Draft" : "On Track",
          isDraft: body.isDraft
        }
      });
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/performance/goals/:id", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.goalOkr.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError("Goal not found.");
      const progressPercent = Math.min(100, Math.max(0, Number(req.body?.progressPercent ?? 0)));
      const nextDraft = req.body?.submitFinal ? false : existing.isDraft;
      const status = progressPercent === 100 ? "Completed" : nextDraft ? "Draft" : "On Track";
      const goal = await prisma.goalOkr.update({ where: { id }, data: { progressPercent, isDraft: nextDraft, status } });
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  });
  router.post("/performance/reviews/:id/self-assessment", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const selfAssessment = z8.string().trim().min(1).max(4e3).parse(req.body?.selfAssessment);
      const existing = await prisma.performanceReview.findFirst({ where: { id, employeeId: empId }, select: { id: true } });
      if (!existing) throw new NotFoundError("Review record not found.");
      const review = await prisma.performanceReview.update({
        where: { id },
        data: { selfAssessment, discussionRequested: Boolean(req.body?.requestDiscussion) }
      });
      res.json({ review });
    } catch (err) {
      next(err);
    }
  });
  router.post("/learning/mentorship", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        focusArea: z8.string().trim().min(2).max(200),
        preferredMentor: z8.string().trim().max(160).optional().default(""),
        goals: z8.string().trim().min(2).max(2e3)
      });
      const body = schema.parse(req.body);
      const requestRow = await prisma.mentorshipRequest.create({
        data: { employeeId: empId, ...body, status: "Pending L&D Review" }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.post("/learning/courses/:courseId/progress", validateParams(z8.object({ courseId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { courseId } = req.params;
      const progressPercent = Math.min(100, Math.max(0, Number(req.body?.progressPercent ?? 0)));
      const status = progressPercent === 100 ? "Completed" : "In Progress";
      const certificateCode = progressPercent === 100 ? `BGG-CERT-${empId.slice(0, 6).toUpperCase()}-${courseId.slice(0, 6).toUpperCase()}` : "";
      const completedAt = progressPercent === 100 ? (/* @__PURE__ */ new Date()).toISOString() : null;
      await prisma.employeeLearning.upsert({
        where: { employeeId_courseId: { employeeId: empId, courseId } },
        create: { employeeId: empId, courseId, progressPercent, status, certificateCode, completedAt },
        update: { progressPercent, status, ...certificateCode ? { certificateCode, completedAt } : {} }
      });
      res.json({ ok: true, progressPercent, status, certificateCode });
    } catch (err) {
      next(err);
    }
  });
  router.post("/learning/skills", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        skillName: z8.string().trim().min(2).max(120),
        skillType: z8.enum(["Technical", "Professional", "Certification"]).default("Technical"),
        proficiency: z8.string().trim().max(60).optional().default("Intermediate"),
        certificationName: z8.string().trim().max(160).optional().default(""),
        issuedBy: z8.string().trim().max(160).optional().default("")
      });
      const body = schema.parse(req.body);
      const skill = await prisma.employeeSkill.create({ data: { employeeId: empId, ...body, verified: false } });
      res.status(201).json({ skill });
    } catch (err) {
      next(err);
    }
  });
  router.post("/assets/requests", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        assetId: uuidSchema.nullable().optional(),
        requestType: z8.string().trim().min(2).max(80),
        itemType: z8.string().trim().min(2).max(120),
        reason: z8.string().trim().min(2).max(1e3)
      });
      const body = schema.parse(req.body);
      const requestRow = await prisma.assetRequest.create({
        data: { employeeId: empId, assetId: body.assetId ?? null, requestType: body.requestType, itemType: body.itemType, reason: body.reason, status: "Pending IT Approval" }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.post("/it-requests", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        category: z8.string().trim().min(2).max(80),
        priority: z8.string().trim().max(40).optional().default("Medium"),
        subject: z8.string().trim().min(2).max(200),
        description: z8.string().trim().min(2).max(2e3)
      });
      const body = schema.parse(req.body);
      const ticketNumber = `IT-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto6.randomInt(1e3, 9999)}`;
      const ticket = await prisma.itRequest.create({
        data: { employeeId: empId, ticketNumber, ...body, assignedTeam: "IT Service Desk", status: "Open" }
      });
      res.status(201).json({ ticket });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/lifecycle/onboarding/:id", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.onboardingItem.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError("Onboarding checklist item not found.");
      const isCompleted = Boolean(req.body?.isCompleted);
      const item = await prisma.onboardingItem.update({
        where: { id },
        data: { isCompleted, completedAt: isCompleted ? (/* @__PURE__ */ new Date()).toISOString() : null }
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  });
  router.post("/lifecycle/offboarding", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        lastWorkingDay: z8.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z8.string().trim().min(2).max(2e3),
        handoverNotes: z8.string().trim().max(2e3).optional().default("")
      });
      const body = schema.parse(req.body);
      const requestRow = await prisma.offboardingRequest.create({
        data: {
          employeeId: empId,
          resignationDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
          lastWorkingDay: body.lastWorkingDay,
          reason: body.reason,
          handoverNotes: body.handoverNotes,
          assetReturnStatus: "Pending Asset Clearance",
          settlementStatus: "Pending Exit & Finance Clearance",
          status: "Submitted to HR & Reporting Manager"
        }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.post("/surveys/:surveyId/respond", validateParams(z8.object({ surveyId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { surveyId } = req.params;
      const survey = await prisma.survey.findUnique({ where: { id: surveyId } });
      if (!survey) throw new NotFoundError("Survey not found.");
      const rating = z8.coerce.number().int().min(1).max(5).parse(req.body?.rating);
      const feedbackText = String(req.body?.feedbackText ?? "").trim();
      const responseRow = await prisma.surveyResponse.create({
        data: {
          surveyId,
          employeeId: survey.isAnonymous ? null : empId,
          isAnonymous: survey.isAnonymous,
          rating,
          feedbackText
        }
      });
      res.status(201).json({ response: responseRow });
    } catch (err) {
      next(err);
    }
  });
  router.post("/support", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        category: z8.string().trim().min(2).max(80),
        priority: z8.string().trim().max(40).optional().default("Medium"),
        subject: z8.string().trim().min(2).max(200),
        description: z8.string().trim().min(2).max(2e3),
        attachmentName: z8.string().trim().max(200).optional().default("")
      });
      const body = schema.parse(req.body);
      const ticketNumber = `SUP-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto6.randomInt(1e3, 9999)}`;
      const ticket = await prisma.supportTicket.create({
        data: { employeeId: empId, ticketNumber, ...body, status: "Open" }
      });
      res.status(201).json({ ticket });
    } catch (err) {
      next(err);
    }
  });
  router.post("/support/:id/reply", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const ticket = await prisma.supportTicket.findFirst({ where: { id, employeeId: empId } });
      if (!ticket) throw new NotFoundError("Support ticket not found.");
      const message = z8.string().trim().min(1).max(2e3).parse(req.body?.message);
      const reply = await prisma.supportTicketReply.create({
        data: { ticketId: id, senderName: req.userAuth.fullName, senderRole: "Employee", message }
      });
      res.status(201).json({ reply });
    } catch (err) {
      next(err);
    }
  });
  router.post("/support/:id/reopen", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const ticket = await prisma.supportTicket.findFirst({ where: { id, employeeId: empId } });
      if (!ticket) throw new NotFoundError("Support ticket not found.");
      if (ticket.status !== "Resolved") throw new ValidationError("Only resolved tickets can be reopened.");
      const updated = await prisma.supportTicket.update({ where: { id }, data: { status: "Reopened" } });
      res.json({ ticket: updated });
    } catch (err) {
      next(err);
    }
  });
  router.post("/planner", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z8.object({
        title: z8.string().trim().min(1).max(200),
        content: z8.string().trim().max(4e3).optional().default(""),
        noteType: z8.enum(["Note", "Planner", "Reminder", "Todo", "Link"]).default("Note"),
        dueDate: z8.string().trim().max(32).nullable().optional(),
        priority: z8.string().trim().max(40).optional().default("Medium")
      });
      const body = schema.parse(req.body);
      const note = await prisma.personalNote.create({
        data: { employeeId: empId, ...body, dueDate: body.dueDate ?? null, isCompleted: false, isPinned: false }
      });
      res.status(201).json({ note });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/planner/:id", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.personalNote.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError("Personal note not found.");
      const note = await prisma.personalNote.update({
        where: { id },
        data: {
          isCompleted: req.body?.isCompleted !== void 0 ? Boolean(req.body.isCompleted) : existing.isCompleted,
          isPinned: req.body?.isPinned !== void 0 ? Boolean(req.body.isPinned) : existing.isPinned
        }
      });
      res.json({ note });
    } catch (err) {
      next(err);
    }
  });
  router.delete("/planner/:id", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.personalNote.findFirst({ where: { id, employeeId: empId }, select: { id: true } });
      if (!existing) throw new NotFoundError("Personal note not found.");
      await prisma.personalNote.delete({ where: { id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  void ConflictError;
  return router;
}

// backend/src/routes/v1/employeeRoutes.ts
var RESTRICTED_HR_FIELDS = /* @__PURE__ */ new Set([
  "designation",
  "department_id",
  "departmentId",
  "employment_type",
  "employmentType",
  "grade",
  "salary",
  "role",
  "employee_code",
  "employeeCode",
  "employment_status",
  "employmentStatus",
  "joining_date",
  "joiningDate"
]);
var PreferencesBodySchema = z9.object({
  hiddenWidgets: z9.array(z9.string().trim().max(80)).optional().default([]),
  pinnedShortcuts: z9.array(z9.string().trim().max(80)).optional().default(["attendance", "tasks", "leave", "payroll"])
});
function createEmployeeRouter(prisma, authMiddleware) {
  const router = Router7();
  const { authenticate, requireRole } = authMiddleware;
  router.use(authenticate, requireRole("EMPLOYEE"));
  router.put("/payroll/:id", (_req, _res, next) => {
    next(new ForbiddenError("Security Policy: Payroll records are read-only and controlled by Finance."));
  });
  router.post("/leaves/:id/approve", (_req, _res, next) => {
    next(new ForbiddenError("Security Policy: Employees cannot approve or reject their own leave requests."));
  });
  router.put("/assets/:id", (_req, _res, next) => {
    next(new ForbiddenError("Security Policy: Official asset ownership records are managed exclusively by IT/Operations."));
  });
  router.get("/overview", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const deptId = req.userAuth.departmentId;
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const currentMonthPrefix = today.slice(0, 7);
      const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
      const [
        profile,
        todayAttendance,
        monthAttendance,
        recentAttendanceDesc,
        taskRows,
        activeProjectsCount
      ] = await withDbReadRetry(
        () => Promise.all([
          prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
          prisma.attendanceRecord.findUnique({ where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } } }),
          prisma.attendanceRecord.findMany({ where: { employeeId: empId, attendanceDate: { startsWith: currentMonthPrefix } }, orderBy: { attendanceDate: "asc" } }),
          prisma.attendanceRecord.findMany({ where: { employeeId: empId }, orderBy: { attendanceDate: "desc" }, take: 7 }),
          prisma.task.findMany({ where: { employeeId: empId }, include: { project: { select: { name: true } } }, orderBy: { dueDate: "asc" } }),
          prisma.projectMember.count({ where: { employeeId: empId, project: { status: "ACTIVE" } } })
        ])
      );
      const [
        upcomingMeetings,
        leaveRows,
        pendingLeaves,
        pendingCorrections,
        pendingExpenses,
        announcements
      ] = await withDbReadRetry(
        () => Promise.all([
          prisma.meetingParticipant.findMany({
            where: { employeeId: empId, meeting: { startDatetime: { gte: today } } },
            include: { meeting: { select: { id: true, title: true, startDatetime: true, location: true } } },
            take: 5
          }),
          prisma.leaveBalance.findMany({ where: { employeeId: empId, year: currentYear } }),
          prisma.leaveRequest.count({ where: { employeeId: empId, status: "PENDING" } }),
          prisma.attendanceCorrection.count({ where: { employeeId: empId, status: "Pending" } }),
          prisma.expense.count({ where: { employeeId: empId, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
          prisma.announcement.findMany({
            where: { OR: [{ scope: { in: ["Company", "News", "Notice"] } }, ...deptId ? [{ departmentId: deptId }] : []] },
            orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
            take: 5
          })
        ])
      );
      const [
        upcomingEvents,
        notifications,
        recentActivities,
        goals,
        prefs
      ] = await withDbReadRetry(
        () => Promise.all([
          prisma.calendarEvent.findMany({
            where: { OR: [{ employeeId: empId }, { isCompanyWide: true }], startDatetime: { gte: today } },
            orderBy: { startDatetime: "asc" },
            take: 5
          }),
          prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 6 }),
          prisma.auditLog.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, action: true, entityType: true, createdAt: true } }),
          prisma.goalOkr.findMany({ where: { employeeId: empId, isDraft: false }, select: { progressPercent: true } }),
          prisma.dashboardPreference.findUnique({ where: { employeeId: empId } })
        ])
      );
      if (!profile) {
        throw new NotFoundError("Employee profile not found.");
      }
      const completionFields = [
        profile.fullName,
        profile.dob,
        profile.phone,
        profile.personalEmail,
        profile.address,
        profile.emergencyContactName,
        profile.emergencyContactPhone,
        profile.workLocation
      ];
      const profileCompletion = Math.round(completionFields.filter((v) => Boolean(v && v.trim())).length / completionFields.length * 100);
      const now = /* @__PURE__ */ new Date();
      const workSession = buildWorkSessionState(todayAttendance, now, today);
      const monthlyTotalMinutes = monthAttendance.reduce((sum, row) => sum + row.totalWorkMinutes, 0) + (workSession.active ? workSession.totalWorkMinutes : 0);
      const todaysAttendanceLabel = !todayAttendance ? "Not Checked In" : workSession.active ? `Checked In (${todayAttendance.reportedLoginTime})` : `Checked Out (${todayAttendance.reportedLogoutTime ?? todayAttendance.reportedLoginTime})`;
      const completedTasks = taskRows.filter((t) => t.status === "COMPLETED").length;
      const pendingTasks = taskRows.filter((t) => t.status !== "COMPLETED").length;
      const avgTaskProgress = taskRows.length > 0 ? Math.round(taskRows.reduce((s, t) => s + t.progressPercent, 0) / taskRows.length) : 0;
      const goalProgress = goals.length > 0 ? Math.round(goals.reduce((s, g) => s + g.progressPercent, 0) / goals.length) : avgTaskProgress;
      const totalAvailableLeaves = leaveRows.reduce((sum, row) => sum + Math.max(0, toNum(row.allocatedDays) - toNum(row.usedDays)), 0);
      const upcomingDeadlines = taskRows.filter((t) => t.status !== "COMPLETED").slice(0, 4);
      res.json({
        employee: {
          ...serializeEmployeeSelfProfile(profile),
          profileCompletion,
          currentDate: today
        },
        summaryCards: {
          todaysAttendance: todaysAttendanceLabel,
          todaysWorkingMinutes: workSession.active ? workSession.totalWorkMinutes : todayAttendance?.totalWorkMinutes ?? 0,
          monthlyWorkingMinutes: monthlyTotalMinutes,
          pendingTasks,
          completedTasks,
          activeProjects: activeProjectsCount,
          upcomingMeetings: upcomingMeetings.length,
          leaveBalanceDays: totalAvailableLeaves,
          pendingApprovals: pendingLeaves + pendingCorrections + pendingExpenses,
          monthlyPerformanceProgress: goalProgress,
          upcomingDeadlinesCount: upcomingDeadlines.length,
          latestAnnouncementsCount: announcements.length
        },
        charts: {
          attendanceSeries: recentAttendanceDesc.slice().reverse().map((r) => ({
            date: r.attendanceDate.slice(5),
            hours: Number((r.totalWorkMinutes / 60).toFixed(1)),
            overtimeHours: Number((r.overtimeMinutes / 60).toFixed(1))
          })),
          taskDistribution: {
            completed: completedTasks,
            inProgress: taskRows.filter((t) => t.status === "IN_PROGRESS").length,
            pending: taskRows.filter((t) => ["NEW", "ACCEPTED", "ON_HOLD"].includes(t.status)).length,
            overdue: taskRows.filter((t) => t.status === "OVERDUE").length
          }
        },
        widgets: {
          upcomingCalendar: upcomingEvents.map((ev) => ({
            id: ev.id,
            title: ev.title,
            event_type: ev.eventType,
            start_datetime: ev.startDatetime,
            location: ev.location
          })),
          upcomingMeetings: upcomingMeetings.map((mp) => ({
            id: mp.meeting.id,
            title: mp.meeting.title,
            start_datetime: mp.meeting.startDatetime,
            location: mp.meeting.location,
            rsvp_status: mp.rsvpStatus
          })),
          priorityTasks: upcomingDeadlines.map((t) => ({
            id: t.id,
            task_code: t.taskCode,
            title: t.title,
            due_date: toIsoDate(t.dueDate),
            priority: fromPrismaEnum(t.priority),
            status: fromPrismaEnum(t.status),
            progress_percent: t.progressPercent,
            project_name: t.project?.name ?? null
          })),
          announcements: announcements.map((a) => ({
            id: a.id,
            title: a.title,
            body: a.body,
            scope: a.scope,
            author_name: a.authorName,
            is_pinned: a.isPinned ? 1 : 0,
            published_at: a.publishedAt.toISOString()
          })),
          notifications: notifications.map(serializeNotification),
          recentActivities: recentActivities.map((a) => ({
            id: a.id,
            action: a.action,
            entity_type: a.entityType,
            created_at: a.createdAt.toISOString()
          }))
        },
        workSession,
        preferences: {
          hiddenWidgets: Array.isArray(prefs?.hiddenWidgetsJson) ? prefs.hiddenWidgetsJson : [],
          pinnedShortcuts: Array.isArray(prefs?.pinnedShortcutsJson) ? prefs.pinnedShortcutsJson : ["attendance", "tasks", "leave", "payroll"]
        }
      });
    } catch (err) {
      next(err);
    }
  });
  router.put("/preferences", validateBody(PreferencesBodySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { hiddenWidgets, pinnedShortcuts } = req.body;
      await prisma.dashboardPreference.upsert({
        where: { employeeId: empId },
        create: { employeeId: empId, hiddenWidgetsJson: hiddenWidgets, pinnedShortcutsJson: pinnedShortcuts },
        update: { hiddenWidgetsJson: hiddenWidgets, pinnedShortcutsJson: pinnedShortcuts }
      });
      res.json({ hiddenWidgets, pinnedShortcuts });
    } catch (err) {
      next(err);
    }
  });
  router.get("/search", validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { q, category } = req.query;
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const results = [];
      if (category === "all" || category === "tasks") {
        const tasks = await prisma.task.findMany({
          where: { employeeId: empId, OR: [{ title: { contains: q, mode: "insensitive" } }, { taskCode: { contains: q, mode: "insensitive" } }] },
          take: 8,
          select: { id: true, taskCode: true, title: true, status: true }
        });
        for (const t of tasks) {
          results.push({ id: `task-${t.id}`, category: "Tasks", title: `${t.taskCode}: ${t.title}`, subtitle: `Status: ${fromPrismaEnum(t.status)}`, module: "tasks" });
        }
      }
      if (category === "all" || category === "projects") {
        const members = await prisma.projectMember.findMany({
          where: { employeeId: empId, project: { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } },
          take: 6,
          include: { project: { select: { id: true, code: true, name: true, status: true } } }
        });
        for (const pm of members) {
          results.push({ id: `prj-${pm.project.id}`, category: "Projects", title: `${pm.project.code}: ${pm.project.name}`, subtitle: `Status: ${fromPrismaEnum(pm.project.status)}`, module: "projects" });
        }
      }
      if (category === "all" || category === "documents") {
        const docs = await prisma.document.findMany({
          where: { OR: [{ employeeId: empId }, { scope: "Company" }], title: { contains: q, mode: "insensitive" } },
          take: 6,
          select: { id: true, title: true, category: true }
        });
        for (const d of docs) {
          results.push({ id: `doc-${d.id}`, category: "Documents", title: d.title, subtitle: d.category, module: "documents" });
        }
      }
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const profile = await prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } });
      if (!profile) throw new NotFoundError("Employee profile not found.");
      res.json({ profile: serializeEmployeeSelfProfile(profile) });
    } catch (err) {
      next(err);
    }
  });
  router.put("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      for (const key of Object.keys(req.body ?? {})) {
        if (RESTRICTED_HR_FIELDS.has(key)) {
          throw new ForbiddenError(`Security Policy: Official field '${key}' is controlled by HR and cannot be modified by employees.`);
        }
      }
      const schema = z9.object({
        phone: z9.string().trim().max(40).optional().default(""),
        personalEmail: z9.string().trim().max(255).optional().default(""),
        address: z9.string().trim().max(500).optional().default(""),
        emergencyContactName: z9.string().trim().max(160).optional().default(""),
        emergencyContactPhone: z9.string().trim().max(40).optional().default(""),
        emergencyContactRelation: z9.string().trim().max(80).optional().default(""),
        avatarUrl: z9.string().trim().max(500).optional().default(""),
        privacyShowPhone: z9.boolean().optional().default(false),
        privacyShowEmail: z9.boolean().optional().default(true)
      });
      const body = schema.parse(req.body);
      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id: empId },
          data: body,
          include: { department: { select: { name: true, code: true } } }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "PROFILE_SELF_SERVICE_UPDATED",
          entityType: "employee",
          entityId: empId,
          details: { updatedFields: ["phone", "personalEmail", "address", "emergencyContact", "privacy"] },
          ipAddress: req.ip
        });
        return emp;
      });
      res.json({ profile: serializeEmployeeSelfProfile(updated), message: "Permitted personal and emergency contact details updated." });
    } catch (err) {
      next(err);
    }
  });
  router.use("/attendance", createEmployeeAttendanceRouter(prisma, authMiddleware));
  router.use("/", createEmployeeWorkflowRouter(prisma, authMiddleware));
  router.get("/tasks", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const tasks = await prisma.task.findMany({
        where: { employeeId: empId },
        include: { project: { select: { name: true } }, department: { select: { name: true } }, comments: { orderBy: { createdAt: "desc" } } },
        orderBy: { dueDate: "asc" }
      });
      res.json({
        tasks: tasks.map((t) => ({ ...t, project_name: t.project?.name ?? null, department_name: t.department.name, status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority), due_date: toIsoDate(t.dueDate), progress_percent: t.progressPercent }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/projects", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const memberships = await prisma.projectMember.findMany({
        where: { employeeId: empId },
        include: { project: { include: { department: { select: { name: true } }, milestones: true, discussions: { orderBy: { createdAt: "desc" }, take: 20 } } } }
      });
      res.json({
        projects: memberships.map((pm) => ({ ...pm.project, role_in_project: pm.roleInProject, department_name: pm.project.department.name, status: fromPrismaEnum(pm.project.status) }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/work-reports", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const reports = await prisma.workReport.findMany({ where: { employeeId: empId }, orderBy: { submittedAt: "desc" } });
      res.json({ reports });
    } catch (err) {
      next(err);
    }
  });
  router.get("/leaves", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const year = (/* @__PURE__ */ new Date()).getFullYear();
      const [balances, policies, applications, holidays] = await Promise.all([
        prisma.leaveBalance.findMany({ where: { employeeId: empId, year } }),
        prisma.leavePolicy.findMany({ orderBy: { category: "asc" } }),
        prisma.leaveRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } }),
        prisma.calendarEvent.findMany({ where: { isCompanyWide: true, eventType: "Company Holiday" }, orderBy: { startDatetime: "asc" } })
      ]);
      res.json({
        balances: balances.map((b) => ({ ...b, allocated_days: toNum(b.allocatedDays), used_days: toNum(b.usedDays), pending_days: toNum(b.pendingDays) })),
        policies: policies.map((p) => ({ ...p, annual_quota: toNum(p.annualQuota) })),
        applications: applications.map((a) => ({ ...a, status: fromPrismaEnum(a.status), start_date: toIsoDate(a.startDate), end_date: toIsoDate(a.endDate), total_days: toNum(a.totalDays) })),
        holidays
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/calendar", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [events, leaves, tasks] = await Promise.all([
        prisma.calendarEvent.findMany({ where: { OR: [{ employeeId: empId }, { isCompanyWide: true }] }, orderBy: { startDatetime: "asc" } }),
        prisma.leaveRequest.findMany({ where: { employeeId: empId }, select: { id: true, category: true, startDate: true, endDate: true, status: true } }),
        prisma.task.findMany({ where: { employeeId: empId }, select: { id: true, taskCode: true, title: true, dueDate: true, status: true } })
      ]);
      res.json({ events, leaves, tasks });
    } catch (err) {
      next(err);
    }
  });
  router.get("/meetings", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.meetingParticipant.findMany({
        where: { employeeId: empId },
        include: { meeting: true },
        orderBy: { meeting: { startDatetime: "asc" } }
      });
      res.json({ meetings: rows.map((mp) => ({ ...mp.meeting, rsvp_status: mp.rsvpStatus })) });
    } catch (err) {
      next(err);
    }
  });
  router.get("/payroll", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [payslips, taxDeclarations, queries] = await Promise.all([
        prisma.payrollRecord.findMany({ where: { employeeId: empId }, orderBy: [{ payYear: "desc" }, { payMonth: "desc" }] }),
        prisma.taxDeclaration.findMany({ where: { employeeId: empId }, orderBy: { submittedAt: "desc" } }),
        prisma.payrollQuery.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({
        payslips: payslips.map((p) => ({ ...p, basic_salary: toNum(p.basicSalary), hra: toNum(p.hra), net_salary: toNum(p.netSalary), payment_status: p.paymentStatus, payslip_number: p.payslipNumber })),
        taxDeclarations,
        queries
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/payroll/:id/payslip-document", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const record = await prisma.payrollRecord.findUnique({
        where: { id },
        include: { employee: { select: { fullName: true, employeeCode: true, designation: true } } }
      });
      if (!record) throw new NotFoundError("Payslip record not found.");
      if (record.employeeId !== empId) {
        throw new ForbiddenError("Forbidden: You are not authorized to access another employee payslip.");
      }
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${escapeHtml(record.payslipNumber)}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL \u2014 PAYSLIP</h1>
        <p><strong>Employee:</strong> ${escapeHtml(record.employee.fullName)} (${escapeHtml(record.employee.employeeCode)}) \u2014 ${escapeHtml(record.employee.designation)}</p>
        <p><strong>Period:</strong> ${record.payMonth}/${record.payYear} | <strong>Payslip:</strong> ${escapeHtml(record.payslipNumber)}</p>
        <table><tr><th>Component</th><th>Amount</th></tr>
        <tr><td>Basic Salary</td><td>$${toNum(record.basicSalary).toFixed(2)}</td></tr>
        <tr><td>HRA</td><td>$${toNum(record.hra).toFixed(2)}</td></tr>
        <tr><td>Other Allowances</td><td>$${toNum(record.otherAllowances).toFixed(2)}</td></tr>
        <tr><td>Deductions & Tax</td><td>-$${(toNum(record.deductions) + toNum(record.taxDeducted)).toFixed(2)}</td></tr>
        <tr><th>Net Pay</th><th>$${toNum(record.netSalary).toFixed(2)}</th></tr>
        </table></body></html>`;
      sendSafeExport(res, { format: "html", filenameBase: sanitizeExportFilename(`payslip-${record.payslipNumber}`, "html"), content: html });
    } catch (err) {
      next(err);
    }
  });
  router.get("/expenses", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [expenses, projects] = await Promise.all([
        prisma.expense.findMany({ where: { employeeId: empId }, include: { project: { select: { name: true } } }, orderBy: { expenseDate: "desc" } }),
        prisma.projectMember.findMany({ where: { employeeId: empId }, include: { project: { select: { id: true, name: true } } } })
      ]);
      res.json({
        expenses: expenses.map((e) => ({ ...e, amount: toNum(e.amount), status: fromPrismaEnum(e.status), expense_date: toIsoDate(e.expenseDate), project_name: e.project?.name ?? null })),
        projects: projects.map((p) => p.project)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/expenses/export", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const expenses = await prisma.expense.findMany({ where: { employeeId: empId }, orderBy: { expenseDate: "desc" } });
      const csv = buildSafeCsv(
        ["Date", "Category", "Amount", "Currency", "Status", "Description"],
        expenses.map((e) => [toIsoDate(e.expenseDate), e.category, toNum(e.amount), e.currency, fromPrismaEnum(e.status), e.description])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bright-grid-expenses", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/travel", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const requests = await prisma.travelRequest.findMany({ where: { employeeId: empId }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" } });
      res.json({ requests: requests.map((r) => ({ ...r, estimated_budget: toNum(r.estimatedBudget), project_name: r.project?.name ?? null })) });
    } catch (err) {
      next(err);
    }
  });
  router.get("/announcements", async (req, res, next) => {
    try {
      const deptId = req.userAuth.departmentId;
      const scopeFilter = String(req.query.scope ?? "All");
      const rows = await prisma.announcement.findMany({
        where: {
          AND: [
            { OR: [{ scope: { in: ["Company", "News", "Notice"] } }, ...deptId ? [{ departmentId: deptId }] : []] },
            ...scopeFilter !== "All" ? [{ scope: scopeFilter }] : []
          ]
        },
        include: { department: { select: { name: true } } },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }]
      });
      res.json({ announcements: rows.map((a) => ({ ...a, department_name: a.department?.name ?? null, is_pinned: a.isPinned ? 1 : 0 })) });
    } catch (err) {
      next(err);
    }
  });
  router.get("/messages", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const deptId = req.userAuth.departmentId;
      const [messages, recipients] = await Promise.all([
        prisma.message.findMany({
          where: {
            OR: [
              { senderEmployeeId: empId },
              { recipientEmployeeId: empId },
              ...deptId ? [{ departmentId: deptId, recipientEmployeeId: null }] : []
            ]
          },
          include: {
            sender: { select: { fullName: true, designation: true } },
            recipient: { select: { fullName: true } }
          },
          orderBy: { createdAt: "desc" }
        }),
        prisma.employee.findMany({
          where: { id: { not: empId } },
          include: { department: { select: { name: true } } },
          orderBy: { fullName: "asc" }
        })
      ]);
      res.json({
        messages: messages.map((m) => ({
          ...m,
          sender_name: m.sender.fullName,
          sender_designation: m.sender.designation,
          recipient_name: m.recipient?.fullName ?? null,
          is_read: m.isRead ? 1 : 0
        })),
        recipients: recipients.map((r) => ({ id: r.id, full_name: r.fullName, designation: r.designation, department_name: r.department.name }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/directory", validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q, department, page, limit } = req.query;
      const whereClause = {
        ...department && department !== "All" ? { department: { name: department } } : {},
        ...q ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { designation: { contains: q, mode: "insensitive" } },
            { department: { name: { contains: q, mode: "insensitive" } } }
          ]
        } : {}
      };
      const [total, rows] = await Promise.all([
        prisma.employee.count({ where: whereClause }),
        prisma.employee.findMany({
          where: whereClause,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { fullName: "asc" },
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            designation: true,
            workEmail: true,
            phone: true,
            workLocation: true,
            reportingManagerName: true,
            privacyShowPhone: true,
            privacyShowEmail: true,
            department: { select: { name: true } }
          }
        })
      ]);
      res.json({
        employees: rows.map((r) => ({
          id: r.id,
          employeeCode: r.employeeCode,
          fullName: r.fullName,
          designation: r.designation,
          departmentName: r.department.name,
          workLocation: r.workLocation,
          reportingManagerName: r.reportingManagerName,
          officialEmail: r.privacyShowEmail ? r.workEmail : "Hidden by privacy settings",
          officialPhone: r.privacyShowPhone ? r.phone : "Private"
        })),
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/documents", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const documents = await prisma.document.findMany({
        where: { OR: [{ employeeId: empId }, { scope: "Company" }] },
        orderBy: { uploadedAt: "desc" }
      });
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });
  router.get("/documents/:id/download", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const doc = await prisma.document.findUnique({ where: { id } });
      if (!doc || doc.scope === "Personal" && doc.employeeId !== empId) {
        throw new ForbiddenError("Forbidden: you are not authorized to access this document.");
      }
      sendSafeExport(res, {
        format: "txt",
        filenameBase: sanitizeExportFilename(doc.fileName, "txt"),
        content: `BRIGHT GRID GLOBAL \u2014 DOCUMENT
Title: ${doc.title}
Category: ${doc.category}
Scope: ${doc.scope}
Version: ${doc.version}`
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/performance", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [goals, reviews] = await Promise.all([
        prisma.goalOkr.findMany({ where: { employeeId: empId }, orderBy: { deadline: "asc" } }),
        prisma.performanceReview.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({ goals, reviews });
    } catch (err) {
      next(err);
    }
  });
  router.get("/learning", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [courses, enrollments, skills, mentorshipRequests] = await Promise.all([
        prisma.course.findMany({ orderBy: { title: "asc" } }),
        prisma.employeeLearning.findMany({ where: { employeeId: empId }, include: { course: true } }),
        prisma.employeeSkill.findMany({ where: { employeeId: empId } }),
        prisma.mentorshipRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({ courses, enrollments, skills, mentorshipRequests });
    } catch (err) {
      next(err);
    }
  });
  router.get("/recognition", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const awards = await prisma.recognition.findMany({ where: { employeeId: empId }, orderBy: { awardedDate: "desc" } });
      res.json({ awards });
    } catch (err) {
      next(err);
    }
  });
  router.get("/assets", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [assets, requests] = await Promise.all([
        prisma.companyAsset.findMany({ where: { employeeId: empId }, orderBy: { issueDate: "desc" } }),
        prisma.assetRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({ assets, requests });
    } catch (err) {
      next(err);
    }
  });
  router.get("/it-requests", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const tickets = await prisma.itRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } });
      res.json({ tickets });
    } catch (err) {
      next(err);
    }
  });
  router.get("/lifecycle", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [onboarding, offboarding] = await Promise.all([
        prisma.onboardingItem.findMany({ where: { employeeId: empId }, orderBy: { id: "asc" } }),
        prisma.offboardingRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({ onboarding, offboarding });
    } catch (err) {
      next(err);
    }
  });
  router.get("/surveys", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [surveys, myResponses, wellbeing] = await Promise.all([
        prisma.survey.findMany({ where: { isActive: true } }),
        prisma.surveyResponse.findMany({ where: { employeeId: empId } }),
        prisma.wellbeingResource.findMany()
      ]);
      res.json({ surveys, myResponses, wellbeing });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [rows, preferences] = await Promise.all([
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 }),
        prisma.notificationPreference.findUnique({ where: { employeeId: empId } })
      ]);
      res.json({ notifications: rows.map(serializeNotification), preferences });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({ where: id === "all" ? { employeeId: empId } : { id, employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.post("/notifications/mark-all-read", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      await prisma.notification.updateMany({ where: { employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.put("/notifications/preferences", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const preferences = await prisma.notificationPreference.upsert({
        where: { employeeId: empId },
        create: {
          employeeId: empId,
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts),
          payrollAlerts: Boolean(req.body?.payrollAlerts)
        },
        update: {
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts),
          payrollAlerts: Boolean(req.body?.payrollAlerts)
        }
      });
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  });
  router.get("/support", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [tickets, replies] = await Promise.all([
        prisma.supportTicket.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" } }),
        prisma.supportTicketReply.findMany({ where: { ticket: { employeeId: empId } }, orderBy: { createdAt: "asc" } })
      ]);
      res.json({ tickets, replies });
    } catch (err) {
      next(err);
    }
  });
  router.get("/planner", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const notes = await prisma.personalNote.findMany({ where: { employeeId: empId }, orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }] });
      res.json({ notes });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/financeRoutes.ts
import crypto7 from "node:crypto";
import { Router as Router8 } from "express";
import { z as z10 } from "zod";
var PAYROLL_TRANSITIONS = {
  Draft: ["Calculated"],
  Calculated: ["Under Review"],
  "Under Review": ["Approved"],
  Approved: ["Payment Processing"],
  "Payment Processing": ["Paid"],
  Paid: []
};
var CreatePayrollCycleSchema = z10.object({
  payMonth: z10.coerce.number().int().min(1).max(12),
  payYear: z10.coerce.number().int().min(2020).max(2100)
});
var UpdateSalarySchema = z10.object({
  basicSalary: z10.coerce.number().min(0),
  hra: z10.coerce.number().min(0).optional().default(0),
  otherAllowances: z10.coerce.number().min(0).optional().default(0),
  standardDeductions: z10.coerce.number().min(0).optional().default(0),
  taxRatePercent: z10.coerce.number().min(0).max(100).optional().default(10),
  bonusAnnual: z10.coerce.number().min(0).optional().default(0),
  revisionNote: z10.string().trim().max(500).optional().default("Updated by Finance")
});
var ReviewExpenseSchema = z10.object({
  decision: z10.enum(["Under Review", "Approved", "Rejected", "Paid"]).default("Approved"),
  rejectionReason: z10.string().trim().max(500).optional().default("")
});
var CreatePaymentSchema = z10.object({
  paymentType: z10.string().trim().min(2).max(60).optional().default("Vendor Payout"),
  payeeName: z10.string().trim().min(2).max(160),
  amountUsd: z10.coerce.number().positive(),
  relatedEntityId: uuidSchema.optional()
});
var UpdateBudgetSchema = z10.object({
  annualBudgetUsd: z10.coerce.number().min(0)
});
var ReviewBudgetRequestSchema = z10.object({
  decision: z10.enum(["Approved", "Rejected"]).default("Approved")
});
var CreateVendorSchema = z10.object({
  name: z10.string().trim().min(2).max(160),
  category: z10.string().trim().max(80).optional().default("Operations"),
  contactEmail: z10.string().trim().email(),
  taxId: z10.string().trim().max(60).optional().default("")
});
var CreateInvoiceSchema = z10.object({
  invoiceType: z10.enum(["Vendor", "Customer"]).default("Customer"),
  partyName: z10.string().trim().min(2).max(160),
  subtotalUsd: z10.coerce.number().positive(),
  taxUsd: z10.coerce.number().min(0).optional().default(0),
  dueDate: z10.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vendorId: uuidSchema.optional()
});
function createFinanceRouter(prisma, authMiddleware) {
  const router = Router8();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("FINANCE"));
  router.get("/overview", requirePermission("payroll.read", "report.view"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const monthPrefix = today.slice(0, 7);
      const monthStart = /* @__PURE__ */ new Date(`${monthPrefix}-01T00:00:00Z`);
      const [
        profile,
        revEntries,
        custInvoices,
        vendorInvoices,
        empExpenses,
        monthlyExpenses,
        deptBudgets,
        pendingPayments,
        completedPayments,
        pendingPayroll,
        completedPayroll,
        outstandingInvoices,
        transactionsCount,
        upcomingObligations,
        notifications
      ] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.financeRevenueEntry.aggregate({ _sum: { amountUsd: true } }),
        prisma.financeInvoice.aggregate({ where: { invoiceType: "Customer", status: "Paid" }, _sum: { totalUsd: true } }),
        prisma.financeInvoice.aggregate({ where: { invoiceType: "Vendor", status: "Paid" }, _sum: { totalUsd: true } }),
        prisma.expense.aggregate({ where: { status: { in: ["APPROVED", "PAID"] } }, _sum: { amount: true } }),
        prisma.expense.aggregate({ where: { status: { in: ["APPROVED", "PAID"] }, expenseDate: { gte: monthStart } }, _sum: { amount: true } }),
        prisma.departmentDetail.findMany({ include: { department: { select: { name: true } } } }),
        prisma.financePayment.count({ where: { status: "Pending Confirmation" } }),
        prisma.financePayment.count({ where: { status: "Completed" } }),
        prisma.financePayrollCycle.count({ where: { status: { not: "Paid" } } }),
        prisma.financePayrollCycle.count({ where: { status: "Paid" } }),
        prisma.financeInvoice.count({ where: { status: { in: ["Unpaid", "Overdue"] } } }),
        prisma.financePayment.count(),
        prisma.financeTaxCompliance.count({ where: { status: { not: "Filed" } } }),
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 8 })
      ]);
      const totalRevenue = toNum(revEntries._sum.amountUsd) + toNum(custInvoices._sum.totalUsd);
      const totalExpenses = toNum(empExpenses._sum.amount) + toNum(vendorInvoices._sum.totalUsd);
      const totalAnnualBudget = deptBudgets.reduce((s, b) => s + toNum(b.annualBudgetUsd), 0);
      const totalUtilizedBudget = deptBudgets.reduce((s, b) => s + toNum(b.utilizedBudgetUsd), 0);
      const availableBudget = Math.max(0, totalAnnualBudget - totalUtilizedBudget);
      const budgetUtilizationPct = totalAnnualBudget > 0 ? Math.round(totalUtilizedBudget / totalAnnualBudget * 100) : 0;
      res.json({
        profile: profile ? { ...serializeEmployeeSelfProfile(profile), currentDate: today } : null,
        summaryCards: {
          totalRevenue,
          totalExpenses,
          availableBudget,
          monthlyExpenses: toNum(monthlyExpenses._sum.amount),
          pendingPayments,
          completedPayments,
          pendingSalaryProcessing: pendingPayroll,
          payrollCompleted: completedPayroll,
          outstandingInvoices,
          budgetUtilizationPct,
          financialTransactions: transactionsCount,
          upcomingObligations: upcomingObligations + outstandingInvoices
        },
        deptBudgets: deptBudgets.map((b) => ({
          department_id: b.departmentId,
          name: b.department.name,
          annual_budget_usd: toNum(b.annualBudgetUsd),
          utilized_budget_usd: toNum(b.utilizedBudgetUsd)
        })),
        notifications: notifications.map(serializeNotification)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/payroll", requirePermission("payroll.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [cycles, salaries, records, hrCoordRequests, employees] = await Promise.all([
        prisma.financePayrollCycle.findMany({ orderBy: [{ payYear: "desc" }, { payMonth: "desc" }], take: limit }),
        prisma.financeSalaryStructure.findMany({
          include: { employee: { include: { department: { select: { name: true } } } } },
          orderBy: { employee: { fullName: "asc" } },
          skip: (page - 1) * limit,
          take: limit
        }),
        prisma.payrollRecord.findMany({
          include: { employee: { select: { fullName: true, employeeCode: true } } },
          orderBy: [{ payYear: "desc" }, { payMonth: "desc" }],
          take: limit
        }),
        prisma.salaryCoordinationRequest.findMany({
          include: { employee: { select: { fullName: true } } },
          orderBy: { createdAt: "desc" },
          take: limit
        }),
        prisma.employee.findMany({ orderBy: { fullName: "asc" }, select: { id: true, employeeCode: true, fullName: true } })
      ]);
      res.json({
        cycles: cycles.map((c) => ({
          ...c,
          cycle_code: c.cycleCode,
          pay_month: c.payMonth,
          pay_year: c.payYear,
          total_gross_usd: toNum(c.totalGrossUsd),
          total_net_usd: toNum(c.totalNetUsd),
          approved_by: c.approvedBy,
          payment_reference: c.paymentReference
        })),
        salaries: salaries.map((s) => ({
          employee_id: s.employeeId,
          employee_code: s.employee.employeeCode,
          full_name: s.employee.fullName,
          designation: s.employee.designation,
          department_name: s.employee.department.name,
          basic_salary: toNum(s.basicSalary),
          hra: toNum(s.hra),
          other_allowances: toNum(s.otherAllowances),
          standard_deductions: toNum(s.standardDeductions),
          tax_rate_percent: toNum(s.taxRatePercent),
          bonus_annual: toNum(s.bonusAnnual),
          effective_date: s.effectiveDate,
          revision_note: s.revisionNote
        })),
        records: records.map((r) => ({
          id: r.id,
          employee_id: r.employeeId,
          full_name: r.employee.fullName,
          employee_code: r.employee.employeeCode,
          pay_month: r.payMonth,
          pay_year: r.payYear,
          net_salary: toNum(r.netSalary),
          payment_status: r.paymentStatus,
          payment_date: r.paymentDate,
          payslip_number: r.payslipNumber
        })),
        hrCoordRequests: hrCoordRequests.map((reqRow) => ({
          id: reqRow.id,
          employee_id: reqRow.employeeId,
          employee_name: reqRow.employee.fullName,
          change_type: reqRow.changeType,
          proposed_amount: toNum(reqRow.proposedAmount),
          effective_date: reqRow.effectiveDate,
          justification: reqRow.justification,
          finance_status: reqRow.financeStatus
        })),
        employees: employees.map((e) => ({ id: e.id, employee_code: e.employeeCode, full_name: e.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/payroll/cycles", requirePermission("payroll.manage"), validateBody(CreatePayrollCycleSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { payMonth, payYear } = req.body;
      const existing = await prisma.financePayrollCycle.findUnique({
        where: { payMonth_payYear: { payMonth, payYear } },
        select: { id: true }
      });
      if (existing) {
        throw new ConflictError(`Payroll cycle for ${payMonth}/${payYear} already exists (duplicate prevented).`);
      }
      const structures = await prisma.financeSalaryStructure.findMany();
      const totals = structures.reduce(
        (acc, s) => {
          const gross = toNum(s.basicSalary) + toNum(s.hra) + toNum(s.otherAllowances);
          const tax = Number((gross * toNum(s.taxRatePercent) / 100).toFixed(2));
          const net = Number((gross - toNum(s.standardDeductions) - tax).toFixed(2));
          acc.gross += gross;
          acc.net += net;
          return acc;
        },
        { gross: 0, net: 0 }
      );
      const cycleCode = `PAY-${payYear}-${String(payMonth).padStart(2, "0")}`;
      const cycle = await prisma.$transaction(async (tx) => {
        const created = await tx.financePayrollCycle.create({
          data: {
            cycleCode,
            payMonth,
            payYear,
            status: "Calculated",
            totalGrossUsd: totals.gross,
            totalNetUsd: totals.net
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "FIN_PAYROLL_CYCLE_CREATED",
          entityType: "finance_payroll_cycle",
          entityId: created.id,
          details: { cycleCode, payMonth, payYear },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({ cycle });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/payroll/cycles/:id/advance", requirePermission("payroll.manage"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const targetStatus = req.body?.status ? String(req.body.status).trim() : void 0;
      const cycle = await prisma.financePayrollCycle.findUnique({ where: { id } });
      if (!cycle) {
        throw new NotFoundError("Payroll cycle not found.");
      }
      const allowed = PAYROLL_TRANSITIONS[cycle.status] ?? [];
      const nextStatus = targetStatus ?? allowed[0];
      if (!nextStatus || !allowed.includes(nextStatus)) {
        throw new ValidationError(`Invalid payroll workflow transition from ${cycle.status}. Allowed: ${allowed.join(", ") || "None"}.`);
      }
      const updated = await prisma.$transaction(async (tx) => {
        const paymentRef = nextStatus === "Paid" ? `BGG-PAY-${cycle.cycleCode}-${Date.now().toString().slice(-4)}` : cycle.paymentReference;
        const nextCycle = await tx.financePayrollCycle.update({
          where: { id },
          data: {
            status: nextStatus,
            approvedBy: nextStatus === "Approved" ? req.userAuth.fullName : cycle.approvedBy,
            paymentReference: paymentRef
          }
        });
        if (nextStatus === "Paid") {
          const structures = await tx.financeSalaryStructure.findMany({ include: { employee: { select: { fullName: true } } } });
          const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
          for (const s of structures) {
            const gross = toNum(s.basicSalary) + toNum(s.hra) + toNum(s.otherAllowances);
            const tax = Number((gross * toNum(s.taxRatePercent) / 100).toFixed(2));
            const net = Number((gross - toNum(s.standardDeductions) - tax).toFixed(2));
            const payslipNum = `PSL-${cycle.payYear}-${String(cycle.payMonth).padStart(2, "0")}-${s.employeeId.slice(0, 6).toUpperCase()}`;
            await tx.payrollRecord.upsert({
              where: { employeeId_payMonth_payYear: { employeeId: s.employeeId, payMonth: cycle.payMonth, payYear: cycle.payYear } },
              create: {
                employeeId: s.employeeId,
                payMonth: cycle.payMonth,
                payYear: cycle.payYear,
                basicSalary: s.basicSalary,
                hra: s.hra,
                otherAllowances: s.otherAllowances,
                incentives: 0,
                deductions: s.standardDeductions,
                taxDeducted: tax,
                netSalary: net,
                paymentDate: today,
                paymentStatus: "Paid",
                payslipNumber: payslipNum,
                revisionNote: `Disbursed via ${cycle.cycleCode}`
              },
              update: {
                paymentStatus: "Paid",
                paymentDate: today,
                revisionNote: `Disbursed via ${cycle.cycleCode}`
              }
            });
          }
          await tx.financePayment.create({
            data: {
              paymentRef: `PMT-${cycle.cycleCode}`,
              paymentType: "Payroll Batch",
              payeeName: `All Employees (${cycle.cycleCode})`,
              relatedEntityId: id,
              amountUsd: cycle.totalNetUsd,
              status: "Completed",
              confirmedBy: req.userAuth.fullName,
              paymentDate: today
            }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: `FIN_PAYROLL_${nextStatus.toUpperCase().replace(/\s+/g, "_")}`,
          entityType: "finance_payroll_cycle",
          entityId: id,
          details: { from: cycle.status, to: nextStatus },
          ipAddress: req.ip
        });
        return nextCycle;
      });
      res.json({ cycle: updated });
    } catch (err) {
      next(err);
    }
  });
  router.put("/salaries/:employeeId", requirePermission("payroll.manage"), validateParams(EmployeeIdParamSchema), validateBody(UpdateSalarySchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { employeeId } = req.params;
      const body = req.body;
      const target = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
      if (!target) {
        throw new NotFoundError("Employee not found.");
      }
      const salary = await prisma.$transaction(async (tx) => {
        const upserted = await tx.financeSalaryStructure.upsert({
          where: { employeeId },
          create: {
            employeeId,
            basicSalary: body.basicSalary,
            hra: body.hra,
            otherAllowances: body.otherAllowances,
            standardDeductions: body.standardDeductions,
            taxRatePercent: body.taxRatePercent,
            bonusAnnual: body.bonusAnnual,
            effectiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
            revisionNote: body.revisionNote
          },
          update: {
            basicSalary: body.basicSalary,
            hra: body.hra,
            otherAllowances: body.otherAllowances,
            standardDeductions: body.standardDeductions,
            taxRatePercent: body.taxRatePercent,
            bonusAnnual: body.bonusAnnual,
            effectiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
            revisionNote: body.revisionNote
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: "FIN_SALARY_UPDATED",
          entityType: "finance_salary_structure",
          entityId: employeeId,
          details: { basicSalary: body.basicSalary },
          ipAddress: req.ip
        });
        return upserted;
      });
      res.json({ salary });
    } catch (err) {
      next(err);
    }
  });
  router.get("/expenses", requirePermission("expense.manage"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [total, expenses] = await Promise.all([
        prisma.expense.count(),
        prisma.expense.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: "desc" },
          include: { employee: { include: { department: { select: { name: true } } } } }
        })
      ]);
      res.json({
        expenses: expenses.map((ex) => ({
          id: ex.id,
          employee_id: ex.employeeId,
          employee_name: ex.employee.fullName,
          employee_code: ex.employee.employeeCode,
          department_name: ex.employee.department.name,
          category: ex.category,
          amount: toNum(ex.amount),
          currency: ex.currency,
          description: ex.description,
          expense_date: toIsoDate(ex.expenseDate),
          status: fromPrismaEnum(ex.status),
          rejection_reason: ex.rejectionReason
        })),
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/expenses/:id/review", requirePermission("expense.manage"), validateParams(UuidParamSchema), validateBody(ReviewExpenseSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params;
      const { decision, rejectionReason } = req.body;
      const existing = await prisma.expense.findUnique({ where: { id }, include: { employee: { select: { fullName: true } } } });
      if (!existing) {
        throw new NotFoundError("Expense claim not found.");
      }
      if (existing.status === "PAID") {
        throw new ConflictError("Expense reimbursement has already been completed.");
      }
      const nextStatus = decision.toUpperCase().replace(/\s+/g, "_");
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const updated = await prisma.$transaction(async (tx) => {
        const exp = await tx.expense.update({
          where: { id },
          data: {
            status: nextStatus,
            approvedBy: nextStatus === "REJECTED" ? existing.approvedBy : req.userAuth.fullName,
            rejectionReason: nextStatus === "REJECTED" ? rejectionReason : "",
            reimbursementDate: nextStatus === "PAID" ? /* @__PURE__ */ new Date() : existing.reimbursementDate
          }
        });
        if (nextStatus === "PAID") {
          await tx.financePayment.create({
            data: {
              paymentRef: `PMT-EXP-${id.slice(0, 8).toUpperCase()}`,
              paymentType: "Expense Reimbursement",
              payeeName: existing.employee.fullName,
              relatedEntityId: id,
              amountUsd: existing.amount,
              status: "Completed",
              confirmedBy: req.userAuth.fullName,
              paymentDate: today
            }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: `FIN_EXPENSE_${nextStatus}`,
          entityType: "expense",
          entityId: id,
          details: { decision, rejectionReason },
          ipAddress: req.ip
        });
        return exp;
      });
      res.json({ expense: updated });
    } catch (err) {
      next(err);
    }
  });
  router.get("/payments", requirePermission("payroll.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [total, payments] = await Promise.all([
        prisma.financePayment.count(),
        prisma.financePayment.findMany({ skip: (page - 1) * limit, take: limit, orderBy: { createdAt: "desc" } })
      ]);
      res.json({
        payments: payments.map((p) => ({
          id: p.id,
          payment_ref: p.paymentRef,
          payment_type: p.paymentType,
          payee_name: p.payeeName,
          amount_usd: toNum(p.amountUsd),
          status: p.status,
          confirmed_by: p.confirmedBy,
          payment_date: p.paymentDate
        })),
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/payments", requirePermission("payroll.manage"), validateBody(CreatePaymentSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const body = req.body;
      const ref = `PMT-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto7.randomInt(1e3, 9999)}`;
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const payment = await prisma.$transaction(async (tx) => {
        const created = await tx.financePayment.create({
          data: {
            paymentRef: ref,
            paymentType: body.paymentType,
            payeeName: body.payeeName,
            relatedEntityId: body.relatedEntityId ?? null,
            amountUsd: body.amountUsd,
            status: "Completed",
            confirmedBy: req.userAuth.fullName,
            paymentDate: today
          }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: "FIN_PAYMENT_EXECUTED",
          entityType: "finance_payment",
          entityId: created.id,
          details: { ref, amountUsd: body.amountUsd },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({ payment });
    } catch (err) {
      next(err);
    }
  });
  router.get("/budgets", requirePermission("payroll.read"), async (_req, res, next) => {
    try {
      const [departments, requests] = await Promise.all([
        prisma.department.findMany({ include: { departmentDetail: true }, orderBy: { name: "asc" } }),
        prisma.departmentBudgetRequest.findMany({
          include: { department: { select: { name: true } }, manager: { select: { fullName: true } } },
          orderBy: { createdAt: "desc" }
        })
      ]);
      res.json({
        departments: departments.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd)
        })),
        requests: requests.map((r) => ({
          ...r,
          department_name: r.department.name,
          manager_name: r.manager.fullName,
          amount_usd: toNum(r.amountUsd)
        }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.put("/budgets/:departmentId", requirePermission("payroll.manage"), validateParams(z10.object({ departmentId: uuidSchema })), validateBody(UpdateBudgetSchema), async (req, res, next) => {
    try {
      const { departmentId } = req.params;
      const { annualBudgetUsd } = req.body;
      const dept = await prisma.department.findUnique({ where: { id: departmentId }, select: { id: true } });
      if (!dept) {
        throw new NotFoundError("Department not found.");
      }
      await prisma.departmentDetail.upsert({
        where: { departmentId },
        create: { departmentId, annualBudgetUsd, utilizedBudgetUsd: 0, status: "Active" },
        update: { annualBudgetUsd }
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.post("/budgets/requests/:id/review", requirePermission("payroll.manage"), validateParams(UuidParamSchema), validateBody(ReviewBudgetRequestSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const { decision } = req.body;
      const reqRow = await prisma.departmentBudgetRequest.findUnique({ where: { id } });
      if (!reqRow) {
        throw new NotFoundError("Budget request not found.");
      }
      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.departmentBudgetRequest.update({ where: { id }, data: { status: decision } });
        if (decision === "Approved") {
          await tx.departmentDetail.updateMany({
            where: { departmentId: reqRow.departmentId },
            data: { annualBudgetUsd: { increment: reqRow.amountUsd } }
          });
        }
        return resRow;
      });
      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  });
  router.get("/invoices-vendors", requirePermission("report.view"), async (_req, res, next) => {
    try {
      const [vendors, invoices, taxCompliance] = await Promise.all([
        prisma.financeVendor.findMany({ orderBy: { name: "asc" } }),
        prisma.financeInvoice.findMany({ orderBy: { issueDate: "desc" } }),
        prisma.financeTaxCompliance.findMany({ orderBy: { dueDate: "asc" } })
      ]);
      res.json({
        vendors,
        invoices: invoices.map((i) => ({ ...i, subtotal_usd: toNum(i.subtotalUsd), tax_usd: toNum(i.taxUsd), total_usd: toNum(i.totalUsd) })),
        taxCompliance: taxCompliance.map((t) => ({ ...t, estimated_amount_usd: toNum(t.estimatedAmountUsd) }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/vendors", requirePermission("expense.manage"), validateBody(CreateVendorSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const vendorCode = `VND-${crypto7.randomInt(100, 9999)}`;
      const vendor = await prisma.financeVendor.create({
        data: { vendorCode, name: body.name, category: body.category, contactEmail: body.contactEmail, taxId: body.taxId, status: "Active" }
      });
      res.status(201).json({ vendor });
    } catch (err) {
      next(err);
    }
  });
  router.post("/invoices", requirePermission("expense.manage"), validateBody(CreateInvoiceSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const invoiceNumber = `INV-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto7.randomInt(1e3, 9999)}`;
      const invoice = await prisma.financeInvoice.create({
        data: {
          invoiceNumber,
          invoiceType: body.invoiceType,
          partyName: body.partyName,
          vendorId: body.vendorId ?? null,
          issueDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
          dueDate: body.dueDate,
          subtotalUsd: body.subtotalUsd,
          taxUsd: body.taxUsd,
          totalUsd: body.subtotalUsd + body.taxUsd,
          status: "Unpaid"
        }
      });
      res.status(201).json({ invoice });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/export", requirePermission("report.view"), async (req, res, next) => {
    try {
      const kind = String(req.query.kind ?? "Monthly Financial Report");
      const format = validateExportFormat(req.query.format ?? "csv");
      const payments = await prisma.financePayment.findMany({ orderBy: { paymentDate: "desc" } });
      if (format === "html") {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL \u2014 ${escapeHtml(kind)}</h1>
          <p>Generated by Finance: ${escapeHtml(req.userAuth.fullName)}</p>
          <table><tr><th>Ref</th><th>Type</th><th>Payee</th><th>Amount (USD)</th><th>Status</th><th>Date</th></tr>
          ${payments.map((p) => `<tr><td>${escapeHtml(p.paymentRef)}</td><td>${escapeHtml(p.paymentType)}</td><td>${escapeHtml(p.payeeName)}</td><td>$${toNum(p.amountUsd).toFixed(2)}</td><td>${escapeHtml(p.status)}</td><td>${escapeHtml(p.paymentDate)}</td></tr>`).join("")}
          </table></body></html>`;
        sendSafeExport(res, { format: "html", filenameBase: "bgg-finance-report", content: html });
        return;
      }
      const csv = buildSafeCsv(
        ["Reference", "Type", "Payee", "AmountUSD", "Status", "Date"],
        payments.map((p) => [p.paymentRef, p.paymentType, p.payeeName, toNum(p.amountUsd), p.status, p.paymentDate])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bgg-finance-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 });
      res.json({ notifications: rows.map(serializeNotification) });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({
        where: id === "all" ? { employeeId: empId } : { id, employeeId: empId },
        data: { isRead: true }
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const profile = await prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } });
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/hrRoutes.ts
import crypto8 from "node:crypto";
import { Router as Router9 } from "express";
import { z as z11 } from "zod";
var CANDIDATE_STATUSES = [
  "Applied",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
  "Offer Sent",
  "Offer Accepted"
];
var CreateJobSchema = z11.object({
  title: z11.string().trim().min(2).max(160),
  departmentId: uuidSchema,
  description: z11.string().trim().min(2).max(2e3),
  requirements: z11.string().trim().max(2e3).optional().default(""),
  employmentType: z11.string().trim().max(80).optional().default("Full-Time Permanent"),
  location: z11.string().trim().max(120).optional().default("Headquarters"),
  openingsCount: z11.coerce.number().int().min(1).max(100).optional().default(1)
});
var CreateCandidateSchema = z11.object({
  jobId: uuidSchema,
  fullName: z11.string().trim().min(2).max(160),
  email: z11.string().trim().email(),
  phone: z11.string().trim().max(40).optional().default(""),
  resumeRef: z11.string().trim().max(200).optional().default("resume.pdf"),
  experienceYears: z11.coerce.number().min(0).max(60).optional().default(2)
});
var PatchCandidateSchema = z11.object({
  status: z11.enum(CANDIDATE_STATUSES),
  interviewDate: z11.string().trim().max(40).optional(),
  interviewFeedback: z11.string().trim().max(1e3).optional(),
  offerSalaryProposed: z11.coerce.number().min(0).optional()
});
var UpdateHrEmployeeSchema = z11.object({
  designation: z11.string().trim().min(1).max(120).optional(),
  grade: z11.string().trim().min(1).max(32).optional(),
  employmentStatus: z11.string().trim().min(1).max(40).optional(),
  departmentId: uuidSchema.optional(),
  workLocation: z11.string().trim().min(1).max(120).optional(),
  isUnderProbation: z11.boolean().optional(),
  probationEndDate: z11.string().trim().max(32).nullable().optional()
});
var CreateOnboardingSchema = z11.object({
  employeeId: uuidSchema,
  title: z11.string().trim().min(2).max(200),
  category: z11.string().trim().max(80).optional().default("Joining Formalities")
});
var PatchOffboardingSchema = z11.object({
  status: z11.string().trim().min(2).max(60).optional().default("In Progress"),
  assetReturnStatus: z11.string().trim().min(2).max(60).optional().default("Verified Returned"),
  exitInterviewDate: z11.string().trim().max(32).nullable().optional()
});
var ReviewCorrectionSchema = z11.object({
  decision: z11.enum(["Approved", "Rejected"]),
  remarks: z11.string().trim().max(500).optional().default("")
});
var CreateLeavePolicySchema = z11.object({
  category: z11.string().trim().min(2).max(80),
  annualQuota: z11.coerce.number().positive().max(365),
  description: z11.string().trim().max(500).optional().default("")
});
var ReviewLeaveSchema = z11.object({
  decision: z11.enum(["Approved", "Rejected", "Forward to Manager"]),
  comments: z11.string().trim().max(500).optional().default("")
});
var CreatePayrollCoordSchema = z11.object({
  employeeId: uuidSchema,
  changeType: z11.string().trim().max(120).optional().default("Annual Appraisal Revision"),
  proposedAmount: z11.coerce.number().positive(),
  effectiveDate: z11.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  justification: z11.string().trim().min(2).max(1e3)
});
var ALLOWED_EMP_STATUSES = /* @__PURE__ */ new Set(["ACTIVE", "PROBATION", "ON_LEAVE", "RESIGNED", "TERMINATED"]);
function createHrRouter(prisma, authMiddleware, supabaseGateway) {
  const router = Router9();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("HR"));
  router.post("/payroll/execute-payment", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Salary calculation and payment execution are controlled exclusively by Finance."));
  });
  router.put("/payroll/:id", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: HR cannot directly alter Finance payroll calculation records. Submit a coordination request instead."));
  });
  router.get("/overview", requirePermission("employee.read", "report.view"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const todayDate = /* @__PURE__ */ new Date(`${today}T00:00:00Z`);
      const ninetyDaysAgo = new Date(Date.now() - 90 * 864e5);
      const currentMonth = today.slice(5, 7);
      const [
        hrProfile,
        employees,
        departments,
        onLeaveRows,
        pendingLeaves,
        openJobs,
        candidates,
        underProbation,
        pendingOnboarding,
        pendingOffboarding,
        upcomingEvents,
        notifications
      ] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.employee.findMany({ select: { id: true, departmentId: true, employmentStatus: true, joiningDate: true, dob: true } }),
        prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
        prisma.leaveRequest.findMany({
          where: { status: "APPROVED", startDate: { lte: todayDate }, endDate: { gte: todayDate } },
          distinct: ["employeeId"],
          select: { employeeId: true }
        }),
        prisma.leaveRequest.count({ where: { status: "PENDING" } }),
        prisma.jobOpening.count({ where: { status: "Open" } }),
        prisma.candidate.findMany({ select: { status: true } }),
        prisma.employeeProbationRecord.count({ where: { isUnderProbation: true } }),
        prisma.onboardingItem.count({ where: { isCompleted: false } }),
        prisma.offboardingRequest.count({ where: { status: { not: "Completed" } } }),
        prisma.calendarEvent.count({ where: { startDatetime: { gte: today } } }),
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 8 })
      ]);
      const deptCounts = /* @__PURE__ */ new Map();
      for (const e of employees) {
        deptCounts.set(e.departmentId, (deptCounts.get(e.departmentId) ?? 0) + 1);
      }
      const candCounts = /* @__PURE__ */ new Map();
      for (const c of candidates) {
        candCounts.set(c.status, (candCounts.get(c.status) ?? 0) + 1);
      }
      res.json({
        hrProfile: hrProfile ? { ...serializeEmployeeSelfProfile(hrProfile), currentDate: today } : null,
        summaryCards: {
          totalEmployees: employees.length,
          activeEmployees: employees.filter((e) => e.employmentStatus === "ACTIVE").length,
          newJoiners: employees.filter((e) => e.joiningDate >= ninetyDaysAgo).length,
          employeesOnLeave: onLeaveRows.length,
          pendingLeaveRequests: pendingLeaves,
          openJobPositions: openJobs,
          totalApplicants: candidates.length,
          candidatesInInterview: candCounts.get("Interview Scheduled") ?? 0,
          employeesUnderProbation: underProbation,
          upcomingBirthdays: employees.filter((e) => e.dob && e.dob.slice(5, 7) === currentMonth).length,
          pendingHrTasks: pendingOnboarding + pendingOffboarding,
          upcomingEvents
        },
        charts: {
          deptHeadcount: departments.map((d) => ({ name: d.name, count: deptCounts.get(d.id) ?? 0 })).sort((a, b) => b.count - a.count),
          pipeline: CANDIDATE_STATUSES.map((st) => ({ status: st, count: candCounts.get(st) ?? 0 }))
        },
        notifications: notifications.map(serializeNotification)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/search", requirePermission("employee.read"), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q } = req.query;
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const [employees, jobs, candidates] = await Promise.all([
        prisma.employee.findMany({
          where: { OR: [{ fullName: { contains: q, mode: "insensitive" } }, { employeeCode: { contains: q, mode: "insensitive" } }, { designation: { contains: q, mode: "insensitive" } }] },
          take: 6,
          select: { id: true, fullName: true, employeeCode: true, designation: true }
        }),
        prisma.jobOpening.findMany({
          where: { OR: [{ title: { contains: q, mode: "insensitive" } }, { jobCode: { contains: q, mode: "insensitive" } }] },
          take: 5,
          select: { id: true, title: true, status: true }
        }),
        prisma.candidate.findMany({
          where: { OR: [{ fullName: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] },
          take: 5,
          select: { id: true, fullName: true, status: true }
        })
      ]);
      res.json({
        results: [
          ...employees.map((e) => ({ kind: "Employee", title: e.fullName, subtitle: `${e.employeeCode} \u2022 ${e.designation}`, module: "employees" })),
          ...jobs.map((j) => ({ kind: "Job Opening", title: j.title, subtitle: j.status, module: "recruitment" })),
          ...candidates.map((c) => ({ kind: "Candidate", title: c.fullName, subtitle: c.status, module: "recruitment" }))
        ]
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/recruitment", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const [jobs, candidates, departments] = await Promise.all([
        prisma.jobOpening.findMany({ include: { department: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.candidate.findMany({ include: { job: { select: { title: true, jobCode: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } })
      ]);
      res.json({
        jobs: jobs.map((j) => ({ ...j, department_name: j.department.name })),
        candidates: candidates.map((c) => ({ ...c, job_title: c.job.title, job_code: c.job.jobCode, experience_years: toNum(c.experienceYears), offer_salary_proposed: c.offerSalaryProposed ? toNum(c.offerSalaryProposed) : null })),
        departments
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/recruitment/jobs", requirePermission("employee.update"), validateBody(CreateJobSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const dept = await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } });
      if (!dept) throw new NotFoundError("Department not found.");
      const job = await prisma.jobOpening.create({
        data: {
          jobCode: `JOB-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto8.randomInt(100, 9999)}`,
          title: body.title,
          departmentId: body.departmentId,
          description: body.description,
          requirements: body.requirements,
          employmentType: body.employmentType,
          location: body.location,
          openingsCount: body.openingsCount,
          status: "Open",
          createdByEmployeeId: empId
        }
      });
      res.status(201).json({ job });
    } catch (err) {
      next(err);
    }
  });
  router.post("/recruitment/candidates", requirePermission("employee.update"), validateBody(CreateCandidateSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const job = await prisma.jobOpening.findUnique({ where: { id: body.jobId }, select: { id: true } });
      if (!job) throw new NotFoundError("Job opening not found.");
      const candidate = await prisma.candidate.create({
        data: {
          jobId: body.jobId,
          fullName: body.fullName,
          email: body.email,
          phone: body.phone,
          resumeRef: body.resumeRef,
          experienceYears: body.experienceYears,
          status: "Applied"
        }
      });
      res.status(201).json({ candidate });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/recruitment/candidates/:id", requirePermission("employee.update"), validateParams(UuidParamSchema), validateBody(PatchCandidateSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const existing = await prisma.candidate.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Candidate not found.");
      const offerLetterRef = body.status === "Offer Sent" || body.status === "Offer Accepted" ? `BGG-OFFER-${id.slice(0, 8).toUpperCase()}` : existing.offerLetterRef;
      const candidate = await prisma.candidate.update({
        where: { id },
        data: {
          status: body.status,
          interviewDate: body.interviewDate ?? existing.interviewDate,
          interviewFeedback: body.interviewFeedback ?? existing.interviewFeedback,
          offerSalaryProposed: body.offerSalaryProposed ?? existing.offerSalaryProposed,
          offerLetterRef
        }
      });
      res.json({ candidate });
    } catch (err) {
      next(err);
    }
  });
  router.get("/employees", requirePermission("employee.read"), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q, department, page, limit } = req.query;
      const whereClause = {
        ...department && department !== "All" ? { department: { name: department } } : {},
        ...q ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { employeeCode: { contains: q, mode: "insensitive" } },
            { designation: { contains: q, mode: "insensitive" } }
          ]
        } : {}
      };
      const [total, employees, departments] = await Promise.all([
        prisma.employee.count({ where: whereClause }),
        prisma.employee.findMany({
          where: whereClause,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { fullName: "asc" },
          include: {
            department: { select: { name: true } },
            probationRecord: true,
            teamMemberships: {
              take: 1,
              include: { team: { include: { leaderEmployee: { select: { fullName: true } } } } }
            }
          }
        }),
        prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } })
      ]);
      res.json({
        employees: employees.map((e) => ({
          id: e.id,
          employee_code: e.employeeCode,
          full_name: e.fullName,
          dob: e.dob,
          phone: e.phone,
          personal_email: e.personalEmail,
          work_email: e.workEmail,
          address: e.address,
          emergency_contact_name: e.emergencyContactName,
          emergency_contact_phone: e.emergencyContactPhone,
          emergency_contact_relation: e.emergencyContactRelation,
          department_id: e.departmentId,
          designation: e.designation,
          employment_type: e.employmentType,
          joining_date: toIsoDate(e.joiningDate),
          reporting_manager_name: e.reportingManagerName,
          work_location: e.workLocation,
          grade: e.grade,
          employment_status: fromPrismaEnum(e.employmentStatus),
          work_experience_years: toNum(e.workExperienceYears),
          department_name: e.department.name,
          team_name: e.teamMemberships[0]?.team.name ?? null,
          team_leader_name: e.teamMemberships[0]?.team.leaderEmployee.fullName ?? null,
          is_under_probation: e.probationRecord?.isUnderProbation ? 1 : 0,
          probation_end_date: e.probationRecord?.probationEndDate ?? null
        })),
        departments,
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/employees/:id", requirePermission("employee.read"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const [employee, documents, history] = await Promise.all([
        prisma.employee.findUnique({
          where: { id },
          include: { department: { select: { name: true, code: true } }, probationRecord: true }
        }),
        prisma.document.findMany({ where: { employeeId: id, scope: "Personal" }, orderBy: { uploadedAt: "desc" } }),
        prisma.designationHistory.findMany({ where: { employeeId: id }, orderBy: { effectiveDate: "desc" } })
      ]);
      if (!employee) throw new NotFoundError("Employee not found.");
      res.json({
        employee: {
          ...serializeEmployeeSelfProfile(employee),
          is_under_probation: employee.probationRecord?.isUnderProbation ? 1 : 0,
          probation_end_date: employee.probationRecord?.probationEndDate ?? null
        },
        documents,
        history
      });
    } catch (err) {
      next(err);
    }
  });
  router.put("/employees/:id", requirePermission("employee.update"), validateParams(UuidParamSchema), validateBody(UpdateHrEmployeeSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params;
      const body = req.body;
      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { user: { include: { userRoles: { include: { role: { select: { name: true, isPrivileged: true } } } } } } }
      });
      if (!existing) throw new NotFoundError("Employee not found.");
      const targetIsPrivileged = existing.user.userRoles.some((ur) => ur.role.isPrivileged || ur.role.name === "ADMIN" || ur.role.name === "CEO");
      if (targetIsPrivileged && body.employmentStatus !== void 0) {
        throw new ForbiddenError("Forbidden: HR cannot alter employment status of privileged ADMIN or CEO accounts.");
      }
      const nextStatus = body.employmentStatus ? toPrismaEnum(body.employmentStatus) : existing.employmentStatus;
      if (!ALLOWED_EMP_STATUSES.has(nextStatus)) {
        throw new ValidationError("Invalid employment status.");
      }
      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: {
            designation: body.designation ?? existing.designation,
            grade: body.grade ?? existing.grade,
            employmentStatus: nextStatus,
            departmentId: body.departmentId ?? existing.departmentId,
            workLocation: body.workLocation ?? existing.workLocation
          },
          include: { department: { select: { name: true, code: true } } }
        });
        if (body.designation && body.designation !== existing.designation || body.grade && body.grade !== existing.grade) {
          await tx.designationHistory.create({
            data: {
              employeeId: id,
              previousDesignation: existing.designation,
              newDesignation: body.designation ?? existing.designation,
              previousGrade: existing.grade,
              newGrade: body.grade ?? existing.grade,
              effectiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
              approvedBy: req.userAuth.fullName,
              notes: "Updated by HR Administration"
            }
          });
        }
        if (body.isUnderProbation !== void 0) {
          await tx.employeeProbationRecord.upsert({
            where: { employeeId: id },
            create: {
              employeeId: id,
              isUnderProbation: body.isUnderProbation,
              probationEndDate: body.probationEndDate ?? null,
              reviewStatus: "Updated by HR"
            },
            update: {
              isUnderProbation: body.isUnderProbation,
              probationEndDate: body.probationEndDate ?? null
            }
          });
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: "HR_EMPLOYEE_RECORD_UPDATED",
          entityType: "employee",
          entityId: id,
          details: { designation: emp.designation, grade: emp.grade, employmentStatus: emp.employmentStatus },
          ipAddress: req.ip
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });
  router.post("/employees", requirePermission("employee.create"), validateBody(ProvisionEmployeeSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const provisioned = await provisionEmployeeAccount(prisma, req.userAuth, body, req.ip || "127.0.0.1", {
        supabaseGateway
      });
      res.status(201).json(provisioned);
    } catch (err) {
      next(err);
    }
  });
  router.patch("/employees/:id/status", requirePermission("employee.update"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params;
      const nextStatus = parseEmploymentStatus(String(req.body?.employmentStatus ?? ""));
      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { user: { include: { userRoles: { include: { role: { select: { name: true, isPrivileged: true } } } } } } }
      });
      if (!existing) throw new NotFoundError("Employee not found.");
      const targetIsPrivileged = existing.user.userRoles.some((ur) => ur.role.isPrivileged || ur.role.name === "ADMIN" || ur.role.name === "CEO");
      if (targetIsPrivileged) {
        throw new ForbiddenError("Forbidden: HR cannot alter employment status of privileged ADMIN or CEO accounts.");
      }
      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: { employmentStatus: nextStatus },
          include: { department: { select: { name: true, code: true } } }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: "HR_EMPLOYEE_STATUS_UPDATED",
          entityType: "employee",
          entityId: id,
          details: { from: existing.employmentStatus, to: nextStatus },
          ipAddress: req.ip
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/employees/:id/department", requirePermission("employee.update"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params;
      const departmentId = uuidSchema.parse(req.body?.departmentId);
      const [existing, dept] = await Promise.all([
        prisma.employee.findUnique({ where: { id }, select: { id: true, departmentId: true } }),
        prisma.department.findUnique({ where: { id: departmentId }, select: { id: true, name: true } })
      ]);
      if (!existing) throw new NotFoundError("Employee not found.");
      if (!dept) throw new NotFoundError("Target department not found.");
      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: { departmentId },
          include: { department: { select: { name: true, code: true } } }
        });
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: actorEmpId,
          action: "HR_EMPLOYEE_DEPARTMENT_TRANSFERRED",
          entityType: "employee",
          entityId: id,
          details: { fromDepartmentId: existing.departmentId, toDepartmentId: departmentId },
          ipAddress: req.ip
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });
  router.get("/employees/:id/history", requirePermission("employee.read"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const exists = await prisma.employee.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundError("Employee not found.");
      const [designationHistory, auditLogs] = await Promise.all([
        prisma.designationHistory.findMany({ where: { employeeId: id }, orderBy: { effectiveDate: "desc" } }),
        prisma.auditLog.findMany({ where: { OR: [{ employeeId: id }, { entityType: "employee", entityId: id }] }, orderBy: { createdAt: "desc" }, take: 30 })
      ]);
      res.json({ designationHistory, auditLogs });
    } catch (err) {
      next(err);
    }
  });
  router.get("/departments", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const departments = await prisma.department.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { employees: true, teams: true } } }
      });
      res.json({ departments });
    } catch (err) {
      next(err);
    }
  });
  router.get("/lifecycle", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const [onboarding, offboarding] = await Promise.all([
        prisma.onboardingItem.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { id: "desc" } }),
        prisma.offboardingRequest.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({
        onboarding: onboarding.map((o) => ({ ...o, employee_name: o.employee.fullName, employee_code: o.employee.employeeCode, is_completed: o.isCompleted ? 1 : 0 })),
        offboarding: offboarding.map((o) => ({ ...o, employee_name: o.employee.fullName, employee_code: o.employee.employeeCode }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/lifecycle/onboarding", requirePermission("employee.update"), validateBody(CreateOnboardingSchema), async (req, res, next) => {
    try {
      const body = req.body;
      const item = await prisma.onboardingItem.create({
        data: { employeeId: body.employeeId, title: body.title, category: body.category, isCompleted: false }
      });
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/lifecycle/offboarding/:id", requirePermission("employee.update"), validateParams(UuidParamSchema), validateBody(PatchOffboardingSchema), async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const existing = await prisma.offboardingRequest.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Offboarding request not found.");
      const offboarding = await prisma.offboardingRequest.update({
        where: { id },
        data: {
          status: body.status,
          assetReturnStatus: body.assetReturnStatus,
          exitInterviewDate: body.exitInterviewDate ?? existing.exitInterviewDate
        }
      });
      res.json({ offboarding });
    } catch (err) {
      next(err);
    }
  });
  router.get("/attendance", requirePermission("attendance.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [records, corrections, auditLogs] = await Promise.all([
        prisma.attendanceRecord.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { attendanceDate: "desc" },
          include: { employee: { include: { department: { select: { name: true } } } } }
        }),
        prisma.attendanceCorrection.findMany({
          orderBy: { createdAt: "desc" },
          take: limit,
          include: { employee: { select: { fullName: true, employeeCode: true } }, attendance: { select: { reportedLoginTime: true, reportedLogoutTime: true } } }
        }),
        prisma.attendanceAuditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 30,
          include: { employee: { select: { fullName: true } } }
        })
      ]);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      res.json({
        records: records.map((r) => serializeAttendanceRecord(r, today)),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        auditLogs: auditLogs.map((a) => ({ ...a, employee_name: a.employee.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/attendance/corrections/:id/review", requirePermission("attendance.read"), validateParams(UuidParamSchema), validateBody(ReviewCorrectionSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const { decision, remarks } = req.body;
      const corr = await prisma.attendanceCorrection.findUnique({ where: { id } });
      if (!corr) throw new NotFoundError("Correction request not found.");
      if (corr.employeeId === empId) {
        throw new ForbiddenError("Forbidden: HR cannot approve their own attendance corrections.");
      }
      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.attendanceCorrection.update({
          where: { id },
          data: { status: decision, approverName: `${req.userAuth.fullName} (HR: ${remarks || decision})`, reviewedAt: /* @__PURE__ */ new Date() }
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: corr.attendanceId,
            employeeId: corr.employeeId,
            action: `HR_CORRECTION_${decision.toUpperCase()}`,
            previousDataJson: { originalPreserved: true },
            newDataJson: { decision, remarks },
            actorUserId: req.userAuth.userId
          }
        });
        return resRow;
      });
      res.json({ correction: updated });
    } catch (err) {
      next(err);
    }
  });
  router.get("/leaves", requirePermission("employee.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const [requests, policies] = await Promise.all([
        prisma.leaveRequest.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: "desc" },
          include: { employee: { include: { department: { select: { name: true } } } } }
        }),
        prisma.leavePolicy.findMany({ orderBy: { category: "asc" } })
      ]);
      res.json({
        requests: requests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, department_name: r.employee.department.name, status: fromPrismaEnum(r.status), start_date: toIsoDate(r.startDate), end_date: toIsoDate(r.endDate), total_days: toNum(r.totalDays) })),
        policies: policies.map((p) => ({ ...p, annual_quota: toNum(p.annualQuota), carry_forward_limit: toNum(p.carryForwardLimit) }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/leaves/policies", requirePermission("leave.approve"), validateBody(CreateLeavePolicySchema), async (req, res, next) => {
    try {
      const body = req.body;
      await prisma.leavePolicy.upsert({
        where: { category: body.category },
        create: { category: body.category, annualQuota: body.annualQuota, description: body.description, carryForwardLimit: 0, requiresDocument: false },
        update: { annualQuota: body.annualQuota, description: body.description }
      });
      const policies = await prisma.leavePolicy.findMany({ orderBy: { category: "asc" } });
      res.json({ policies });
    } catch (err) {
      next(err);
    }
  });
  router.post("/leaves/:id/review", requirePermission("leave.approve"), validateParams(UuidParamSchema), validateBody(ReviewLeaveSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const { decision, comments } = req.body;
      const leave = await prisma.leaveRequest.findUnique({ where: { id } });
      if (!leave) throw new NotFoundError("Leave application not found.");
      if (leave.employeeId === empId) {
        throw new ForbiddenError("Forbidden: HR cannot approve their own leave requests.");
      }
      const year = (/* @__PURE__ */ new Date()).getFullYear();
      const updated = await prisma.$transaction(async (tx) => {
        if (decision === "Forward to Manager") {
          return tx.leaveRequest.update({
            where: { id },
            data: { approverRole: "Reporting Manager Review", decisionNotes: `Forwarded to Manager by HR (${req.userAuth.fullName}): ${comments}` }
          });
        }
        const nextStatus = decision === "Approved" ? "APPROVED" : "REJECTED";
        const resRow = await tx.leaveRequest.update({
          where: { id },
          data: { status: nextStatus, approverName: req.userAuth.fullName, approverRole: "HR Administration", decisionNotes: comments || decision }
        });
        if (leave.status === "PENDING") {
          const bal = await tx.leaveBalance.findFirst({ where: { employeeId: leave.employeeId, year, category: leave.category } });
          if (bal) {
            const nextPending = Math.max(0, toNum(bal.pendingDays) - toNum(leave.totalDays));
            const nextUsed = decision === "Approved" ? toNum(bal.usedDays) + toNum(leave.totalDays) : toNum(bal.usedDays);
            await tx.leaveBalance.update({
              where: { id: bal.id },
              data: { pendingDays: nextPending, usedDays: nextUsed }
            });
          }
        }
        return resRow;
      });
      res.json({ application: updated });
    } catch (err) {
      next(err);
    }
  });
  router.get("/payroll-coordination", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const [coordinationRequests, payslipStatus, payrollQueries] = await Promise.all([
        prisma.salaryCoordinationRequest.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.payrollRecord.findMany({
          orderBy: [{ payYear: "desc" }, { payMonth: "desc" }],
          select: { id: true, payslipNumber: true, payMonth: true, payYear: true, paymentStatus: true, paymentDate: true, employee: { select: { fullName: true, employeeCode: true } } }
        }),
        prisma.payrollQuery.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({
        coordinationRequests: coordinationRequests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, proposed_amount: toNum(r.proposedAmount) })),
        payslipStatus: payslipStatus.map((p) => ({ id: p.id, payslip_number: p.payslipNumber, pay_month: p.payMonth, pay_year: p.payYear, payment_status: p.paymentStatus, payment_date: p.paymentDate, employee_name: p.employee.fullName, employee_code: p.employee.employeeCode })),
        payrollQueries: payrollQueries.map((q) => ({ ...q, employee_name: q.employee.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/payroll-coordination", requirePermission("employee.update"), validateBody(CreatePayrollCoordSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const requestRow = await prisma.salaryCoordinationRequest.create({
        data: {
          employeeId: body.employeeId,
          requestedByEmployeeId: empId,
          changeType: body.changeType,
          proposedAmount: body.proposedAmount,
          effectiveDate: body.effectiveDate,
          justification: body.justification,
          financeStatus: "Pending Finance Processing"
        }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.get("/performance", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const [cycles, reviews, history] = await Promise.all([
        prisma.appraisalCycle.findMany({ orderBy: { startDate: "desc" } }),
        prisma.performanceReview.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.designationHistory.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { effectiveDate: "desc" } })
      ]);
      res.json({
        cycles,
        reviews: reviews.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode })),
        history: history.map((h) => ({ ...h, employee_name: h.employee.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/performance/cycles", requirePermission("employee.update"), async (req, res, next) => {
    try {
      const schema = z11.object({
        title: z11.string().trim().min(2).max(160),
        cyclePeriod: z11.string().trim().min(2).max(80),
        startDate: z11.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z11.string().regex(/^\d{4}-\d{2}-\d{2}$/)
      });
      const parsed = schema.parse(req.body);
      const cycle = await prisma.appraisalCycle.create({ data: { ...parsed, status: "Active" } });
      res.status(201).json({ cycle });
    } catch (err) {
      next(err);
    }
  });
  router.get("/training", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const [courses, enrollments, skills] = await Promise.all([
        prisma.course.findMany({ orderBy: { title: "asc" } }),
        prisma.employeeLearning.findMany({ include: { employee: { select: { fullName: true } }, course: { select: { title: true } } } }),
        prisma.employeeSkill.findMany({ include: { employee: { select: { fullName: true } } } })
      ]);
      res.json({
        courses: courses.map((c) => ({ ...c, duration_hours: toNum(c.durationHours) })),
        enrollments: enrollments.map((e) => ({ ...e, employee_name: e.employee.fullName, course_title: e.course.title })),
        skills: skills.map((s) => ({ ...s, employee_name: s.employee.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/training/courses", requirePermission("employee.update"), async (req, res, next) => {
    try {
      const schema = z11.object({
        title: z11.string().trim().min(2).max(160),
        category: z11.string().trim().max(80).optional().default("Compliance & HR"),
        trainingType: z11.string().trim().max(80).optional().default("Self-Paced"),
        durationHours: z11.coerce.number().positive().optional().default(4),
        provider: z11.string().trim().max(120).optional().default("Bright Grid Academy")
      });
      const parsed = schema.parse(req.body);
      const course = await prisma.course.create({ data: { ...parsed, isAssigned: true } });
      res.status(201).json({ course });
    } catch (err) {
      next(err);
    }
  });
  router.get("/documents", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const documents = await prisma.document.findMany({
        include: { employee: { select: { fullName: true } } },
        orderBy: { uploadedAt: "desc" }
      });
      res.json({ documents: documents.map((d) => ({ ...d, employee_name: d.employee?.fullName ?? null })) });
    } catch (err) {
      next(err);
    }
  });
  router.post("/documents", requirePermission("employee.update"), async (req, res, next) => {
    try {
      const schema = z11.object({
        title: z11.string().trim().min(2).max(200),
        category: z11.string().trim().max(80).optional().default("HR Policy"),
        scope: z11.enum(["Company", "Personal"]).optional().default("Company"),
        fileName: z11.string().trim().min(3).max(200),
        requiresAck: z11.boolean().optional().default(true),
        employeeId: uuidSchema.nullable().optional()
      });
      const parsed = schema.parse(req.body);
      const document = await prisma.document.create({
        data: {
          employeeId: parsed.scope === "Company" ? null : parsed.employeeId ?? null,
          title: parsed.title,
          category: parsed.category,
          scope: parsed.scope,
          fileName: parsed.fileName,
          version: "1.0",
          requiresAck: parsed.requiresAck
        }
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });
  router.get("/engagement", requirePermission("employee.read"), async (_req, res, next) => {
    try {
      const [surveys, announcements, events, recognitions] = await Promise.all([
        prisma.survey.findMany({ orderBy: { title: "asc" } }),
        prisma.announcement.findMany({ orderBy: { publishedAt: "desc" }, take: 20 }),
        prisma.calendarEvent.findMany({ where: { isCompanyWide: true }, orderBy: { startDatetime: "asc" }, take: 20 }),
        prisma.recognition.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { awardedDate: "desc" }, take: 20 })
      ]);
      res.json({
        surveys,
        announcements,
        events,
        recognitions: recognitions.map((r) => ({ ...r, employee_name: r.employee.fullName }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/engagement/announcements", requirePermission("employee.update"), async (req, res, next) => {
    try {
      const schema = z11.object({
        title: z11.string().trim().min(2).max(200),
        body: z11.string().trim().min(2).max(3e3),
        scope: z11.enum(["Company", "News", "Notice"]).optional().default("Company")
      });
      const parsed = schema.parse(req.body);
      const announcement = await prisma.announcement.create({
        data: { ...parsed, authorName: `${req.userAuth.fullName} (HR)`, isPinned: false }
      });
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  });
  router.post("/engagement/surveys", requirePermission("employee.update"), async (req, res, next) => {
    try {
      const schema = z11.object({
        title: z11.string().trim().min(2).max(200),
        category: z11.string().trim().max(80).optional().default("Engagement"),
        description: z11.string().trim().max(2e3).optional().default(""),
        isAnonymous: z11.boolean().optional().default(true)
      });
      const parsed = schema.parse(req.body);
      const survey = await prisma.survey.create({ data: { ...parsed, isActive: true } });
      res.status(201).json({ survey });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/export", requirePermission("report.view"), async (req, res, next) => {
    try {
      const kind = String(req.query.kind ?? "HR Workforce Report");
      const format = validateExportFormat(req.query.format ?? "csv");
      const employees = await prisma.employee.findMany({
        include: { department: { select: { name: true } } },
        orderBy: { fullName: "asc" }
      });
      if (format === "html") {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL \u2014 ${escapeHtml(kind)}</h1>
          <p>HR Export by ${escapeHtml(req.userAuth.fullName)}</p>
          <table><tr><th>Code</th><th>Name</th><th>Department</th><th>Designation</th><th>Status</th><th>Joining Date</th></tr>
          ${employees.map((e) => `<tr><td>${escapeHtml(e.employeeCode)}</td><td>${escapeHtml(e.fullName)}</td><td>${escapeHtml(e.department.name)}</td><td>${escapeHtml(e.designation)}</td><td>${escapeHtml(fromPrismaEnum(e.employmentStatus))}</td><td>${escapeHtml(toIsoDate(e.joiningDate))}</td></tr>`).join("")}
          </table></body></html>`;
        sendSafeExport(res, { format: "html", filenameBase: "bgg-hr-report", content: html });
        return;
      }
      const csv = buildSafeCsv(
        ["EmployeeCode", "FullName", "Department", "Designation", "Status", "JoiningDate"],
        employees.map((e) => [e.employeeCode, e.fullName, e.department.name, e.designation, fromPrismaEnum(e.employmentStatus), toIsoDate(e.joiningDate)])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bgg-hr-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 });
      res.json({ notifications: rows.map(serializeNotification) });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({
        where: id === "all" ? { employeeId: empId } : { id, employeeId: empId },
        data: { isRead: true }
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const profile = await prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } });
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/managerRoutes.ts
import { Router as Router11 } from "express";
import { z as z13 } from "zod";

// backend/src/routes/v1/managerWorkflowRoutes.ts
import crypto9 from "node:crypto";
import { Router as Router10 } from "express";
import { z as z12 } from "zod";
var CreateTeamSchema = z12.object({
  teamCode: z12.string().trim().min(2).max(40).optional(),
  name: z12.string().trim().min(2).max(120),
  departmentId: uuidSchema.optional(),
  leaderEmployeeId: uuidSchema,
  description: z12.string().trim().max(1e3).optional().default(""),
  canApproveAttendanceCorrections: z12.boolean().optional().default(true),
  canApproveLeaves: z12.boolean().optional().default(false)
});
var AddTeamMemberSchema = z12.object({
  employeeId: uuidSchema,
  roleInTeam: z12.string().trim().min(2).max(80).optional().default("Member"),
  weeklyCapacityHours: z12.coerce.number().min(1).max(80).optional().default(40),
  responsibilities: z12.string().trim().max(500).optional().default("")
});
var CreateProjectSchema2 = z12.object({
  name: z12.string().trim().min(2).max(180),
  code: z12.string().trim().max(40).optional(),
  description: z12.string().trim().max(2e3).optional().default(""),
  departmentId: uuidSchema.optional(),
  startDate: z12.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z12.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z12.enum(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]).optional().default("ACTIVE"),
  memberEmployeeIds: z12.array(uuidSchema).optional().default([])
});
var CreateTaskSchema = z12.object({
  employeeId: uuidSchema,
  projectId: uuidSchema.nullable().optional(),
  title: z12.string().trim().min(2).max(200),
  description: z12.string().trim().max(2e3).optional().default(""),
  priority: z12.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional().default("MEDIUM"),
  startDate: z12.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z12.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDeliverables: z12.string().trim().max(1e3).optional().default("")
});
var ReviewDecisionSchema = z12.object({
  decision: z12.enum(["Approved", "Rejected"]),
  comments: z12.string().trim().max(1e3).optional().default("")
});
var FeedbackSchema = z12.object({
  departmentId: uuidSchema.optional(),
  feedbackType: z12.string().trim().min(2).max(60).optional().default("Performance Feedback"),
  title: z12.string().trim().min(2).max(180),
  content: z12.string().trim().min(2).max(2e3)
});
var BudgetRequestSchema = z12.object({
  departmentId: uuidSchema.optional(),
  requestType: z12.string().trim().min(2).max(80).default("Operational Expansion"),
  title: z12.string().trim().min(2).max(180),
  amountUsd: z12.coerce.number().positive(),
  justification: z12.string().trim().min(4).max(2e3)
});
function createManagerWorkflowRouter(prisma, authMiddleware) {
  const router = Router10();
  const { requirePermission } = authMiddleware;
  function resolveDepartmentId(requested, scopeDepartmentIds) {
    if (!scopeDepartmentIds.length) {
      throw new ForbiddenError("No department is assigned to this manager account.");
    }
    const target = requested ?? scopeDepartmentIds[0];
    if (!scopeDepartmentIds.includes(target)) {
      throw new ForbiddenError("Requested department is outside your authorized manager scope.");
    }
    return target;
  }
  router.get("/teams", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const teams = await prisma.team.findMany({
        where: { departmentId: { in: scope.departmentIds } },
        include: {
          leaderEmployee: { select: { id: true, fullName: true, employeeCode: true } },
          members: { include: { employee: { select: { id: true, fullName: true, employeeCode: true, designation: true } } } }
        },
        orderBy: { name: "asc" }
      });
      res.json({ teams });
    } catch (err) {
      next(err);
    }
  });
  router.post("/teams", validateBody(CreateTeamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const body = req.body;
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const leader = await prisma.employee.findUnique({ where: { id: body.leaderEmployeeId }, select: { id: true, departmentId: true } });
      if (!leader || !scope.departmentIds.includes(leader.departmentId)) {
        throw new ForbiddenError("Selected team leader must belong to one of your assigned departments.");
      }
      const team = await prisma.team.create({
        data: {
          id: crypto9.randomUUID(),
          teamCode: body.teamCode || `TM-${crypto9.randomBytes(3).toString("hex").toUpperCase()}`,
          name: body.name,
          departmentId,
          leaderId: body.leaderEmployeeId,
          leaderEmployeeId: body.leaderEmployeeId,
          description: body.description,
          canApproveAttendanceCorrections: body.canApproveAttendanceCorrections,
          canApproveLeaves: body.canApproveLeaves
        }
      });
      res.status(201).json({ team, message: "Team created." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/teams/:id/members", validateParams(UuidParamSchema), validateBody(AddTeamMemberSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const { id: teamId } = req.params;
      const body = req.body;
      const team = await prisma.team.findUnique({ where: { id: teamId } });
      if (!team || !scope.departmentIds.includes(team.departmentId)) {
        throw new ForbiddenError("Team is outside your authorized department scope.");
      }
      if (!scope.employeeIds.includes(body.employeeId)) {
        throw new ForbiddenError("Employee is outside your authorized department scope.");
      }
      const existing = await prisma.teamMember.findFirst({ where: { teamId, employeeId: body.employeeId } });
      if (existing) throw new ConflictError("Employee is already assigned to this team.");
      const member = await prisma.teamMember.create({
        data: {
          id: crypto9.randomUUID(),
          teamId,
          employeeId: body.employeeId,
          roleInTeam: body.roleInTeam,
          weeklyCapacityHours: body.weeklyCapacityHours,
          responsibilities: body.responsibilities
        }
      });
      res.status(201).json({ member, message: "Employee assigned to team." });
    } catch (err) {
      next(err);
    }
  });
  router.put("/department", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z12.object({
        departmentId: uuidSchema.optional(),
        mission: z12.string().trim().max(1500).optional(),
        status: z12.string().trim().max(60).optional()
      });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const detail = await prisma.departmentDetail.upsert({
        where: { departmentId },
        create: {
          departmentId,
          mission: body.mission ?? "",
          targetsJson: [],
          status: body.status ?? "Active",
          annualBudgetUsd: 0,
          utilizedBudgetUsd: 0
        },
        update: {
          ...body.mission !== void 0 ? { mission: body.mission } : {},
          ...body.status !== void 0 ? { status: body.status } : {}
        }
      });
      res.json({ departmentDetail: detail, message: "Department details updated." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/team-leaders/:id/feedback", validateParams(UuidParamSchema), validateBody(FeedbackSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const { id: tlId } = req.params;
      const body = req.body;
      if (!scope.teamLeaderIds.includes(tlId)) {
        throw new ForbiddenError("Selected team leader is outside your authorized scope.");
      }
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const feedback = await prisma.teamLeaderFeedback.create({
        data: {
          id: crypto9.randomUUID(),
          departmentId,
          teamLeaderEmployeeId: tlId,
          managerEmployeeId: empId,
          feedbackType: body.feedbackType,
          title: body.title,
          content: body.content
        }
      });
      res.status(201).json({ feedback, message: "Feedback sent to team leader." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/projects", requirePermission("project.manage"), validateBody(CreateProjectSchema2), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      if (!scope.permissions.canCreateProjects) {
        throw new ForbiddenError("You do not have permission to create departmental projects.");
      }
      const body = req.body;
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            id: crypto9.randomUUID(),
            code: body.code || `PRJ-${crypto9.randomBytes(3).toString("hex").toUpperCase()}`,
            name: body.name,
            description: body.description,
            departmentId,
            managerName: manager?.fullName ?? "Manager",
            startDate: /* @__PURE__ */ new Date(`${body.startDate}T00:00:00Z`),
            endDate: /* @__PURE__ */ new Date(`${body.endDate}T00:00:00Z`),
            status: body.status,
            progressPercent: 0
          }
        });
        for (const memberId of body.memberEmployeeIds) {
          if (scope.employeeIds.includes(memberId)) {
            await tx.projectMember.create({
              data: { id: crypto9.randomUUID(), projectId: created.id, employeeId: memberId, roleInProject: "Contributor", responsibilities: "" }
            });
          }
        }
        await writeAuditLog(tx, {
          userId: req.userAuth.userId,
          employeeId: empId,
          action: "MANAGER_PROJECT_CREATED",
          entityType: "project",
          entityId: created.id,
          details: { name: created.name, departmentId },
          ipAddress: req.ip
        });
        return created;
      });
      res.status(201).json({ project, message: "Department project created." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/tasks", requirePermission("task.assign"), validateBody(CreateTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const body = req.body;
      const assignee = await prisma.employee.findUnique({ where: { id: body.employeeId }, select: { id: true, departmentId: true } });
      if (!assignee || !scope.departmentIds.includes(assignee.departmentId)) {
        throw new ForbiddenError("Task assignee is outside your authorized department scope.");
      }
      const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const task = await prisma.$transaction(async (tx) => {
        const created = await tx.task.create({
          data: {
            id: crypto9.randomUUID(),
            taskCode: `TSK-${crypto9.randomBytes(3).toString("hex").toUpperCase()}`,
            employeeId: body.employeeId,
            projectId: body.projectId ?? null,
            departmentId: assignee.departmentId,
            title: body.title,
            description: body.description,
            assignedBy: manager?.fullName ?? "Manager",
            assignedDate: /* @__PURE__ */ new Date(`${today}T00:00:00Z`),
            startDate: /* @__PURE__ */ new Date(`${body.startDate ?? today}T00:00:00Z`),
            createdById: empId,
            priority: body.priority,
            status: "NEW",
            progressPercent: 0,
            expectedDeliverables: body.expectedDeliverables,
            managerFeedback: "",
            dueDate: /* @__PURE__ */ new Date(`${body.dueDate}T00:00:00Z`)
          }
        });
        await tx.taskAssignment.create({ data: { id: crypto9.randomUUID(), taskId: created.id, employeeId: body.employeeId } });
        await tx.taskActivityLog.create({
          data: {
            id: crypto9.randomUUID(),
            taskId: created.id,
            actorEmployeeId: empId,
            actorName: manager?.fullName ?? "Manager",
            action: "Task Assigned",
            details: body.title
          }
        });
        return created;
      });
      res.status(201).json({ task: { ...task, status: fromPrismaEnum(task.status) }, message: "Task assigned." });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/tasks/:id", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const { id } = req.params;
      const task = await prisma.task.findUnique({ where: { id } });
      if (!task || !scope.departmentIds.includes(task.departmentId)) {
        throw new ForbiddenError("Task is outside your authorized department scope.");
      }
      const schema = z12.object({
        status: z12.enum(["NEW", "TODO", "IN_PROGRESS", "ON_HOLD", "UNDER_REVIEW", "REWORK_REQUIRED", "COMPLETED", "CANCELLED"]).optional(),
        priority: z12.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
        managerFeedback: z12.string().trim().max(1500).optional()
      });
      const body = schema.parse(req.body);
      const updated = await prisma.task.update({
        where: { id },
        data: {
          ...body.status ? { status: body.status } : {},
          ...body.priority ? { priority: body.priority } : {},
          ...body.managerFeedback !== void 0 ? { managerFeedback: body.managerFeedback } : {}
        }
      });
      res.json({ task: { ...updated, status: fromPrismaEnum(updated.status) }, message: "Task updated." });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/attendance/corrections/:id/review",
    requirePermission("attendance.read"),
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedManagerScope(prisma, empId);
        if (!scope.permissions.canApproveAttendanceCorrections) {
          throw new ForbiddenError("You do not have permission to approve departmental attendance corrections.");
        }
        const { id } = req.params;
        const body = req.body;
        const correction = await prisma.attendanceCorrection.findUnique({ where: { id } });
        if (!correction) throw new NotFoundError("Attendance correction not found.");
        if (!scope.employeeIds.includes(correction.employeeId)) {
          throw new ForbiddenError("Employee is outside your authorized department scope.");
        }
        if (correction.employeeId === empId) {
          throw new ForbiddenError("Self-approval of your own attendance correction is prohibited.");
        }
        if (correction.status !== "Pending") {
          throw new ValidationError("This attendance correction has already been reviewed.");
        }
        const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
        const updated = await prisma.$transaction(async (tx) => {
          const rev = await tx.attendanceCorrection.update({
            where: { id },
            data: { status: body.decision, approverName: manager?.fullName ?? "Manager", reviewedAt: /* @__PURE__ */ new Date() }
          });
          if (body.decision === "Approved" && correction.attendanceId) {
            await tx.attendanceRecord.update({
              where: { id: correction.attendanceId },
              data: {
                ...correction.requestedLoginTime ? { reportedLoginTime: correction.requestedLoginTime } : {},
                ...correction.requestedLogoutTime ? { reportedLogoutTime: correction.requestedLogoutTime } : {}
              }
            });
          }
          await tx.attendanceAuditLog.create({
            data: {
              id: crypto9.randomUUID(),
              attendanceId: correction.attendanceId,
              employeeId: correction.employeeId,
              action: `MANAGER_CORRECTION_${body.decision.toUpperCase()}`,
              previousDataJson: { status: correction.status },
              newDataJson: { status: body.decision, comments: body.comments },
              actorUserId: req.userAuth.userId
            }
          });
          return rev;
        });
        res.json({ correction: updated, message: `Attendance correction ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    }
  );
  router.post(
    "/leaves/:id/review",
    requirePermission("leave.approve"),
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedManagerScope(prisma, empId);
        if (!scope.permissions.canApproveLeaves) {
          throw new ForbiddenError("You do not have permission to approve departmental leave requests.");
        }
        const { id } = req.params;
        const body = req.body;
        const leave = await prisma.leaveRequest.findUnique({ where: { id } });
        if (!leave) throw new NotFoundError("Leave request not found.");
        if (!scope.employeeIds.includes(leave.employeeId)) {
          throw new ForbiddenError("Employee is outside your authorized department scope.");
        }
        if (leave.employeeId === empId) {
          throw new ForbiddenError("Self-approval of your own leave request is prohibited.");
        }
        if (leave.status !== "PENDING") {
          throw new ValidationError("This leave request is no longer pending.");
        }
        const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
        const targetStatus = body.decision === "Approved" ? "APPROVED" : "REJECTED";
        const year = leave.startDate.getFullYear();
        const days = toNum(leave.totalDays);
        const updated = await prisma.$transaction(async (tx) => {
          const rev = await tx.leaveRequest.update({
            where: { id },
            data: {
              status: targetStatus,
              approverName: manager?.fullName ?? "Manager",
              approverRole: "Manager",
              decisionNotes: body.comments
            }
          });
          await tx.leaveApproval.create({
            data: {
              id: crypto9.randomUUID(),
              leaveRequestId: id,
              approverId: empId,
              decision: targetStatus,
              comments: body.comments
            }
          });
          const balance = await tx.leaveBalance.findFirst({ where: { employeeId: leave.employeeId, year, category: leave.category } });
          if (balance) {
            await tx.leaveBalance.update({
              where: { id: balance.id },
              data: {
                pendingDays: Math.max(0, toNum(balance.pendingDays) - days),
                ...targetStatus === "APPROVED" ? { usedDays: toNum(balance.usedDays) + days } : {}
              }
            });
          }
          await writeAuditLog(tx, {
            userId: req.userAuth.userId,
            employeeId: empId,
            action: `MANAGER_LEAVE_${targetStatus}`,
            entityType: "leave_application",
            entityId: id,
            details: { targetEmployeeId: leave.employeeId, days },
            ipAddress: req.ip
          });
          return rev;
        });
        res.json({ leave: { ...updated, status: fromPrismaEnum(updated.status) }, message: `Leave request ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    }
  );
  router.post("/goals", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z12.object({
        departmentId: uuidSchema.optional(),
        title: z12.string().trim().min(2).max(180),
        metricLabel: z12.string().trim().max(80).default("Completion %"),
        targetValue: z12.coerce.number().positive(),
        currentValue: z12.coerce.number().min(0).default(0),
        deadline: z12.string().regex(/^\d{4}-\d{2}-\d{2}$/)
      });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const goal = await prisma.departmentGoal.create({
        data: {
          id: crypto9.randomUUID(),
          departmentId,
          managerEmployeeId: empId,
          title: body.title,
          metricLabel: body.metricLabel,
          targetValue: body.targetValue,
          currentValue: body.currentValue,
          deadline: body.deadline,
          status: "Active"
        }
      });
      res.status(201).json({ goal, message: "Department goal created." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/communications/announcements", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z12.object({ departmentId: uuidSchema.optional(), title: z12.string().trim().min(2).max(180), body: z12.string().trim().min(2).max(3e3) });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const mgr = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const announcement = await prisma.announcement.create({
        data: {
          id: crypto9.randomUUID(),
          title: body.title,
          body: body.body,
          scope: "Department",
          departmentId,
          authorName: mgr?.fullName ?? "Department Manager",
          isPinned: false
        }
      });
      res.status(201).json({ announcement, message: "Department announcement posted." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/budget/requests", validateBody(BudgetRequestSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const body = req.body;
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const request = await prisma.departmentBudgetRequest.create({
        data: {
          id: crypto9.randomUUID(),
          departmentId,
          managerEmployeeId: empId,
          requestType: body.requestType,
          title: body.title,
          amountUsd: body.amountUsd,
          justification: body.justification,
          status: "Pending"
        }
      });
      res.status(201).json({ request, message: "Department budget request submitted." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/issues/escalate", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z12.object({
        departmentId: uuidSchema.optional(),
        issueId: uuidSchema.nullable().optional(),
        targetAuthority: z12.string().trim().min(2).max(120).default("Executive Leadership"),
        subject: z12.string().trim().min(2).max(180),
        details: z12.string().trim().min(2).max(2e3),
        priority: z12.enum(["Low", "Medium", "High", "Critical"]).default("High")
      });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const escalation = await prisma.managerEscalation.create({
        data: {
          id: crypto9.randomUUID(),
          departmentId,
          managerEmployeeId: empId,
          issueId: body.issueId ?? null,
          targetAuthority: body.targetAuthority,
          subject: body.subject,
          details: body.details,
          priority: body.priority,
          status: "Open"
        }
      });
      res.status(201).json({ escalation, message: "Escalation submitted." });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/managerRoutes.ts
var RESTRICTED_PROFILE_FIELDS = /* @__PURE__ */ new Set([
  "role",
  "designation",
  "department_id",
  "departmentId",
  "grade",
  "salary",
  "employee_code",
  "employment_type",
  "employment_status"
]);
function createManagerRouter(prisma, authMiddleware) {
  const router = Router11();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("MANAGER"));
  router.get("/payroll", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Unrestricted salary and payroll data is restricted to Employee & Finance."));
  });
  router.put("/payroll/:id", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Managers cannot modify employee payroll or salary records."));
  });
  router.post("/accounts", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Managers cannot create CEO, HR, or privileged role accounts."));
  });
  router.put("/attendance/:id", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Original attendance records are immutable. Review correction requests instead."));
  });
  router.get("/overview", requirePermission("employee.read", "report.view"), validateQuery(DateRangeQuerySchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const { range, startDate, endDate } = req.query;
      const { start, end } = resolveDateWindow(range, startDate, endDate);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const endDt = /* @__PURE__ */ new Date(`${end}T23:59:59Z`);
      const [mgrProfile, employees, projects, tasks, pendingLeaves, openIssues, attendanceRows, deptGoals, pref, notifications] = await Promise.all([
        prisma.employee.findUnique({ where: { id: mgrEmpId }, include: { department: { select: { name: true, code: true } } } }),
        scope.departmentIds.length > 0 ? prisma.employee.findMany({
          where: { departmentId: { in: scope.departmentIds }, user: { role: { in: ["employee", "team_leader"] } } },
          select: { id: true, fullName: true }
        }) : [],
        scope.departmentIds.length > 0 ? prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { teamProjects: { select: { isDelayed: true } } } }) : [],
        scope.departmentIds.length > 0 ? prisma.task.findMany({
          where: { departmentId: { in: scope.departmentIds }, assignedDate: { lte: endDt } },
          include: { tlDetail: { select: { expectedDurationHours: true } } }
        }) : [],
        scope.employeeIds.length > 0 ? prisma.leaveRequest.count({ where: { employeeId: { in: scope.employeeIds }, status: "PENDING" } }) : 0,
        scope.teamIds.length > 0 ? prisma.teamIssue.count({ where: { teamId: { in: scope.teamIds }, status: { notIn: ["Resolved", "Closed"] } } }) : 0,
        scope.employeeIds.length > 0 ? prisma.attendanceRecord.findMany({
          where: { employeeId: { in: scope.employeeIds }, attendanceDate: { gte: start, lte: end } },
          orderBy: { attendanceDate: "asc" },
          select: { attendanceDate: true, employeeId: true, totalWorkMinutes: true }
        }) : [],
        scope.departmentIds.length > 0 ? prisma.departmentGoal.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { deadline: "asc" } }) : [],
        prisma.managerPreference.findUnique({ where: { employeeId: mgrEmpId } }),
        prisma.notification.findMany({ where: { employeeId: mgrEmpId }, orderBy: { createdAt: "desc" }, take: 8 })
      ]);
      const completedTasks = tasks.filter((t) => t.status === "COMPLETED").length;
      const overdueTasks = tasks.filter((t) => t.status === "OVERDUE" || t.status !== "COMPLETED" && toIsoDate(t.dueDate) < today).length;
      const deptPerfScore = tasks.length > 0 ? Math.round(tasks.reduce((s, t) => s + t.progressPercent, 0) / tasks.length) : 0;
      const attByDate = /* @__PURE__ */ new Map();
      for (const a of attendanceRows) {
        const entry = attByDate.get(a.attendanceDate) ?? { date: a.attendanceDate, count: 0, hours: 0 };
        entry.count += 1;
        entry.hours = Number((entry.hours + a.totalWorkMinutes / 60).toFixed(1));
        attByDate.set(a.attendanceDate, entry);
      }
      const workloadDistribution = employees.map((emp) => {
        const empTasks = tasks.filter((t) => t.employeeId === emp.id && t.status !== "COMPLETED");
        const allocatedHours = empTasks.reduce((s, t) => s + toNum(t.tlDetail?.expectedDurationHours, 8), 0);
        return { employeeId: emp.id, fullName: emp.fullName, pendingTasks: empTasks.length, allocatedHours };
      });
      res.json({
        manager: mgrProfile ? { ...serializeEmployeeSelfProfile(mgrProfile), currentDate: today } : null,
        departments: scope.departments,
        permissions: scope.permissions,
        dateRange: { range, start, end },
        themeMode: pref?.themeMode ?? "light",
        summaryCards: {
          totalEmployees: employees.length,
          totalTeamLeaders: scope.teamLeaderIds.length,
          activeProjects: projects.filter((p) => ["ACTIVE", "PLANNING"].includes(p.status)).length,
          completedProjects: projects.filter((p) => p.status === "COMPLETED").length,
          pendingProjects: projects.filter((p) => ["PLANNING", "ON_HOLD"].includes(p.status)).length,
          totalAssignedTasks: tasks.length,
          completedTasks,
          overdueTasks,
          attendanceSummaryCount: attendanceRows.filter((a) => a.attendanceDate === today).length,
          pendingLeaveRequests: pendingLeaves,
          departmentPerformanceScore: deptPerfScore,
          openDepartmentIssues: openIssues
        },
        charts: {
          attendanceTrends: Array.from(attByDate.values()).slice(-10),
          projectStatus: projects.map((p) => ({ name: p.name, progress: p.progressPercent, status: fromPrismaEnum(p.status) })),
          taskCompletion: {
            completed: completedTasks,
            inProgress: tasks.filter((t) => t.status === "IN_PROGRESS").length,
            review: tasks.filter((t) => ["SUBMITTED", "UNDER_REVIEW"].includes(t.status)).length,
            overdue: overdueTasks
          },
          workloadDistribution,
          departmentGoals: deptGoals.map((g) => ({ ...g, target_value: toNum(g.targetValue), current_value: toNum(g.currentValue) }))
        },
        notifications: notifications.map(serializeNotification)
      });
    } catch (err) {
      next(err);
    }
  });
  router.put("/preferences", async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const themeMode = req.body?.themeMode === "dark" ? "dark" : "light";
      await prisma.managerPreference.upsert({
        where: { employeeId: mgrEmpId },
        create: { employeeId: mgrEmpId, themeMode },
        update: { themeMode }
      });
      res.json({ themeMode });
    } catch (err) {
      next(err);
    }
  });
  router.get("/search", requirePermission("employee.read"), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const { q } = req.query;
      if (!q || scope.departmentIds.length === 0) {
        res.json({ results: [] });
        return;
      }
      const [emps, prjs, tsks, iss] = await Promise.all([
        prisma.employee.findMany({ where: { departmentId: { in: scope.departmentIds }, OR: [{ fullName: { contains: q, mode: "insensitive" } }, { designation: { contains: q, mode: "insensitive" } }] }, take: 6, select: { id: true, fullName: true, designation: true } }),
        prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds }, OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] }, take: 6, select: { id: true, code: true, name: true, status: true } }),
        prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds }, OR: [{ title: { contains: q, mode: "insensitive" } }, { taskCode: { contains: q, mode: "insensitive" } }] }, take: 6, select: { id: true, taskCode: true, title: true, status: true } }),
        scope.teamIds.length > 0 ? prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds }, title: { contains: q, mode: "insensitive" } }, take: 6, select: { id: true, title: true, status: true } }) : []
      ]);
      res.json({
        results: [
          ...emps.map((e) => ({ id: `emp-${e.id}`, category: "Employee", title: e.fullName, subtitle: e.designation, module: "employees" })),
          ...prjs.map((p) => ({ id: `prj-${p.id}`, category: "Project", title: `${p.code}: ${p.name}`, subtitle: fromPrismaEnum(p.status), module: "projects" })),
          ...tsks.map((t) => ({ id: `tsk-${t.id}`, category: "Task", title: `${t.taskCode}: ${t.title}`, subtitle: fromPrismaEnum(t.status), module: "tasks" })),
          ...iss.map((i) => ({ id: `iss-${i.id}`, category: "Issue", title: i.title, subtitle: i.status, module: "issues" }))
        ]
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/department", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const deptIds = scope.departmentIds;
      const [details, goals, teams, announcements] = deptIds.length > 0 ? await Promise.all([
        prisma.departmentDetail.findMany({ where: { departmentId: { in: deptIds } }, include: { department: { select: { name: true, code: true } } } }),
        prisma.departmentGoal.findMany({ where: { departmentId: { in: deptIds } }, orderBy: { deadline: "asc" } }),
        prisma.team.findMany({ where: { departmentId: { in: deptIds } }, include: { leaderEmployee: { select: { fullName: true } }, _count: { select: { members: true } } } }),
        prisma.announcement.findMany({ where: { OR: [{ scope: "Company" }, { departmentId: { in: deptIds } }] }, orderBy: { publishedAt: "desc" }, take: 10 })
      ]) : [[], [], [], []];
      res.json({
        departments: scope.departments,
        details: details.map((d) => ({ ...d, name: d.department.name, code: d.department.code, annual_budget_usd: toNum(d.annualBudgetUsd), utilized_budget_usd: toNum(d.utilizedBudgetUsd) })),
        goals: goals.map((g) => ({ ...g, target_value: toNum(g.targetValue), current_value: toNum(g.currentValue) })),
        teams: teams.map((t) => ({ ...t, leader_name: t.leaderEmployee.fullName, member_count: t._count.members })),
        announcements
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/team-leaders", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const teams = scope.departmentIds.length > 0 ? await prisma.team.findMany({
        where: { departmentId: { in: scope.departmentIds } },
        include: {
          leaderEmployee: { select: { id: true, employeeCode: true, fullName: true, designation: true, workEmail: true } },
          members: { select: { employeeId: true } },
          teamReports: { orderBy: { createdAt: "desc" }, take: 10 }
        }
      }) : [];
      const feedback = scope.departmentIds.length > 0 ? await prisma.teamLeaderFeedback.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { createdAt: "desc" }, take: 20 }) : [];
      res.json({
        teamLeaders: teams.map((t) => ({
          team_id: t.id,
          team_name: t.name,
          team_leader_id: t.leaderEmployee.id,
          employee_code: t.leaderEmployee.employeeCode,
          full_name: t.leaderEmployee.fullName,
          designation: t.leaderEmployee.designation,
          work_email: t.leaderEmployee.workEmail,
          member_count: t.members.length
        })),
        teamReports: teams.flatMap((t) => t.teamReports),
        feedback
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/employees", requirePermission("employee.read"), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const { q, page, limit } = req.query;
      if (scope.departmentIds.length === 0) {
        res.json({ employees: [], pagination: buildPaginationMeta(0, page, limit) });
        return;
      }
      const whereClause = {
        departmentId: { in: scope.departmentIds },
        user: { role: { in: ["employee", "team_leader"] } },
        ...q ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { designation: { contains: q, mode: "insensitive" } },
            { employeeCode: { contains: q, mode: "insensitive" } }
          ]
        } : {}
      };
      const [total, rows] = await Promise.all([
        prisma.employee.count({ where: whereClause }),
        prisma.employee.findMany({
          where: whereClause,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { fullName: "asc" },
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            designation: true,
            workEmail: true,
            joiningDate: true,
            reportingManagerName: true,
            workLocation: true,
            employmentStatus: true,
            department: { select: { name: true } },
            user: { select: { role: true } },
            teamMemberships: { take: 1, include: { team: { include: { leaderEmployee: { select: { fullName: true } } } } } }
          }
        })
      ]);
      res.json({
        employees: rows.map((r) => ({
          id: r.id,
          employee_code: r.employeeCode,
          full_name: r.fullName,
          designation: r.designation,
          work_email: r.workEmail,
          joining_date: toIsoDate(r.joiningDate),
          reporting_manager_name: r.reportingManagerName,
          work_location: r.workLocation,
          employment_status: fromPrismaEnum(r.employmentStatus),
          department_name: r.department.name,
          system_role: r.user.role,
          assigned_team_name: r.teamMemberships[0]?.team.name ?? null,
          assigned_team_leader: r.teamMemberships[0]?.team.leaderEmployee.fullName ?? null
        })),
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/employees/:employeeId", requirePermission("employee.read"), validateParams(EmployeeIdParamSchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const { employeeId } = req.params;
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      if (!scope.employeeIds.includes(employeeId)) {
        throw new ForbiddenError("Forbidden: Employee does not belong to your assigned department.");
      }
      const [employee, tasks, projects, attendance, leaves, reviews] = await Promise.all([
        prisma.employee.findUnique({
          where: { id: employeeId },
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            designation: true,
            workEmail: true,
            joiningDate: true,
            reportingManagerName: true,
            workLocation: true,
            employmentStatus: true,
            department: { select: { name: true } }
          }
        }),
        prisma.task.findMany({ where: { employeeId }, select: { id: true, taskCode: true, title: true, priority: true, status: true, dueDate: true, progressPercent: true } }),
        prisma.projectMember.findMany({ where: { employeeId }, include: { project: { select: { code: true, name: true, status: true, progressPercent: true } } } }),
        prisma.attendanceRecord.findMany({ where: { employeeId }, orderBy: { attendanceDate: "desc" }, take: 10, select: { attendanceDate: true, reportedLoginTime: true, reportedLogoutTime: true, totalWorkMinutes: true, status: true } }),
        prisma.leaveRequest.findMany({ where: { employeeId }, orderBy: { createdAt: "desc" }, take: 8, select: { category: true, startDate: true, endDate: true, totalDays: true, status: true } }),
        prisma.performanceReview.findMany({ where: { employeeId }, select: { reviewPeriod: true, reviewerName: true, managerFeedback: true, developmentRecommendations: true, status: true } })
      ]);
      res.json({ employee, tasks, projects, attendance, leaves, reviews });
    } catch (err) {
      next(err);
    }
  });
  router.get("/projects", requirePermission("project.manage"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const projects = scope.departmentIds.length > 0 ? await prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { department: { select: { name: true } }, milestones: true }, orderBy: { endDate: "asc" } }) : [];
      res.json({ projects: projects.map((p) => ({ ...p, department_name: p.department.name, status: fromPrismaEnum(p.status) })) });
    } catch (err) {
      next(err);
    }
  });
  router.get("/tasks", requirePermission("task.create"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [tasks, activity] = scope.departmentIds.length > 0 ? await Promise.all([
        prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { assignee: { select: { fullName: true } }, project: { select: { name: true } } }, orderBy: { dueDate: "asc" }, take: 100 }),
        prisma.taskActivityLog.findMany({ where: { task: { departmentId: { in: scope.departmentIds } } }, orderBy: { createdAt: "desc" }, take: 30 })
      ]) : [[], []];
      res.json({ tasks: tasks.map((t) => ({ ...t, assignee_name: t.assignee.fullName, project_name: t.project?.name ?? "", status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority) })), activity });
    } catch (err) {
      next(err);
    }
  });
  router.get("/attendance", requirePermission("attendance.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const [records, corrections] = scope.employeeIds.length > 0 ? await Promise.all([
        prisma.attendanceRecord.findMany({
          where: { employeeId: { in: scope.employeeIds } },
          include: { employee: { select: { fullName: true, employeeCode: true } } },
          orderBy: { attendanceDate: "desc" },
          take: 100
        }),
        prisma.attendanceCorrection.findMany({
          where: { employeeId: { in: scope.employeeIds } },
          include: {
            employee: { select: { fullName: true, employeeCode: true } },
            attendance: { select: { reportedLoginTime: true, reportedLogoutTime: true } }
          },
          orderBy: { createdAt: "desc" },
          take: 50
        })
      ]) : [[], []];
      res.json({
        records: records.map((r) => serializeAttendanceRecord(r, today)),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        canApproveCorrections: scope.permissions.canApproveAttendanceCorrections
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/leaves", requirePermission("leave.approve"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const requests = scope.employeeIds.length > 0 ? await prisma.leaveRequest.findMany({ where: { employeeId: { in: scope.employeeIds } }, include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: "desc" }, take: 100 }) : [];
      res.json({
        requests: requests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, status: fromPrismaEnum(r.status), total_days: toNum(r.totalDays) })),
        canApproveLeaves: scope.permissions.canApproveLeaves
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/performance", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [goals, tasks, projects] = scope.departmentIds.length > 0 ? await Promise.all([
        prisma.departmentGoal.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { deadline: "asc" } }),
        prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds } }, select: { status: true, progressPercent: true } }),
        prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds } }, select: { status: true, progressPercent: true } })
      ]) : [[], [], []];
      res.json({
        kpis: {
          taskCompletionPct: tasks.length ? Math.round(tasks.filter((t) => t.status === "COMPLETED").length / tasks.length * 100) : 0,
          avgProjectProgress: projects.length ? Math.round(projects.reduce((s, p) => s + p.progressPercent, 0) / projects.length) : 0
        },
        goals
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/workload", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [employees, tasks] = scope.departmentIds.length > 0 ? await Promise.all([
        prisma.employee.findMany({ where: { departmentId: { in: scope.departmentIds }, user: { role: { in: ["employee", "team_leader"] } } }, select: { id: true, fullName: true, designation: true } }),
        prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds }, status: { not: "COMPLETED" } }, include: { tlDetail: { select: { expectedDurationHours: true } } } })
      ]) : [[], []];
      res.json({
        capacity: employees.map((e) => {
          const empTasks = tasks.filter((t) => t.employeeId === e.id);
          return { employeeId: e.id, fullName: e.fullName, designation: e.designation, pendingTasks: empTasks.length, allocatedHours: empTasks.reduce((s, t) => s + toNum(t.tlDetail?.expectedDurationHours, 8), 0) };
        }),
        assignableTasks: tasks
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/communications", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const [meetings, announcements, messages] = await Promise.all([
        prisma.meeting.findMany({ orderBy: { startDatetime: "desc" }, take: 20 }),
        prisma.announcement.findMany({ where: { OR: [{ scope: "Company" }, { departmentId: { in: scope.departmentIds.length ? scope.departmentIds : ["00000000-0000-0000-0000-000000000000"] } }] }, orderBy: { publishedAt: "desc" }, take: 20 }),
        prisma.message.findMany({ where: { OR: [{ senderEmployeeId: mgrEmpId }, { recipientEmployeeId: mgrEmpId }] }, orderBy: { createdAt: "desc" }, take: 25 })
      ]);
      res.json({ meetings, announcements, messages });
    } catch (err) {
      next(err);
    }
  });
  router.get("/issues", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [issues, escalations] = await Promise.all([
        scope.teamIds.length > 0 ? prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: "desc" } }) : [],
        scope.departmentIds.length > 0 ? prisma.managerEscalation.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { createdAt: "desc" } }) : []
      ]);
      res.json({ issues, escalations });
    } catch (err) {
      next(err);
    }
  });
  router.get("/budget", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      if (!scope.permissions.canViewProjectBudgets) {
        throw new ForbiddenError("Forbidden: Budget visibility permission not granted.");
      }
      const [budgetDetails, expenses, requests] = await Promise.all([
        prisma.departmentDetail.findMany({ where: { departmentId: { in: scope.departmentIds } } }),
        scope.employeeIds.length > 0 ? prisma.expense.findMany({
          where: { employeeId: { in: scope.employeeIds }, status: { in: ["APPROVED", "PAID"] } },
          include: { employee: { select: { fullName: true } } },
          orderBy: { expenseDate: "desc" }
        }) : [],
        prisma.departmentBudgetRequest.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { createdAt: "desc" } })
      ]);
      res.json({
        budgetDetails: budgetDetails.map((b) => ({ ...b, annual_budget_usd: toNum(b.annualBudgetUsd), utilized_budget_usd: toNum(b.utilizedBudgetUsd) })),
        expenses: expenses.map((ex) => ({ id: ex.id, expense_date: toIsoDate(ex.expenseDate), category: ex.category, amount: toNum(ex.amount), currency: ex.currency, description: ex.description, status: fromPrismaEnum(ex.status), employee_name: ex.employee.fullName })),
        requests: requests.map((r) => ({ ...r, amount_usd: toNum(r.amountUsd) }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/export", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const reportType = String(req.query.type ?? "Department Performance Report");
      const format = validateExportFormat(req.query.format ?? "csv");
      const tasks = scope.departmentIds.length > 0 ? await prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { assignee: { select: { fullName: true } } }, orderBy: { dueDate: "asc" } }) : [];
      if (format === "html") {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(reportType)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL \u2014 ${escapeHtml(reportType)}</h1>
          <p>Manager: ${escapeHtml(req.userAuth.fullName)}</p>
          <table><tr><th>Code</th><th>Task</th><th>Employee</th><th>Status</th><th>Progress</th><th>Due Date</th></tr>
          ${tasks.map((t) => `<tr><td>${escapeHtml(t.taskCode)}</td><td>${escapeHtml(t.title)}</td><td>${escapeHtml(t.assignee.fullName)}</td><td>${escapeHtml(fromPrismaEnum(t.status))}</td><td>${t.progressPercent}%</td><td>${escapeHtml(toIsoDate(t.dueDate))}</td></tr>`).join("")}
          </table></body></html>`;
        sendSafeExport(res, { format: "html", filenameBase: "bgg-manager-report", content: html });
        return;
      }
      const csv = buildSafeCsv(
        ["TaskCode", "Title", "Employee", "Status", "Progress", "DueDate"],
        tasks.map((t) => [t.taskCode, t.title, t.assignee.fullName, fromPrismaEnum(t.status), `${t.progressPercent}%`, toIsoDate(t.dueDate)])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bgg-manager-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [rows, preferences] = await Promise.all([
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 }),
        prisma.notificationPreference.findUnique({ where: { employeeId: empId } })
      ]);
      res.json({ notifications: rows.map(serializeNotification), preferences });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({ where: id === "all" ? { employeeId: empId } : { id, employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.post("/notifications/mark-all-read", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      await prisma.notification.updateMany({ where: { employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.put("/notifications/preferences", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const preferences = await prisma.notificationPreference.upsert({
        where: { employeeId: empId },
        create: {
          employeeId: empId,
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts),
          payrollAlerts: false
        },
        update: {
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts)
        }
      });
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [scope, profile] = await Promise.all([
        getAuthorizedManagerScope(prisma, empId),
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } })
      ]);
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null, assignedDepartments: scope.departments });
    } catch (err) {
      next(err);
    }
  });
  router.put("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      for (const key of Object.keys(req.body ?? {})) {
        if (RESTRICTED_PROFILE_FIELDS.has(key)) {
          throw new ForbiddenError(`Forbidden: Field '${key}' cannot be modified by managers.`);
        }
      }
      const schema = z13.object({
        phone: z13.string().trim().max(40).optional(),
        personalEmail: z13.string().trim().max(255).optional(),
        address: z13.string().trim().max(500).optional()
      });
      const body = schema.parse(req.body);
      await prisma.employee.update({
        where: { id: empId },
        data: {
          ...body.phone !== void 0 ? { phone: body.phone } : {},
          ...body.personalEmail !== void 0 ? { personalEmail: body.personalEmail } : {},
          ...body.address !== void 0 ? { address: body.address } : {}
        }
      });
      res.json({ message: "Permitted manager personal details updated." });
    } catch (err) {
      next(err);
    }
  });
  router.use("/", createManagerWorkflowRouter(prisma, authMiddleware));
  return router;
}

// backend/src/routes/v1/pdoRoutes.ts
import crypto10 from "node:crypto";
import { Router as Router12 } from "express";
import { z as z14 } from "zod";
var CreateProposalSchema = z14.object({
  title: z14.string().trim().min(2).max(200),
  departmentId: uuidSchema,
  objectives: z14.string().trim().min(2).max(2e3),
  scope: z14.string().trim().max(2e3).optional().default(""),
  deliverablesSummary: z14.string().trim().max(2e3).optional().default(""),
  dependenciesNote: z14.string().trim().max(1e3).optional().default(""),
  estimatedBudgetUsd: z14.coerce.number().min(0).optional().default(0),
  startDate: z14.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetEndDate: z14.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
var PatchPdoProjectSchema = z14.object({
  status: z14.string().trim().min(2).max(40).optional(),
  progressPercent: z14.coerce.number().int().min(0).max(100).optional()
});
var CreateMilestoneSchema = z14.object({
  projectId: uuidSchema,
  title: z14.string().trim().min(2).max(200),
  dueDate: z14.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  deliverables: z14.string().trim().max(1e3).optional().default("")
});
var PatchMilestoneSchema = z14.object({
  status: z14.string().trim().min(2).max(40)
});
var CreatePdoTaskSchema = z14.object({
  projectId: uuidSchema,
  employeeId: uuidSchema,
  title: z14.string().trim().min(2).max(200),
  description: z14.string().trim().max(2e3).optional().default(""),
  priority: z14.enum(["Low", "Medium", "High", "Critical"]).optional().default("Medium"),
  dueDate: z14.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
var ReviewPdoTaskSchema = z14.object({
  decision: z14.enum(["Completed", "Rework Required"]).default("Completed"),
  feedback: z14.string().trim().max(1e3).optional().default("")
});
var CreateQaReviewSchema = z14.object({
  projectId: uuidSchema,
  milestoneId: uuidSchema.optional(),
  deliverableTitle: z14.string().trim().min(2).max(200),
  stage: z14.string().trim().max(80).optional().default("System QA"),
  checklistSummary: z14.string().trim().max(1e3).optional().default("")
});
var PatchQaReviewSchema = z14.object({
  qaStatus: z14.enum(["Pending Review", "QA Approved", "Rework Required"])
});
var CreateTechDocSchema = z14.object({
  projectId: uuidSchema,
  docType: z14.string().trim().max(80).optional().default("Architecture Spec"),
  title: z14.string().trim().min(2).max(200),
  version: z14.string().trim().max(32).optional().default("v1.0"),
  summary: z14.string().trim().max(2e3).optional().default("")
});
var CreateDefectSchema = z14.object({
  projectId: uuidSchema,
  title: z14.string().trim().min(2).max(200),
  severity: z14.enum(["Low", "Medium", "High", "Critical"]).optional().default("Medium"),
  assignedToName: z14.string().trim().max(160).optional().default("Engineering Team")
});
var PatchDefectSchema = z14.object({
  status: z14.enum(["Open", "In Progress", "Resolved", "Verified", "Closed"])
});
var CreatePdoBudgetReqSchema = z14.object({
  projectId: uuidSchema,
  requestType: z14.string().trim().max(80).optional().default("Additional Resource"),
  title: z14.string().trim().min(2).max(200),
  amountUsd: z14.coerce.number().positive(),
  justification: z14.string().trim().min(2).max(2e3)
});
var CreateDiscussionSchema = z14.object({
  projectId: uuidSchema,
  message: z14.string().trim().min(1).max(2e3)
});
var ALLOWED_PROJECT_STATUSES2 = /* @__PURE__ */ new Set(["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]);
function createPdoRouter(prisma, authMiddleware) {
  const router = Router12();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("PDO"));
  router.get("/overview", requirePermission("project.manage", "report.view"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const [profile, assignments, resourceRequests, notifications] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.pdoProjectAssignment.findMany({
          where: { pdoEmployeeId: empId },
          include: { project: { include: { department: { select: { name: true } } } } },
          orderBy: { project: { endDate: "asc" } }
        }),
        prisma.pdoBudgetRequest.count({ where: { pdoEmployeeId: empId, status: "Pending Approval" } }),
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 8 })
      ]);
      const projects = assignments.map((a) => a.project);
      const projectIds = projects.map((p) => p.id);
      const [upcomingMilestones, pendingDeliverables, openDefects, pendingQa, qaApprovedCount] = projectIds.length > 0 ? await Promise.all([
        prisma.projectMilestone.findMany({
          where: { projectId: { in: projectIds }, status: { not: "Completed" } },
          include: { project: { select: { name: true } } },
          orderBy: { dueDate: "asc" }
        }),
        prisma.task.count({
          where: { projectId: { in: projectIds }, status: { in: ["NEW", "ACCEPTED", "IN_PROGRESS", "SUBMITTED", "UNDER_REVIEW", "REWORK_REQUIRED"] } }
        }),
        prisma.pdoDefect.count({ where: { projectId: { in: projectIds }, status: { notIn: ["Verified", "Closed"] } } }),
        prisma.pdoQaReview.count({ where: { projectId: { in: projectIds }, qaStatus: { not: "QA Approved" } } }),
        prisma.pdoQaReview.count({ where: { projectId: { in: projectIds }, qaStatus: "QA Approved" } })
      ]) : [[], 0, 0, 0, 0];
      const serializedProjects = projects.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        department_id: p.departmentId,
        department_name: p.department.name,
        manager_name: p.managerName,
        start_date: toIsoDate(p.startDate),
        end_date: toIsoDate(p.endDate),
        status: fromPrismaEnum(p.status),
        progress_percent: p.progressPercent
      }));
      res.json({
        profile: profile ? { ...serializeEmployeeSelfProfile(profile), currentDate: today } : null,
        summaryCards: {
          totalAssignedProjects: projects.length,
          activeProjects: projects.filter((p) => p.status === "ACTIVE").length,
          inPlanning: projects.filter((p) => p.status === "PLANNING").length,
          underDevelopment: projects.filter((p) => p.status === "ACTIVE").length,
          completedProjects: projects.filter((p) => p.status === "COMPLETED").length,
          delayedProjects: projects.filter((p) => p.status !== "COMPLETED" && toIsoDate(p.endDate) < today).length,
          upcomingMilestones: upcomingMilestones.length,
          pendingDeliverables,
          openTechnicalIssues: openDefects,
          projectReviewRequests: pendingQa,
          resourceRequests,
          qaApprovedCount
        },
        projects: serializedProjects,
        upcomingMilestones: upcomingMilestones.map((m) => ({
          id: m.id,
          project_id: m.projectId,
          project_name: m.project.name,
          title: m.title,
          due_date: m.dueDate,
          status: m.status,
          deliverables: m.deliverables
        })),
        notifications: notifications.map(serializeNotification)
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/proposals/:id/approve", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Project proposal approval requires CEO or authorized Executive sign-off."));
  });
  router.post("/budget-requests/:id/approve", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Budget approvals belong to Finance / CEO authority."));
  });
  router.post("/roles/assign", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: PDO cannot change user roles or HR employment records."));
  });
  router.get("/proposals", requirePermission("project.manage"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [proposals, departments] = await Promise.all([
        prisma.projectProposal.findMany({
          where: { submittedByEmployeeId: empId },
          include: { department: { select: { name: true } } },
          orderBy: { createdAt: "desc" }
        }),
        prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } })
      ]);
      res.json({
        proposals: proposals.map((p) => ({
          ...p,
          department_name: p.department.name,
          estimated_budget_usd: toNum(p.estimatedBudgetUsd)
        })),
        departments
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/proposals", requirePermission("project.manage"), validateBody(CreateProposalSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      const dept = await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } });
      if (!dept) throw new NotFoundError("Department not found.");
      const proposalCode = `PROP-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto10.randomInt(100, 9999)}`;
      const proposal = await prisma.projectProposal.create({
        data: {
          proposalCode,
          title: body.title,
          departmentId: body.departmentId,
          submittedByEmployeeId: empId,
          objectives: body.objectives,
          scope: body.scope,
          deliverablesSummary: body.deliverablesSummary,
          dependenciesNote: body.dependenciesNote,
          estimatedBudgetUsd: body.estimatedBudgetUsd,
          startDate: body.startDate,
          targetEndDate: body.targetEndDate,
          status: "Draft"
        }
      });
      res.status(201).json({ proposal });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/proposals/:id/submit", requirePermission("project.manage"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.projectProposal.findFirst({ where: { id, submittedByEmployeeId: empId } });
      if (!existing) throw new NotFoundError("Proposal not found.");
      const proposal = await prisma.projectProposal.update({
        where: { id },
        data: { status: "Submitted for Approval" }
      });
      res.json({ proposal });
    } catch (err) {
      next(err);
    }
  });
  router.get("/projects", requirePermission("project.manage"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { page, limit } = req.query;
      const assignments = await prisma.pdoProjectAssignment.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { include: { department: { select: { name: true } } } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { project: { endDate: "asc" } }
      });
      const projects = assignments.map((a) => a.project);
      const projectIds = projects.map((p) => p.id);
      const [milestones, tasks, discussions, employees] = projectIds.length > 0 ? await Promise.all([
        prisma.projectMilestone.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { dueDate: "asc" } }),
        prisma.task.findMany({ where: { projectId: { in: projectIds } }, include: { assignee: { select: { fullName: true } }, project: { select: { name: true } } }, orderBy: { dueDate: "asc" } }),
        prisma.projectDiscussion.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 30 }),
        prisma.employee.findMany({ where: { employmentStatus: "ACTIVE" }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true, designation: true, departmentId: true } })
      ]) : [[], [], [], []];
      res.json({
        projects: projects.map((p) => ({ ...p, department_name: p.department.name, status: fromPrismaEnum(p.status), start_date: toIsoDate(p.startDate), end_date: toIsoDate(p.endDate), progress_percent: p.progressPercent })),
        milestones: milestones.map((m) => ({ ...m, project_name: m.project.name, due_date: m.dueDate })),
        tasks: tasks.map((t) => ({ ...t, assignee_name: t.assignee.fullName, project_name: t.project?.name ?? "", status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority), due_date: toIsoDate(t.dueDate), progress_percent: t.progressPercent })),
        discussions: discussions.map((d) => ({ ...d, project_name: d.project.name })),
        employees: employees.map((e) => ({ id: e.id, full_name: e.fullName, designation: e.designation, department_id: e.departmentId }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/projects/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchPdoProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      if (!await isPdoAssignedToProject(prisma, empId, id)) {
        throw new ForbiddenError("Forbidden: Project is not assigned to this PDO.");
      }
      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Project not found.");
      const body = req.body;
      const status = body.status ? toPrismaEnum(body.status) : existing.status;
      if (!ALLOWED_PROJECT_STATUSES2.has(status)) throw new ValidationError("Invalid project status.");
      const project = await prisma.project.update({
        where: { id },
        data: { status, progressPercent: body.progressPercent ?? existing.progressPercent }
      });
      res.json({ project });
    } catch (err) {
      next(err);
    }
  });
  router.post("/milestones", requirePermission("project.manage"), validateBody(CreateMilestoneSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project is not assigned to this PDO.");
      }
      const milestone = await prisma.projectMilestone.create({
        data: { projectId: body.projectId, title: body.title, dueDate: body.dueDate, status: "Pending", deliverables: body.deliverables }
      });
      res.status(201).json({ milestone });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/milestones/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchMilestoneSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.projectMilestone.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Milestone not found.");
      if (!await isPdoAssignedToProject(prisma, empId, existing.projectId)) {
        throw new ForbiddenError("Forbidden: Milestone outside assigned PDO project.");
      }
      const milestone = await prisma.projectMilestone.update({
        where: { id },
        data: { status: req.body.status }
      });
      res.json({ milestone });
    } catch (err) {
      next(err);
    }
  });
  router.post("/tasks", requirePermission("task.create", "task.assign"), validateBody(CreatePdoTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project not assigned to this PDO.");
      }
      const proj = await prisma.project.findUnique({ where: { id: body.projectId }, select: { departmentId: true } });
      if (!proj) throw new NotFoundError("Project not found.");
      const taskCode = `TSK-PDO-${crypto10.randomInt(1e3, 9999)}`;
      const task = await prisma.task.create({
        data: {
          taskCode,
          employeeId: body.employeeId,
          projectId: body.projectId,
          departmentId: proj.departmentId,
          title: body.title,
          description: body.description,
          assignedBy: req.userAuth.fullName,
          createdById: empId,
          priority: body.priority.toUpperCase(),
          status: "NEW",
          dueDate: /* @__PURE__ */ new Date(`${body.dueDate}T00:00:00Z`)
        }
      });
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/tasks/:id/review", requirePermission("task.update"), validateParams(UuidParamSchema), validateBody(ReviewPdoTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.task.findUnique({ where: { id } });
      if (!existing || !existing.projectId || !await isPdoAssignedToProject(prisma, empId, existing.projectId)) {
        throw new ForbiddenError("Forbidden: Task outside assigned PDO projects.");
      }
      const body = req.body;
      const status = body.decision === "Completed" ? "COMPLETED" : "REWORK_REQUIRED";
      const task = await prisma.task.update({
        where: { id },
        data: { status, managerFeedback: body.feedback }
      });
      res.json({ task });
    } catch (err) {
      next(err);
    }
  });
  router.get("/quality", requirePermission("project.manage"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const assignments = await prisma.pdoProjectAssignment.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { select: { id: true, code: true, name: true } } }
      });
      const projects = assignments.map((a) => a.project);
      const projectIds = projects.map((p) => p.id);
      const [qaReviews, techDocs, defects, risks] = projectIds.length > 0 ? await Promise.all([
        prisma.pdoQaReview.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.pdoTechDoc.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { updatedAt: "desc" } }),
        prisma.pdoDefect.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.teamIssue.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" } })
      ]) : [[], [], [], []];
      res.json({
        projects,
        qaReviews: qaReviews.map((q) => ({ ...q, project_name: q.project.name })),
        techDocs: techDocs.map((d) => ({ ...d, project_name: d.project.name })),
        defects: defects.map((d) => ({ ...d, project_name: d.project.name })),
        risks: risks.map((r) => ({ ...r, project_name: r.project?.name ?? "" }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/qa-reviews", requirePermission("project.manage"), validateBody(CreateQaReviewSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project not assigned to this PDO.");
      }
      const qaReview = await prisma.pdoQaReview.create({
        data: {
          projectId: body.projectId,
          milestoneId: body.milestoneId ?? null,
          deliverableTitle: body.deliverableTitle,
          stage: body.stage,
          qaStatus: "Pending Review",
          checklistSummary: body.checklistSummary,
          reviewerName: req.userAuth.fullName
        }
      });
      res.status(201).json({ qaReview });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/qa-reviews/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchQaReviewSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.pdoQaReview.findUnique({ where: { id } });
      if (!existing || !await isPdoAssignedToProject(prisma, empId, existing.projectId)) {
        throw new ForbiddenError("Forbidden: QA review outside assigned PDO projects.");
      }
      const qaReview = await prisma.pdoQaReview.update({
        where: { id },
        data: {
          qaStatus: req.body.qaStatus,
          reviewerName: req.userAuth.fullName,
          reviewedAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
        }
      });
      res.json({ qaReview });
    } catch (err) {
      next(err);
    }
  });
  router.post("/tech-docs", requirePermission("project.manage"), validateBody(CreateTechDocSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project not assigned to this PDO.");
      }
      const doc = await prisma.pdoTechDoc.create({
        data: { projectId: body.projectId, docType: body.docType, title: body.title, version: body.version, summary: body.summary, authorName: req.userAuth.fullName }
      });
      res.status(201).json({ doc });
    } catch (err) {
      next(err);
    }
  });
  router.post("/defects", requirePermission("project.manage"), validateBody(CreateDefectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project not assigned to this PDO.");
      }
      const defect = await prisma.pdoDefect.create({
        data: {
          projectId: body.projectId,
          defectCode: `DEF-${crypto10.randomInt(100, 9999)}`,
          title: body.title,
          severity: body.severity,
          status: "Open",
          assignedToName: body.assignedToName,
          reportedByName: req.userAuth.fullName
        }
      });
      res.status(201).json({ defect });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/defects/:id", requirePermission("project.manage"), validateParams(UuidParamSchema), validateBody(PatchDefectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      const existing = await prisma.pdoDefect.findUnique({ where: { id } });
      if (!existing || !await isPdoAssignedToProject(prisma, empId, existing.projectId)) {
        throw new ForbiddenError("Forbidden: Defect outside assigned PDO projects.");
      }
      const defect = await prisma.pdoDefect.update({
        where: { id },
        data: { status: req.body.status }
      });
      res.json({ defect });
    } catch (err) {
      next(err);
    }
  });
  router.get("/resources", requirePermission("project.manage"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const requests = await prisma.pdoBudgetRequest.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { select: { name: true } } },
        orderBy: { createdAt: "desc" }
      });
      res.json({
        requests: requests.map((r) => ({ ...r, project_name: r.project.name, amount_usd: toNum(r.amountUsd) }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.post("/budget-requests", requirePermission("project.manage"), validateBody(CreatePdoBudgetReqSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project not assigned to this PDO.");
      }
      const requestRow = await prisma.pdoBudgetRequest.create({
        data: {
          projectId: body.projectId,
          pdoEmployeeId: empId,
          requestType: body.requestType,
          title: body.title,
          amountUsd: body.amountUsd,
          justification: body.justification,
          status: "Pending Approval"
        }
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });
  router.post("/discussions", requirePermission("project.manage"), validateBody(CreateDiscussionSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body;
      if (!await isPdoAssignedToProject(prisma, empId, body.projectId)) {
        throw new ForbiddenError("Forbidden: Project not assigned to this PDO.");
      }
      const discussion = await prisma.projectDiscussion.create({
        data: { projectId: body.projectId, authorEmployeeId: empId, authorName: req.userAuth.fullName, message: body.message }
      });
      res.status(201).json({ discussion });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/export", requirePermission("report.view"), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const kind = String(req.query.kind ?? "PDO Delivery Report");
      const format = validateExportFormat(req.query.format ?? "csv");
      const assignments = await prisma.pdoProjectAssignment.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { include: { department: { select: { name: true } } } } },
        orderBy: { project: { endDate: "asc" } }
      });
      const projects = assignments.map((a) => a.project);
      if (format === "html") {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL \u2014 ${escapeHtml(kind)}</h1>
          <p>PDO: ${escapeHtml(req.userAuth.fullName)}</p>
          <table><tr><th>Code</th><th>Project</th><th>Department</th><th>Status</th><th>Progress</th><th>Target End</th></tr>
          ${projects.map((p) => `<tr><td>${escapeHtml(p.code)}</td><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.department.name)}</td><td>${escapeHtml(fromPrismaEnum(p.status))}</td><td>${p.progressPercent}%</td><td>${escapeHtml(toIsoDate(p.endDate))}</td></tr>`).join("")}
          </table></body></html>`;
        sendSafeExport(res, { format: "html", filenameBase: "bgg-pdo-report", content: html });
        return;
      }
      const csv = buildSafeCsv(
        ["Code", "Project", "Department", "Status", "Progress", "EndDate"],
        projects.map((p) => [p.code, p.name, p.department.name, fromPrismaEnum(p.status), `${p.progressPercent}%`, toIsoDate(p.endDate)])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bgg-pdo-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 });
      res.json({ notifications: rows.map(serializeNotification) });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({
        where: id === "all" ? { employeeId: empId } : { id, employeeId: empId },
        data: { isRead: true }
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const profile = await prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } });
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/teamLeaderRoutes.ts
import { Router as Router14 } from "express";
import { z as z16 } from "zod";

// backend/src/routes/v1/teamLeaderWorkflowRoutes.ts
import crypto11 from "node:crypto";
import { Router as Router13 } from "express";
import { z as z15 } from "zod";
var CreateTeamTaskSchema = z15.object({
  employeeId: uuidSchema,
  projectId: uuidSchema.nullable().optional(),
  title: z15.string().trim().min(2).max(200),
  description: z15.string().trim().max(2e3).optional().default(""),
  priority: z15.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional().default("MEDIUM"),
  startDate: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDeliverables: z15.string().trim().max(1e3).optional().default(""),
  expectedDurationHours: z15.coerce.number().min(0.5).max(500).optional().default(8),
  instructions: z15.string().trim().max(1e3).optional().default("")
});
var ReviewTeamTaskSchema = z15.object({
  decision: z15.enum(["Approved", "Rework Requested"]),
  comments: z15.string().trim().max(1e3).optional().default("")
});
var CreateTeamProjectSchema = z15.object({
  name: z15.string().trim().min(2).max(180),
  description: z15.string().trim().max(2e3).optional().default(""),
  objectives: z15.string().trim().max(1e3).optional().default(""),
  priority: z15.enum(["Low", "Medium", "High", "Critical"]).optional().default("Medium"),
  startDate: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z15.enum(["PLANNING", "ACTIVE", "ON_HOLD"]).optional().default("ACTIVE")
});
var ReviewDecisionSchema2 = z15.object({
  decision: z15.enum(["Approved", "Rejected"]),
  comments: z15.string().trim().max(1e3).optional().default("")
});
function createTeamLeaderWorkflowRouter(prisma, authMiddleware) {
  const router = Router13();
  const { requirePermission } = authMiddleware;
  function resolvePrimaryTeam(teams, requestedTeamId) {
    if (!teams.length) throw new ForbiddenError("No team is assigned to this team leader.");
    if (!requestedTeamId) return teams[0];
    const matched = teams.find((t) => t.id === requestedTeamId);
    if (!matched) throw new ForbiddenError("Requested team is outside your authorized team scope.");
    return matched;
  }
  router.post("/tasks", requirePermission("task.assign"), validateBody(CreateTeamTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const body = req.body;
      if (!scope.memberEmployeeIds.includes(body.employeeId)) {
        throw new ForbiddenError("Task assignee must belong to one of your assigned teams.");
      }
      const primaryTeam = resolvePrimaryTeam(scope.teams);
      const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const task = await prisma.$transaction(async (tx) => {
        const created = await tx.task.create({
          data: {
            id: crypto11.randomUUID(),
            taskCode: `TL-${crypto11.randomBytes(3).toString("hex").toUpperCase()}`,
            employeeId: body.employeeId,
            projectId: body.projectId ?? null,
            departmentId: primaryTeam.department_id,
            title: body.title,
            description: body.description,
            assignedBy: leader?.fullName ?? "Team Leader",
            assignedDate: /* @__PURE__ */ new Date(`${today}T00:00:00Z`),
            startDate: /* @__PURE__ */ new Date(`${body.startDate ?? today}T00:00:00Z`),
            createdById: empId,
            priority: body.priority,
            status: "NEW",
            progressPercent: 0,
            expectedDeliverables: body.expectedDeliverables,
            managerFeedback: "",
            dueDate: /* @__PURE__ */ new Date(`${body.dueDate}T00:00:00Z`)
          }
        });
        await tx.taskAssignment.create({ data: { id: crypto11.randomUUID(), taskId: created.id, employeeId: body.employeeId } });
        await tx.taskTlDetail.create({
          data: {
            taskId: created.id,
            teamId: primaryTeam.id,
            expectedDurationHours: body.expectedDurationHours,
            timeSpentHours: 0,
            instructions: body.instructions,
            attachmentName: "",
            tlStatus: "Assigned",
            reviewedBy: "",
            reviewDecision: "",
            reviewComments: ""
          }
        });
        await tx.taskActivityLog.create({
          data: {
            id: crypto11.randomUUID(),
            taskId: created.id,
            actorEmployeeId: empId,
            actorName: leader?.fullName ?? "Team Leader",
            action: "TL Task Assigned",
            details: body.title
          }
        });
        return created;
      });
      res.status(201).json({ task: { ...task, status: fromPrismaEnum(task.status) }, message: "Task assigned to team member." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/tasks/:id/review", validateParams(UuidParamSchema), validateBody(ReviewTeamTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const { id: taskId } = req.params;
      const body = req.body;
      const task = await prisma.task.findUnique({ where: { id: taskId } });
      if (!task || !scope.memberEmployeeIds.includes(task.employeeId)) {
        throw new ForbiddenError("Task is outside your authorized team scope.");
      }
      const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const nextStatus = body.decision === "Approved" ? "COMPLETED" : "REWORK_REQUIRED";
      const updated = await prisma.$transaction(async (tx) => {
        const resTask = await tx.task.update({
          where: { id: taskId },
          data: {
            status: nextStatus,
            progressPercent: body.decision === "Approved" ? 100 : task.progressPercent,
            managerFeedback: body.comments
          }
        });
        await tx.taskReviewHistory.create({
          data: {
            id: crypto11.randomUUID(),
            taskId,
            reviewerEmployeeId: empId,
            reviewerName: leader?.fullName ?? "Team Leader",
            decision: body.decision,
            comments: body.comments
          }
        });
        await tx.taskActivityLog.create({
          data: {
            id: crypto11.randomUUID(),
            taskId,
            actorEmployeeId: empId,
            actorName: leader?.fullName ?? "Team Leader",
            action: body.decision,
            details: body.comments
          }
        });
        return resTask;
      });
      res.json({ task: { ...updated, status: fromPrismaEnum(updated.status) }, message: `Task ${body.decision.toLowerCase()}.` });
    } catch (err) {
      next(err);
    }
  });
  router.post("/projects", requirePermission("task.create"), validateBody(CreateTeamProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const body = req.body;
      const primaryTeam = resolvePrimaryTeam(scope.teams);
      const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            id: crypto11.randomUUID(),
            code: `TPJ-${crypto11.randomBytes(3).toString("hex").toUpperCase()}`,
            name: body.name,
            description: body.description,
            departmentId: primaryTeam.department_id,
            managerName: leader?.fullName ?? "Team Leader",
            startDate: /* @__PURE__ */ new Date(`${body.startDate}T00:00:00Z`),
            endDate: /* @__PURE__ */ new Date(`${body.endDate}T00:00:00Z`),
            status: body.status,
            progressPercent: 0
          }
        });
        await tx.teamProject.create({
          data: {
            projectId: created.id,
            teamId: primaryTeam.id,
            objectives: body.objectives,
            priority: body.priority,
            createdByEmployeeId: empId,
            isDelayed: false
          }
        });
        return created;
      });
      res.status(201).json({ project, message: "Team project created." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/projects/:id/milestones", validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const { id: projectId } = req.params;
      const teamProject = await prisma.teamProject.findFirst({ where: { projectId, teamId: { in: scope.teamIds } } });
      if (!teamProject) throw new ForbiddenError("Project is not assigned to your authorized team.");
      const schema = z15.object({ title: z15.string().trim().min(2).max(180), dueDate: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/), deliverables: z15.string().trim().max(1e3).optional().default("") });
      const body = schema.parse(req.body);
      const milestone = await prisma.projectMilestone.create({
        data: { id: crypto11.randomUUID(), projectId, title: body.title, dueDate: body.dueDate, status: "Pending", deliverables: body.deliverables }
      });
      res.status(201).json({ milestone, message: "Milestone added." });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/attendance/corrections/:id/review",
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema2),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedTeamScope(prisma, empId);
        if (!scope.canApproveAttendanceCorrections) {
          throw new ForbiddenError("Attendance correction approval is not enabled for your team.");
        }
        const { id } = req.params;
        const body = req.body;
        const correction = await prisma.attendanceCorrection.findUnique({ where: { id } });
        if (!correction) throw new NotFoundError("Attendance correction not found.");
        if (!scope.memberEmployeeIds.includes(correction.employeeId)) {
          throw new ForbiddenError("Employee is outside your authorized team scope.");
        }
        if (correction.employeeId === empId) {
          throw new ForbiddenError("Self-approval is prohibited.");
        }
        if (correction.status !== "Pending") {
          throw new ValidationError("Correction has already been reviewed.");
        }
        const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
        const updated = await prisma.attendanceCorrection.update({
          where: { id },
          data: { status: body.decision, approverName: leader?.fullName ?? "Team Leader", reviewedAt: /* @__PURE__ */ new Date() }
        });
        res.json({ correction: updated, message: `Attendance correction ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    }
  );
  router.post(
    "/leaves/:id/review",
    requirePermission("leave.approve"),
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema2),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedTeamScope(prisma, empId);
        if (!scope.canApproveLeaves) {
          throw new ForbiddenError("Leave approval delegation is not enabled for your team.");
        }
        const { id } = req.params;
        const body = req.body;
        const leave = await prisma.leaveRequest.findUnique({ where: { id } });
        if (!leave) throw new NotFoundError("Leave request not found.");
        if (!scope.memberEmployeeIds.includes(leave.employeeId)) {
          throw new ForbiddenError("Employee is outside your authorized team scope.");
        }
        if (leave.employeeId === empId) {
          throw new ForbiddenError("Self-approval of your own leave request is prohibited.");
        }
        if (leave.status !== "PENDING") {
          throw new ValidationError("This leave request is no longer pending.");
        }
        const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
        const targetStatus = body.decision === "Approved" ? "APPROVED" : "REJECTED";
        const year = leave.startDate.getFullYear();
        const days = toNum(leave.totalDays);
        const updated = await prisma.$transaction(async (tx) => {
          const rev = await tx.leaveRequest.update({
            where: { id },
            data: { status: targetStatus, approverName: leader?.fullName ?? "Team Leader", approverRole: "Team Leader", decisionNotes: body.comments }
          });
          const balance = await tx.leaveBalance.findFirst({ where: { employeeId: leave.employeeId, year, category: leave.category } });
          if (balance) {
            await tx.leaveBalance.update({
              where: { id: balance.id },
              data: {
                pendingDays: Math.max(0, toNum(balance.pendingDays) - days),
                ...targetStatus === "APPROVED" ? { usedDays: toNum(balance.usedDays) + days } : {}
              }
            });
          }
          await writeAuditLog(tx, {
            userId: req.userAuth.userId,
            employeeId: empId,
            action: `TL_LEAVE_${targetStatus}`,
            entityType: "leave_application",
            entityId: id,
            details: { targetEmployeeId: leave.employeeId, days },
            ipAddress: req.ip
          });
          return rev;
        });
        res.json({ leave: { ...updated, status: fromPrismaEnum(updated.status) }, message: `Leave request ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    }
  );
  router.post("/goals", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z15.object({
        teamId: uuidSchema.optional(),
        cycle: z15.string().trim().max(60).default("Q4 2026"),
        objective: z15.string().trim().min(2).max(300),
        targetValue: z15.string().trim().min(1).max(80),
        deadline: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/)
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const goal = await prisma.teamGoal.create({
        data: {
          id: crypto11.randomUUID(),
          teamId: team.id,
          ownerEmployeeId: empId,
          cycle: body.cycle,
          objective: body.objective,
          keyResultsJson: [],
          targetValue: body.targetValue,
          currentProgress: 0,
          deadline: body.deadline,
          status: "Active"
        }
      });
      res.status(201).json({ goal, message: "Team goal created." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/issues", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z15.object({
        teamId: uuidSchema.optional(),
        issueType: z15.string().trim().min(2).max(60).default("Blocker"),
        title: z15.string().trim().min(2).max(200),
        description: z15.string().trim().min(2).max(2e3),
        priority: z15.enum(["Low", "Medium", "High", "Critical"]).default("Medium"),
        targetResolutionDate: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/)
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const issue = await prisma.teamIssue.create({
        data: {
          id: crypto11.randomUUID(),
          teamId: team.id,
          issueType: body.issueType,
          title: body.title,
          description: body.description,
          ownerEmployeeId: empId,
          priority: body.priority,
          targetResolutionDate: body.targetResolutionDate,
          evidenceName: "",
          status: "Open",
          escalatedToManager: false
        }
      });
      res.status(201).json({ issue, message: "Team issue logged." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/escalations", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z15.object({
        teamId: uuidSchema.optional(),
        category: z15.string().trim().min(2).max(80).default("Delivery Risk"),
        subject: z15.string().trim().min(2).max(180),
        details: z15.string().trim().min(2).max(2e3),
        priority: z15.enum(["Low", "Medium", "High", "Critical"]).default("High")
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const escalation = await prisma.teamEscalation.create({
        data: {
          id: crypto11.randomUUID(),
          teamId: team.id,
          submittedByEmployeeId: empId,
          category: body.category,
          subject: body.subject,
          details: body.details,
          priority: body.priority,
          managerName: "Department Manager",
          status: "Open",
          managerResponse: ""
        }
      });
      res.status(201).json({ escalation, message: "Escalation sent to manager." });
    } catch (err) {
      next(err);
    }
  });
  router.post("/reports", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z15.object({
        teamId: uuidSchema.optional(),
        reportType: z15.enum(["Weekly", "Sprint", "Monthly"]).default("Weekly"),
        periodStart: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        periodEnd: z15.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        summary: z15.string().trim().min(2).max(3e3),
        achievements: z15.string().trim().min(2).max(2e3),
        challenges: z15.string().trim().max(2e3).optional().default("")
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const report = await prisma.teamReport.create({
        data: {
          id: crypto11.randomUUID(),
          teamId: team.id,
          submittedByEmployeeId: empId,
          reportType: body.reportType,
          periodStart: body.periodStart,
          periodEnd: body.periodEnd,
          summary: body.summary,
          achievements: body.achievements,
          challenges: body.challenges,
          risks: "",
          resourceRequirements: "",
          managerFeedback: ""
        }
      });
      res.status(201).json({ report, message: "Team status report submitted." });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

// backend/src/routes/v1/teamLeaderRoutes.ts
var RESTRICTED_HR_FIELDS2 = /* @__PURE__ */ new Set([
  "designation",
  "department_id",
  "departmentId",
  "salary",
  "role",
  "grade",
  "employment_type",
  "employment_status",
  "employee_code"
]);
var CreateActionItemSchema = z16.object({
  title: z16.string().trim().min(2).max(200),
  ownerName: z16.string().trim().min(2).max(160),
  dueDate: z16.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  decisionsSummary: z16.string().trim().max(1e3).optional().default("")
});
function createTeamLeaderRouter(prisma, authMiddleware) {
  const router = Router14();
  const { authenticate, requireRole, requirePermission } = authMiddleware;
  router.use(authenticate, requireRole("TEAM_LEADER"));
  router.put("/payroll/:id", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Team Leaders cannot view or modify employee salary/payroll records."));
  });
  router.put("/employees/:id/designation", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Official employee designations are controlled by HR."));
  });
  router.put("/attendance/:id", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Original attendance timestamps cannot be altered directly."));
  });
  router.put("/resources/assets/:id", (_req, _res, next) => {
    next(new ForbiddenError("Forbidden: Official asset assignments are managed by IT/Admin."));
  });
  router.get("/overview", requirePermission("employee.read", "report.view"), async (req, res, next) => {
    try {
      const tlEmpId = requireEmployeeId(req);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const todayDate = /* @__PURE__ */ new Date(`${today}T00:00:00Z`);
      const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
      const memberIds = scope.memberEmployeeIds;
      const teamIds = scope.teamIds;
      const [tlProfile, todayAttendance, onLeaveToday, tasks, teamProjects, pendingLeaves, pendingCorrections, attendanceRows, members, notifications] = await Promise.all([
        prisma.employee.findUnique({ where: { id: tlEmpId }, include: { department: { select: { name: true, code: true } } } }),
        memberIds.length > 0 ? prisma.attendanceRecord.findMany({ where: { employeeId: { in: memberIds }, attendanceDate: today }, select: { employeeId: true, status: true, isLate: true } }) : [],
        memberIds.length > 0 ? prisma.leaveRequest.findMany({
          where: { employeeId: { in: memberIds }, status: "APPROVED", startDate: { lte: todayDate }, endDate: { gte: todayDate } },
          distinct: ["employeeId"],
          select: { employeeId: true }
        }) : [],
        memberIds.length > 0 ? prisma.task.findMany({ where: { employeeId: { in: memberIds } }, include: { tlDetail: { select: { expectedDurationHours: true, tlStatus: true } } } }) : [],
        teamIds.length > 0 ? prisma.teamProject.findMany({ where: { teamId: { in: teamIds } }, include: { project: true } }) : [],
        memberIds.length > 0 ? prisma.leaveRequest.count({ where: { employeeId: { in: memberIds }, status: "PENDING" } }) : 0,
        memberIds.length > 0 ? prisma.attendanceCorrection.count({ where: { employeeId: { in: memberIds }, status: "Pending" } }) : 0,
        memberIds.length > 0 ? prisma.attendanceRecord.findMany({ where: { employeeId: { in: memberIds } }, orderBy: { attendanceDate: "desc" }, take: 70, select: { attendanceDate: true, totalWorkMinutes: true } }) : [],
        teamIds.length > 0 ? prisma.teamMember.findMany({ where: { teamId: { in: teamIds } }, include: { employee: { select: { id: true, fullName: true } } } }) : [],
        prisma.notification.findMany({ where: { employeeId: tlEmpId }, orderBy: { createdAt: "desc" }, take: 8 })
      ]);
      const activeTasks = tasks.filter((t) => t.tlDetail?.tlStatus !== "Cancelled");
      const tasksAssigned = activeTasks.length;
      const tasksCompleted = activeTasks.filter((t) => t.status === "COMPLETED").length;
      const tasksPending = activeTasks.filter((t) => t.status !== "COMPLETED").length;
      const tasksOverdue = activeTasks.filter((t) => t.status === "OVERDUE" || t.status !== "COMPLETED" && toIsoDate(t.dueDate) < today).length;
      const pendingReviews = activeTasks.filter((t) => ["SUBMITTED", "UNDER_REVIEW"].includes(t.status)).length;
      const projects = teamProjects.map((tp) => tp.project);
      const attAgg = /* @__PURE__ */ new Map();
      for (const r of attendanceRows) {
        const cur = attAgg.get(r.attendanceDate) ?? { attendance_date: r.attendanceDate, present_count: 0, total_hours: 0 };
        cur.present_count += 1;
        cur.total_hours = Number((cur.total_hours + r.totalWorkMinutes / 60).toFixed(1));
        attAgg.set(r.attendanceDate, cur);
      }
      const workloadDistribution = members.map((m) => {
        const empTasks = activeTasks.filter((t) => t.employeeId === m.employeeId && t.status !== "COMPLETED");
        return {
          employeeId: m.employeeId,
          fullName: m.employee.fullName,
          capacityHours: toNum(m.weeklyCapacityHours),
          allocatedHours: empTasks.reduce((s, t) => s + toNum(t.tlDetail?.expectedDurationHours, 8), 0),
          pendingTasks: empTasks.length
        };
      });
      const taskStatusLabels = ["New", "Accepted", "In Progress", "Submitted", "Under Review", "Completed", "Rework Required", "Overdue"];
      const taskStatusDistribution = taskStatusLabels.map((label) => ({
        status: label,
        count: activeTasks.filter((t) => fromPrismaEnum(t.status) === label).length
      }));
      res.json({
        leader: tlProfile ? {
          ...serializeEmployeeSelfProfile(tlProfile),
          teamNames: scope.teams.map((t) => t.name),
          primaryTeam: scope.teams[0] ?? null,
          currentDate: today
        } : null,
        teams: scope.teams,
        summaryCards: {
          totalTeamMembers: memberIds.length,
          activeEmployees: todayAttendance.length,
          employeesOnLeave: onLeaveToday.length,
          employeesAbsent: Math.max(0, memberIds.length - todayAttendance.length - onLeaveToday.length),
          tasksAssigned,
          tasksCompleted,
          pendingTasks: tasksPending,
          overdueTasks: tasksOverdue,
          activeProjects: projects.filter((p) => p.status === "ACTIVE").length,
          upcomingDeadlines: activeTasks.filter((t) => t.status !== "COMPLETED" && toIsoDate(t.dueDate) >= today).length,
          teamProductivity: tasksAssigned > 0 ? Math.round(activeTasks.reduce((s, t) => s + t.progressPercent, 0) / tasksAssigned) : 0,
          pendingTeamRequests: pendingLeaves + pendingCorrections + pendingReviews
        },
        charts: {
          attendanceSeries: Array.from(attAgg.values()).slice(0, 7).reverse(),
          workloadDistribution,
          projectProgress: projects.map((p) => ({ name: p.name, progress: p.progressPercent, status: fromPrismaEnum(p.status) })),
          taskStatusDistribution
        },
        notifications: notifications.map(serializeNotification)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/search", requirePermission("employee.read"), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { q } = req.query;
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const [members, tasks, teamProjects, issues, docs] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.employee.findMany({ where: { id: { in: scope.memberEmployeeIds }, OR: [{ fullName: { contains: q, mode: "insensitive" } }, { designation: { contains: q, mode: "insensitive" } }] }, take: 6, select: { id: true, fullName: true, designation: true } }) : [],
        scope.memberEmployeeIds.length > 0 ? prisma.task.findMany({ where: { employeeId: { in: scope.memberEmployeeIds }, OR: [{ title: { contains: q, mode: "insensitive" } }, { taskCode: { contains: q, mode: "insensitive" } }] }, take: 8, select: { id: true, taskCode: true, title: true, status: true } }) : [],
        scope.teamIds.length > 0 ? prisma.teamProject.findMany({ where: { teamId: { in: scope.teamIds }, project: { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } }, include: { project: { select: { id: true, code: true, name: true, status: true } } }, take: 6 }) : [],
        scope.teamIds.length > 0 ? prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds }, title: { contains: q, mode: "insensitive" } }, take: 6, select: { id: true, title: true, status: true } }) : [],
        scope.teamIds.length > 0 ? prisma.teamDocument.findMany({ where: { teamId: { in: scope.teamIds }, title: { contains: q, mode: "insensitive" } }, take: 6, select: { id: true, title: true, folder: true } }) : []
      ]);
      res.json({
        results: [
          ...members.map((m) => ({ id: `mem-${m.id}`, category: "Team Member", title: m.fullName, subtitle: m.designation, module: "team-directory" })),
          ...tasks.map((t) => ({ id: `task-${t.id}`, category: "Task", title: `${t.taskCode}: ${t.title}`, subtitle: fromPrismaEnum(t.status), module: "task-monitoring" })),
          ...teamProjects.map((tp) => ({ id: `prj-${tp.project.id}`, category: "Project", title: `${tp.project.code}: ${tp.project.name}`, subtitle: fromPrismaEnum(tp.project.status), module: "projects" })),
          ...issues.map((i) => ({ id: `iss-${i.id}`, category: "Issue / Risk", title: i.title, subtitle: i.status, module: "issues" })),
          ...docs.map((d) => ({ id: `doc-${d.id}`, category: "Document", title: d.title, subtitle: d.folder, module: "documents" }))
        ]
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/team", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const [memberRows, attendance, skills, teamProjects] = await Promise.all([
        scope.teamIds.length > 0 ? prisma.teamMember.findMany({
          where: { teamId: { in: scope.teamIds } },
          include: { employee: { include: { department: { select: { name: true } } } }, team: { select: { name: true } } }
        }) : [],
        scope.memberEmployeeIds.length > 0 ? prisma.attendanceRecord.findMany({ where: { employeeId: { in: scope.memberEmployeeIds }, attendanceDate: today } }) : [],
        scope.memberEmployeeIds.length > 0 ? prisma.employeeSkill.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } } }) : [],
        scope.teamIds.length > 0 ? prisma.teamProject.findMany({ where: { teamId: { in: scope.teamIds } }, include: { project: true } }) : []
      ]);
      const attMap = new Map(attendance.map((a) => [a.employeeId, a]));
      res.json({
        teams: scope.teams,
        members: memberRows.map((tm) => ({
          id: tm.employee.id,
          employee_code: tm.employee.employeeCode,
          full_name: tm.employee.fullName,
          designation: tm.employee.designation,
          department_name: tm.employee.department.name,
          team_name: tm.team.name,
          role_in_team: tm.roleInTeam,
          weekly_capacity_hours: toNum(tm.weeklyCapacityHours),
          attendance_status: attMap.get(tm.employeeId)?.status ?? "Not Checked In",
          skills: skills.filter((s) => s.employeeId === tm.employeeId)
        })),
        teamProjects: teamProjects.map((tp) => ({ ...tp.project, objectives: tp.objectives, priority: tp.priority, status: fromPrismaEnum(tp.project.status) }))
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/team/members/:employeeId", requirePermission("employee.read"), validateParams(EmployeeIdParamSchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { employeeId } = req.params;
      if (!scope.memberEmployeeIds.includes(employeeId)) {
        throw new ForbiddenError("Forbidden: Employee does not belong to your authorized team.");
      }
      const [member, tasks, attendance, leaves, projects, reviews] = await Promise.all([
        prisma.employee.findUnique({
          where: { id: employeeId },
          select: { id: true, employeeCode: true, fullName: true, designation: true, workEmail: true, workLocation: true, employmentStatus: true, department: { select: { name: true } } }
        }),
        prisma.task.findMany({ where: { employeeId }, orderBy: { dueDate: "asc" } }),
        prisma.attendanceRecord.findMany({ where: { employeeId }, orderBy: { attendanceDate: "desc" }, take: 14 }),
        prisma.leaveRequest.findMany({ where: { employeeId }, orderBy: { createdAt: "desc" }, take: 10 }),
        prisma.projectMember.findMany({ where: { employeeId }, include: { project: true } }),
        prisma.performanceReview.findMany({ where: { employeeId } })
      ]);
      res.json({ member, tasks, attendance, leaves, projects, reviews });
    } catch (err) {
      next(err);
    }
  });
  router.get("/tasks", requirePermission("employee.read"), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { page, limit } = req.query;
      if (scope.memberEmployeeIds.length === 0) {
        res.json({ tasks: [], comments: [], reviewHistory: [], pagination: buildPaginationMeta(0, page, limit) });
        return;
      }
      const [total, tasks, comments, reviewHistory] = await Promise.all([
        prisma.task.count({ where: { employeeId: { in: scope.memberEmployeeIds } } }),
        prisma.task.findMany({
          where: { employeeId: { in: scope.memberEmployeeIds } },
          skip: (page - 1) * limit,
          take: limit,
          include: { assignee: { select: { fullName: true } }, project: { select: { name: true } }, tlDetail: true },
          orderBy: { dueDate: "asc" }
        }),
        prisma.taskComment.findMany({ where: { task: { employeeId: { in: scope.memberEmployeeIds } } }, orderBy: { createdAt: "desc" }, take: 40 }),
        prisma.taskReviewHistory.findMany({ where: { task: { employeeId: { in: scope.memberEmployeeIds } } }, orderBy: { createdAt: "desc" }, take: 40 })
      ]);
      res.json({
        tasks: tasks.map((t) => ({ ...t, assignee_name: t.assignee.fullName, project_name: t.project?.name ?? "", status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority) })),
        comments,
        reviewHistory,
        pagination: buildPaginationMeta(total, page, limit)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/projects", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const teamProjects = scope.teamIds.length > 0 ? await prisma.teamProject.findMany({
        where: { teamId: { in: scope.teamIds } },
        include: { project: { include: { milestones: true, members: { include: { employee: { select: { id: true, fullName: true } } } }, discussions: { orderBy: { createdAt: "desc" }, take: 20 } } } }
      }) : [];
      res.json({
        projects: teamProjects.map((tp) => ({ ...tp.project, status: fromPrismaEnum(tp.project.status), is_delayed: tp.isDelayed })),
        milestones: teamProjects.flatMap((tp) => tp.project.milestones),
        members: teamProjects.flatMap((tp) => tp.project.members),
        discussions: teamProjects.flatMap((tp) => tp.project.discussions)
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/goals", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const goals = scope.teamIds.length > 0 ? await prisma.teamGoal.findMany({ where: { teamId: { in: scope.teamIds } }, include: { team: { select: { name: true } }, owner: { select: { fullName: true } } }, orderBy: { deadline: "asc" } }) : [];
      res.json({ goals: goals.map((g) => ({ ...g, team_name: g.team.name, owner_name: g.owner?.fullName ?? null })) });
    } catch (err) {
      next(err);
    }
  });
  router.get("/attendance", requirePermission("attendance.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const view = typeof req.query.view === "string" ? req.query.view : "all";
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      let dateWhere = {};
      if (view === "daily") dateWhere = { attendanceDate: today };
      else if (view === "weekly") {
        const d = /* @__PURE__ */ new Date();
        d.setDate(d.getDate() - 7);
        dateWhere = { attendanceDate: { gte: d.toISOString().slice(0, 10) } };
      } else if (view === "monthly") {
        dateWhere = { attendanceDate: { startsWith: today.slice(0, 7) } };
      }
      const [records, corrections] = scope.memberEmployeeIds.length > 0 ? await Promise.all([
        prisma.attendanceRecord.findMany({
          where: { employeeId: { in: scope.memberEmployeeIds }, ...dateWhere },
          include: { employee: { select: { fullName: true, employeeCode: true } } },
          orderBy: { attendanceDate: "desc" },
          take: 120
        }),
        prisma.attendanceCorrection.findMany({
          where: { employeeId: { in: scope.memberEmployeeIds } },
          include: {
            employee: { select: { fullName: true, employeeCode: true } },
            attendance: { select: { reportedLoginTime: true, reportedLogoutTime: true } }
          },
          orderBy: { createdAt: "desc" },
          take: 40
        })
      ]) : [[], []];
      res.json({
        records: records.map((r) => serializeAttendanceRecord(r, today)),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        canApproveCorrections: scope.canApproveAttendanceCorrections
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/leaves", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const requests = scope.memberEmployeeIds.length > 0 ? await prisma.leaveRequest.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: "desc" } }) : [];
      res.json({
        requests: requests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, status: fromPrismaEnum(r.status), total_days: toNum(r.totalDays) })),
        canApproveLeaves: scope.canApproveLeaves
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/performance", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [members, goals, reviews] = scope.memberEmployeeIds.length > 0 ? await Promise.all([
        prisma.employee.findMany({ where: { id: { in: scope.memberEmployeeIds } }, select: { id: true, fullName: true, designation: true } }),
        prisma.goalOkr.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } } }),
        prisma.performanceReview.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true } } } })
      ]) : [[], [], []];
      res.json({ memberProgress: members, goals, reviews });
    } catch (err) {
      next(err);
    }
  });
  router.get("/training", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [skills, progress, recommendations] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.employeeSkill.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } } }) : [],
        scope.memberEmployeeIds.length > 0 ? prisma.employeeLearning.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { course: true } }) : [],
        scope.teamIds.length > 0 ? prisma.trainingRecommendation.findMany({ where: { teamId: { in: scope.teamIds } } }) : []
      ]);
      res.json({ skills, progress, recommendations });
    } catch (err) {
      next(err);
    }
  });
  router.get("/recognition", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [verifiedAwards, recommendations] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.recognition.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true } } } }) : [],
        scope.teamIds.length > 0 ? prisma.recognitionRecommendation.findMany({ where: { teamId: { in: scope.teamIds } }, include: { employee: { select: { fullName: true } } } }) : []
      ]);
      res.json({ verifiedAwards, recommendations });
    } catch (err) {
      next(err);
    }
  });
  router.get("/communications", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const tlEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
      const deptIds = Array.from(new Set(scope.teams.map((t) => t.department_id)));
      const [messages, announcements, recipients] = await Promise.all([
        prisma.message.findMany({ where: { OR: [{ senderEmployeeId: tlEmpId }, { recipientEmployeeId: tlEmpId }] }, orderBy: { createdAt: "desc" }, take: 30 }),
        prisma.announcement.findMany({ where: { OR: [{ scope: "Company" }, ...deptIds.length ? [{ departmentId: { in: deptIds } }] : []] }, orderBy: { publishedAt: "desc" }, take: 20 }),
        scope.memberEmployeeIds.length > 0 ? prisma.employee.findMany({ where: { id: { in: scope.memberEmployeeIds } }, select: { id: true, fullName: true, designation: true } }) : []
      ]);
      res.json({ messages, announcements, recipients });
    } catch (err) {
      next(err);
    }
  });
  router.get("/meetings", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const tlEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
      const [meetings, actionItems] = await Promise.all([
        prisma.meeting.findMany({
          where: {
            OR: [
              { organizerEmail: req.userAuth.email },
              { participants: { some: { employeeId: tlEmpId } } }
            ]
          },
          orderBy: { startDatetime: "desc" }
        }),
        scope.teamIds.length > 0 ? prisma.meetingActionItem.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: "desc" } }) : []
      ]);
      res.json({ meetings, actionItems });
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/meetings/:meetingId/action-items",
    requirePermission("task.create"),
    validateParams(z16.object({ meetingId: uuidSchema })),
    validateBody(CreateActionItemSchema),
    async (req, res, next) => {
      try {
        const tlEmpId = requireEmployeeId(req);
        const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
        if (scope.teamIds.length === 0) {
          throw new ForbiddenError("Forbidden: No team assigned to this Team Leader.");
        }
        const { meetingId } = req.params;
        const meeting = await prisma.meeting.findFirst({
          where: {
            id: meetingId,
            OR: [
              { organizerEmail: req.userAuth.email },
              { participants: { some: { employeeId: { in: [tlEmpId, ...scope.memberEmployeeIds] } } } }
            ]
          },
          select: { id: true }
        });
        if (!meeting) {
          throw new ForbiddenError("Forbidden: You do not have access to this meeting.");
        }
        const body = req.body;
        const actionItem = await prisma.meetingActionItem.create({
          data: {
            meetingId,
            teamId: scope.teamIds[0],
            title: body.title,
            ownerName: body.ownerName,
            dueDate: body.dueDate,
            status: "Open",
            decisionsSummary: body.decisionsSummary
          }
        });
        res.status(201).json({ actionItem });
      } catch (err) {
        next(err);
      }
    }
  );
  router.get("/documents", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const documents = scope.teamIds.length > 0 ? await prisma.teamDocument.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: "desc" } }) : [];
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });
  router.get("/documents/:id/download", requirePermission("employee.read"), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { id } = req.params;
      const doc = await prisma.teamDocument.findUnique({ where: { id } });
      if (!doc || !scope.teamIds.includes(doc.teamId)) {
        throw new ForbiddenError("Forbidden: Document outside authorized team.");
      }
      sendSafeExport(res, {
        format: "txt",
        filenameBase: sanitizeExportFilename(doc.fileName, "txt"),
        content: `BRIGHT GRID GLOBAL \u2014 TEAM DOCUMENT
Title: ${doc.title}
Folder: ${doc.folder}
Version: ${doc.version}
Uploaded By: ${doc.uploadedByName}`
      });
    } catch (err) {
      next(err);
    }
  });
  router.get("/issues", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [issues, comments] = scope.teamIds.length > 0 ? await Promise.all([
        prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds } }, include: { owner: { select: { fullName: true } }, project: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.teamIssueComment.findMany({ where: { issue: { teamId: { in: scope.teamIds } } }, orderBy: { createdAt: "desc" } })
      ]) : [[], []];
      res.json({ issues, comments });
    } catch (err) {
      next(err);
    }
  });
  router.get("/resources", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [assignedAssets, requests] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.companyAsset.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true } } } }) : [],
        scope.teamIds.length > 0 ? prisma.teamResourceRequest.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: "desc" } }) : []
      ]);
      res.json({ assignedAssets, requests });
    } catch (err) {
      next(err);
    }
  });
  router.get("/escalations", requirePermission("employee.read"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const escalations = scope.teamIds.length > 0 ? await prisma.teamEscalation.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: "desc" } }) : [];
      res.json({ escalations });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const reports = scope.teamIds.length > 0 ? await prisma.teamReport.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: "desc" } }) : [];
      res.json({ reports });
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/export", requirePermission("report.view"), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const kind = String(req.query.kind ?? "Team Productivity Report");
      const format = validateExportFormat(req.query.format ?? "csv");
      const tasks = scope.memberEmployeeIds.length > 0 ? await prisma.task.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { assignee: { select: { fullName: true } } }, orderBy: { dueDate: "asc" } }) : [];
      if (format === "html") {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL \u2014 ${escapeHtml(kind)}</h1>
          <p>Team Leader: ${escapeHtml(req.userAuth.fullName)}</p>
          <table><tr><th>Code</th><th>Task</th><th>Assignee</th><th>Status</th><th>Progress</th><th>Due Date</th></tr>
          ${tasks.map((t) => `<tr><td>${escapeHtml(t.taskCode)}</td><td>${escapeHtml(t.title)}</td><td>${escapeHtml(t.assignee.fullName)}</td><td>${escapeHtml(fromPrismaEnum(t.status))}</td><td>${t.progressPercent}%</td><td>${escapeHtml(toIsoDate(t.dueDate))}</td></tr>`).join("")}
          </table></body></html>`;
        sendSafeExport(res, { format: "html", filenameBase: "bgg-team-report", content: html });
        return;
      }
      const csv = buildSafeCsv(
        ["TaskCode", "Title", "Assignee", "Status", "Progress", "DueDate"],
        tasks.map((t) => [t.taskCode, t.title, t.assignee.fullName, fromPrismaEnum(t.status), `${t.progressPercent}%`, toIsoDate(t.dueDate)])
      );
      sendSafeExport(res, { format: "csv", filenameBase: "bgg-team-report", content: csv });
    } catch (err) {
      next(err);
    }
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [scope, profile] = await Promise.all([
        getAuthorizedTeamScope(prisma, empId),
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } })
      ]);
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null, assignedTeams: scope.teams });
    } catch (err) {
      next(err);
    }
  });
  router.put("/profile", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      for (const key of Object.keys(req.body ?? {})) {
        if (RESTRICTED_HR_FIELDS2.has(key)) {
          throw new ForbiddenError(`Forbidden: Official HR field '${key}' cannot be modified by Team Leaders.`);
        }
      }
      const schema = z16.object({
        phone: z16.string().trim().max(40).optional(),
        personalEmail: z16.string().trim().max(255).optional(),
        address: z16.string().trim().max(500).optional()
      });
      const body = schema.parse(req.body);
      await prisma.employee.update({
        where: { id: empId },
        data: {
          ...body.phone !== void 0 ? { phone: body.phone } : {},
          ...body.personalEmail !== void 0 ? { personalEmail: body.personalEmail } : {},
          ...body.address !== void 0 ? { address: body.address } : {}
        }
      });
      res.json({ message: "Permitted profile contact details updated." });
    } catch (err) {
      next(err);
    }
  });
  router.get("/notifications", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [rows, preferences] = await Promise.all([
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: "desc" }, take: 50 }),
        prisma.notificationPreference.findUnique({ where: { employeeId: empId } })
      ]);
      res.json({ notifications: rows.map(serializeNotification), preferences });
    } catch (err) {
      next(err);
    }
  });
  router.patch("/notifications/:id/read", validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params;
      await prisma.notification.updateMany({ where: id === "all" ? { employeeId: empId } : { id, employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.post("/notifications/mark-all-read", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      await prisma.notification.updateMany({ where: { employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.put("/notifications/preferences", async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const preferences = await prisma.notificationPreference.upsert({
        where: { employeeId: empId },
        create: {
          employeeId: empId,
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts),
          payrollAlerts: false
        },
        update: {
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts)
        }
      });
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  });
  router.use("/", createTeamLeaderWorkflowRouter(prisma, authMiddleware));
  return router;
}

// backend/src/routes/v1/index.ts
function hasAuthDelegates(prisma) {
  return Boolean(prisma.session && prisma.user && prisma.loginHistory && prisma.auditLog && prisma.$transaction);
}
function hasFullDashboardPrisma(prisma) {
  const p = prisma;
  return Boolean(hasAuthDelegates(prisma) && p.employee && p.department && p.project && p.task);
}
function createV1Router(depsOrPrisma) {
  const router = Router15();
  const deps = "prisma" in depsOrPrisma ? depsOrPrisma : { prisma: depsOrPrisma };
  router.use("/health", createHealthRouter(deps.prisma));
  if (deps.env && hasAuthDelegates(deps.prisma)) {
    const allowedOrigins = deps.env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean);
    const supabaseGateway = deps.supabaseGateway !== void 0 ? deps.supabaseGateway : createSupabaseAuthGateway(deps.env);
    const authMiddleware = createAuthMiddleware({
      jwtSecret: deps.env.JWT_SECRET,
      cookieName: deps.env.COOKIE_NAME,
      allowedOrigins,
      prisma: deps.prisma,
      supabaseGateway
    });
    router.use(
      "/auth",
      createAuthRouter({
        env: deps.env,
        prisma: deps.prisma,
        authMiddleware,
        authRateLimiter: deps.authRateLimiter,
        supabaseGateway
      })
    );
    if (hasFullDashboardPrisma(deps.prisma)) {
      router.use("/ceo", createCeoRouter(deps.prisma, authMiddleware));
      router.use("/hr", createHrRouter(deps.prisma, authMiddleware, supabaseGateway));
      router.use("/finance", createFinanceRouter(deps.prisma, authMiddleware));
      router.use("/pdo", createPdoRouter(deps.prisma, authMiddleware));
      router.use("/manager", createManagerRouter(deps.prisma, authMiddleware));
      router.use("/team-leader", createTeamLeaderRouter(deps.prisma, authMiddleware));
      router.use("/employee", createEmployeeRouter(deps.prisma, authMiddleware));
      router.use("/admin", createAdminRouter(deps.prisma, authMiddleware, supabaseGateway));
    }
  }
  return router;
}

// backend/src/middleware/errorHandler.ts
import { ZodError } from "zod";
function errorHandler(err, req, res, _next) {
  const requestId = req.requestId ?? "unknown";
  if (err instanceof AppError) {
    recordDiagnosticError(err.code, err.statusCode);
    if (err.statusCode >= 500) {
      emitStructuredErrorLog({
        requestId,
        method: req.method,
        path: req.path,
        statusCode: err.statusCode,
        errorCategory: err.code,
        message: err.message
      });
    }
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      requestId,
      error: {
        code: err.code,
        ...err.details !== void 0 ? { details: err.details } : {}
      }
    });
    return;
  }
  if (err instanceof ZodError) {
    recordDiagnosticError("VALIDATION_ERROR", 422);
    res.status(422).json({
      success: false,
      message: "Validation failed",
      requestId,
      error: {
        code: "VALIDATION_ERROR",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
      }
    });
    return;
  }
  const candidate = err && typeof err === "object" ? err : {};
  if (candidate.type === "entity.parse.failed" || candidate.status === 400 || candidate.statusCode === 400 || err instanceof SyntaxError && (candidate.status === 400 || candidate.statusCode === 400)) {
    recordDiagnosticError("INVALID_JSON", 400);
    res.status(400).json({
      success: false,
      message: "Malformed JSON request body.",
      requestId,
      error: { code: "INVALID_JSON" }
    });
    return;
  }
  if (candidate.type === "entity.too.large" || candidate.status === 413 || candidate.statusCode === 413) {
    recordDiagnosticError("PAYLOAD_TOO_LARGE", 413);
    res.status(413).json({
      success: false,
      message: "Request payload exceeds maximum allowed size.",
      requestId,
      error: { code: "PAYLOAD_TOO_LARGE" }
    });
    return;
  }
  const prismaCode = candidate.code;
  if (prismaCode === "P2002") {
    recordDiagnosticError("UNIQUE_CONSTRAINT_VIOLATION", 409);
    res.status(409).json({
      success: false,
      message: "A record with this unique field already exists",
      requestId,
      error: { code: "UNIQUE_CONSTRAINT_VIOLATION" }
    });
    return;
  }
  if (prismaCode === "P2025") {
    recordDiagnosticError("RECORD_NOT_FOUND", 404);
    res.status(404).json({
      success: false,
      message: "Requested record was not found",
      requestId,
      error: { code: "RECORD_NOT_FOUND" }
    });
    return;
  }
  if (prismaCode === "P2003") {
    recordDiagnosticError("FOREIGN_KEY_VIOLATION", 400);
    res.status(400).json({
      success: false,
      message: "Invalid relational reference supplied",
      requestId,
      error: { code: "FOREIGN_KEY_VIOLATION" }
    });
    return;
  }
  if (prismaCode === "P2000" || prismaCode === "P2023") {
    recordDiagnosticError("INVALID_INPUT", 400);
    res.status(400).json({
      success: false,
      message: "Invalid identifier or input format.",
      requestId,
      error: { code: "INVALID_INPUT" }
    });
    return;
  }
  if (isTransientDatabaseError(err)) {
    const category = prismaCode ? `DATABASE_${prismaCode}` : "DATABASE_UNAVAILABLE";
    recordDiagnosticError(category, 503);
    emitStructuredErrorLog({
      requestId,
      method: req.method,
      path: req.path,
      statusCode: 503,
      errorCategory: category,
      message: sanitizeLogText(err)
    });
    res.setHeader("Retry-After", "2");
    res.status(503).json({
      success: false,
      message: "Database service is temporarily busy or unavailable. Please retry in a moment.",
      requestId,
      error: { code: "DATABASE_UNAVAILABLE" }
    });
    return;
  }
  recordDiagnosticError("INTERNAL_SERVER_ERROR", 500);
  emitStructuredErrorLog({
    requestId,
    method: req.method,
    path: req.path,
    statusCode: 500,
    errorCategory: prismaCode ? `UNHANDLED_${prismaCode}` : "INTERNAL_SERVER_ERROR",
    message: sanitizeLogText(err)
  });
  res.status(500).json({
    success: false,
    message: "Internal server error",
    requestId,
    error: { code: "INTERNAL_SERVER_ERROR" }
  });
}

// backend/src/app.ts
function createApp({ env, prisma, authRateLimiter, supabaseGateway }) {
  const app = express();
  const allowedOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(requestContextMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin, allowedOrigins)) {
          callback(null, true);
          return;
        }
        callback(new ForbiddenError(`CORS policy denied origin: ${origin}`));
      },
      credentials: true
    })
  );
  app.use(
    rateLimit2({
      windowMs: 15 * 60 * 1e3,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path === "/api/health" || req.path === "/api/v1/health",
      message: {
        success: false,
        message: "Too many requests, please retry later.",
        error: { code: "RATE_LIMITED" }
      }
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  const apiRouter = createV1Router({ prisma, env, authRateLimiter, supabaseGateway });
  app.use("/api/health", createHealthRouter(prisma));
  app.use("/api/v1", apiRouter);
  app.use("/api", apiRouter);
  app.use((req, _res, next) => {
    next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
  });
  app.use(errorHandler);
  return app;
}

// backend/api/index.ts
var cachedHandler = null;
function getServerlessApp() {
  if (!cachedHandler) {
    const env = loadEnv();
    const prisma = getPrismaClient();
    cachedHandler = createApp({ env, prisma });
  }
  return cachedHandler;
}
function handler(req, res) {
  try {
    const app = getServerlessApp();
    return app(req, res);
  } catch (err) {
    const requestId = crypto12.randomUUID();
    console.error(
      JSON.stringify({
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        level: "error",
        service: "bright-grid-global-api",
        requestId,
        errorCategory: "SERVERLESS_STARTUP_FAILURE",
        message: sanitizeLogText(err)
      })
    );
    res.status(503).json({
      success: false,
      message: "Backend service failed to initialize. Please retry or contact IT support.",
      requestId,
      error: { code: "SERVICE_UNAVAILABLE" }
    });
    return void 0;
  }
}
export {
  handler as default,
  getServerlessApp
};
