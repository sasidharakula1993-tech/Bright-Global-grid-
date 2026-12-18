import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  buildWorkSessionState,
  PaginationQuerySchema,
  serializeAttendanceAuditLog,
  serializeAttendanceBreak,
  serializeAttendanceCorrection,
  serializeAttendanceRecord,
  uuidSchema,
} from '../../utils/dto.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildSafeCsv, sendSafeExport } from '../../utils/exportSecurity.js';

function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function calculateWorkMinutes(
  loginTime: string,
  logoutTime: string,
  breakMinutes: number,
  isNightShift: boolean,
): number | null {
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

const ManualLoginSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid attendance date (YYYY-MM-DD) is required.'),
  manualLoginTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Valid manual login time (HH:MM) is required.'),
  workLocation: z.enum(['Office', 'Remote', 'Hybrid', 'Other']),
  remarks: z.string().trim().max(500).optional().default(''),
});

const ManualLogoutSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid attendance date (YYYY-MM-DD) is required.'),
  manualLogoutTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Valid manual logout time (HH:MM) is required.'),
  eodSummary: z.string().trim().min(1, 'End-of-Day Work Summary is required.').max(2000),
  remarks: z.string().trim().max(500).optional().default(''),
});

const BreakStartSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  breakStart: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Valid break start time (HH:MM) is required.'),
  breakType: z.string().trim().max(40).optional().default('Standard Break'),
  notes: z.string().trim().max(500).optional().default(''),
});

const BreakEndSchema = z.object({
  breakId: uuidSchema,
  breakEnd: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Valid break end time (HH:MM) is required.'),
});

const CorrectionSchema = z
  .object({
    attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Attendance date (YYYY-MM-DD) is required.'),
    requestedLoginTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .nullable()
      .optional(),
    requestedLogoutTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .nullable()
      .optional(),
    reason: z.string().trim().min(2, 'Correction reason is required.').max(1000),
  })
  .refine((d) => Boolean(d.requestedLoginTime || d.requestedLogoutTime), {
    message: 'Provide at least one requested login or logout time.',
  });

const ShiftRequestSchema = z.object({
  requestedShiftId: uuidSchema,
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(2).max(500),
});

const StartWorkSchema = z
  .object({
    workLocation: z.enum(['Office', 'Remote', 'Hybrid', 'Other']).optional(),
    remarks: z.string().trim().max(500).optional().default(''),
  })
  .optional()
  .default({});

const EndWorkSchema = z
  .object({
    eodSummary: z.string().trim().max(2000).optional().default(''),
    remarks: z.string().trim().max(500).optional().default(''),
  })
  .optional()
  .default({});

