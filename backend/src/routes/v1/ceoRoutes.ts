import crypto from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient, ProjectStatus } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { withDbReadRetry } from '../../config/prisma.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  DateRangeQuerySchema,
  EmployeeIdParamSchema,
  fromPrismaEnum,
  getDateCutoff,
  NotificationIdParamSchema,
  PaginationQuerySchema,
  SearchQuerySchema,
  serializeEmployeeSelfProfile,
  serializeNotification,
  toIsoDate,
  toNum,
  toPrismaEnum,
  UuidParamSchema,
  uuidSchema,
} from '../../utils/dto.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sendSafeExport, validateExportFormat } from '../../utils/exportSecurity.js';

const CreateDepartmentSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  mission: z.string().trim().max(500).optional().default(''),
  annualBudgetUsd: z.coerce.number().min(0).optional().default(100000),
});

const PatchDepartmentSchema = z.object({
  mission: z.string().trim().max(500).optional(),
  status: z.string().trim().min(2).max(40).optional(),
});

const PatchReportingSchema = z.object({
  reportingManagerName: z.string().trim().min(2).max(160),
});

const CreateProjectSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  departmentId: uuidSchema,
  managerName: z.string().trim().max(160).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const PatchProjectSchema = z.object({
  status: z.string().trim().min(2).max(40).optional(),
  progressPercent: z.coerce.number().int().min(0).max(100).optional(),
});

const CreateGoalSchema = z.object({
  title: z.string().trim().min(2).max(200),
  pillar: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  targetValue: z.coerce.number().positive(),
  unit: z.string().trim().max(40).optional().default('%'),
  targetQuarter: z.string().trim().max(40).optional(),
  targetDate: z.string().trim().max(40).optional(),
});

const PatchGoalSchema = z.object({
  currentValue: z.coerce.number().min(0).optional(),
  status: z.string().trim().min(2).max(40).optional(),
});

const ApprovalParamsSchema = z.object({
  kind: z.enum(['proposal', 'pdo-request', 'dept-budget', 'escalation']),
  id: uuidSchema,
});

const ApprovalBodySchema = z.object({
  decision: z.enum(['Approved', 'Rejected']).default('Approved'),
  rationale: z.string().trim().max(1000).optional().default(''),
});

const PatchRiskIssueSchema = z.object({
  status: z.enum(['Open', 'Investigating', 'In Progress', 'Blocked', 'Resolved', 'Closed']).default('Resolved'),
});

const CreateAnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().max(3000).optional(),
  summary: z.string().trim().max(3000).optional(),
  scope: z.enum(['Company', 'News', 'Notice']).optional().default('Company'),
});

const CreateMeetingSchema = z.object({
  title: z.string().trim().min(2).max(200),
  agenda: z.string().trim().max(1000).optional().default('Executive review'),
  startDatetime: z.string().trim().min(4).max(60),
  endDatetime: z.string().trim().min(4).max(60).optional(),
  location: z.string().trim().max(200).optional().default('Executive Boardroom'),
});

const PatchProfileSchema = z.object({
  phone: z.string().trim().max(40).optional(),
  workLocation: z.string().trim().max(120).optional(),
});

const ReviewCeoLeaveSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  comments: z.string().trim().max(500).optional().default(''),
});

