import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { getAuthorizedManagerScope, requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  DateRangeQuerySchema,
  EmployeeIdParamSchema,
  fromPrismaEnum,
  NotificationIdParamSchema,
  PaginationQuerySchema,
  resolveDateWindow,
  SearchQuerySchema,
  serializeAttendanceCorrection,
  serializeAttendanceRecord,
  serializeEmployeeSelfProfile,
  serializeNotification,
  toIsoDate,
  toNum,
  UuidParamSchema,
} from '../../utils/dto.js';
import { ForbiddenError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sendSafeExport, validateExportFormat } from '../../utils/exportSecurity.js';
import { createManagerWorkflowRouter } from './managerWorkflowRoutes.js';

const RESTRICTED_PROFILE_FIELDS = new Set([
  'role',
  'designation',
  'department_id',
  'departmentId',
  'grade',
  'salary',
  'employee_code',
  'employment_type',
  'employment_status',
]);

export function createManagerRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('MANAGER'));

  // Explicit separation-of-duties blocks
  router.get('/payroll', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Unrestricted salary and payroll data is restricted to Employee & Finance.'));
  });
  router.put('/payroll/:id', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Managers cannot modify employee payroll or salary records.'));
  });
  router.post('/accounts', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Managers cannot create CEO, HR, or privileged role accounts.'));
  });
  router.put('/attendance/:id', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Original attendance records are immutable. Review correction requests instead.'));
  });

  router.get('/overview', requirePermission('employee.read', 'report.view'), validateQuery(DateRangeQuerySchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const { range, startDate, endDate } = req.query as z.infer<typeof DateRangeQuerySchema>;
      const { start, end } = resolveDateWindow(range, startDate, endDate);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const today = new Date().toISOString().slice(0, 10);
      const endDt = new Date(`${end}T23:59:59Z`);

      const [mgrProfile, employees, projects, tasks, pendingLeaves, openIssues, attendanceRows, deptGoals, pref, notifications] =
        await Promise.all([
          prisma.employee.findUnique({ where: { id: mgrEmpId }, include: { department: { select: { name: true, code: true } } } }),
          scope.departmentIds.length > 0
            ? prisma.employee.findMany({
                where: { departmentId: { in: scope.departmentIds }, user: { role: { in: ['employee', 'team_leader'] } } },
                select: { id: true, fullName: true },
              })
            : [],
          scope.departmentIds.length > 0
            ? prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { teamProjects: { select: { isDelayed: true } } } })
            : [],
          scope.departmentIds.length > 0
            ? prisma.task.findMany({
                where: { departmentId: { in: scope.departmentIds }, assignedDate: { lte: endDt } },
                include: { tlDetail: { select: { expectedDurationHours: true } } },
              })
            : [],
          scope.employeeIds.length > 0
            ? prisma.leaveRequest.count({ where: { employeeId: { in: scope.employeeIds }, status: 'PENDING' } })
            : 0,
          scope.teamIds.length > 0
            ? prisma.teamIssue.count({ where: { teamId: { in: scope.teamIds }, status: { notIn: ['Resolved', 'Closed'] } } })
            : 0,
          scope.employeeIds.length > 0
            ? prisma.attendanceRecord.findMany({
                where: { employeeId: { in: scope.employeeIds }, attendanceDate: { gte: start, lte: end } },
                orderBy: { attendanceDate: 'asc' },
                select: { attendanceDate: true, employeeId: true, totalWorkMinutes: true },
              })
            : [],
          scope.departmentIds.length > 0
            ? prisma.departmentGoal.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { deadline: 'asc' } })
            : [],
          prisma.managerPreference.findUnique({ where: { employeeId: mgrEmpId } }),
          prisma.notification.findMany({ where: { employeeId: mgrEmpId }, orderBy: { createdAt: 'desc' }, take: 8 }),
        ]);

      const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
      const overdueTasks = tasks.filter((t) => t.status === 'OVERDUE' || (t.status !== 'COMPLETED' && toIsoDate(t.dueDate) < today)).length;
      const deptPerfScore = tasks.length > 0 ? Math.round(tasks.reduce((s, t) => s + t.progressPercent, 0) / tasks.length) : 0;

      const attByDate = new Map<string, { date: string; count: number; hours: number }>();
      for (const a of attendanceRows) {
        const entry = attByDate.get(a.attendanceDate) ?? { date: a.attendanceDate, count: 0, hours: 0 };
        entry.count += 1;
        entry.hours = Number((entry.hours + a.totalWorkMinutes / 60).toFixed(1));
        attByDate.set(a.attendanceDate, entry);
      }

      const workloadDistribution = employees.map((emp) => {
        const empTasks = tasks.filter((t) => t.employeeId === emp.id && t.status !== 'COMPLETED');
        const allocatedHours = empTasks.reduce((s, t) => s + toNum(t.tlDetail?.expectedDurationHours, 8), 0);
        return { employeeId: emp.id, fullName: emp.fullName, pendingTasks: empTasks.length, allocatedHours };
      });

      res.json({
        manager: mgrProfile ? { ...serializeEmployeeSelfProfile(mgrProfile), currentDate: today } : null,
        departments: scope.departments,
        permissions: scope.permissions,
        dateRange: { range, start, end },
        themeMode: pref?.themeMode ?? 'light',
        summaryCards: {
          totalEmployees: employees.length,
          totalTeamLeaders: scope.teamLeaderIds.length,
          activeProjects: projects.filter((p) => ['ACTIVE', 'PLANNING'].includes(p.status)).length,
          completedProjects: projects.filter((p) => p.status === 'COMPLETED').length,
          pendingProjects: projects.filter((p) => ['PLANNING', 'ON_HOLD'].includes(p.status)).length,
          totalAssignedTasks: tasks.length,
          completedTasks,
          overdueTasks,
          attendanceSummaryCount: attendanceRows.filter((a) => a.attendanceDate === today).length,
          pendingLeaveRequests: pendingLeaves,
          departmentPerformanceScore: deptPerfScore,
          openDepartmentIssues: openIssues,
        },
        charts: {
          attendanceTrends: Array.from(attByDate.values()).slice(-10),
          projectStatus: projects.map((p) => ({ name: p.name, progress: p.progressPercent, status: fromPrismaEnum(p.status) })),
          taskCompletion: {
            completed: completedTasks,
            inProgress: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
            review: tasks.filter((t) => ['SUBMITTED', 'UNDER_REVIEW'].includes(t.status)).length,
            overdue: overdueTasks,
          },
          workloadDistribution,
          departmentGoals: deptGoals.map((g) => ({ ...g, target_value: toNum(g.targetValue), current_value: toNum(g.currentValue) })),
        },
        notifications: notifications.map(serializeNotification),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/preferences', async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const themeMode = req.body?.themeMode === 'dark' ? 'dark' : 'light';
      await prisma.managerPreference.upsert({
        where: { employeeId: mgrEmpId },
        create: { employeeId: mgrEmpId, themeMode },
        update: { themeMode },
      });
      res.json({ themeMode });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', requirePermission('employee.read'), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const { q } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      if (!q || scope.departmentIds.length === 0) {
        res.json({ results: [] });
        return;
      }
      const [emps, prjs, tsks, iss] = await Promise.all([
        prisma.employee.findMany({ where: { departmentId: { in: scope.departmentIds }, OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { designation: { contains: q, mode: 'insensitive' } }] }, take: 6, select: { id: true, fullName: true, designation: true } }),
        prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds }, OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] }, take: 6, select: { id: true, code: true, name: true, status: true } }),
        prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds }, OR: [{ title: { contains: q, mode: 'insensitive' } }, { taskCode: { contains: q, mode: 'insensitive' } }] }, take: 6, select: { id: true, taskCode: true, title: true, status: true } }),
        scope.teamIds.length > 0
          ? prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds }, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, status: true } })
          : [],
      ]);
      res.json({
        results: [
          ...emps.map((e) => ({ id: `emp-${e.id}`, category: 'Employee', title: e.fullName, subtitle: e.designation, module: 'employees' })),
          ...prjs.map((p) => ({ id: `prj-${p.id}`, category: 'Project', title: `${p.code}: ${p.name}`, subtitle: fromPrismaEnum(p.status), module: 'projects' })),
          ...tsks.map((t) => ({ id: `tsk-${t.id}`, category: 'Task', title: `${t.taskCode}: ${t.title}`, subtitle: fromPrismaEnum(t.status), module: 'tasks' })),
          ...iss.map((i) => ({ id: `iss-${i.id}`, category: 'Issue', title: i.title, subtitle: i.status, module: 'issues' })),
        ],
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/department', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const deptIds = scope.departmentIds;
      const [details, goals, teams, announcements] = deptIds.length > 0
        ? await Promise.all([
            prisma.departmentDetail.findMany({ where: { departmentId: { in: deptIds } }, include: { department: { select: { name: true, code: true } } } }),
            prisma.departmentGoal.findMany({ where: { departmentId: { in: deptIds } }, orderBy: { deadline: 'asc' } }),
            prisma.team.findMany({ where: { departmentId: { in: deptIds } }, include: { leaderEmployee: { select: { fullName: true } }, _count: { select: { members: true } } } }),
            prisma.announcement.findMany({ where: { OR: [{ scope: 'Company' }, { departmentId: { in: deptIds } }] }, orderBy: { publishedAt: 'desc' }, take: 10 }),
          ])
        : [[], [], [], []];
      res.json({
        departments: scope.departments,
        details: details.map((d) => ({ ...d, name: d.department.name, code: d.department.code, annual_budget_usd: toNum(d.annualBudgetUsd), utilized_budget_usd: toNum(d.utilizedBudgetUsd) })),
        goals: goals.map((g) => ({ ...g, target_value: toNum(g.targetValue), current_value: toNum(g.currentValue) })),
        teams: teams.map((t) => ({ ...t, leader_name: t.leaderEmployee.fullName, member_count: t._count.members })),
        announcements,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/team-leaders', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const teams = scope.departmentIds.length > 0
        ? await prisma.team.findMany({
            where: { departmentId: { in: scope.departmentIds } },
            include: {
              leaderEmployee: { select: { id: true, employeeCode: true, fullName: true, designation: true, workEmail: true } },
              members: { select: { employeeId: true } },
              teamReports: { orderBy: { createdAt: 'desc' }, take: 10 },
            },
          })
        : [];
      const feedback = scope.departmentIds.length > 0
        ? await prisma.teamLeaderFeedback.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { createdAt: 'desc' }, take: 20 })
        : [];
      res.json({
        teamLeaders: teams.map((t) => ({
          team_id: t.id,
          team_name: t.name,
          team_leader_id: t.leaderEmployee.id,
          employee_code: t.leaderEmployee.employeeCode,
          full_name: t.leaderEmployee.fullName,
          designation: t.leaderEmployee.designation,
          work_email: t.leaderEmployee.workEmail,
          member_count: t.members.length,
        })),
        teamReports: teams.flatMap((t) => t.teamReports),
        feedback,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/employees', requirePermission('employee.read'), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const { q, page, limit } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      if (scope.departmentIds.length === 0) {
        res.json({ employees: [], pagination: buildPaginationMeta(0, page, limit) });
        return;
      }

      const whereClause = {
        departmentId: { in: scope.departmentIds },
        user: { role: { in: ['employee', 'team_leader'] } },
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' as const } },
                { designation: { contains: q, mode: 'insensitive' as const } },
                { employeeCode: { contains: q, mode: 'insensitive' as const } },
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
            joiningDate: true,
            reportingManagerName: true,
            workLocation: true,
            employmentStatus: true,
            department: { select: { name: true } },
            user: { select: { role: true } },
            teamMemberships: { take: 1, include: { team: { include: { leaderEmployee: { select: { fullName: true } } } } } },
          },
        }),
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
          assigned_team_leader: r.teamMemberships[0]?.team.leaderEmployee.fullName ?? null,
        })),
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/employees/:employeeId', requirePermission('employee.read'), validateParams(EmployeeIdParamSchema), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const { employeeId } = req.params as z.infer<typeof EmployeeIdParamSchema>;
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      if (!scope.employeeIds.includes(employeeId)) {
        throw new ForbiddenError('Forbidden: Employee does not belong to your assigned department.');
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
            department: { select: { name: true } },
          },
        }),
        prisma.task.findMany({ where: { employeeId }, select: { id: true, taskCode: true, title: true, priority: true, status: true, dueDate: true, progressPercent: true } }),
        prisma.projectMember.findMany({ where: { employeeId }, include: { project: { select: { code: true, name: true, status: true, progressPercent: true } } } }),
        prisma.attendanceRecord.findMany({ where: { employeeId }, orderBy: { attendanceDate: 'desc' }, take: 10, select: { attendanceDate: true, reportedLoginTime: true, reportedLogoutTime: true, totalWorkMinutes: true, status: true } }),
        prisma.leaveRequest.findMany({ where: { employeeId }, orderBy: { createdAt: 'desc' }, take: 8, select: { category: true, startDate: true, endDate: true, totalDays: true, status: true } }),
        prisma.performanceReview.findMany({ where: { employeeId }, select: { reviewPeriod: true, reviewerName: true, managerFeedback: true, developmentRecommendations: true, status: true } }),
      ]);

      res.json({ employee, tasks, projects, attendance, leaves, reviews });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects', requirePermission('project.manage'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const projects = scope.departmentIds.length > 0
        ? await prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { department: { select: { name: true } }, milestones: true }, orderBy: { endDate: 'asc' } })
        : [];
      res.json({ projects: projects.map((p) => ({ ...p, department_name: p.department.name, status: fromPrismaEnum(p.status) })) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tasks', requirePermission('task.create'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [tasks, activity] = scope.departmentIds.length > 0
        ? await Promise.all([
            prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { assignee: { select: { fullName: true } }, project: { select: { name: true } } }, orderBy: { dueDate: 'asc' }, take: 100 }),
            prisma.taskActivityLog.findMany({ where: { task: { departmentId: { in: scope.departmentIds } } }, orderBy: { createdAt: 'desc' }, take: 30 }),
          ])
        : [[], []];
      res.json({ tasks: tasks.map((t) => ({ ...t, assignee_name: t.assignee.fullName, project_name: t.project?.name ?? '', status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority) })), activity });
    } catch (err) {
      next(err);
    }
  });

  router.get('/attendance', requirePermission('attendance.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const today = new Date().toISOString().slice(0, 10);
      const [records, corrections] = scope.employeeIds.length > 0
        ? await Promise.all([
            prisma.attendanceRecord.findMany({
              where: { employeeId: { in: scope.employeeIds } },
              include: { employee: { select: { fullName: true, employeeCode: true } } },
              orderBy: { attendanceDate: 'desc' },
              take: 100,
            }),
            prisma.attendanceCorrection.findMany({
              where: { employeeId: { in: scope.employeeIds } },
              include: {
                employee: { select: { fullName: true, employeeCode: true } },
                attendance: { select: { reportedLoginTime: true, reportedLogoutTime: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: 50,
            }),
          ])
        : [[], []];
      res.json({
        records: records.map((r) => serializeAttendanceRecord(r, today)),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        canApproveCorrections: scope.permissions.canApproveAttendanceCorrections,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/leaves', requirePermission('leave.approve'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const requests = scope.employeeIds.length > 0
        ? await prisma.leaveRequest.findMany({ where: { employeeId: { in: scope.employeeIds } }, include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: 'desc' }, take: 100 })
        : [];
      res.json({
        requests: requests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, status: fromPrismaEnum(r.status), total_days: toNum(r.totalDays) })),
        canApproveLeaves: scope.permissions.canApproveLeaves,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/performance', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [goals, tasks, projects] = scope.departmentIds.length > 0
        ? await Promise.all([
            prisma.departmentGoal.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { deadline: 'asc' } }),
            prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds } }, select: { status: true, progressPercent: true } }),
            prisma.project.findMany({ where: { departmentId: { in: scope.departmentIds } }, select: { status: true, progressPercent: true } }),
          ])
        : [[], [], []];
      res.json({
        kpis: {
          taskCompletionPct: tasks.length ? Math.round((tasks.filter((t) => t.status === 'COMPLETED').length / tasks.length) * 100) : 0,
          avgProjectProgress: projects.length ? Math.round(projects.reduce((s, p) => s + p.progressPercent, 0) / projects.length) : 0,
        },
        goals,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/workload', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [employees, tasks] = scope.departmentIds.length > 0
        ? await Promise.all([
            prisma.employee.findMany({ where: { departmentId: { in: scope.departmentIds }, user: { role: { in: ['employee', 'team_leader'] } } }, select: { id: true, fullName: true, designation: true } }),
            prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds }, status: { not: 'COMPLETED' } }, include: { tlDetail: { select: { expectedDurationHours: true } } } }),
          ])
        : [[], []];
      res.json({
        capacity: employees.map((e) => {
          const empTasks = tasks.filter((t) => t.employeeId === e.id);
          return { employeeId: e.id, fullName: e.fullName, designation: e.designation, pendingTasks: empTasks.length, allocatedHours: empTasks.reduce((s, t) => s + toNum(t.tlDetail?.expectedDurationHours, 8), 0) };
        }),
        assignableTasks: tasks,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/communications', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const mgrEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, mgrEmpId);
      const [meetings, announcements, messages] = await Promise.all([
        prisma.meeting.findMany({ orderBy: { startDatetime: 'desc' }, take: 20 }),
        prisma.announcement.findMany({ where: { OR: [{ scope: 'Company' }, { departmentId: { in: scope.departmentIds.length ? scope.departmentIds : ['00000000-0000-0000-0000-000000000000'] } }] }, orderBy: { publishedAt: 'desc' }, take: 20 }),
        prisma.message.findMany({ where: { OR: [{ senderEmployeeId: mgrEmpId }, { recipientEmployeeId: mgrEmpId }] }, orderBy: { createdAt: 'desc' }, take: 25 }),
      ]);
      res.json({ meetings, announcements, messages });
    } catch (err) {
      next(err);
    }
  });

  router.get('/issues', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const [issues, escalations] = await Promise.all([
        scope.teamIds.length > 0 ? prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: 'desc' } }) : [],
        scope.departmentIds.length > 0 ? prisma.managerEscalation.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { createdAt: 'desc' } }) : [],
      ]);
      res.json({ issues, escalations });
    } catch (err) {
      next(err);
    }
  });

  router.get('/budget', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      if (!scope.permissions.canViewProjectBudgets) {
        throw new ForbiddenError('Forbidden: Budget visibility permission not granted.');
      }
      const [budgetDetails, expenses, requests] = await Promise.all([
        prisma.departmentDetail.findMany({ where: { departmentId: { in: scope.departmentIds } } }),
        scope.employeeIds.length > 0
          ? prisma.expense.findMany({
              where: { employeeId: { in: scope.employeeIds }, status: { in: ['APPROVED', 'PAID'] } },
              include: { employee: { select: { fullName: true } } },
              orderBy: { expenseDate: 'desc' },
            })
          : [],
        prisma.departmentBudgetRequest.findMany({ where: { departmentId: { in: scope.departmentIds } }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({
        budgetDetails: budgetDetails.map((b) => ({ ...b, annual_budget_usd: toNum(b.annualBudgetUsd), utilized_budget_usd: toNum(b.utilizedBudgetUsd) })),
        expenses: expenses.map((ex) => ({ id: ex.id, expense_date: toIsoDate(ex.expenseDate), category: ex.category, amount: toNum(ex.amount), currency: ex.currency, description: ex.description, status: fromPrismaEnum(ex.status), employee_name: ex.employee.fullName })),
        requests: requests.map((r) => ({ ...r, amount_usd: toNum(r.amountUsd) })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedManagerScope(prisma, requireEmployeeId(req));
      const reportType = String(req.query.type ?? 'Department Performance Report');
      const format = validateExportFormat(req.query.format ?? 'csv');
      const tasks = scope.departmentIds.length > 0
        ? await prisma.task.findMany({ where: { departmentId: { in: scope.departmentIds } }, include: { assignee: { select: { fullName: true } } }, orderBy: { dueDate: 'asc' } })
        : [];

      if (format === 'html') {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(reportType)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL — ${escapeHtml(reportType)}</h1>
          <p>Manager: ${escapeHtml(req.userAuth!.fullName)}</p>
          <table><tr><th>Code</th><th>Task</th><th>Employee</th><th>Status</th><th>Progress</th><th>Due Date</th></tr>
          ${tasks.map((t) => `<tr><td>${escapeHtml(t.taskCode)}</td><td>${escapeHtml(t.title)}</td><td>${escapeHtml(t.assignee.fullName)}</td><td>${escapeHtml(fromPrismaEnum(t.status))}</td><td>${t.progressPercent}%</td><td>${escapeHtml(toIsoDate(t.dueDate))}</td></tr>`).join('')}
          </table></body></html>`;
        sendSafeExport(res, { format: 'html', filenameBase: 'bgg-manager-report', content: html });
        return;
      }

      const csv = buildSafeCsv(
        ['TaskCode', 'Title', 'Employee', 'Status', 'Progress', 'DueDate'],
        tasks.map((t) => [t.taskCode, t.title, t.assignee.fullName, fromPrismaEnum(t.status), `${t.progressPercent}%`, toIsoDate(t.dueDate)]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bgg-manager-report', content: csv });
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
          payrollAlerts: false,
        },
        update: {
          emailEnabled: Boolean(req.body?.emailEnabled),
          inAppEnabled: Boolean(req.body?.inAppEnabled),
          attendanceReminders: Boolean(req.body?.attendanceReminders),
          taskAlerts: Boolean(req.body?.taskAlerts),
        },
      });
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  });

  router.get('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [scope, profile] = await Promise.all([
        getAuthorizedManagerScope(prisma, empId),
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
      ]);
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null, assignedDepartments: scope.departments });
    } catch (err) {
      next(err);
    }
  });

  router.put('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      for (const key of Object.keys(req.body ?? {})) {
        if (RESTRICTED_PROFILE_FIELDS.has(key)) {
          throw new ForbiddenError(`Forbidden: Field '${key}' cannot be modified by managers.`);
        }
      }
      const schema = z.object({
        phone: z.string().trim().max(40).optional(),
        personalEmail: z.string().trim().max(255).optional(),
        address: z.string().trim().max(500).optional(),
      });
      const body = schema.parse(req.body);
      await prisma.employee.update({
        where: { id: empId },
        data: {
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
          ...(body.personalEmail !== undefined ? { personalEmail: body.personalEmail } : {}),
          ...(body.address !== undefined ? { address: body.address } : {}),
        },
      });
      res.json({ message: 'Permitted manager personal details updated.' });
    } catch (err) {
      next(err);
    }
  });

  router.use('/', createManagerWorkflowRouter(prisma, authMiddleware));

  return router;
}