export function createEmployeeAttendanceRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { requirePermission } = authMiddleware;

  router.get('/', validateQuery(PaginationQuerySchema.extend({ view: z.enum(['all', 'daily', 'weekly', 'monthly']).optional().default('all') })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { view, page, limit } = req.query as unknown as { view: string; page: number; limit: number };
      const today = new Date().toISOString().slice(0, 10);

      let dateWhere: Record<string, unknown> = {};
      if (view === 'daily') dateWhere = { attendanceDate: today };
      else if (view === 'weekly') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        dateWhere = { attendanceDate: { gte: d.toISOString().slice(0, 10) } };
      } else if (view === 'monthly') {
        dateWhere = { attendanceDate: { startsWith: today.slice(0, 7) } };
      }

      const [total, records, breaks, corrections, auditLogs, activeShift, todayRecord] = await Promise.all([
        prisma.attendanceRecord.count({ where: { employeeId: empId, ...dateWhere } }),
        prisma.attendanceRecord.findMany({
          where: { employeeId: empId, ...dateWhere },
          orderBy: { attendanceDate: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.attendanceBreak.findMany({ where: { employeeId: empId }, orderBy: { serverCreatedAt: 'desc' }, take: 40 }),
        prisma.attendanceCorrection.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 30 }),
        prisma.attendanceAuditLog.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 40 }),
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true }, orderBy: { effectiveFrom: 'desc' } }),
        prisma.attendanceRecord.findUnique({ where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } } }),
      ]);

      const serializedRecords = records.map((r) => serializeAttendanceRecord(r, today));
      const missingLogoutDates = serializedRecords
        .filter((r) => r.missingCheckout)
        .map((r) => r.attendanceDate);

      res.json({
        records: serializedRecords,
        breaks: breaks.map(serializeAttendanceBreak),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        auditLogs: auditLogs.map(serializeAttendanceAuditLog),
        activeShift: activeShift
          ? {
              ...activeShift.shift,
              start_time: activeShift.shift.startTime,
              end_time: activeShift.shift.endTime,
              grace_minutes: activeShift.shift.graceMinutes,
              is_night_shift: activeShift.shift.isNightShift ? 1 : 0,
              effective_from: activeShift.effectiveFrom,
            }
          : null,
        workSession: buildWorkSessionState(todayRecord, new Date(), today),
        missingLogoutDates,
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', requirePermission('attendance.update'), validateBody(ManualLoginSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { attendanceDate, manualLoginTime, workLocation, remarks } = req.body as z.infer<typeof ManualLoginSchema>;
      const loginMins = parseTimeToMinutes(manualLoginTime)!;

      const existing = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictError(
          `An employee-reported login entry already exists for ${attendanceDate}. Submit a controlled attendance correction request if an adjustment is needed.`,
        );
      }

      const [activeShift, holiday] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.calendarEvent.findFirst({
          where: { isCompanyWide: true, eventType: 'Company Holiday', startDatetime: { startsWith: attendanceDate } },
          select: { id: true },
        }),
      ]);

      const shiftStartMins = parseTimeToMinutes(activeShift?.shift.startTime ?? '09:00') ?? 540;
      const grace = activeShift?.shift.graceMinutes ?? 15;
      const isLate = loginMins > shiftStartMins + grace;
      const serverSubmittedAt = new Date();

      const record = await prisma.$transaction(async (tx) => {
        const created = await tx.attendanceRecord.create({
          data: {
            employeeId: empId,
            attendanceDate,
            reportedLoginTime: manualLoginTime,
            loginLocation: workLocation,
            loginRemarks: remarks,
            loginServerSubmittedAt: serverSubmittedAt,
            status: 'Checked In (Employee-Reported)',
            isLate,
            isHolidayWork: Boolean(holiday),
          },
        });

        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: created.id,
            employeeId: empId,
            action: 'MANUAL_LOGIN_SUBMITTED',
            previousDataJson: {},
            newDataJson: {
              attendanceDate,
              reportedLoginTime: manualLoginTime,
              workLocation,
              isLate,
            },
            actorUserId: req.userAuth!.userId,
          },
        });

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'ATTENDANCE_MANUAL_LOGIN',
          entityType: 'attendance',
          entityId: created.id,
          details: { attendanceDate, reportedLoginTime: manualLoginTime, workLocation },
          ipAddress: req.ip,
        });

        return created;
      });

      res.status(201).json({
        record: serializeAttendanceRecord(record),
        workSession: buildWorkSessionState(record),
        message: 'Employee-reported login time saved with separate server submission timestamp.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', requirePermission('attendance.update'), validateBody(ManualLogoutSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { attendanceDate, manualLogoutTime, eodSummary, remarks } = req.body as z.infer<typeof ManualLogoutSchema>;

      const record = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate } },
      });
      if (!record) {
        throw new NotFoundError(`No login record found for ${attendanceDate}. Please submit your manual login time first.`);
      }
      if (record.reportedLogoutTime) {
        throw new ConflictError(`Manual logout time was already recorded for ${attendanceDate}. Use an attendance correction request to modify it.`);
      }

      const [activeShift, breakAgg] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.attendanceBreak.aggregate({ where: { attendanceId: record.id, employeeId: empId }, _sum: { durationMinutes: true } }),
      ]);

      const isNightShift = Boolean(activeShift?.shift.isNightShift);
      const breakMinutes = breakAgg._sum.durationMinutes ?? record.totalBreakMinutes ?? 0;
      const netWorkMinutes = calculateWorkMinutes(record.reportedLoginTime, manualLogoutTime, breakMinutes, isNightShift);

      if (netWorkMinutes === null) {
        throw new ValidationError(`Invalid logout time (${manualLogoutTime}): logout time must be later than reported login time (${record.reportedLoginTime}).`);
      }

      const shiftEndMins = parseTimeToMinutes(activeShift?.shift.endTime ?? '18:00') ?? 1080;
      const logoutMins = parseTimeToMinutes(manualLogoutTime)!;
      const isEarlyDeparture = !isNightShift && logoutMins < shiftEndMins - 15;
      const isHalfDay = netWorkMinutes < 270;
      const overtimeMinutes = Math.max(0, netWorkMinutes - 480);
      const finalStatus = isHalfDay ? 'Half-Day (Employee-Reported)' : 'Present (Employee-Reported)';
      const now = new Date();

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
            overtimeMinutes,
          },
        });

        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: record.id,
            employeeId: empId,
            action: 'MANUAL_LOGOUT_SUBMITTED',
            previousDataJson: { reportedLoginTime: record.reportedLoginTime, status: record.status },
            newDataJson: { reportedLogoutTime: manualLogoutTime, totalWorkMinutes: netWorkMinutes, status: finalStatus },
            actorUserId: req.userAuth!.userId,
          },
        });

        return nextRow;
      });

      res.json({
        record: serializeAttendanceRecord(updated),
        workSession: buildWorkSessionState(updated),
        message: 'Employee-reported logout time linked and daily working duration calculated.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/work-session', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const todayRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } },
      });
      res.json({ workSession: buildWorkSessionState(todayRecord, now, today) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/start-work', requirePermission('attendance.update'), validateBody(StartWorkSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { workLocation, remarks } = (req.body ?? {}) as z.infer<typeof StartWorkSchema>;
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const startTimeHhmm = now.toISOString().slice(11, 16);

      const existing = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } },
      });

      const isClosedExisting = Boolean(
        existing && (existing.reportedLogoutTime || existing.logoutServerSubmittedAt),
      );

      if (existing && !isClosedExisting) {
        throw new ConflictError(
          `An active work session is already running for ${today}. End your current session before starting a new one.`,
        );
      }

      const [profile, activeShift, holiday] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, select: { workLocation: true } }),
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.calendarEvent.findFirst({
          where: { isCompanyWide: true, eventType: 'Company Holiday', startDatetime: { startsWith: today } },
          select: { id: true },
        }),
      ]);

      const resolvedLocation = workLocation ?? existing?.loginLocation ?? profile?.workLocation ?? 'Office';
      const resolvedRemarks = remarks ? `One-click Start Work — ${remarks}` : 'One-click Start Work';
      const shiftStartMins = parseTimeToMinutes(activeShift?.shift.startTime ?? '09:00') ?? 540;
      const grace = activeShift?.shift.graceMinutes ?? 15;
      const loginMins = now.getUTCHours() * 60 + now.getUTCMinutes();
      const isLate = existing ? existing.isLate : loginMins > shiftStartMins + grace;

      const created = await prisma.$transaction(async (tx) => {
        const row = existing
          ? await tx.attendanceRecord.update({
              where: { id: existing.id },
              data: {
                loginLocation: resolvedLocation,
                loginRemarks: resolvedRemarks,
                loginServerSubmittedAt: now,
                reportedLogoutTime: null,
                logoutServerSubmittedAt: null,
                status: 'Work In Progress',
              },
            })
          : await tx.attendanceRecord.create({
              data: {
                employeeId: empId,
                attendanceDate: today,
                reportedLoginTime: startTimeHhmm,
                loginLocation: resolvedLocation,
                loginRemarks: resolvedRemarks,
                loginServerSubmittedAt: now,
                status: 'Work In Progress',
                isLate,
                isHolidayWork: Boolean(holiday),
              },
            });

        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: row.id,
            employeeId: empId,
            action: existing ? 'ONE_CLICK_RESUME_WORK' : 'ONE_CLICK_START_WORK',
            previousDataJson: existing
              ? { priorMinutes: existing.totalWorkMinutes, previousLogoutTime: existing.reportedLogoutTime }
              : {},
            newDataJson: {
              attendanceDate: today,
              startedAt: now.toISOString(),
              workLocation: resolvedLocation,
              isLate,
            },
            actorUserId: req.userAuth!.userId,
          },
        });

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: existing ? 'ATTENDANCE_RESUME_WORK' : 'ATTENDANCE_START_WORK',
          entityType: 'attendance',
          entityId: row.id,
          details: { attendanceDate: today, startedAt: now.toISOString(), workLocation: resolvedLocation },
          ipAddress: req.ip,
        });

        return row;
      });

      res.status(existing ? 200 : 201).json({
        record: serializeAttendanceRecord(created, today),
        workSession: buildWorkSessionState(created, now, today),
        message: existing
          ? 'Login time restarted. Countdown timer is running and accumulating to today’s total.'
          : 'Login time started. Countdown timer is running.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/end-work', requirePermission('attendance.update'), validateBody(EndWorkSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { eodSummary, remarks } = (req.body ?? {}) as z.infer<typeof EndWorkSchema>;
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const endTimeHhmm = now.toISOString().slice(11, 16);

      const todayRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } },
      });

      let openRecord =
        todayRecord && !todayRecord.reportedLogoutTime && !todayRecord.logoutServerSubmittedAt ? todayRecord : null;

      if (!openRecord && !todayRecord) {
        const cutoffMs = now.getTime() - 20 * 60 * 60 * 1000;
        const recentOpen = await prisma.attendanceRecord.findFirst({
          where: {
            employeeId: empId,
            reportedLogoutTime: null,
            logoutServerSubmittedAt: null,
          },
          orderBy: { loginServerSubmittedAt: 'desc' },
        });
        if (recentOpen && recentOpen.loginServerSubmittedAt.getTime() >= cutoffMs) {
          openRecord = recentOpen;
        }
      }

      if (!openRecord) {
        if (todayRecord && (todayRecord.reportedLogoutTime || todayRecord.logoutServerSubmittedAt)) {
          throw new ConflictError(`Work session for ${today} has already been completed.`);
        }
        throw new NotFoundError('No active work session found. Click Start Work to begin tracking.');
      }

      const [activeShift, breaksForRecord] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.attendanceBreak.findMany({ where: { attendanceId: openRecord.id, employeeId: empId } }),
      ]);

      const priorMinutes = Number(openRecord.totalWorkMinutes ?? 0);
      let segmentBreakMinutes = 0;
      const openBreakIds: Array<{ id: string; extraMins: number }> = [];
      for (const b of breaksForRecord) {
        if (priorMinutes > 0 && b.breakStart.getTime() < openRecord.loginServerSubmittedAt.getTime()) {
          continue;
        }
        if (b.breakEnd) {
          segmentBreakMinutes += Number(b.durationMinutes ?? 0);
        } else {
          const extraMins = Math.max(0, Math.floor((now.getTime() - b.breakStart.getTime()) / 60000));
          segmentBreakMinutes += extraMins;
          openBreakIds.push({ id: b.id, extraMins });
        }
      }
      if (breaksForRecord.length === 0 && priorMinutes === 0) {
        segmentBreakMinutes = Number(openRecord.totalBreakMinutes ?? 0);
      }

      const breakMinutes =
        priorMinutes > 0
          ? Number(openRecord.totalBreakMinutes ?? 0) + segmentBreakMinutes
          : segmentBreakMinutes;

      const grossSeconds = Math.max(0, Math.floor((now.getTime() - openRecord.loginServerSubmittedAt.getTime()) / 1000));
      const segmentNetSeconds = Math.max(0, grossSeconds - segmentBreakMinutes * 60);
      const workedSeconds = priorMinutes * 60 + segmentNetSeconds;
      const netWorkMinutes = Math.floor(workedSeconds / 60);
      const isNightShift = Boolean(activeShift?.shift.isNightShift);
      const shiftEndMins = parseTimeToMinutes(activeShift?.shift.endTime ?? '18:00') ?? 1080;
      const logoutMins = now.getUTCHours() * 60 + now.getUTCMinutes();
      const isEarlyDeparture = !isNightShift && netWorkMinutes >= 60 && logoutMins < shiftEndMins - 15;
      const isHalfDay = netWorkMinutes < 270;
      const overtimeMinutes = Math.max(0, netWorkMinutes - 480);
      const finalStatus = isHalfDay ? 'Half-Day (Completed)' : 'Completed';
      const resolvedRemarks = remarks ? `One-click End Work — ${remarks}` : 'One-click End Work';
      const resolvedEodSummary = eodSummary || openRecord.eodWorkSummary || 'Completed work session';

      const updated = await prisma.$transaction(async (tx) => {
        for (const ob of openBreakIds) {
          await tx.attendanceBreak.update({
            where: { id: ob.id },
            data: { breakEnd: now, durationMinutes: ob.extraMins },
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
            overtimeMinutes,
          },
        });

        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: openRecord.id,
            employeeId: empId,
            action: 'ONE_CLICK_END_WORK',
            previousDataJson: {
              startedAt: openRecord.loginServerSubmittedAt.toISOString(),
              status: openRecord.status,
            },
            newDataJson: {
              endedAt: now.toISOString(),
              workedSeconds,
              totalWorkMinutes: netWorkMinutes,
              status: finalStatus,
            },
            actorUserId: req.userAuth!.userId,
          },
        });

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'ATTENDANCE_END_WORK',
          entityType: 'attendance',
          entityId: openRecord.id,
          details: { endedAt: now.toISOString(), workedSeconds, totalWorkMinutes: netWorkMinutes },
          ipAddress: req.ip,
        });

        return nextRow;
      });

      res.json({
        record: serializeAttendanceRecord(updated, today),
        workSession: { ...buildWorkSessionState(updated, now, today), workedSeconds },
        workedSeconds,
        message: 'Work session ended and daily attendance hours saved.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/breaks/start', requirePermission('attendance.update'), validateBody(BreakStartSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof BreakStartSchema>;
      const attendanceDate = body.attendanceDate ?? new Date().toISOString().slice(0, 10);

      const record = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate } },
        select: { id: true },
      });
      if (!record) {
        throw new ValidationError(`Please submit manual login time for ${attendanceDate} before recording breaks.`);
      }

      const openBreak = await prisma.attendanceBreak.findFirst({
        where: { attendanceId: record.id, employeeId: empId, breakEnd: null },
        select: { id: true },
      });
      if (openBreak) {
        throw new ConflictError('An active break is already open. End it before starting another.');
      }

      const [hh, mm] = body.breakStart.split(':').map(Number);
      const breakStartDate = new Date(`${attendanceDate}T00:00:00Z`);
      breakStartDate.setUTCHours(hh, mm, 0, 0);

      const breakRecord = await prisma.attendanceBreak.create({
        data: {
          attendanceId: record.id,
          employeeId: empId,
          breakStart: breakStartDate,
          breakType: body.breakType,
          notes: body.notes,
        },
      });
      res.status(201).json({ breakRecord });
    } catch (err) {
      next(err);
    }
  });

  router.post('/breaks/end', requirePermission('attendance.update'), validateBody(BreakEndSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { breakId, breakEnd } = req.body as z.infer<typeof BreakEndSchema>;
      const endMins = parseTimeToMinutes(breakEnd)!;

      const brk = await prisma.attendanceBreak.findFirst({ where: { id: breakId, employeeId: empId } });
      if (!brk || brk.breakEnd) {
        throw new NotFoundError('Open break record not found.');
      }

      const startMins = brk.breakStart.getUTCHours() * 60 + brk.breakStart.getUTCMinutes();
      if (endMins <= startMins) {
        throw new ValidationError('Break end time must be after break start time.');
      }

      const duration = endMins - startMins;
      const breakEndDate = new Date(brk.breakStart);
      const [hh, mm] = breakEnd.split(':').map(Number);
      breakEndDate.setUTCHours(hh, mm, 0, 0);

      const result = await prisma.$transaction(async (tx) => {
        const updatedBreak = await tx.attendanceBreak.update({
          where: { id: brk.id },
          data: { breakEnd: breakEndDate, durationMinutes: duration },
        });
        const totalAgg = await tx.attendanceBreak.aggregate({
          where: { attendanceId: brk.attendanceId },
          _sum: { durationMinutes: true },
        });
        const totalBreakMinutes = totalAgg._sum.durationMinutes ?? 0;
        await tx.attendanceRecord.update({
          where: { id: brk.attendanceId },
          data: { totalBreakMinutes },
        });
        return { breakRecord: updatedBreak, totalBreakMinutes };
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/corrections', requirePermission('attendance.update'), validateBody(CorrectionSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CorrectionSchema>;
      const existingRecord = await prisma.attendanceRecord.findUnique({
        where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: body.attendanceDate } },
        select: { id: true },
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
            status: 'Pending',
            approverName: 'Reporting Manager / HR',
          },
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: existingRecord?.id ?? null,
            employeeId: empId,
            action: 'CORRECTION_REQUESTED',
            previousDataJson: {},
            newDataJson: body,
            actorUserId: req.userAuth!.userId,
          },
        });
        return created;
      });

      res.status(201).json({
        correction,
        message: 'Attendance correction request submitted for manager/HR approval.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/shifts', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [shifts, activeShift, requests] = await Promise.all([
        prisma.shift.findMany({ orderBy: { name: 'asc' } }),
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, include: { shift: true } }),
        prisma.shiftChangeRequest.findMany({
          where: { employeeId: empId },
          include: { currentShift: { select: { name: true } }, requestedShift: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      res.json({
        shifts,
        activeShift,
        requests: requests.map((r) => ({ ...r, current_shift_name: r.currentShift.name, requested_shift_name: r.requestedShift.name })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/shifts/request', requirePermission('attendance.update'), validateBody(ShiftRequestSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof ShiftRequestSchema>;
      const [activeShift, requestedShift] = await Promise.all([
        prisma.employeeShift.findFirst({ where: { employeeId: empId, isActive: true }, orderBy: { effectiveFrom: 'desc' } }),
        prisma.shift.findUnique({ where: { id: body.requestedShiftId }, select: { id: true } }),
      ]);
      if (!activeShift) throw new ValidationError('No active shift assignment found.');
      if (!requestedShift) throw new NotFoundError('Requested shift was not found.');

      const requestRow = await prisma.shiftChangeRequest.create({
        data: {
          employeeId: empId,
          currentShiftId: activeShift.shiftId,
          requestedShiftId: body.requestedShiftId,
          effectiveDate: body.effectiveDate,
          reason: body.reason,
          status: 'Pending',
        },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  router.get('/export', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.attendanceRecord.findMany({ where: { employeeId: empId }, orderBy: { attendanceDate: 'desc' } });
      const csv = buildSafeCsv(
        ['Date', 'EmployeeReportedLogin', 'Location', 'LoginServerTimestamp', 'EmployeeReportedLogout', 'LogoutServerTimestamp', 'WorkMinutes', 'BreakMinutes', 'Status'],
        rows.map((r) => [
          r.attendanceDate,
          r.reportedLoginTime,
          r.loginLocation,
          r.loginServerSubmittedAt.toISOString(),
          r.reportedLogoutTime ?? '',
          r.logoutServerSubmittedAt ? r.logoutServerSubmittedAt.toISOString() : '',
          r.totalWorkMinutes,
          r.totalBreakMinutes,
          r.status,
        ]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bright-grid-attendance-report', content: csv });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