const AccountsFilterQuerySchema = z.object({
  range: z.enum(['all', 'today', 'week', 'month', 'quarter', 'year']).optional().default('all'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const ALLOWED_PROJECT_STATUSES = new Set<ProjectStatus>(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);

function toProjectStatus(raw: string): ProjectStatus {
  const mapped = toPrismaEnum(raw) as ProjectStatus;
  if (!ALLOWED_PROJECT_STATUSES.has(mapped)) {
    throw new ValidationError('Invalid project status value.');
  }
  return mapped;
}

export function createCeoRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('CEO'));

  router.get('/overview', requirePermission('report.view'), validateQuery(DateRangeQuerySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { range } = req.query as z.infer<typeof DateRangeQuerySchema>;
      const today = new Date().toISOString().slice(0, 10);
      const cutoff = getDateCutoff(range);

      // Batch CEO overview reads cleanly to avoid exhausting PgBouncer/Prisma connection pool (P2024)
      const [
        profile,
        totalEmployees,
        activeDepartments,
        projects,
        todayAttendance,
        revEntries,
        custInvoices,
      ] = await withDbReadRetry(() =>
        Promise.all([
          prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
          prisma.employee.count({ where: { employmentStatus: 'ACTIVE' } }),
          prisma.department.count(),
          prisma.project.findMany({ select: { id: true, status: true, departmentId: true } }),
          prisma.attendanceRecord.findMany({ where: { attendanceDate: today }, distinct: ['employeeId'], select: { employeeId: true } }),
          prisma.financeRevenueEntry.aggregate({
            where: cutoff ? { recordedDate: { gte: cutoff } } : undefined,
            _sum: { amountUsd: true },
          }),
          prisma.financeInvoice.aggregate({
            where: { invoiceType: 'Customer', status: 'Paid', ...(cutoff ? { issueDate: { gte: cutoff } } : {}) },
            _sum: { totalUsd: true },
          }),
        ]),
      );

      const [
        vendorInvoices,
        approvedExpenses,
        deptDetails,
        pendingProposals,
        pendingPdoReqs,
        pendingDeptBudgets,
        pendingEsc,
      ] = await withDbReadRetry(() =>
        Promise.all([
          prisma.financeInvoice.aggregate({
            where: { invoiceType: 'Vendor', status: 'Paid', ...(cutoff ? { issueDate: { gte: cutoff } } : {}) },
            _sum: { totalUsd: true },
          }),
          prisma.expense.aggregate({
            where: { status: { in: ['APPROVED', 'PAID'] }, ...(cutoff ? { expenseDate: { gte: new Date(`${cutoff}T00:00:00Z`) } } : {}) },
            _sum: { amount: true },
          }),
          prisma.departmentDetail.findMany(),
          prisma.projectProposal.count({ where: { status: 'Submitted for Approval' } }),
          prisma.pdoBudgetRequest.count({ where: { status: 'Pending Approval' } }),
          prisma.departmentBudgetRequest.count({ where: { status: { startsWith: 'Pending' } } }),
          prisma.managerEscalation.count({ where: { status: { notIn: ['Resolved', 'Closed'] } } }),
        ]),
      );

      const [
        strategicGoalsOnTrack,
        criticalIssuesOpen,
        tasks,
        departments,
        recentAudit,
        recentDecisions,
        notifications,
      ] = await withDbReadRetry(() =>
        Promise.all([
          prisma.ceoStrategicGoal.count({ where: { status: 'On Track' } }),
          prisma.teamIssue.count({ where: { status: { notIn: ['Resolved', 'Closed'] } } }),
          prisma.task.findMany({ select: { departmentId: true, status: true } }),
          prisma.department.findMany({ orderBy: { name: 'asc' }, include: { departmentDetail: true, employees: { where: { employmentStatus: 'ACTIVE' }, select: { id: true } } } }),
          prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { action: true, entityType: true, entityId: true, createdAt: true } }),
          prisma.ceoExecutiveDecision.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { entityType: true, entityId: true, decision: true, decidedByName: true, createdAt: true } }),
          prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 10 }),
        ]),
      );

      const activeProjects = projects.filter((p) => ['ACTIVE', 'PLANNING'].includes(p.status)).length;
      const completedProjects = projects.filter((p) => p.status === 'COMPLETED').length;
      const overallAttendancePct = totalEmployees > 0 ? Math.round((todayAttendance.length / totalEmployees) * 100) : 0;

      const companyRevenue = toNum(revEntries._sum.amountUsd) + toNum(custInvoices._sum.totalUsd);
      const companyExpenses = toNum(approvedExpenses._sum.amount) + toNum(vendorInvoices._sum.totalUsd);
      const annualBudgetTotal = deptDetails.reduce((s, d) => s + toNum(d.annualBudgetUsd), 0);
      const utilizedBudgetTotal = deptDetails.reduce((s, d) => s + toNum(d.utilizedBudgetUsd), 0);
      const availableBudget = Math.max(0, annualBudgetTotal - utilizedBudgetTotal);

      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
      const inProgressTasks = tasks.filter((t) => ['IN_PROGRESS', 'ACCEPTED', 'SUBMITTED', 'UNDER_REVIEW'].includes(t.status)).length;
      const overdueTasks = tasks.filter((t) => t.status === 'OVERDUE').length;
      const taskCompletionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      const projCountMap = new Map<string, number>();
      const projStatusMap = new Map<string, number>();
      for (const p of projects) {
        projCountMap.set(p.departmentId, (projCountMap.get(p.departmentId) ?? 0) + 1);
        const label = fromPrismaEnum(p.status);
        projStatusMap.set(label, (projStatusMap.get(label) ?? 0) + 1);
      }
      const taskTotalMap = new Map<string, number>();
      const taskDoneMap = new Map<string, number>();
      for (const t of tasks) {
        taskTotalMap.set(t.departmentId, (taskTotalMap.get(t.departmentId) ?? 0) + 1);
        if (t.status === 'COMPLETED') {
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
          taskCompletionRate,
        },
        charts: {
          projectStatusBreakdown: Array.from(projStatusMap.entries()).map(([status, count]) => ({ status, count })),
          taskBreakdown: { completed: completedTasks, inProgress: inProgressTasks, overdue: overdueTasks, total: totalTasks },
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
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd),
        })),
        recentAudit: recentAudit.map((a) => ({
          action: a.action,
          entity_type: a.entityType,
          entity_id: a.entityId,
          created_at: a.createdAt.toISOString(),
        })),
        recentDecisions: recentDecisions.map((d) => ({
          entity_type: d.entityType,
          entity_id: d.entityId,
          decision: d.decision,
          decided_by_name: d.decidedByName,
          created_at: d.createdAt.toISOString(),
        })),
        notifications: notifications.map(serializeNotification),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', requirePermission('employee.read'), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q, category } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      if (!q) {
        res.json({ results: [] });
        return;
      }

      const scope = String(category || 'all').toLowerCase();
      const employeesOnly = scope === 'employees';

      const employees = await prisma.employee.findMany({
        where: {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { employeeCode: { contains: q, mode: 'insensitive' } },
            { designation: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: employeesOnly ? 10 : 5,
        select: { id: true, fullName: true, employeeCode: true, designation: true },
      });

      if (employeesOnly) {
        res.json({
          results: employees.map((e) => ({
            kind: 'Employee',
            title: e.fullName,
            subtitle: `${e.designation} • ${e.employeeCode}`,
            module: 'workforce',
          })),
        });
        return;
      }

      const [departments, projects, tasks, leaves] = await Promise.all([
        prisma.department.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { code: { contains: q, mode: 'insensitive' } },
            ],
          },
          take: 4,
          select: { id: true, name: true, code: true },
        }),
        prisma.project.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { code: { contains: q, mode: 'insensitive' } },
            ],
          },
          take: 4,
          select: { id: true, name: true, code: true },
        }),
        prisma.task.findMany({
          where: {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { taskCode: { contains: q, mode: 'insensitive' } },
            ],
          },
          take: 4,
          select: { id: true, title: true, taskCode: true },
        }),
        prisma.leaveRequest.findMany({
          where: {
            OR: [
              { category: { contains: q, mode: 'insensitive' } },
              { employee: { fullName: { contains: q, mode: 'insensitive' } } },
            ],
          },
          take: 4,
          select: { id: true, category: true, employee: { select: { fullName: true } } },
        }),
      ]);

      res.json({
        results: [
          ...employees.map((e) => ({
            kind: 'Employee',
            title: e.fullName,
            subtitle: `${e.designation} • ${e.employeeCode}`,
            module: 'workforce',
          })),
          ...departments.map((d) => ({ kind: 'Department', title: d.name, subtitle: d.code, module: 'departments' })),
          ...projects.map((p) => ({ kind: 'Project', title: p.name, subtitle: p.code, module: 'projects' })),
          ...tasks.map((t) => ({ kind: 'Task', title: t.title, subtitle: t.taskCode, module: 'tasks' })),
          ...leaves.map((l) => ({
            kind: 'Leave',
            title: l.employee.fullName,
            subtitle: l.category,
            module: 'leaves',
          })),
        ],
      });
    } catch (err) {
      next(err);
    }
  });

  // Separation of duties: CEO cannot directly execute Finance payroll payments
  router.post('/finance/execute-payment', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Payment execution is exclusively controlled by the Finance Portal workflow.'));
  });

  router.get('/departments', requirePermission('employee.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [total, departments, leadership] = await Promise.all([
        prisma.department.count(),
        prisma.department.findMany({
          orderBy: { name: 'asc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            departmentDetail: true,
            _count: { select: { employees: true, projects: true } },
          },
        }),
        prisma.employee.findMany({
          where: { user: { role: { in: ['manager', 'team_leader', 'hr', 'finance', 'pdo'] } } },
          include: {
            department: { select: { name: true } },
            user: { select: { role: true } },
          },
          orderBy: { fullName: 'asc' },
        }),
      ]);

      res.json({
        departments: departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          head_name: d.headName,
          mission: d.departmentDetail?.mission ?? '',
          status: d.departmentDetail?.status ?? 'Active',
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd),
          headcount: d._count.employees,
          project_count: d._count.projects,
        })),
        leadership: leadership.map((l) => ({
          id: l.id,
          employee_code: l.employeeCode,
          full_name: l.fullName,
          designation: l.designation,
          department_name: l.department.name,
          role: l.user.role,
        })),
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/departments', requirePermission('project.manage'), validateBody(CreateDepartmentSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { code, name, mission, annualBudgetUsd } = req.body as z.infer<typeof CreateDepartmentSchema>;
      const upperCode = code.toUpperCase();

      const existing = await prisma.department.findFirst({
        where: { OR: [{ code: upperCode }, { name }] },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictError('A department with that code or name already exists.');
      }

      const dept = await prisma.$transaction(async (tx) => {
        const created = await tx.department.create({
          data: {
            code: upperCode,
            name,
            headName: req.userAuth!.fullName,
          },
        });
        await tx.departmentDetail.create({
          data: {
            departmentId: created.id,
            mission: mission || `${name} strategic operations`,
            targetsJson: [],
            status: 'Active',
            annualBudgetUsd,
            utilizedBudgetUsd: 0,
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'CEO_DEPARTMENT_CREATED',
          entityType: 'department',
          entityId: created.id,
          details: { code: upperCode, name, annualBudgetUsd },
          ipAddress: req.ip,
        });
        return created;
      });

      res.status(201).json({ department: dept });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/departments/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchDepartmentSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { mission, status } = req.body as z.infer<typeof PatchDepartmentSchema>;

      const dept = await prisma.department.findUnique({ where: { id }, select: { id: true } });
      if (!dept) {
        throw new NotFoundError('Department not found.');
      }

      await prisma.$transaction(async (tx) => {
        await tx.departmentDetail.upsert({
          where: { departmentId: id },
          create: {
            departmentId: id,
            mission: mission ?? '',
            targetsJson: [],
            status: status ?? 'Active',
            annualBudgetUsd: 100000,
            utilizedBudgetUsd: 0,
          },
          update: {
            ...(mission ? { mission } : {}),
            ...(status ? { status } : {}),
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'CEO_DEPARTMENT_UPDATED',
          entityType: 'department',
          entityId: id,
          details: { mission, status },
          ipAddress: req.ip,
        });
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/workforce', requirePermission('employee.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const today = new Date().toISOString().slice(0, 10);
      const todayDate = new Date(`${today}T00:00:00Z`);

      const [total, employees, presentTodayRows, onLeaveTodayRows] = await Promise.all([
        prisma.employee.count(),
        prisma.employee.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ department: { name: 'asc' } }, { fullName: 'asc' }],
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
            user: { select: { role: true } },
          },
        }),
        prisma.attendanceRecord.findMany({ where: { attendanceDate: today }, distinct: ['employeeId'], select: { employeeId: true } }),
        prisma.leaveRequest.findMany({
          where: { status: 'APPROVED', startDate: { lte: todayDate }, endDate: { gte: todayDate } },
          distinct: ['employeeId'],
          select: { employeeId: true },
        }),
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
          role: e.user.role,
        })),
        stats: {
          total,
          presentToday: presentTodayRows.length,
          onLeaveToday: onLeaveTodayRows.length,
        },
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/workforce/:employeeId/reporting', requirePermission('employee.read'), validateParams(EmployeeIdParamSchema), validateBody(PatchReportingSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { employeeId } = req.params as z.infer<typeof EmployeeIdParamSchema>;
      const { reportingManagerName } = req.body as z.infer<typeof PatchReportingSchema>;

      const target = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
      if (!target) {
        throw new NotFoundError('Employee not found.');
      }

      await prisma.$transaction(async (tx) => {
        await tx.employee.update({
          where: { id: employeeId },
          data: { reportingManagerName },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: 'CEO_REPORTING_LINE_UPDATED',
          entityType: 'employee',
          entityId: employeeId,
          details: { reportingManagerName },
          ipAddress: req.ip,
        });
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects', requirePermission('project.manage'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [total, projects, proposals, departments] = await Promise.all([
        prisma.project.count(),
        prisma.project.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { endDate: 'asc' },
          include: { department: { select: { name: true } } },
        }),
        prisma.projectProposal.findMany({
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            department: { select: { name: true } },
            submittedBy: { select: { fullName: true } },
          },
        }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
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
          progress_percent: p.progressPercent,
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
          created_at: pr.createdAt.toISOString(),
        })),
        departments,
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/projects', requirePermission('project.manage'), validateBody(CreateProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateProjectSchema>;
      const dept = await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } });
      if (!dept) {
        throw new NotFoundError('Department not found.');
      }

      const code = `PRJ-EXEC-${crypto.randomInt(100, 9999)}`;
      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            code,
            name: body.name,
            description: body.description || body.name,
            departmentId: body.departmentId,
            managerName: body.managerName || req.userAuth!.fullName,
            startDate: new Date(`${body.startDate}T00:00:00Z`),
            endDate: new Date(`${body.endDate}T00:00:00Z`),
            status: 'ACTIVE',
            progressPercent: 0,
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'CEO_STRATEGIC_PROJECT_LAUNCHED',
          entityType: 'project',
          entityId: created.id,
          details: { code, name: body.name },
          ipAddress: req.ip,
        });
        return created;
      });

      res.status(201).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/projects/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof PatchProjectSchema>;

      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError('Project not found.');
      }

      const status = body.status ? toProjectStatus(body.status) : existing.status;
      const progressPercent = body.progressPercent ?? existing.progressPercent;

      const updated = await prisma.$transaction(async (tx) => {
        const p = await tx.project.update({
          where: { id },
          data: { status, progressPercent },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'CEO_PROJECT_STATUS_UPDATED',
          entityType: 'project',
          entityId: id,
          details: { status, progressPercent },
          ipAddress: req.ip,
        });
        return p;
      });

      res.json({ project: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/financial-oversight', requirePermission('payroll.read', 'report.view'), async (_req, res, next) => {
    try {
      const [departments, payrollCycles, invoices, revenueEntries] = await Promise.all([
        prisma.department.findMany({ include: { departmentDetail: true }, orderBy: { name: 'asc' } }),
        prisma.financePayrollCycle.findMany({ orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }], take: 24 }),
        prisma.financeInvoice.findMany({ orderBy: { issueDate: 'desc' }, take: 50 }),
        prisma.financeRevenueEntry.findMany({ orderBy: { recordedDate: 'desc' }, take: 50 }),
      ]);

      res.json({
        deptBudgets: departments.map((d) => ({
          name: d.name,
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd),
        })),
        payrollCycles: payrollCycles.map((c) => ({
          id: c.id,
          cycle_code: c.cycleCode,
          pay_month: c.payMonth,
          pay_year: c.payYear,
          status: c.status,
          total_gross_usd: toNum(c.totalGrossUsd),
          total_net_usd: toNum(c.totalNetUsd),
          approved_by: c.approvedBy,
        })),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoice_number: inv.invoiceNumber,
          invoice_type: inv.invoiceType,
          party_name: inv.partyName,
          issue_date: inv.issueDate,
          due_date: inv.dueDate,
          total_usd: toNum(inv.totalUsd),
          status: inv.status,
        })),
        revenueEntries: revenueEntries.map((r) => ({
          id: r.id,
          source_name: r.sourceName,
          category: r.category,
          amount_usd: toNum(r.amountUsd),
          recorded_date: r.recordedDate,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/goals', requirePermission('report.view'), async (_req, res, next) => {
    try {
      const goals = await prisma.ceoStrategicGoal.findMany({ orderBy: { createdAt: 'desc' } });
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
          status: g.status,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/goals', requirePermission('project.manage'), validateBody(CreateGoalSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateGoalSchema>;
      const goalCode = `GOAL-CEO-${crypto.randomInt(100, 9999)}`;
      const goal = await prisma.ceoStrategicGoal.create({
        data: {
          goalCode,
          title: body.title,
          pillar: body.pillar || body.category || 'Growth & Strategy',
          ownerName: req.userAuth!.fullName,
          targetValue: body.targetValue,
          currentValue: 0,
          unit: body.unit,
          targetQuarter: body.targetQuarter || body.targetDate || 'Q4 2026',
          status: 'On Track',
        },
      });
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/goals/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchGoalSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof PatchGoalSchema>;
      const existing = await prisma.ceoStrategicGoal.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError('Strategic goal not found.');
      }
      const goal = await prisma.ceoStrategicGoal.update({
        where: { id },
        data: {
          currentValue: body.currentValue ?? existing.currentValue,
          status: body.status ?? existing.status,
        },
      });
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/goals/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.ceoStrategicGoal.findUnique({ where: { id }, select: { id: true } });
      if (!existing) {
        throw new NotFoundError('Strategic goal not found.');
      }
      await prisma.ceoStrategicGoal.delete({ where: { id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/approvals', requirePermission('report.view'), async (_req, res, next) => {
    try {
      const [proposals, pdoRequests, deptBudgetRequests, escalations, decisions] = await Promise.all([
        prisma.projectProposal.findMany({ orderBy: { createdAt: 'desc' }, include: { department: { select: { name: true } }, submittedBy: { select: { fullName: true } } } }),
        prisma.pdoBudgetRequest.findMany({ orderBy: { createdAt: 'desc' }, include: { project: { select: { name: true } }, pdoEmployee: { select: { fullName: true } } } }),
        prisma.departmentBudgetRequest.findMany({ orderBy: { createdAt: 'desc' }, include: { department: { select: { name: true } }, manager: { select: { fullName: true } } } }),
        prisma.managerEscalation.findMany({ orderBy: { createdAt: 'desc' }, include: { department: { select: { name: true } }, manager: { select: { fullName: true } } } }),
        prisma.ceoExecutiveDecision.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
      ]);

      res.json({
        proposals: proposals.map((p) => ({ ...p, department_name: p.department.name, submitted_by_name: p.submittedBy.fullName, estimated_budget_usd: toNum(p.estimatedBudgetUsd) })),
        pdoRequests: pdoRequests.map((r) => ({ ...r, project_name: r.project.name, requester_name: r.pdoEmployee.fullName, amount_usd: toNum(r.amountUsd) })),
        deptBudgetRequests: deptBudgetRequests.map((b) => ({ ...b, department_name: b.department.name, manager_name: b.manager.fullName, amount_usd: toNum(b.amountUsd) })),
        escalations: escalations.map((e) => ({ ...e, department_name: e.department.name, manager_name: e.manager.fullName })),
        decisions,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/approvals/:kind/:id', requirePermission('project.manage'), validateParams(ApprovalParamsSchema), validateBody(ApprovalBodySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { kind, id } = req.params as z.infer<typeof ApprovalParamsSchema>;
      const { decision, rationale } = req.body as z.infer<typeof ApprovalBodySchema>;
      const actorName = req.userAuth!.fullName;

      await prisma.$transaction(async (tx) => {
        if (kind === 'proposal') {
          const prop = await tx.projectProposal.findUnique({ where: { id } });
          if (!prop) throw new NotFoundError('Proposal not found.');
          await tx.projectProposal.update({
            where: { id },
            data: { status: decision, approvedBy: actorName, decisionNotes: rationale },
          });
          if (decision === 'Approved') {
            const code = `PRJ-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
            const proj = await tx.project.upsert({
              where: { code },
              create: {
                code,
                name: prop.title,
                description: prop.objectives,
                departmentId: prop.departmentId,
                managerName: actorName,
                startDate: new Date(`${prop.startDate}T00:00:00Z`),
                endDate: new Date(`${prop.targetEndDate}T00:00:00Z`),
                status: 'PLANNING',
                progressPercent: 0,
              },
              update: {},
            });
            await tx.pdoProjectAssignment.upsert({
              where: { projectId_pdoEmployeeId: { projectId: proj.id, pdoEmployeeId: prop.submittedByEmployeeId } },
              create: { projectId: proj.id, pdoEmployeeId: prop.submittedByEmployeeId, assignedBy: actorName },
              update: {},
            });
          }
          await tx.ceoExecutiveDecision.create({
            data: { entityType: 'project_proposal', entityId: id, decision, rationale, decidedByEmployeeId: empId, decidedByName: actorName },
          });
        } else if (kind === 'pdo-request') {
          const reqRow = await tx.pdoBudgetRequest.findUnique({ where: { id }, select: { id: true } });
          if (!reqRow) throw new NotFoundError('PDO request not found.');
          await tx.pdoBudgetRequest.update({ where: { id }, data: { status: decision, reviewedBy: actorName } });
          await tx.ceoExecutiveDecision.create({
            data: { entityType: 'pdo_budget_request', entityId: id, decision, rationale, decidedByEmployeeId: empId, decidedByName: actorName },
          });
        } else if (kind === 'dept-budget') {
          const reqRow = await tx.departmentBudgetRequest.findUnique({ where: { id } });
          if (!reqRow) throw new NotFoundError('Department budget request not found.');
          await tx.departmentBudgetRequest.update({ where: { id }, data: { status: decision } });
          if (decision === 'Approved') {
            await tx.departmentDetail.updateMany({
              where: { departmentId: reqRow.departmentId },
              data: { annualBudgetUsd: { increment: reqRow.amountUsd } },
            });
          }
          await tx.ceoExecutiveDecision.create({
            data: { entityType: 'department_budget_request', entityId: id, decision, rationale, decidedByEmployeeId: empId, decidedByName: actorName },
          });
        } else {
          const esc = await tx.managerEscalation.findUnique({ where: { id }, select: { id: true } });
          if (!esc) throw new NotFoundError('Escalation not found.');
          const nextStatus = decision === 'Approved' ? 'Resolved' : 'Closed';
          await tx.managerEscalation.update({ where: { id }, data: { status: nextStatus } });
          await tx.ceoExecutiveDecision.create({
            data: { entityType: 'manager_escalation', entityId: id, decision: nextStatus, rationale, decidedByEmployeeId: empId, decidedByName: actorName },
          });
        }

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: `CEO_DECISION_${kind.toUpperCase()}`,
          entityType: kind,
          entityId: id,
          details: { decision, rationale },
          ipAddress: req.ip,
        });
      });

      res.json({ ok: true, decision });
    } catch (err) {
      next(err);
    }
  });

  router.get('/risks', requirePermission('report.view'), async (_req, res, next) => {
    try {
      const [issues, escalations] = await Promise.all([
        prisma.teamIssue.findMany({
          orderBy: { createdAt: 'desc' },
          include: { team: { include: { department: { select: { name: true } } } } },
        }),
        prisma.managerEscalation.findMany({
          orderBy: { createdAt: 'desc' },
          include: { department: { select: { name: true } }, manager: { select: { fullName: true } } },
        }),
      ]);
      res.json({
        issues: issues.map((i) => ({ ...i, department_name: i.team.department.name })),
        escalations: escalations.map((e) => ({ ...e, department_name: e.department.name, manager_name: e.manager.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/risks/issue/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchRiskIssueSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { status } = req.body as z.infer<typeof PatchRiskIssueSchema>;

      const existing = await prisma.teamIssue.findUnique({ where: { id }, select: { id: true } });
      if (!existing) {
        throw new NotFoundError('Risk / issue not found.');
      }

      await prisma.$transaction(async (tx) => {
        await tx.teamIssue.update({ where: { id }, data: { status } });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'CEO_RISK_STATUS_UPDATED',
          entityType: 'team_issue',
          entityId: id,
          details: { status },
          ipAddress: req.ip,
        });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/communication', requirePermission('report.view'), async (_req, res, next) => {
    try {
      const [announcements, meetings] = await Promise.all([
        prisma.announcement.findMany({
          where: { OR: [{ scope: { in: ['Company', 'News', 'Notice'] } }, { departmentId: null }] },
          orderBy: { publishedAt: 'desc' },
          take: 20,
        }),
        prisma.meeting.findMany({ orderBy: { startDatetime: 'asc' }, take: 20 }),
      ]);
      res.json({ announcements, meetings });
    } catch (err) {
      next(err);
    }
  });

  router.post('/announcements', requirePermission('report.view'), validateBody(CreateAnnouncementSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateAnnouncementSchema>;
      const text = (body.body || body.summary || '').trim();
      if (!text) {
        throw new ValidationError('Announcement body is required.');
      }
      const announcement = await prisma.announcement.create({
        data: {
          title: body.title,
          body: text,
          scope: body.scope,
          authorName: `${req.userAuth!.fullName} (CEO)`,
          isPinned: true,
        },
      });
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  });

  router.post('/meetings', requirePermission('report.view'), validateBody(CreateMeetingSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateMeetingSchema>;
      const meeting = await prisma.$transaction(async (tx) => {
        const created = await tx.meeting.create({
          data: {
            title: body.title,
            agenda: body.agenda,
            organizerName: req.userAuth!.fullName,
            organizerEmail: req.userAuth!.email,
            startDatetime: body.startDatetime,
            endDatetime: body.endDatetime || body.startDatetime,
            location: body.location,
            status: 'Scheduled',
          },
        });
        await tx.meetingParticipant.create({
          data: {
            meetingId: created.id,
            employeeId: empId,
            participantName: req.userAuth!.fullName,
            rsvpStatus: 'Accepted',
          },
        });
        return created;
      });
      res.status(201).json({ meeting });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requirePermission('report.view'), async (req, res, next) => {
    try {
      const kind = String(req.query.kind ?? 'Executive Company Summary');
      const format = validateExportFormat(req.query.format ?? 'csv');
      const departments = await prisma.department.findMany({
        orderBy: { name: 'asc' },
        include: {
          departmentDetail: true,
          _count: { select: { employees: true, projects: true } },
        },
      });

      if (format === 'html') {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL — ${escapeHtml(kind)}</h1>
          <p>Executive Export by ${escapeHtml(req.userAuth!.fullName)}</p>
          <table><tr><th>Code</th><th>Department</th><th>Employees</th><th>Projects</th><th>Annual Budget (USD)</th><th>Utilized (USD)</th></tr>
          ${departments
            .map(
              (d) =>
                `<tr><td>${escapeHtml(d.code)}</td><td>${escapeHtml(d.name)}</td><td>${d._count.employees}</td><td>${d._count.projects}</td><td>${toNum(d.departmentDetail?.annualBudgetUsd)}</td><td>${toNum(d.departmentDetail?.utilizedBudgetUsd)}</td></tr>`,
            )
            .join('')}
          </table></body></html>`;
        sendSafeExport(res, { format: 'html', filenameBase: 'bgg-executive-report', content: html });
        return;
      }

      const csv = buildSafeCsv(
        ['Code', 'Department', 'Employees', 'Projects', 'AnnualBudgetUSD', 'UtilizedBudgetUSD'],
        departments.map((d) => [
          d.code,
          d.name,
          d._count.employees,
          d._count.projects,
          toNum(d.departmentDetail?.annualBudgetUsd),
          toNum(d.departmentDetail?.utilizedBudgetUsd),
        ]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bgg-executive-report', content: csv });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const rows = await prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 50 });
      res.json({ notifications: rows.map(serializeNotification) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/notifications/:id/read', validateParams(NotificationIdParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof NotificationIdParamSchema>;
      await prisma.notification.updateMany({
        where: id === 'all' ? { employeeId: empId } : { id, employeeId: empId },
        data: { isRead: true },
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [profile, loginHistory, auditTrail] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.loginHistory.findMany({ where: { userId: req.userAuth!.userId }, orderBy: { createdAt: 'desc' }, take: 10 }),
        prisma.auditLog.findMany({ where: { userId: req.userAuth!.userId }, orderBy: { createdAt: 'desc' }, take: 12 }),
      ]);
      res.json({
        profile: profile ? serializeEmployeeSelfProfile(profile) : null,
        loginHistory,
        auditTrail,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/profile', validateBody(PatchProfileSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { phone, workLocation } = req.body as z.infer<typeof PatchProfileSchema>;
      const updated = await prisma.employee.update({
        where: { id: empId },
        data: {
          ...(phone !== undefined ? { phone } : {}),
          ...(workLocation !== undefined ? { workLocation } : {}),
        },
        include: { department: { select: { name: true, code: true } } },
      });
      res.json({ profile: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });

  // CEO Leave Management (reuses existing LeaveRequest + LeaveBalance models and leave.approve permission)
  router.get('/leaves', requirePermission('employee.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [allStatuses, requests, departments] = await Promise.all([
        prisma.leaveRequest.groupBy({ by: ['status'], _count: { _all: true } }),
        prisma.leaveRequest.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            employee: {
              select: {
                id: true,
                employeeCode: true,
                fullName: true,
                departmentId: true,
                department: { select: { id: true, name: true, code: true } },
              },
            },
          },
        }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
      ]);

      const countByStatus = new Map<string, number>();
      for (const row of allStatuses) {
        countByStatus.set(row.status, row._count._all);
      }
      const pending = countByStatus.get('PENDING') ?? 0;
      const approved = countByStatus.get('APPROVED') ?? 0;
      const rejected = countByStatus.get('REJECTED') ?? 0;
      const total = Array.from(countByStatus.values()).reduce((s, n) => s + n, 0);

      res.json({
        requests: requests.map((r) => ({
          id: r.id,
          employee_id: r.employeeId,
          employee_code: r.employee.employeeCode,
          employee_name: r.employee.fullName,
          department_id: r.employee.departmentId,
          department_name: r.employee.department.name,
          category: r.category,
          start_date: toIsoDate(r.startDate),
          end_date: toIsoDate(r.endDate),
          total_days: toNum(r.totalDays),
          reason: r.reason,
          status: fromPrismaEnum(r.status),
          approver_name: r.approverName,
          decision_notes: r.decisionNotes,
          created_at: r.createdAt.toISOString(),
        })),
        stats: { total, pending, approved, rejected },
        departments,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/leaves/:id/review', requirePermission('leave.approve'), validateParams(UuidParamSchema), validateBody(ReviewCeoLeaveSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { decision, comments } = req.body as z.infer<typeof ReviewCeoLeaveSchema>;

      const leave = await prisma.leaveRequest.findUnique({ where: { id } });
      if (!leave) {
        throw new NotFoundError('Leave application not found.');
      }
      if (leave.employeeId === empId) {
        throw new ForbiddenError('Self-approval of your own leave request is prohibited.');
      }
      if (leave.status !== 'PENDING') {
        throw new ValidationError('This leave request is no longer pending.');
      }

      const year = leave.startDate.getFullYear();
      const days = toNum(leave.totalDays);
      const nextStatus = decision === 'Approved' ? 'APPROVED' : 'REJECTED';

      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.leaveRequest.update({
          where: { id },
          data: {
            status: nextStatus,
            approverName: req.userAuth!.fullName,
            approverRole: 'Chief Executive Officer',
            decisionNotes: comments || decision,
          },
        });
        const bal = await tx.leaveBalance.findFirst({
          where: { employeeId: leave.employeeId, year, category: leave.category },
        });
        if (bal) {
          const nextPending = Math.max(0, toNum(bal.pendingDays) - days);
          const nextUsed = decision === 'Approved' ? toNum(bal.usedDays) + days : toNum(bal.usedDays);
          await tx.leaveBalance.update({
            where: { id: bal.id },
            data: { pendingDays: nextPending, usedDays: nextUsed },
          });
        }
        await tx.notification.create({
          data: {
            employeeId: leave.employeeId,
            type: 'Leave Decision',
            title: `Leave ${decision}`,
            message: `Your ${leave.category || 'leave'} request (${toIsoDate(leave.startDate)} to ${toIsoDate(leave.endDate)}) was ${decision.toLowerCase()} by CEO ${req.userAuth!.fullName}.`,
            linkModule: 'leave',
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: `CEO_LEAVE_${nextStatus}`,
          entityType: 'leave_application',
          entityId: id,
          details: { targetEmployeeId: leave.employeeId, decision, comments },
          ipAddress: req.ip,
        });
        return resRow;
      });

      res.json({
        ok: true,
        application: {
          ...updated,
          status: fromPrismaEnum(updated.status),
          start_date: toIsoDate(updated.startDate),
          end_date: toIsoDate(updated.endDate),
          total_days: toNum(updated.totalDays),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // CEO Company-Wide Task Management Overview (reuses existing Task + Team models)
  router.get('/tasks', requirePermission('employee.read', 'report.view'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [allStatuses, tasks, departments] = await Promise.all([
        prisma.task.findMany({ select: { status: true, progressPercent: true } }),
        prisma.task.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
          include: {
            assignee: { select: { id: true, fullName: true, employeeCode: true } },
            department: { select: { id: true, name: true, code: true } },
            project: { select: { id: true, name: true, code: true } },
            tlDetail: {
              include: {
                team: {
                  include: {
                    leader: { select: { fullName: true } },
                    leaderEmployee: { select: { fullName: true } },
                  },
                },
              },
            },
          },
        }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
      ]);

      const pendingStatuses = new Set(['NEW', 'TODO', 'ACCEPTED', 'ON_HOLD']);
      const inProgressStatuses = new Set(['IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'REWORK_REQUIRED', 'BLOCKED']);
      const pending = allStatuses.filter((t) => pendingStatuses.has(t.status)).length;
      const inProgress = allStatuses.filter((t) => inProgressStatuses.has(t.status)).length;
      const completed = allStatuses.filter((t) => t.status === 'COMPLETED').length;
      const overdue = allStatuses.filter((t) => t.status === 'OVERDUE').length;
      const cancelled = allStatuses.filter((t) => t.status === 'CANCELLED').length;
      const avgProgress =
        allStatuses.length > 0
          ? Math.round(allStatuses.reduce((sum, t) => sum + Number(t.progressPercent ?? 0), 0) / allStatuses.length)
          : 0;

      res.json({
        tasks: tasks.map((t) => ({
          id: t.id,
          task_code: t.taskCode,
          title: t.title,
          description: t.description,
          employee_id: t.employeeId,
          employee_name: t.assignee.fullName,
          employee_code: t.assignee.employeeCode,
          team_leader_name:
            t.tlDetail?.team?.leader?.fullName ??
            t.tlDetail?.team?.leaderEmployee?.fullName ??
            (t.assignedBy || 'Department Lead'),
          department_id: t.departmentId,
          department_name: t.department.name,
          project_name: t.project?.name ?? '',
          priority: fromPrismaEnum(t.priority),
          status: fromPrismaEnum(t.status),
          progress_percent: t.progressPercent,
          due_date: toIsoDate(t.dueDate),
          assigned_date: toIsoDate(t.assignedDate),
        })),
        stats: {
          total: allStatuses.length,
          pending,
          inProgress,
          completed,
          overdue,
          cancelled,
          avgProgress,
        },
        departments,
      });
    } catch (err) {
      next(err);
    }
  });

  // CEO Consolidated Accounts Overview (reuses Finance models; read-only executive oversight)
  router.get('/accounts', requirePermission('payroll.read', 'report.view'), validateQuery(AccountsFilterQuerySchema), async (req, res, next) => {
    try {
      const { range, startDate, endDate } = req.query as unknown as z.infer<typeof AccountsFilterQuerySchema>;
      const cutoff = startDate ?? getDateCutoff(range);
      const endBound = endDate ?? null;

      const inDateRange = (isoDate: string | null | undefined): boolean => {
        if (!isoDate) return !cutoff && !endBound;
        const clean = isoDate.slice(0, 10);
        if (cutoff && clean < cutoff) return false;
        if (endBound && clean > endBound) return false;
        return true;
      };

      const [revenueEntries, invoices, expenses, payments, payrollCycles, deptDetails] = await Promise.all([
        prisma.financeRevenueEntry.findMany({ orderBy: { recordedDate: 'desc' }, take: 100 }),
        prisma.financeInvoice.findMany({ orderBy: { issueDate: 'desc' }, take: 100 }),
        prisma.expense.findMany({
          where: { status: { in: ['APPROVED', 'PAID', 'UNDER_REVIEW', 'SUBMITTED'] } },
          orderBy: { expenseDate: 'desc' },
          take: 100,
          include: { employee: { select: { fullName: true } } },
        }),
        prisma.financePayment.findMany({ orderBy: { paymentDate: 'desc' }, take: 100 }),
        prisma.financePayrollCycle.findMany({ orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }], take: 24 }),
        prisma.departmentDetail.findMany({ include: { department: { select: { name: true, code: true } } } }),
      ]);

      const filteredRev = revenueEntries.filter((r) => inDateRange(r.recordedDate));
      const filteredInvoices = invoices.filter((inv) => inDateRange(inv.issueDate));
      const filteredExpenses = expenses.filter((ex) => inDateRange(toIsoDate(ex.expenseDate)));
      const filteredPayments = payments.filter((p) => inDateRange(p.paymentDate));

      const revTotal = filteredRev.reduce((s, r) => s + toNum(r.amountUsd), 0);
      const custPaidTotal = filteredInvoices
        .filter((i) => i.invoiceType === 'Customer' && i.status === 'Paid')
        .reduce((s, i) => s + toNum(i.totalUsd), 0);
      const totalIncome = revTotal + custPaidTotal;

      const vendorPaidTotal = filteredInvoices
        .filter((i) => i.invoiceType === 'Vendor' && i.status === 'Paid')
        .reduce((s, i) => s + toNum(i.totalUsd), 0);
      const approvedExpTotal = filteredExpenses
        .filter((e) => e.status === 'APPROVED' || e.status === 'PAID')
        .reduce((s, e) => s + toNum(e.amount), 0);
      const totalExpenses = vendorPaidTotal + approvedExpTotal;

      const annualBudgetTotal = deptDetails.reduce((s, d) => s + toNum(d.annualBudgetUsd), 0);
      const utilizedBudgetTotal = deptDetails.reduce((s, d) => s + toNum(d.utilizedBudgetUsd), 0);
      const availableBudget = Math.max(0, annualBudgetTotal - utilizedBudgetTotal);
      const currentBalance = totalIncome - totalExpenses;

      const pendingPaymentRows = filteredPayments.filter((p) => p.status === 'Pending Confirmation');
      const unpaidInvoices = filteredInvoices.filter((i) => i.status === 'Unpaid' || i.status === 'Overdue');
      const pendingPaymentsCount = pendingPaymentRows.length + unpaidInvoices.length;
      const pendingPaymentsTotal =
        pendingPaymentRows.reduce((s, p) => s + toNum(p.amountUsd), 0) +
        unpaidInvoices.reduce((s, i) => s + toNum(i.totalUsd), 0);

      const completedPaymentRows = filteredPayments.filter((p) => p.status === 'Completed');
      const completedTransactionsCount =
        completedPaymentRows.length +
        filteredRev.length +
        filteredInvoices.filter((i) => i.status === 'Paid').length;
      const completedTransactionsTotal =
        completedPaymentRows.reduce((s, p) => s + toNum(p.amountUsd), 0) + revTotal + custPaidTotal;

      const revCatMap = new Map<string, number>();
      for (const r of filteredRev) {
        revCatMap.set(r.category, (revCatMap.get(r.category) ?? 0) + toNum(r.amountUsd));
      }
      if (custPaidTotal > 0) {
        revCatMap.set('Customer Invoices', (revCatMap.get('Customer Invoices') ?? 0) + custPaidTotal);
      }

      const expCatMap = new Map<string, number>();
      for (const e of filteredExpenses.filter((ex) => ex.status === 'APPROVED' || ex.status === 'PAID')) {
        expCatMap.set(e.category, (expCatMap.get(e.category) ?? 0) + toNum(e.amount));
      }
      if (vendorPaidTotal > 0) {
        expCatMap.set('Vendor Invoices', (expCatMap.get('Vendor Invoices') ?? 0) + vendorPaidTotal);
      }

      const transactions = [
        ...filteredPayments.map((p) => ({
          id: `pmt-${p.id}`,
          ref: p.paymentRef,
          kind: p.paymentType,
          party: p.payeeName,
          category: 'Payment',
          amount_usd: toNum(p.amountUsd),
          direction: 'outflow',
          status: p.status,
          date: p.paymentDate,
        })),
        ...filteredRev.map((r) => ({
          id: `rev-${r.id}`,
          ref: r.referenceCode || r.sourceName.slice(0, 12).toUpperCase(),
          kind: 'Revenue Stream',
          party: r.sourceName,
          category: r.category,
          amount_usd: toNum(r.amountUsd),
          direction: 'inflow',
          status: 'Recorded',
          date: r.recordedDate,
        })),
        ...filteredInvoices.map((i) => ({
          id: `inv-${i.id}`,
          ref: i.invoiceNumber,
          kind: `${i.invoiceType} Invoice`,
          party: i.partyName,
          category: i.invoiceType,
          amount_usd: toNum(i.totalUsd),
          direction: i.invoiceType === 'Customer' ? 'inflow' : 'outflow',
          status: i.status,
          date: i.issueDate,
        })),
        ...filteredExpenses.map((e) => ({
          id: `exp-${e.id}`,
          ref: `EXP-${e.id.slice(0, 6).toUpperCase()}`,
          kind: 'Expense Claim',
          party: e.employee.fullName,
          category: e.category,
          amount_usd: toNum(e.amount),
          direction: 'outflow',
          status: fromPrismaEnum(e.status),
          date: toIsoDate(e.expenseDate),
        })),
      ].sort((a, b) => b.date.localeCompare(a.date));

      res.json({
        summary: {
          totalIncome,
          totalExpenses,
          currentBalance,
          availableBudget,
          annualBudgetTotal,
          utilizedBudgetTotal,
          pendingPaymentsCount,
          pendingPaymentsTotal,
          completedTransactionsCount,
          completedTransactionsTotal,
        },
        revenueSummary: Array.from(revCatMap.entries()).map(([category, total]) => ({ category, total })),
        expenseSummary: Array.from(expCatMap.entries()).map(([category, total]) => ({ category, total })),
        transactions,
        payrollCycles: payrollCycles.map((c) => ({
          cycle_code: c.cycleCode,
          pay_month: c.payMonth,
          pay_year: c.payYear,
          total_gross_usd: toNum(c.totalGrossUsd),
          total_net_usd: toNum(c.totalNetUsd),
          status: c.status,
        })),
        deptBudgets: deptDetails.map((d) => ({
          name: d.department.name,
          code: d.department.code,
          annual_budget_usd: toNum(d.annualBudgetUsd),
          utilized_budget_usd: toNum(d.utilizedBudgetUsd),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
