import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { withDbReadRetry } from '../../config/prisma.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  buildWorkSessionState,
  fromPrismaEnum,
  NotificationIdParamSchema,
  PaginationQuerySchema,
  SearchQuerySchema,
  serializeEmployeeSelfProfile,
  serializeNotification,
  toIsoDate,
  toNum,
  UuidParamSchema,
} from '../../utils/dto.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sanitizeExportFilename, sendSafeExport } from '../../utils/exportSecurity.js';
import { createEmployeeAttendanceRouter } from './employeeAttendanceRoutes.js';
import { createEmployeeWorkflowRouter } from './employeeWorkflowRoutes.js';

const RESTRICTED_HR_FIELDS = new Set([
  'designation',
  'department_id',
  'departmentId',
  'employment_type',
  'employmentType',
  'grade',
  'salary',
  'role',
  'employee_code',
  'employeeCode',
  'employment_status',
  'employmentStatus',
  'joining_date',
  'joiningDate',
]);

const PreferencesBodySchema = z.object({
  hiddenWidgets: z.array(z.string().trim().max(80)).optional().default([]),
  pinnedShortcuts: z.array(z.string().trim().max(80)).optional().default(['attendance', 'tasks', 'leave', 'payroll']),
});

export function createEmployeeRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { authenticate, requireRole } = authMiddleware;

  router.use(authenticate, requireRole('EMPLOYEE'));

  // Explicit separation-of-duties blocks
  router.put('/payroll/:id', (_req, _res, next) => {
    next(new ForbiddenError('Security Policy: Payroll records are read-only and controlled by Finance.'));
  });
  router.post('/leaves/:id/approve', (_req, _res, next) => {
    next(new ForbiddenError('Security Policy: Employees cannot approve or reject their own leave requests.'));
  });
  router.put('/assets/:id', (_req, _res, next) => {
    next(new ForbiddenError('Security Policy: Official asset ownership records are managed exclusively by IT/Operations.'));
  });

  router.get('/overview', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const deptId = req.userAuth!.departmentId;
      const today = new Date().toISOString().slice(0, 10);
      const currentMonthPrefix = today.slice(0, 7);
      const currentYear = new Date().getFullYear();

      // Execute overview queries in bounded batches to prevent PostgreSQL pool exhaustion (P2024)
      const [
        profile,
        todayAttendance,
        monthAttendance,
        recentAttendanceDesc,
        taskRows,
        activeProjectsCount,
      ] = await withDbReadRetry(() =>
        Promise.all([
          prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
          prisma.attendanceRecord.findUnique({ where: { employeeId_attendanceDate: { employeeId: empId, attendanceDate: today } } }),
          prisma.attendanceRecord.findMany({ where: { employeeId: empId, attendanceDate: { startsWith: currentMonthPrefix } }, orderBy: { attendanceDate: 'asc' } }),
          prisma.attendanceRecord.findMany({ where: { employeeId: empId }, orderBy: { attendanceDate: 'desc' }, take: 7 }),
          prisma.task.findMany({ where: { employeeId: empId }, include: { project: { select: { name: true } } }, orderBy: { dueDate: 'asc' } }),
          prisma.projectMember.count({ where: { employeeId: empId, project: { status: 'ACTIVE' } } }),
        ]),
      );

      const [
        upcomingMeetings,
        leaveRows,
        pendingLeaves,
        pendingCorrections,
        pendingExpenses,
        announcements,
      ] = await withDbReadRetry(() =>
        Promise.all([
          prisma.meetingParticipant.findMany({
            where: { employeeId: empId, meeting: { startDatetime: { gte: today } } },
            include: { meeting: { select: { id: true, title: true, startDatetime: true, location: true } } },
            take: 5,
          }),
          prisma.leaveBalance.findMany({ where: { employeeId: empId, year: currentYear } }),
          prisma.leaveRequest.count({ where: { employeeId: empId, status: 'PENDING' } }),
          prisma.attendanceCorrection.count({ where: { employeeId: empId, status: 'Pending' } }),
          prisma.expense.count({ where: { employeeId: empId, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
          prisma.announcement.findMany({
            where: { OR: [{ scope: { in: ['Company', 'News', 'Notice'] } }, ...(deptId ? [{ departmentId: deptId }] : [])] },
            orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
            take: 5,
          }),
        ]),
      );

      const [
        upcomingEvents,
        notifications,
        recentActivities,
        goals,
        prefs,
      ] = await withDbReadRetry(() =>
        Promise.all([
          prisma.calendarEvent.findMany({
            where: { OR: [{ employeeId: empId }, { isCompanyWide: true }], startDatetime: { gte: today } },
            orderBy: { startDatetime: 'asc' },
            take: 5,
          }),
          prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 6 }),
          prisma.auditLog.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, action: true, entityType: true, createdAt: true } }),
          prisma.goalOkr.findMany({ where: { employeeId: empId, isDraft: false }, select: { progressPercent: true } }),
          prisma.dashboardPreference.findUnique({ where: { employeeId: empId } }),
        ]),
      );

      if (!profile) {
        throw new NotFoundError('Employee profile not found.');
      }

      const completionFields = [
        profile.fullName,
        profile.dob,
        profile.phone,
        profile.personalEmail,
        profile.address,
        profile.emergencyContactName,
        profile.emergencyContactPhone,
        profile.workLocation,
      ];
      const profileCompletion = Math.round((completionFields.filter((v) => Boolean(v && v.trim())).length / completionFields.length) * 100);

      const now = new Date();
      const workSession = buildWorkSessionState(todayAttendance, now, today);
      const monthlyTotalMinutes =
        monthAttendance.reduce((sum, row) => sum + row.totalWorkMinutes, 0) +
        (workSession.active ? workSession.totalWorkMinutes : 0);
      const todaysAttendanceLabel = !todayAttendance
        ? 'Not Checked In'
        : workSession.active
          ? `Checked In (${todayAttendance.reportedLoginTime})`
          : `Checked Out (${todayAttendance.reportedLogoutTime ?? todayAttendance.reportedLoginTime})`;
      const completedTasks = taskRows.filter((t) => t.status === 'COMPLETED').length;
      const pendingTasks = taskRows.filter((t) => t.status !== 'COMPLETED').length;
      const avgTaskProgress = taskRows.length > 0 ? Math.round(taskRows.reduce((s, t) => s + t.progressPercent, 0) / taskRows.length) : 0;
      const goalProgress = goals.length > 0 ? Math.round(goals.reduce((s, g) => s + g.progressPercent, 0) / goals.length) : avgTaskProgress;
      const totalAvailableLeaves = leaveRows.reduce((sum, row) => sum + Math.max(0, toNum(row.allocatedDays) - toNum(row.usedDays)), 0);
      const upcomingDeadlines = taskRows.filter((t) => t.status !== 'COMPLETED').slice(0, 4);

      res.json({
        employee: {
          ...serializeEmployeeSelfProfile(profile),
          profileCompletion,
          currentDate: today,
        },
        summaryCards: {
          todaysAttendance: todaysAttendanceLabel,
          todaysWorkingMinutes: workSession.active ? workSession.totalWorkMinutes : (todayAttendance?.totalWorkMinutes ?? 0),
          monthlyWorkingMinutes: monthlyTotalMinutes,
          pendingTasks,
          completedTasks,
          activeProjects: activeProjectsCount,
          upcomingMeetings: upcomingMeetings.length,
          leaveBalanceDays: totalAvailableLeaves,
          pendingApprovals: pendingLeaves + pendingCorrections + pendingExpenses,
          monthlyPerformanceProgress: goalProgress,
          upcomingDeadlinesCount: upcomingDeadlines.length,
          latestAnnouncementsCount: announcements.length,
        },
        charts: {
          attendanceSeries: recentAttendanceDesc
            .slice()
            .reverse()
            .map((r) => ({
              date: r.attendanceDate.slice(5),
              hours: Number((r.totalWorkMinutes / 60).toFixed(1)),
              overtimeHours: Number((r.overtimeMinutes / 60).toFixed(1)),
            })),
          taskDistribution: {
            completed: completedTasks,
            inProgress: taskRows.filter((t) => t.status === 'IN_PROGRESS').length,
            pending: taskRows.filter((t) => ['NEW', 'ACCEPTED', 'ON_HOLD'].includes(t.status)).length,
            overdue: taskRows.filter((t) => t.status === 'OVERDUE').length,
          },
        },
        widgets: {
          upcomingCalendar: upcomingEvents.map((ev) => ({
            id: ev.id,
            title: ev.title,
            event_type: ev.eventType,
            start_datetime: ev.startDatetime,
            location: ev.location,
          })),
          upcomingMeetings: upcomingMeetings.map((mp) => ({
            id: mp.meeting.id,
            title: mp.meeting.title,
            start_datetime: mp.meeting.startDatetime,
            location: mp.meeting.location,
            rsvp_status: mp.rsvpStatus,
          })),
          priorityTasks: upcomingDeadlines.map((t) => ({
            id: t.id,
            task_code: t.taskCode,
            title: t.title,
            due_date: toIsoDate(t.dueDate),
            priority: fromPrismaEnum(t.priority),
            status: fromPrismaEnum(t.status),
            progress_percent: t.progressPercent,
            project_name: t.project?.name ?? null,
          })),
          announcements: announcements.map((a) => ({
            id: a.id,
            title: a.title,
            body: a.body,
            scope: a.scope,
            author_name: a.authorName,
            is_pinned: a.isPinned ? 1 : 0,
            published_at: a.publishedAt.toISOString(),
          })),
          notifications: notifications.map(serializeNotification),
          recentActivities: recentActivities.map((a) => ({
            id: a.id,
            action: a.action,
            entity_type: a.entityType,
            created_at: a.createdAt.toISOString(),
          })),
        },
        workSession,
        preferences: {
          hiddenWidgets: Array.isArray(prefs?.hiddenWidgetsJson) ? (prefs.hiddenWidgetsJson as string[]) : [],
          pinnedShortcuts: Array.isArray(prefs?.pinnedShortcutsJson)
            ? (prefs.pinnedShortcutsJson as string[])
            : ['attendance', 'tasks', 'leave', 'payroll'],
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/preferences', validateBody(PreferencesBodySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { hiddenWidgets, pinnedShortcuts } = req.body as z.infer<typeof PreferencesBodySchema>;
      await prisma.dashboardPreference.upsert({
        where: { employeeId: empId },
        create: { employeeId: empId, hiddenWidgetsJson: hiddenWidgets, pinnedShortcutsJson: pinnedShortcuts },
        update: { hiddenWidgetsJson: hiddenWidgets, pinnedShortcutsJson: pinnedShortcuts },
      });
      res.json({ hiddenWidgets, pinnedShortcuts });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { q, category } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const results: Array<{ id: string; category: string; title: string; subtitle: string; module: string }> = [];

      if (category === 'all' || category === 'tasks') {
        const tasks = await prisma.task.findMany({
          where: { employeeId: empId, OR: [{ title: { contains: q, mode: 'insensitive' } }, { taskCode: { contains: q, mode: 'insensitive' } }] },
          take: 8,
          select: { id: true, taskCode: true, title: true, status: true },
        });
        for (const t of tasks) {
          results.push({ id: `task-${t.id}`, category: 'Tasks', title: `${t.taskCode}: ${t.title}`, subtitle: `Status: ${fromPrismaEnum(t.status)}`, module: 'tasks' });
        }
      }
      if (category === 'all' || category === 'projects') {
        const members = await prisma.projectMember.findMany({
          where: { employeeId: empId, project: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] } },
          take: 6,
          include: { project: { select: { id: true, code: true, name: true, status: true } } },
        });
        for (const pm of members) {
          results.push({ id: `prj-${pm.project.id}`, category: 'Projects', title: `${pm.project.code}: ${pm.project.name}`, subtitle: `Status: ${fromPrismaEnum(pm.project.status)}`, module: 'projects' });
        }
      }
      if (category === 'all' || category === 'documents') {
        const docs = await prisma.document.findMany({
          where: { OR: [{ employeeId: empId }, { scope: 'Company' }], title: { contains: q, mode: 'insensitive' } },
          take: 6,
          select: { id: true, title: true, category: true },
        });
        for (const d of docs) {
          results.push({ id: `doc-${d.id}`, category: 'Documents', title: d.title, subtitle: d.category, module: 'documents' });
        }
      }
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });

  router.get('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const profile = await prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } });
      if (!profile) throw new NotFoundError('Employee profile not found.');
      res.json({ profile: serializeEmployeeSelfProfile(profile) });
    } catch (err) {
      next(err);
    }
  });

  router.put('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      for (const key of Object.keys(req.body ?? {})) {
        if (RESTRICTED_HR_FIELDS.has(key)) {
          throw new ForbiddenError(`Security Policy: Official field '${key}' is controlled by HR and cannot be modified by employees.`);
        }
      }
      const schema = z.object({
        phone: z.string().trim().max(40).optional().default(''),
        personalEmail: z.string().trim().max(255).optional().default(''),
        address: z.string().trim().max(500).optional().default(''),
        emergencyContactName: z.string().trim().max(160).optional().default(''),
        emergencyContactPhone: z.string().trim().max(40).optional().default(''),
        emergencyContactRelation: z.string().trim().max(80).optional().default(''),
        avatarUrl: z.string().trim().max(500).optional().default(''),
        privacyShowPhone: z.boolean().optional().default(false),
        privacyShowEmail: z.boolean().optional().default(true),
      });
      const body = schema.parse(req.body);
      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id: empId },
          data: body,
          include: { department: { select: { name: true, code: true } } },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'PROFILE_SELF_SERVICE_UPDATED',
          entityType: 'employee',
          entityId: empId,
          details: { updatedFields: ['phone', 'personalEmail', 'address', 'emergencyContact', 'privacy'] },
          ipAddress: req.ip,
        });
        return emp;
      });
      res.json({ profile: serializeEmployeeSelfProfile(updated), message: 'Permitted personal and emergency contact details updated.' });
    } catch (err) {
      next(err);
    }
  });

  router.use('/attendance', createEmployeeAttendanceRouter(prisma, authMiddleware));
  router.use('/', createEmployeeWorkflowRouter(prisma, authMiddleware));

  router.get('/tasks', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const tasks = await prisma.task.findMany({
        where: { employeeId: empId },
        include: { project: { select: { name: true } }, department: { select: { name: true } }, comments: { orderBy: { createdAt: 'desc' } } },
        orderBy: { dueDate: 'asc' },
      });
      res.json({
        tasks: tasks.map((t) => ({ ...t, project_name: t.project?.name ?? null, department_name: t.department.name, status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority), due_date: toIsoDate(t.dueDate), progress_percent: t.progressPercent })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const memberships = await prisma.projectMember.findMany({
        where: { employeeId: empId },
        include: { project: { include: { department: { select: { name: true } }, milestones: true, discussions: { orderBy: { createdAt: 'desc' }, take: 20 } } } },
      });
      res.json({
        projects: memberships.map((pm) => ({ ...pm.project, role_in_project: pm.roleInProject, department_name: pm.project.department.name, status: fromPrismaEnum(pm.project.status) })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/work-reports', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const reports = await prisma.workReport.findMany({ where: { employeeId: empId }, orderBy: { submittedAt: 'desc' } });
      res.json({ reports });
    } catch (err) {
      next(err);
    }
  });

  router.get('/leaves', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const year = new Date().getFullYear();
      const [balances, policies, applications, holidays] = await Promise.all([
        prisma.leaveBalance.findMany({ where: { employeeId: empId, year } }),
        prisma.leavePolicy.findMany({ orderBy: { category: 'asc' } }),
        prisma.leaveRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
        prisma.calendarEvent.findMany({ where: { isCompanyWide: true, eventType: 'Company Holiday' }, orderBy: { startDatetime: 'asc' } }),
      ]);
      res.json({
        balances: balances.map((b) => ({ ...b, allocated_days: toNum(b.allocatedDays), used_days: toNum(b.usedDays), pending_days: toNum(b.pendingDays) })),
        policies: policies.map((p) => ({ ...p, annual_quota: toNum(p.annualQuota) })),
        applications: applications.map((a) => ({ ...a, status: fromPrismaEnum(a.status), start_date: toIsoDate(a.startDate), end_date: toIsoDate(a.endDate), total_days: toNum(a.totalDays) })),
        holidays,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/calendar', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [events, leaves, tasks] = await Promise.all([
        prisma.calendarEvent.findMany({ where: { OR: [{ employeeId: empId }, { isCompanyWide: true }] }, orderBy: { startDatetime: 'asc' } }),
        prisma.leaveRequest.findMany({ where: { employeeId: empId }, select: { id: true, category: true, startDate: true, endDate: true, status: true } }),
        prisma.task.findMany({ where: { employeeId: empId }, select: { id: true, taskCode: true, title: true, dueDate: true, status: true } }),
      ]);
      res.json({ events, leaves, tasks });
    } catch (err) {
      next(err);
    }
  });

  router.get('/meetings', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.meetingParticipant.findMany({
        where: { employeeId: empId },
        include: { meeting: true },
        orderBy: { meeting: { startDatetime: 'asc' } },
      });
      res.json({ meetings: rows.map((mp) => ({ ...mp.meeting, rsvp_status: mp.rsvpStatus })) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payroll', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [payslips, taxDeclarations, queries] = await Promise.all([
        prisma.payrollRecord.findMany({ where: { employeeId: empId }, orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }] }),
        prisma.taxDeclaration.findMany({ where: { employeeId: empId }, orderBy: { submittedAt: 'desc' } }),
        prisma.payrollQuery.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({
        payslips: payslips.map((p) => ({ ...p, basic_salary: toNum(p.basicSalary), hra: toNum(p.hra), net_salary: toNum(p.netSalary), payment_status: p.paymentStatus, payslip_number: p.payslipNumber })),
        taxDeclarations,
        queries,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payroll/:id/payslip-document', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const record = await prisma.payrollRecord.findUnique({
        where: { id },
        include: { employee: { select: { fullName: true, employeeCode: true, designation: true } } },
      });
      if (!record) throw new NotFoundError('Payslip record not found.');
      if (record.employeeId !== empId) {
        throw new ForbiddenError('Forbidden: You are not authorized to access another employee payslip.');
      }

      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${escapeHtml(record.payslipNumber)}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — PAYSLIP</h1>
        <p><strong>Employee:</strong> ${escapeHtml(record.employee.fullName)} (${escapeHtml(record.employee.employeeCode)}) — ${escapeHtml(record.employee.designation)}</p>
        <p><strong>Period:</strong> ${record.payMonth}/${record.payYear} | <strong>Payslip:</strong> ${escapeHtml(record.payslipNumber)}</p>
        <table><tr><th>Component</th><th>Amount</th></tr>
        <tr><td>Basic Salary</td><td>$${toNum(record.basicSalary).toFixed(2)}</td></tr>
        <tr><td>HRA</td><td>$${toNum(record.hra).toFixed(2)}</td></tr>
        <tr><td>Other Allowances</td><td>$${toNum(record.otherAllowances).toFixed(2)}</td></tr>
        <tr><td>Deductions & Tax</td><td>-$${(toNum(record.deductions) + toNum(record.taxDeducted)).toFixed(2)}</td></tr>
        <tr><th>Net Pay</th><th>$${toNum(record.netSalary).toFixed(2)}</th></tr>
        </table></body></html>`;
      sendSafeExport(res, { format: 'html', filenameBase: sanitizeExportFilename(`payslip-${record.payslipNumber}`, 'html'), content: html });
    } catch (err) {
      next(err);
    }
  });

  router.get('/expenses', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [expenses, projects] = await Promise.all([
        prisma.expense.findMany({ where: { employeeId: empId }, include: { project: { select: { name: true } } }, orderBy: { expenseDate: 'desc' } }),
        prisma.projectMember.findMany({ where: { employeeId: empId }, include: { project: { select: { id: true, name: true } } } }),
      ]);
      res.json({
        expenses: expenses.map((e) => ({ ...e, amount: toNum(e.amount), status: fromPrismaEnum(e.status), expense_date: toIsoDate(e.expenseDate), project_name: e.project?.name ?? null })),
        projects: projects.map((p) => p.project),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/expenses/export', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const expenses = await prisma.expense.findMany({ where: { employeeId: empId }, orderBy: { expenseDate: 'desc' } });
      const csv = buildSafeCsv(
        ['Date', 'Category', 'Amount', 'Currency', 'Status', 'Description'],
        expenses.map((e) => [toIsoDate(e.expenseDate), e.category, toNum(e.amount), e.currency, fromPrismaEnum(e.status), e.description]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bright-grid-expenses', content: csv });
    } catch (err) {
      next(err);
    }
  });

  router.get('/travel', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const requests = await prisma.travelRequest.findMany({ where: { employeeId: empId }, include: { project: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
      res.json({ requests: requests.map((r) => ({ ...r, estimated_budget: toNum(r.estimatedBudget), project_name: r.project?.name ?? null })) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/announcements', async (req, res, next) => {
    try {
      const deptId = req.userAuth!.departmentId;
      const scopeFilter = String(req.query.scope ?? 'All');
      const rows = await prisma.announcement.findMany({
        where: {
          AND: [
            { OR: [{ scope: { in: ['Company', 'News', 'Notice'] } }, ...(deptId ? [{ departmentId: deptId }] : [])] },
            ...(scopeFilter !== 'All' ? [{ scope: scopeFilter }] : []),
          ],
        },
        include: { department: { select: { name: true } } },
        orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
      });
      res.json({ announcements: rows.map((a) => ({ ...a, department_name: a.department?.name ?? null, is_pinned: a.isPinned ? 1 : 0 })) });
    } catch (err) {
      next(err);
    }
  });

  // Fixes legacy 'Engineering' channel leak: restricts channel reads to user's own department or direct participation
  router.get('/messages', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const deptId = req.userAuth!.departmentId;
      const [messages, recipients] = await Promise.all([
        prisma.message.findMany({
          where: {
            OR: [
              { senderEmployeeId: empId },
              { recipientEmployeeId: empId },
              ...(deptId ? [{ departmentId: deptId, recipientEmployeeId: null }] : []),
            ],
          },
          include: {
            sender: { select: { fullName: true, designation: true } },
            recipient: { select: { fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.employee.findMany({
          where: { id: { not: empId } },
          include: { department: { select: { name: true } } },
          orderBy: { fullName: 'asc' },
        }),
      ]);

      res.json({
        messages: messages.map((m) => ({
          ...m,
          sender_name: m.sender.fullName,
          sender_designation: m.sender.designation,
          recipient_name: m.recipient?.fullName ?? null,
          is_read: m.isRead ? 1 : 0,
        })),
        recipients: recipients.map((r) => ({ id: r.id, full_name: r.fullName, designation: r.designation, department_name: r.department.name })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/directory', validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q, department, page, limit } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      const whereClause: Record<string, unknown> = {
        ...(department && department !== 'All' ? { department: { name: department } } : {}),
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' } },
                { designation: { contains: q, mode: 'insensitive' } },
                { department: { name: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        prisma.employee.count({ where: whereClause }),
        prisma.employee.findMany({
          where: whereClause,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { fullName: 'asc' },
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
            department: { select: { name: true } },
          },
        }),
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
          officialEmail: r.privacyShowEmail ? r.workEmail : 'Hidden by privacy settings',
          officialPhone: r.privacyShowPhone ? r.phone : 'Private',
        })),
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const documents = await prisma.document.findMany({
        where: { OR: [{ employeeId: empId }, { scope: 'Company' }] },
        orderBy: { uploadedAt: 'desc' },
      });
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/download', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const doc = await prisma.document.findUnique({ where: { id } });
      if (!doc || (doc.scope === 'Personal' && doc.employeeId !== empId)) {
        throw new ForbiddenError('Forbidden: you are not authorized to access this document.');
      }
      sendSafeExport(res, {
        format: 'txt',
        filenameBase: sanitizeExportFilename(doc.fileName, 'txt'),
        content: `BRIGHT GRID GLOBAL — DOCUMENT\nTitle: ${doc.title}\nCategory: ${doc.category}\nScope: ${doc.scope}\nVersion: ${doc.version}`,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/performance', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [goals, reviews] = await Promise.all([
        prisma.goalOkr.findMany({ where: { employeeId: empId }, orderBy: { deadline: 'asc' } }),
        prisma.performanceReview.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({ goals, reviews });
    } catch (err) {
      next(err);
    }
  });

  router.get('/learning', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [courses, enrollments, skills, mentorshipRequests] = await Promise.all([
        prisma.course.findMany({ orderBy: { title: 'asc' } }),
        prisma.employeeLearning.findMany({ where: { employeeId: empId }, include: { course: true } }),
        prisma.employeeSkill.findMany({ where: { employeeId: empId } }),
        prisma.mentorshipRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({ courses, enrollments, skills, mentorshipRequests });
    } catch (err) {
      next(err);
    }
  });

  router.get('/recognition', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const awards = await prisma.recognition.findMany({ where: { employeeId: empId }, orderBy: { awardedDate: 'desc' } });
      res.json({ awards });
    } catch (err) {
      next(err);
    }
  });

  router.get('/assets', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [assets, requests] = await Promise.all([
        prisma.companyAsset.findMany({ where: { employeeId: empId }, orderBy: { issueDate: 'desc' } }),
        prisma.assetRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({ assets, requests });
    } catch (err) {
      next(err);
    }
  });

  router.get('/it-requests', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const tickets = await prisma.itRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } });
      res.json({ tickets });
    } catch (err) {
      next(err);
    }
  });

  router.get('/lifecycle', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [onboarding, offboarding] = await Promise.all([
        prisma.onboardingItem.findMany({ where: { employeeId: empId }, orderBy: { id: 'asc' } }),
        prisma.offboardingRequest.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({ onboarding, offboarding });
    } catch (err) {
      next(err);
    }
  });

  router.get('/surveys', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [surveys, myResponses, wellbeing] = await Promise.all([
        prisma.survey.findMany({ where: { isActive: true } }),
        prisma.surveyResponse.findMany({ where: { employeeId: empId } }),
        prisma.wellbeingResource.findMany(),
      ]);
      res.json({ surveys, myResponses, wellbeing });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [rows, preferences] = await Promise.all([
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 50 }),
        prisma.notificationPreference.findUnique({ where: { employeeId: empId } }),
      ]);
      res.json({ notifications: rows.map(serializeNotification), preferences });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/notifications/:id/read', validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof NotificationIdParamSchema>;
      await prisma.notification.updateMany({ where: id === 'all' ? { employeeId: empId } : { id, employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/mark-all-read', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      await prisma.notification.updateMany({ where: { employeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.put('/notifications/preferences', async (req, res, next) => {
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
          payrollAlerts: Boolean(req.body?.payrollAlerts),
        },
        update: {
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts),
          payrollAlerts: Boolean(req.body?.payrollAlerts),
        },
      });
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  });

  router.get('/support', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [tickets, replies] = await Promise.all([
        prisma.supportTicket.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' } }),
        prisma.supportTicketReply.findMany({ where: { ticket: { employeeId: empId } }, orderBy: { createdAt: 'asc' } }),
      ]);
      res.json({ tickets, replies });
    } catch (err) {
      next(err);
    }
  });

  router.get('/planner', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const notes = await prisma.personalNote.findMany({ where: { employeeId: empId }, orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }] });
      res.json({ notes });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
