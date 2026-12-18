import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { getAuthorizedTeamScope, requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  EmployeeIdParamSchema,
  fromPrismaEnum,
  NotificationIdParamSchema,
  PaginationQuerySchema,
  SearchQuerySchema,
  serializeAttendanceCorrection,
  serializeAttendanceRecord,
  serializeEmployeeSelfProfile,
  serializeNotification,
  toIsoDate,
  toNum,
  UuidParamSchema,
  uuidSchema,
} from '../../utils/dto.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sanitizeExportFilename, sendSafeExport, validateExportFormat } from '../../utils/exportSecurity.js';
import { createTeamLeaderWorkflowRouter } from './teamLeaderWorkflowRoutes.js';

const RESTRICTED_HR_FIELDS = new Set([
  'designation',
  'department_id',
  'departmentId',
  'salary',
  'role',
  'grade',
  'employment_type',
  'employment_status',
  'employee_code',
]);

const CreateActionItemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  ownerName: z.string().trim().min(2).max(160),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  decisionsSummary: z.string().trim().max(1000).optional().default(''),
});

export function createTeamLeaderRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('TEAM_LEADER'));

  // Explicit RBAC blocks on restricted operations
  router.put('/payroll/:id', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Team Leaders cannot view or modify employee salary/payroll records.'));
  });
  router.put('/employees/:id/designation', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Official employee designations are controlled by HR.'));
  });
  router.put('/attendance/:id', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Original attendance timestamps cannot be altered directly.'));
  });
  router.put('/resources/assets/:id', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Official asset assignments are managed by IT/Admin.'));
  });

  router.get('/overview', requirePermission('employee.read', 'report.view'), async (req, res, next) => {
    try {
      const tlEmpId = requireEmployeeId(req);
      const today = new Date().toISOString().slice(0, 10);
      const todayDate = new Date(`${today}T00:00:00Z`);
      const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
      const memberIds = scope.memberEmployeeIds;
      const teamIds = scope.teamIds;

      const [tlProfile, todayAttendance, onLeaveToday, tasks, teamProjects, pendingLeaves, pendingCorrections, attendanceRows, members, notifications] =
        await Promise.all([
          prisma.employee.findUnique({ where: { id: tlEmpId }, include: { department: { select: { name: true, code: true } } } }),
          memberIds.length > 0
            ? prisma.attendanceRecord.findMany({ where: { employeeId: { in: memberIds }, attendanceDate: today }, select: { employeeId: true, status: true, isLate: true } })
            : [],
          memberIds.length > 0
            ? prisma.leaveRequest.findMany({
                where: { employeeId: { in: memberIds }, status: 'APPROVED', startDate: { lte: todayDate }, endDate: { gte: todayDate } },
                distinct: ['employeeId'],
                select: { employeeId: true },
              })
            : [],
          memberIds.length > 0
            ? prisma.task.findMany({ where: { employeeId: { in: memberIds } }, include: { tlDetail: { select: { expectedDurationHours: true, tlStatus: true } } } })
            : [],
          teamIds.length > 0
            ? prisma.teamProject.findMany({ where: { teamId: { in: teamIds } }, include: { project: true } })
            : [],
          memberIds.length > 0 ? prisma.leaveRequest.count({ where: { employeeId: { in: memberIds }, status: 'PENDING' } }) : 0,
          memberIds.length > 0 ? prisma.attendanceCorrection.count({ where: { employeeId: { in: memberIds }, status: 'Pending' } }) : 0,
          memberIds.length > 0
            ? prisma.attendanceRecord.findMany({ where: { employeeId: { in: memberIds } }, orderBy: { attendanceDate: 'desc' }, take: 70, select: { attendanceDate: true, totalWorkMinutes: true } })
            : [],
          teamIds.length > 0
            ? prisma.teamMember.findMany({ where: { teamId: { in: teamIds } }, include: { employee: { select: { id: true, fullName: true } } } })
            : [],
          prisma.notification.findMany({ where: { employeeId: tlEmpId }, orderBy: { createdAt: 'desc' }, take: 8 }),
        ]);

      const activeTasks = tasks.filter((t) => t.tlDetail?.tlStatus !== 'Cancelled');
      const tasksAssigned = activeTasks.length;
      const tasksCompleted = activeTasks.filter((t) => t.status === 'COMPLETED').length;
      const tasksPending = activeTasks.filter((t) => t.status !== 'COMPLETED').length;
      const tasksOverdue = activeTasks.filter((t) => t.status === 'OVERDUE' || (t.status !== 'COMPLETED' && toIsoDate(t.dueDate) < today)).length;
      const pendingReviews = activeTasks.filter((t) => ['SUBMITTED', 'UNDER_REVIEW'].includes(t.status)).length;
      const projects = teamProjects.map((tp) => tp.project);

      const attAgg = new Map<string, { attendance_date: string; present_count: number; total_hours: number }>();
      for (const r of attendanceRows) {
        const cur = attAgg.get(r.attendanceDate) ?? { attendance_date: r.attendanceDate, present_count: 0, total_hours: 0 };
        cur.present_count += 1;
        cur.total_hours = Number((cur.total_hours + r.totalWorkMinutes / 60).toFixed(1));
        attAgg.set(r.attendanceDate, cur);
      }

      const workloadDistribution = members.map((m) => {
        const empTasks = activeTasks.filter((t) => t.employeeId === m.employeeId && t.status !== 'COMPLETED');
        return {
          employeeId: m.employeeId,
          fullName: m.employee.fullName,
          capacityHours: toNum(m.weeklyCapacityHours),
          allocatedHours: empTasks.reduce((s, t) => s + toNum(t.tlDetail?.expectedDurationHours, 8), 0),
          pendingTasks: empTasks.length,
        };
      });

      const taskStatusLabels = ['New', 'Accepted', 'In Progress', 'Submitted', 'Under Review', 'Completed', 'Rework Required', 'Overdue'];
      const taskStatusDistribution = taskStatusLabels.map((label) => ({
        status: label,
        count: activeTasks.filter((t) => fromPrismaEnum(t.status) === label).length,
      }));

      res.json({
        leader: tlProfile
          ? {
              ...serializeEmployeeSelfProfile(tlProfile),
              teamNames: scope.teams.map((t) => t.name),
              primaryTeam: scope.teams[0] ?? null,
              currentDate: today,
            }
          : null,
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
          activeProjects: projects.filter((p) => p.status === 'ACTIVE').length,
          upcomingDeadlines: activeTasks.filter((t) => t.status !== 'COMPLETED' && toIsoDate(t.dueDate) >= today).length,
          teamProductivity: tasksAssigned > 0 ? Math.round(activeTasks.reduce((s, t) => s + t.progressPercent, 0) / tasksAssigned) : 0,
          pendingTeamRequests: pendingLeaves + pendingCorrections + pendingReviews,
        },
        charts: {
          attendanceSeries: Array.from(attAgg.values()).slice(0, 7).reverse(),
          workloadDistribution,
          projectProgress: projects.map((p) => ({ name: p.name, progress: p.progressPercent, status: fromPrismaEnum(p.status) })),
          taskStatusDistribution,
        },
        notifications: notifications.map(serializeNotification),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', requirePermission('employee.read'), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { q } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      if (!q) {
        res.json({ results: [] });
        return;
      }

      const [members, tasks, teamProjects, issues, docs] = await Promise.all([
        scope.memberEmployeeIds.length > 0
          ? prisma.employee.findMany({ where: { id: { in: scope.memberEmployeeIds }, OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { designation: { contains: q, mode: 'insensitive' } }] }, take: 6, select: { id: true, fullName: true, designation: true } })
          : [],
        scope.memberEmployeeIds.length > 0
          ? prisma.task.findMany({ where: { employeeId: { in: scope.memberEmployeeIds }, OR: [{ title: { contains: q, mode: 'insensitive' } }, { taskCode: { contains: q, mode: 'insensitive' } }] }, take: 8, select: { id: true, taskCode: true, title: true, status: true } })
          : [],
        scope.teamIds.length > 0
          ? prisma.teamProject.findMany({ where: { teamId: { in: scope.teamIds }, project: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] } }, include: { project: { select: { id: true, code: true, name: true, status: true } } }, take: 6 })
          : [],
        scope.teamIds.length > 0
          ? prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds }, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, status: true } })
          : [],
        scope.teamIds.length > 0
          ? prisma.teamDocument.findMany({ where: { teamId: { in: scope.teamIds }, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, folder: true } })
          : [],
      ]);

      res.json({
        results: [
          ...members.map((m) => ({ id: `mem-${m.id}`, category: 'Team Member', title: m.fullName, subtitle: m.designation, module: 'team-directory' })),
          ...tasks.map((t) => ({ id: `task-${t.id}`, category: 'Task', title: `${t.taskCode}: ${t.title}`, subtitle: fromPrismaEnum(t.status), module: 'task-monitoring' })),
          ...teamProjects.map((tp) => ({ id: `prj-${tp.project.id}`, category: 'Project', title: `${tp.project.code}: ${tp.project.name}`, subtitle: fromPrismaEnum(tp.project.status), module: 'projects' })),
          ...issues.map((i) => ({ id: `iss-${i.id}`, category: 'Issue / Risk', title: i.title, subtitle: i.status, module: 'issues' })),
          ...docs.map((d) => ({ id: `doc-${d.id}`, category: 'Document', title: d.title, subtitle: d.folder, module: 'documents' })),
        ],
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/team', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const today = new Date().toISOString().slice(0, 10);
      const [memberRows, attendance, skills, teamProjects] = await Promise.all([
        scope.teamIds.length > 0
          ? prisma.teamMember.findMany({
              where: { teamId: { in: scope.teamIds } },
              include: { employee: { include: { department: { select: { name: true } } } }, team: { select: { name: true } } },
            })
          : [],
        scope.memberEmployeeIds.length > 0 ? prisma.attendanceRecord.findMany({ where: { employeeId: { in: scope.memberEmployeeIds }, attendanceDate: today } }) : [],
        scope.memberEmployeeIds.length > 0 ? prisma.employeeSkill.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } } }) : [],
        scope.teamIds.length > 0 ? prisma.teamProject.findMany({ where: { teamId: { in: scope.teamIds } }, include: { project: true } }) : [],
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
          attendance_status: attMap.get(tm.employeeId)?.status ?? 'Not Checked In',
          skills: skills.filter((s) => s.employeeId === tm.employeeId),
        })),
        teamProjects: teamProjects.map((tp) => ({ ...tp.project, objectives: tp.objectives, priority: tp.priority, status: fromPrismaEnum(tp.project.status) })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/team/members/:employeeId', requirePermission('employee.read'), validateParams(EmployeeIdParamSchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { employeeId } = req.params as z.infer<typeof EmployeeIdParamSchema>;
      if (!scope.memberEmployeeIds.includes(employeeId)) {
        throw new ForbiddenError('Forbidden: Employee does not belong to your authorized team.');
      }

      const [member, tasks, attendance, leaves, projects, reviews] = await Promise.all([
        prisma.employee.findUnique({
          where: { id: employeeId },
          select: { id: true, employeeCode: true, fullName: true, designation: true, workEmail: true, workLocation: true, employmentStatus: true, department: { select: { name: true } } },
        }),
        prisma.task.findMany({ where: { employeeId }, orderBy: { dueDate: 'asc' } }),
        prisma.attendanceRecord.findMany({ where: { employeeId }, orderBy: { attendanceDate: 'desc' }, take: 14 }),
        prisma.leaveRequest.findMany({ where: { employeeId }, orderBy: { createdAt: 'desc' }, take: 10 }),
        prisma.projectMember.findMany({ where: { employeeId }, include: { project: true } }),
        prisma.performanceReview.findMany({ where: { employeeId } }),
      ]);

      res.json({ member, tasks, attendance, leaves, projects, reviews });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tasks', requirePermission('employee.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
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
          orderBy: { dueDate: 'asc' },
        }),
        prisma.taskComment.findMany({ where: { task: { employeeId: { in: scope.memberEmployeeIds } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
        prisma.taskReviewHistory.findMany({ where: { task: { employeeId: { in: scope.memberEmployeeIds } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
      ]);
      res.json({
        tasks: tasks.map((t) => ({ ...t, assignee_name: t.assignee.fullName, project_name: t.project?.name ?? '', status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority) })),
        comments,
        reviewHistory,
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const teamProjects = scope.teamIds.length > 0
        ? await prisma.teamProject.findMany({
            where: { teamId: { in: scope.teamIds } },
            include: { project: { include: { milestones: true, members: { include: { employee: { select: { id: true, fullName: true } } } }, discussions: { orderBy: { createdAt: 'desc' }, take: 20 } } } },
          })
        : [];
      res.json({
        projects: teamProjects.map((tp) => ({ ...tp.project, status: fromPrismaEnum(tp.project.status), is_delayed: tp.isDelayed })),
        milestones: teamProjects.flatMap((tp) => tp.project.milestones),
        members: teamProjects.flatMap((tp) => tp.project.members),
        discussions: teamProjects.flatMap((tp) => tp.project.discussions),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/goals', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const goals = scope.teamIds.length > 0
        ? await prisma.teamGoal.findMany({ where: { teamId: { in: scope.teamIds } }, include: { team: { select: { name: true } }, owner: { select: { fullName: true } } }, orderBy: { deadline: 'asc' } })
        : [];
      res.json({ goals: goals.map((g) => ({ ...g, team_name: g.team.name, owner_name: g.owner?.fullName ?? null })) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/attendance', requirePermission('attendance.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const view = typeof req.query.view === 'string' ? req.query.view : 'all';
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

      const [records, corrections] = scope.memberEmployeeIds.length > 0
        ? await Promise.all([
            prisma.attendanceRecord.findMany({
              where: { employeeId: { in: scope.memberEmployeeIds }, ...dateWhere },
              include: { employee: { select: { fullName: true, employeeCode: true } } },
              orderBy: { attendanceDate: 'desc' },
              take: 120,
            }),
            prisma.attendanceCorrection.findMany({
              where: { employeeId: { in: scope.memberEmployeeIds } },
              include: {
                employee: { select: { fullName: true, employeeCode: true } },
                attendance: { select: { reportedLoginTime: true, reportedLogoutTime: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: 40,
            }),
          ])
        : [[], []];
      res.json({
        records: records.map((r) => serializeAttendanceRecord(r, today)),
        corrections: corrections.map((c) => serializeAttendanceCorrection(c)),
        canApproveCorrections: scope.canApproveAttendanceCorrections,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/leaves', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const requests = scope.memberEmployeeIds.length > 0
        ? await prisma.leaveRequest.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: 'desc' } })
        : [];
      res.json({
        requests: requests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, status: fromPrismaEnum(r.status), total_days: toNum(r.totalDays) })),
        canApproveLeaves: scope.canApproveLeaves,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/performance', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [members, goals, reviews] = scope.memberEmployeeIds.length > 0
        ? await Promise.all([
            prisma.employee.findMany({ where: { id: { in: scope.memberEmployeeIds } }, select: { id: true, fullName: true, designation: true } }),
            prisma.goalOkr.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } } }),
            prisma.performanceReview.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true } } } }),
          ])
        : [[], [], []];
      res.json({ memberProgress: members, goals, reviews });
    } catch (err) {
      next(err);
    }
  });

  router.get('/training', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [skills, progress, recommendations] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.employeeSkill.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } } }) : [],
        scope.memberEmployeeIds.length > 0 ? prisma.employeeLearning.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { course: true } }) : [],
        scope.teamIds.length > 0 ? prisma.trainingRecommendation.findMany({ where: { teamId: { in: scope.teamIds } } }) : [],
      ]);
      res.json({ skills, progress, recommendations });
    } catch (err) {
      next(err);
    }
  });

  router.get('/recognition', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [verifiedAwards, recommendations] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.recognition.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true } } } }) : [],
        scope.teamIds.length > 0 ? prisma.recognitionRecommendation.findMany({ where: { teamId: { in: scope.teamIds } }, include: { employee: { select: { fullName: true } } } }) : [],
      ]);
      res.json({ verifiedAwards, recommendations });
    } catch (err) {
      next(err);
    }
  });

  router.get('/communications', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const tlEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
      const deptIds = Array.from(new Set(scope.teams.map((t) => t.department_id)));
      const [messages, announcements, recipients] = await Promise.all([
        prisma.message.findMany({ where: { OR: [{ senderEmployeeId: tlEmpId }, { recipientEmployeeId: tlEmpId }] }, orderBy: { createdAt: 'desc' }, take: 30 }),
        prisma.announcement.findMany({ where: { OR: [{ scope: 'Company' }, ...(deptIds.length ? [{ departmentId: { in: deptIds } }] : [])] }, orderBy: { publishedAt: 'desc' }, take: 20 }),
        scope.memberEmployeeIds.length > 0
          ? prisma.employee.findMany({ where: { id: { in: scope.memberEmployeeIds } }, select: { id: true, fullName: true, designation: true } })
          : [],
      ]);
      res.json({ messages, announcements, recipients });
    } catch (err) {
      next(err);
    }
  });

  router.get('/meetings', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const tlEmpId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
      const [meetings, actionItems] = await Promise.all([
        prisma.meeting.findMany({
          where: {
            OR: [
              { organizerEmail: req.userAuth!.email },
              { participants: { some: { employeeId: tlEmpId } } },
            ],
          },
          orderBy: { startDatetime: 'desc' },
        }),
        scope.teamIds.length > 0 ? prisma.meetingActionItem.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: 'desc' } }) : [],
      ]);
      res.json({ meetings, actionItems });
    } catch (err) {
      next(err);
    }
  });

  // Fixes legacy IDOR: verifies team exists AND meeting belongs to Team Leader / team participant
  router.post(
    '/meetings/:meetingId/action-items',
    requirePermission('task.create'),
    validateParams(z.object({ meetingId: uuidSchema })),
    validateBody(CreateActionItemSchema),
    async (req, res, next) => {
      try {
        const tlEmpId = requireEmployeeId(req);
        const scope = await getAuthorizedTeamScope(prisma, tlEmpId);
        if (scope.teamIds.length === 0) {
          throw new ForbiddenError('Forbidden: No team assigned to this Team Leader.');
        }
        const { meetingId } = req.params as { meetingId: string };
        const meeting = await prisma.meeting.findFirst({
          where: {
            id: meetingId,
            OR: [
              { organizerEmail: req.userAuth!.email },
              { participants: { some: { employeeId: { in: [tlEmpId, ...scope.memberEmployeeIds] } } } },
            ],
          },
          select: { id: true },
        });
        if (!meeting) {
          throw new ForbiddenError('Forbidden: You do not have access to this meeting.');
        }

        const body = req.body as z.infer<typeof CreateActionItemSchema>;
        const actionItem = await prisma.meetingActionItem.create({
          data: {
            meetingId,
            teamId: scope.teamIds[0],
            title: body.title,
            ownerName: body.ownerName,
            dueDate: body.dueDate,
            status: 'Open',
            decisionsSummary: body.decisionsSummary,
          },
        });
        res.status(201).json({ actionItem });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/documents', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const documents = scope.teamIds.length > 0
        ? await prisma.teamDocument.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: 'desc' } })
        : [];
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/download', requirePermission('employee.read'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const doc = await prisma.teamDocument.findUnique({ where: { id } });
      if (!doc || !scope.teamIds.includes(doc.teamId)) {
        throw new ForbiddenError('Forbidden: Document outside authorized team.');
      }
      sendSafeExport(res, {
        format: 'txt',
        filenameBase: sanitizeExportFilename(doc.fileName, 'txt'),
        content: `BRIGHT GRID GLOBAL — TEAM DOCUMENT\nTitle: ${doc.title}\nFolder: ${doc.folder}\nVersion: ${doc.version}\nUploaded By: ${doc.uploadedByName}`,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/issues', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [issues, comments] = scope.teamIds.length > 0
        ? await Promise.all([
            prisma.teamIssue.findMany({ where: { teamId: { in: scope.teamIds } }, include: { owner: { select: { fullName: true } }, project: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
            prisma.teamIssueComment.findMany({ where: { issue: { teamId: { in: scope.teamIds } } }, orderBy: { createdAt: 'desc' } }),
          ])
        : [[], []];
      res.json({ issues, comments });
    } catch (err) {
      next(err);
    }
  });

  router.get('/resources', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const [assignedAssets, requests] = await Promise.all([
        scope.memberEmployeeIds.length > 0 ? prisma.companyAsset.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { employee: { select: { fullName: true } } } }) : [],
        scope.teamIds.length > 0 ? prisma.teamResourceRequest.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: 'desc' } }) : [],
      ]);
      res.json({ assignedAssets, requests });
    } catch (err) {
      next(err);
    }
  });

  router.get('/escalations', requirePermission('employee.read'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const escalations = scope.teamIds.length > 0
        ? await prisma.teamEscalation.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: 'desc' } })
        : [];
      res.json({ escalations });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const reports = scope.teamIds.length > 0
        ? await prisma.teamReport.findMany({ where: { teamId: { in: scope.teamIds } }, orderBy: { createdAt: 'desc' } })
        : [];
      res.json({ reports });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requirePermission('report.view'), async (req, res, next) => {
    try {
      const scope = await getAuthorizedTeamScope(prisma, requireEmployeeId(req));
      const kind = String(req.query.kind ?? 'Team Productivity Report');
      const format = validateExportFormat(req.query.format ?? 'csv');
      const tasks = scope.memberEmployeeIds.length > 0
        ? await prisma.task.findMany({ where: { employeeId: { in: scope.memberEmployeeIds } }, include: { assignee: { select: { fullName: true } } }, orderBy: { dueDate: 'asc' } })
        : [];

      if (format === 'html') {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL — ${escapeHtml(kind)}</h1>
          <p>Team Leader: ${escapeHtml(req.userAuth!.fullName)}</p>
          <table><tr><th>Code</th><th>Task</th><th>Assignee</th><th>Status</th><th>Progress</th><th>Due Date</th></tr>
          ${tasks.map((t) => `<tr><td>${escapeHtml(t.taskCode)}</td><td>${escapeHtml(t.title)}</td><td>${escapeHtml(t.assignee.fullName)}</td><td>${escapeHtml(fromPrismaEnum(t.status))}</td><td>${t.progressPercent}%</td><td>${escapeHtml(toIsoDate(t.dueDate))}</td></tr>`).join('')}
          </table></body></html>`;
        sendSafeExport(res, { format: 'html', filenameBase: 'bgg-team-report', content: html });
        return;
      }

      const csv = buildSafeCsv(
        ['TaskCode', 'Title', 'Assignee', 'Status', 'Progress', 'DueDate'],
        tasks.map((t) => [t.taskCode, t.title, t.assignee.fullName, fromPrismaEnum(t.status), `${t.progressPercent}%`, toIsoDate(t.dueDate)]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bgg-team-report', content: csv });
    } catch (err) {
      next(err);
    }
  });

  router.get('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [scope, profile] = await Promise.all([
        getAuthorizedTeamScope(prisma, empId),
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
      ]);
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null, assignedTeams: scope.teams });
    } catch (err) {
      next(err);
    }
  });

  router.put('/profile', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      for (const key of Object.keys(req.body ?? {})) {
        if (RESTRICTED_HR_FIELDS.has(key)) {
          throw new ForbiddenError(`Forbidden: Official HR field '${key}' cannot be modified by Team Leaders.`);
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
      res.json({ message: 'Permitted profile contact details updated.' });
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

  router.use('/', createTeamLeaderWorkflowRouter(prisma, authMiddleware));

  return router;
}
