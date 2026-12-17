import crypto from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient, ProjectStatus, TaskPriority, TaskStatus } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { getAuthorizedManagerScope, requireEmployeeId } from '../../services/scopeService.js';
import { fromPrismaEnum, toNum, UuidParamSchema, uuidSchema } from '../../utils/dto.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';

const CreateTeamSchema = z.object({
  teamCode: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(2).max(120),
  departmentId: uuidSchema.optional(),
  leaderEmployeeId: uuidSchema,
  description: z.string().trim().max(1000).optional().default(''),
  canApproveAttendanceCorrections: z.boolean().optional().default(true),
  canApproveLeaves: z.boolean().optional().default(false),
});

const AddTeamMemberSchema = z.object({
  employeeId: uuidSchema,
  roleInTeam: z.string().trim().min(2).max(80).optional().default('Member'),
  weeklyCapacityHours: z.coerce.number().min(1).max(80).optional().default(40),
  responsibilities: z.string().trim().max(500).optional().default(''),
});

const CreateProjectSchema = z.object({
  name: z.string().trim().min(2).max(180),
  code: z.string().trim().max(40).optional(),
  description: z.string().trim().max(2000).optional().default(''),
  departmentId: uuidSchema.optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']).optional().default('ACTIVE'),
  memberEmployeeIds: z.array(uuidSchema).optional().default([]),
});

const CreateTaskSchema = z.object({
  employeeId: uuidSchema,
  projectId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDeliverables: z.string().trim().max(1000).optional().default(''),
});

const ReviewDecisionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  comments: z.string().trim().max(1000).optional().default(''),
});

const FeedbackSchema = z.object({
  departmentId: uuidSchema.optional(),
  feedbackType: z.string().trim().min(2).max(60).optional().default('Performance Feedback'),
  title: z.string().trim().min(2).max(180),
  content: z.string().trim().min(2).max(2000),
});

const BudgetRequestSchema = z.object({
  departmentId: uuidSchema.optional(),
  requestType: z.string().trim().min(2).max(80).default('Operational Expansion'),
  title: z.string().trim().min(2).max(180),
  amountUsd: z.coerce.number().positive(),
  justification: z.string().trim().min(4).max(2000),
});

export function createManagerWorkflowRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { requirePermission } = authMiddleware;

  function resolveDepartmentId(requested: string | undefined, scopeDepartmentIds: string[]): string {
    if (!scopeDepartmentIds.length) {
      throw new ForbiddenError('No department is assigned to this manager account.');
    }
    const target = requested ?? scopeDepartmentIds[0];
    if (!scopeDepartmentIds.includes(target)) {
      throw new ForbiddenError('Requested department is outside your authorized manager scope.');
    }
    return target;
  }

  // Team management
  router.get('/teams', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const teams = await prisma.team.findMany({
        where: { departmentId: { in: scope.departmentIds } },
        include: {
          leaderEmployee: { select: { id: true, fullName: true, employeeCode: true } },
          members: { include: { employee: { select: { id: true, fullName: true, employeeCode: true, designation: true } } } },
        },
        orderBy: { name: 'asc' },
      });
      res.json({ teams });
    } catch (err) {
      next(err);
    }
  });

  router.post('/teams', validateBody(CreateTeamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const body = req.body as z.infer<typeof CreateTeamSchema>;
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);

      const leader = await prisma.employee.findUnique({ where: { id: body.leaderEmployeeId }, select: { id: true, departmentId: true } });
      if (!leader || !scope.departmentIds.includes(leader.departmentId)) {
        throw new ForbiddenError('Selected team leader must belong to one of your assigned departments.');
      }

      const team = await prisma.team.create({
        data: {
          id: crypto.randomUUID(),
          teamCode: body.teamCode || `TM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          name: body.name,
          departmentId,
          leaderId: body.leaderEmployeeId,
          leaderEmployeeId: body.leaderEmployeeId,
          description: body.description,
          canApproveAttendanceCorrections: body.canApproveAttendanceCorrections,
          canApproveLeaves: body.canApproveLeaves,
        },
      });
      res.status(201).json({ team, message: 'Team created.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/teams/:id/members', validateParams(UuidParamSchema), validateBody(AddTeamMemberSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const { id: teamId } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof AddTeamMemberSchema>;

      const team = await prisma.team.findUnique({ where: { id: teamId } });
      if (!team || !scope.departmentIds.includes(team.departmentId)) {
        throw new ForbiddenError('Team is outside your authorized department scope.');
      }
      if (!scope.employeeIds.includes(body.employeeId)) {
        throw new ForbiddenError('Employee is outside your authorized department scope.');
      }

      const existing = await prisma.teamMember.findFirst({ where: { teamId, employeeId: body.employeeId } });
      if (existing) throw new ConflictError('Employee is already assigned to this team.');

      const member = await prisma.teamMember.create({
        data: {
          id: crypto.randomUUID(),
          teamId,
          employeeId: body.employeeId,
          roleInTeam: body.roleInTeam,
          weeklyCapacityHours: body.weeklyCapacityHours,
          responsibilities: body.responsibilities,
        },
      });
      res.status(201).json({ member, message: 'Employee assigned to team.' });
    } catch (err) {
      next(err);
    }
  });

  // Department & Team Leader feedback
  router.put('/department', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z.object({
        departmentId: uuidSchema.optional(),
        mission: z.string().trim().max(1500).optional(),
        status: z.string().trim().max(60).optional(),
      });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);

      const detail = await prisma.departmentDetail.upsert({
        where: { departmentId },
        create: {
          departmentId,
          mission: body.mission ?? '',
          targetsJson: [],
          status: body.status ?? 'Active',
          annualBudgetUsd: 0,
          utilizedBudgetUsd: 0,
        },
        update: {
          ...(body.mission !== undefined ? { mission: body.mission } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      });
      res.json({ departmentDetail: detail, message: 'Department details updated.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/team-leaders/:id/feedback', validateParams(UuidParamSchema), validateBody(FeedbackSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const { id: tlId } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof FeedbackSchema>;

      if (!scope.teamLeaderIds.includes(tlId)) {
        throw new ForbiddenError('Selected team leader is outside your authorized scope.');
      }
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const feedback = await prisma.teamLeaderFeedback.create({
        data: {
          id: crypto.randomUUID(),
          departmentId,
          teamLeaderEmployeeId: tlId,
          managerEmployeeId: empId,
          feedbackType: body.feedbackType,
          title: body.title,
          content: body.content,
        },
      });
      res.status(201).json({ feedback, message: 'Feedback sent to team leader.' });
    } catch (err) {
      next(err);
    }
  });

  // Projects
  router.post('/projects', requirePermission('project.manage'), validateBody(CreateProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      if (!scope.permissions.canCreateProjects) {
        throw new ForbiddenError('You do not have permission to create departmental projects.');
      }
      const body = req.body as z.infer<typeof CreateProjectSchema>;
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });

      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            id: crypto.randomUUID(),
            code: body.code || `PRJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            name: body.name,
            description: body.description,
            departmentId,
            managerName: manager?.fullName ?? 'Manager',
            startDate: new Date(`${body.startDate}T00:00:00Z`),
            endDate: new Date(`${body.endDate}T00:00:00Z`),
            status: body.status as ProjectStatus,
            progressPercent: 0,
          },
        });
        for (const memberId of body.memberEmployeeIds) {
          if (scope.employeeIds.includes(memberId)) {
            await tx.projectMember.create({
              data: { id: crypto.randomUUID(), projectId: created.id, employeeId: memberId, roleInProject: 'Contributor', responsibilities: '' },
            });
          }
        }
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'MANAGER_PROJECT_CREATED',
          entityType: 'project',
          entityId: created.id,
          details: { name: created.name, departmentId },
          ipAddress: req.ip,
        });
        return created;
      });
      res.status(201).json({ project, message: 'Department project created.' });
    } catch (err) {
      next(err);
    }
  });

  // Tasks
  router.post('/tasks', requirePermission('task.assign'), validateBody(CreateTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const body = req.body as z.infer<typeof CreateTaskSchema>;

      const assignee = await prisma.employee.findUnique({ where: { id: body.employeeId }, select: { id: true, departmentId: true } });
      if (!assignee || !scope.departmentIds.includes(assignee.departmentId)) {
        throw new ForbiddenError('Task assignee is outside your authorized department scope.');
      }
      const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const today = new Date().toISOString().slice(0, 10);

      const task = await prisma.$transaction(async (tx) => {
        const created = await tx.task.create({
          data: {
            id: crypto.randomUUID(),
            taskCode: `TSK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            employeeId: body.employeeId,
            projectId: body.projectId ?? null,
            departmentId: assignee.departmentId,
            title: body.title,
            description: body.description,
            assignedBy: manager?.fullName ?? 'Manager',
            assignedDate: new Date(`${today}T00:00:00Z`),
            startDate: new Date(`${body.startDate ?? today}T00:00:00Z`),
            createdById: empId,
            priority: body.priority as TaskPriority,
            status: 'NEW',
            progressPercent: 0,
            expectedDeliverables: body.expectedDeliverables,
            managerFeedback: '',
            dueDate: new Date(`${body.dueDate}T00:00:00Z`),
          },
        });
        await tx.taskAssignment.create({ data: { id: crypto.randomUUID(), taskId: created.id, employeeId: body.employeeId } });
        await tx.taskActivityLog.create({
          data: {
            id: crypto.randomUUID(),
            taskId: created.id,
            actorEmployeeId: empId,
            actorName: manager?.fullName ?? 'Manager',
            action: 'Task Assigned',
            details: body.title,
          },
        });
        return created;
      });
      res.status(201).json({ task: { ...task, status: fromPrismaEnum(task.status) }, message: 'Task assigned.' });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/tasks/:id', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const task = await prisma.task.findUnique({ where: { id } });
      if (!task || !scope.departmentIds.includes(task.departmentId)) {
        throw new ForbiddenError('Task is outside your authorized department scope.');
      }

      const schema = z.object({
        status: z.enum(['NEW', 'TODO', 'IN_PROGRESS', 'ON_HOLD', 'UNDER_REVIEW', 'REWORK_REQUIRED', 'COMPLETED', 'CANCELLED']).optional(),
        priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
        managerFeedback: z.string().trim().max(1500).optional(),
      });
      const body = schema.parse(req.body);
      const updated = await prisma.task.update({
        where: { id },
        data: {
          ...(body.status ? { status: body.status as TaskStatus } : {}),
          ...(body.priority ? { priority: body.priority as TaskPriority } : {}),
          ...(body.managerFeedback !== undefined ? { managerFeedback: body.managerFeedback } : {}),
        },
      });
      res.json({ task: { ...updated, status: fromPrismaEnum(updated.status) }, message: 'Task updated.' });
    } catch (err) {
      next(err);
    }
  });

  // Attendance correction review
  router.post(
    '/attendance/corrections/:id/review',
    requirePermission('attendance.read'),
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedManagerScope(prisma, empId);
        if (!scope.permissions.canApproveAttendanceCorrections) {
          throw new ForbiddenError('You do not have permission to approve departmental attendance corrections.');
        }
        const { id } = req.params as z.infer<typeof UuidParamSchema>;
        const body = req.body as z.infer<typeof ReviewDecisionSchema>;

        const correction = await prisma.attendanceCorrection.findUnique({ where: { id } });
        if (!correction) throw new NotFoundError('Attendance correction not found.');
        if (!scope.employeeIds.includes(correction.employeeId)) {
          throw new ForbiddenError('Employee is outside your authorized department scope.');
        }
        if (correction.employeeId === empId) {
          throw new ForbiddenError('Self-approval of your own attendance correction is prohibited.');
        }
        if (correction.status !== 'Pending') {
          throw new ValidationError('This attendance correction has already been reviewed.');
        }
        const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });

        const updated = await prisma.$transaction(async (tx) => {
          const rev = await tx.attendanceCorrection.update({
            where: { id },
            data: { status: body.decision, approverName: manager?.fullName ?? 'Manager', reviewedAt: new Date() },
          });
          if (body.decision === 'Approved' && correction.attendanceId) {
            await tx.attendanceRecord.update({
              where: { id: correction.attendanceId },
              data: {
                ...(correction.requestedLoginTime ? { reportedLoginTime: correction.requestedLoginTime } : {}),
                ...(correction.requestedLogoutTime ? { reportedLogoutTime: correction.requestedLogoutTime } : {}),
              },
            });
          }
          await tx.attendanceAuditLog.create({
            data: {
              id: crypto.randomUUID(),
              attendanceId: correction.attendanceId,
              employeeId: correction.employeeId,
              action: `MANAGER_CORRECTION_${body.decision.toUpperCase()}`,
              previousDataJson: { status: correction.status },
              newDataJson: { status: body.decision, comments: body.comments },
              actorUserId: req.userAuth!.userId,
            },
          });
          return rev;
        });
        res.json({ correction: updated, message: `Attendance correction ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    },
  );

  // Leave request approval
  router.post(
    '/leaves/:id/review',
    requirePermission('leave.approve'),
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedManagerScope(prisma, empId);
        if (!scope.permissions.canApproveLeaves) {
          throw new ForbiddenError('You do not have permission to approve departmental leave requests.');
        }
        const { id } = req.params as z.infer<typeof UuidParamSchema>;
        const body = req.body as z.infer<typeof ReviewDecisionSchema>;

        const leave = await prisma.leaveRequest.findUnique({ where: { id } });
        if (!leave) throw new NotFoundError('Leave request not found.');
        if (!scope.employeeIds.includes(leave.employeeId)) {
          throw new ForbiddenError('Employee is outside your authorized department scope.');
        }
        if (leave.employeeId === empId) {
          throw new ForbiddenError('Self-approval of your own leave request is prohibited.');
        }
        if (leave.status !== 'PENDING') {
          throw new ValidationError('This leave request is no longer pending.');
        }

        const manager = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
        const targetStatus = body.decision === 'Approved' ? 'APPROVED' : 'REJECTED';
        const year = leave.startDate.getFullYear();
        const days = toNum(leave.totalDays);

        const updated = await prisma.$transaction(async (tx) => {
          const rev = await tx.leaveRequest.update({
            where: { id },
            data: {
              status: targetStatus,
              approverName: manager?.fullName ?? 'Manager',
              approverRole: 'Manager',
              decisionNotes: body.comments,
            },
          });
          await tx.leaveApproval.create({
            data: {
              id: crypto.randomUUID(),
              leaveRequestId: id,
              approverId: empId,
              decision: targetStatus,
              comments: body.comments,
            },
          });
          const balance = await tx.leaveBalance.findFirst({ where: { employeeId: leave.employeeId, year, category: leave.category } });
          if (balance) {
            await tx.leaveBalance.update({
              where: { id: balance.id },
              data: {
                pendingDays: Math.max(0, toNum(balance.pendingDays) - days),
                ...(targetStatus === 'APPROVED' ? { usedDays: toNum(balance.usedDays) + days } : {}),
              },
            });
          }
          await writeAuditLog(tx as unknown as PrismaClient, {
            userId: req.userAuth!.userId,
            employeeId: empId,
            action: `MANAGER_LEAVE_${targetStatus}`,
            entityType: 'leave_application',
            entityId: id,
            details: { targetEmployeeId: leave.employeeId, days },
            ipAddress: req.ip,
          });
          return rev;
        });
        res.json({ leave: { ...updated, status: fromPrismaEnum(updated.status) }, message: `Leave request ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    },
  );

  // Department goals, communications, issues & budget requests
  router.post('/goals', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z.object({
        departmentId: uuidSchema.optional(),
        title: z.string().trim().min(2).max(180),
        metricLabel: z.string().trim().max(80).default('Completion %'),
        targetValue: z.coerce.number().positive(),
        currentValue: z.coerce.number().min(0).default(0),
        deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const goal = await prisma.departmentGoal.create({
        data: {
          id: crypto.randomUUID(),
          departmentId,
          managerEmployeeId: empId,
          title: body.title,
          metricLabel: body.metricLabel,
          targetValue: body.targetValue,
          currentValue: body.currentValue,
          deadline: body.deadline,
          status: 'Active',
        },
      });
      res.status(201).json({ goal, message: 'Department goal created.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/communications/announcements', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z.object({ departmentId: uuidSchema.optional(), title: z.string().trim().min(2).max(180), body: z.string().trim().min(2).max(3000) });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const mgr = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const announcement = await prisma.announcement.create({
        data: {
          id: crypto.randomUUID(),
          title: body.title,
          body: body.body,
          scope: 'Department',
          departmentId,
          authorName: mgr?.fullName ?? 'Department Manager',
          isPinned: false,
        },
      });
      res.status(201).json({ announcement, message: 'Department announcement posted.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/budget/requests', validateBody(BudgetRequestSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const body = req.body as z.infer<typeof BudgetRequestSchema>;
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const request = await prisma.departmentBudgetRequest.create({
        data: {
          id: crypto.randomUUID(),
          departmentId,
          managerEmployeeId: empId,
          requestType: body.requestType,
          title: body.title,
          amountUsd: body.amountUsd,
          justification: body.justification,
          status: 'Pending',
        },
      });
      res.status(201).json({ request, message: 'Department budget request submitted.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/issues/escalate', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedManagerScope(prisma, empId);
      const schema = z.object({
        departmentId: uuidSchema.optional(),
        issueId: uuidSchema.nullable().optional(),
        targetAuthority: z.string().trim().min(2).max(120).default('Executive Leadership'),
        subject: z.string().trim().min(2).max(180),
        details: z.string().trim().min(2).max(2000),
        priority: z.enum(['Low', 'Medium', 'High', 'Critical']).default('High'),
      });
      const body = schema.parse(req.body);
      const departmentId = resolveDepartmentId(body.departmentId, scope.departmentIds);
      const escalation = await prisma.managerEscalation.create({
        data: {
          id: crypto.randomUUID(),
          departmentId,
          managerEmployeeId: empId,
          issueId: body.issueId ?? null,
          targetAuthority: body.targetAuthority,
          subject: body.subject,
          details: body.details,
          priority: body.priority,
          status: 'Open',
        },
      });
      res.status(201).json({ escalation, message: 'Escalation submitted.' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
