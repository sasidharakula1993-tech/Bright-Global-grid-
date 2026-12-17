import crypto from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient, ProjectStatus, TaskPriority, TaskStatus } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { getAuthorizedTeamScope, requireEmployeeId } from '../../services/scopeService.js';
import { fromPrismaEnum, toNum, UuidParamSchema, uuidSchema } from '../../utils/dto.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';

const CreateTeamTaskSchema = z.object({
  employeeId: uuidSchema,
  projectId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDeliverables: z.string().trim().max(1000).optional().default(''),
  expectedDurationHours: z.coerce.number().min(0.5).max(500).optional().default(8),
  instructions: z.string().trim().max(1000).optional().default(''),
});

const ReviewTeamTaskSchema = z.object({
  decision: z.enum(['Approved', 'Rework Requested']),
  comments: z.string().trim().max(1000).optional().default(''),
});

const CreateTeamProjectSchema = z.object({
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(2000).optional().default(''),
  objectives: z.string().trim().max(1000).optional().default(''),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional().default('Medium'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['PLANNING', 'ACTIVE', 'ON_HOLD']).optional().default('ACTIVE'),
});

const ReviewDecisionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  comments: z.string().trim().max(1000).optional().default(''),
});

export function createTeamLeaderWorkflowRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { requirePermission } = authMiddleware;

  function resolvePrimaryTeam(teams: Array<{ id: string; department_id: string }>, requestedTeamId?: string) {
    if (!teams.length) throw new ForbiddenError('No team is assigned to this team leader.');
    if (!requestedTeamId) return teams[0];
    const matched = teams.find((t) => t.id === requestedTeamId);
    if (!matched) throw new ForbiddenError('Requested team is outside your authorized team scope.');
    return matched;
  }

  // Assign & review team tasks
  router.post('/tasks', requirePermission('task.assign'), validateBody(CreateTeamTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const body = req.body as z.infer<typeof CreateTeamTaskSchema>;

      if (!scope.memberEmployeeIds.includes(body.employeeId)) {
        throw new ForbiddenError('Task assignee must belong to one of your assigned teams.');
      }
      const primaryTeam = resolvePrimaryTeam(scope.teams);
      const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const today = new Date().toISOString().slice(0, 10);

      const task = await prisma.$transaction(async (tx) => {
        const created = await tx.task.create({
          data: {
            id: crypto.randomUUID(),
            taskCode: `TL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            employeeId: body.employeeId,
            projectId: body.projectId ?? null,
            departmentId: primaryTeam.department_id,
            title: body.title,
            description: body.description,
            assignedBy: leader?.fullName ?? 'Team Leader',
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
        await tx.taskTlDetail.create({
          data: {
            taskId: created.id,
            teamId: primaryTeam.id,
            expectedDurationHours: body.expectedDurationHours,
            timeSpentHours: 0,
            instructions: body.instructions,
            attachmentName: '',
            tlStatus: 'Assigned',
            reviewedBy: '',
            reviewDecision: '',
            reviewComments: '',
          },
        });
        await tx.taskActivityLog.create({
          data: {
            id: crypto.randomUUID(),
            taskId: created.id,
            actorEmployeeId: empId,
            actorName: leader?.fullName ?? 'Team Leader',
            action: 'TL Task Assigned',
            details: body.title,
          },
        });
        return created;
      });
      res.status(201).json({ task: { ...task, status: fromPrismaEnum(task.status) }, message: 'Task assigned to team member.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tasks/:id/review', validateParams(UuidParamSchema), validateBody(ReviewTeamTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const { id: taskId } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof ReviewTeamTaskSchema>;

      const task = await prisma.task.findUnique({ where: { id: taskId } });
      if (!task || !scope.memberEmployeeIds.includes(task.employeeId)) {
        throw new ForbiddenError('Task is outside your authorized team scope.');
      }
      const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
      const nextStatus: TaskStatus = body.decision === 'Approved' ? 'COMPLETED' : 'REWORK_REQUIRED';

      const updated = await prisma.$transaction(async (tx) => {
        const resTask = await tx.task.update({
          where: { id: taskId },
          data: {
            status: nextStatus,
            progressPercent: body.decision === 'Approved' ? 100 : task.progressPercent,
            managerFeedback: body.comments,
          },
        });
        await tx.taskReviewHistory.create({
          data: {
            id: crypto.randomUUID(),
            taskId,
            reviewerEmployeeId: empId,
            reviewerName: leader?.fullName ?? 'Team Leader',
            decision: body.decision,
            comments: body.comments,
          },
        });
        await tx.taskActivityLog.create({
          data: {
            id: crypto.randomUUID(),
            taskId,
            actorEmployeeId: empId,
            actorName: leader?.fullName ?? 'Team Leader',
            action: body.decision,
            details: body.comments,
          },
        });
        return resTask;
      });
      res.json({ task: { ...updated, status: fromPrismaEnum(updated.status) }, message: `Task ${body.decision.toLowerCase()}.` });
    } catch (err) {
      next(err);
    }
  });

  // Team Projects & Milestones
  router.post('/projects', requirePermission('task.create'), validateBody(CreateTeamProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const body = req.body as z.infer<typeof CreateTeamProjectSchema>;
      const primaryTeam = resolvePrimaryTeam(scope.teams);
      const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });

      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            id: crypto.randomUUID(),
            code: `TPJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            name: body.name,
            description: body.description,
            departmentId: primaryTeam.department_id,
            managerName: leader?.fullName ?? 'Team Leader',
            startDate: new Date(`${body.startDate}T00:00:00Z`),
            endDate: new Date(`${body.endDate}T00:00:00Z`),
            status: body.status as ProjectStatus,
            progressPercent: 0,
          },
        });
        await tx.teamProject.create({
          data: {
            projectId: created.id,
            teamId: primaryTeam.id,
            objectives: body.objectives,
            priority: body.priority,
            createdByEmployeeId: empId,
            isDelayed: false,
          },
        });
        return created;
      });
      res.status(201).json({ project, message: 'Team project created.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/projects/:id/milestones', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const { id: projectId } = req.params as z.infer<typeof UuidParamSchema>;
      const teamProject = await prisma.teamProject.findFirst({ where: { projectId, teamId: { in: scope.teamIds } } });
      if (!teamProject) throw new ForbiddenError('Project is not assigned to your authorized team.');

      const schema = z.object({ title: z.string().trim().min(2).max(180), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), deliverables: z.string().trim().max(1000).optional().default('') });
      const body = schema.parse(req.body);
      const milestone = await prisma.projectMilestone.create({
        data: { id: crypto.randomUUID(), projectId, title: body.title, dueDate: body.dueDate, status: 'Pending', deliverables: body.deliverables },
      });
      res.status(201).json({ milestone, message: 'Milestone added.' });
    } catch (err) {
      next(err);
    }
  });

  // Attendance correction review (delegated permission check)
  router.post(
    '/attendance/corrections/:id/review',
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedTeamScope(prisma, empId);
        if (!scope.canApproveAttendanceCorrections) {
          throw new ForbiddenError('Attendance correction approval is not enabled for your team.');
        }
        const { id } = req.params as z.infer<typeof UuidParamSchema>;
        const body = req.body as z.infer<typeof ReviewDecisionSchema>;
        const correction = await prisma.attendanceCorrection.findUnique({ where: { id } });
        if (!correction) throw new NotFoundError('Attendance correction not found.');
        if (!scope.memberEmployeeIds.includes(correction.employeeId)) {
          throw new ForbiddenError('Employee is outside your authorized team scope.');
        }
        if (correction.employeeId === empId) {
          throw new ForbiddenError('Self-approval is prohibited.');
        }
        if (correction.status !== 'Pending') {
          throw new ValidationError('Correction has already been reviewed.');
        }
        const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });

        const updated = await prisma.attendanceCorrection.update({
          where: { id },
          data: { status: body.decision, approverName: leader?.fullName ?? 'Team Leader', reviewedAt: new Date() },
        });
        res.json({ correction: updated, message: `Attendance correction ${body.decision.toLowerCase()}.` });
      } catch (err) {
        next(err);
      }
    },
  );

  // Leave approval (strictly gated on team delegation + permission + no self-approval)
  router.post(
    '/leaves/:id/review',
    requirePermission('leave.approve'),
    validateParams(UuidParamSchema),
    validateBody(ReviewDecisionSchema),
    async (req, res, next) => {
      try {
        const empId = requireEmployeeId(req);
        const scope = await getAuthorizedTeamScope(prisma, empId);
        if (!scope.canApproveLeaves) {
          throw new ForbiddenError('Leave approval delegation is not enabled for your team.');
        }
        const { id } = req.params as z.infer<typeof UuidParamSchema>;
        const body = req.body as z.infer<typeof ReviewDecisionSchema>;

        const leave = await prisma.leaveRequest.findUnique({ where: { id } });
        if (!leave) throw new NotFoundError('Leave request not found.');
        if (!scope.memberEmployeeIds.includes(leave.employeeId)) {
          throw new ForbiddenError('Employee is outside your authorized team scope.');
        }
        if (leave.employeeId === empId) {
          throw new ForbiddenError('Self-approval of your own leave request is prohibited.');
        }
        if (leave.status !== 'PENDING') {
          throw new ValidationError('This leave request is no longer pending.');
        }
        const leader = await prisma.employee.findUnique({ where: { id: empId }, select: { fullName: true } });
        const targetStatus = body.decision === 'Approved' ? 'APPROVED' : 'REJECTED';
        const year = leave.startDate.getFullYear();
        const days = toNum(leave.totalDays);

        const updated = await prisma.$transaction(async (tx) => {
          const rev = await tx.leaveRequest.update({
            where: { id },
            data: { status: targetStatus, approverName: leader?.fullName ?? 'Team Leader', approverRole: 'Team Leader', decisionNotes: body.comments },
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
            action: `TL_LEAVE_${targetStatus}`,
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

  // Team goals, issues, escalations & weekly reports
  router.post('/goals', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z.object({
        teamId: uuidSchema.optional(),
        cycle: z.string().trim().max(60).default('Q4 2026'),
        objective: z.string().trim().min(2).max(300),
        targetValue: z.string().trim().min(1).max(80),
        deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const goal = await prisma.teamGoal.create({
        data: {
          id: crypto.randomUUID(),
          teamId: team.id,
          ownerEmployeeId: empId,
          cycle: body.cycle,
          objective: body.objective,
          keyResultsJson: [],
          targetValue: body.targetValue,
          currentProgress: 0,
          deadline: body.deadline,
          status: 'Active',
        },
      });
      res.status(201).json({ goal, message: 'Team goal created.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/issues', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z.object({
        teamId: uuidSchema.optional(),
        issueType: z.string().trim().min(2).max(60).default('Blocker'),
        title: z.string().trim().min(2).max(200),
        description: z.string().trim().min(2).max(2000),
        priority: z.enum(['Low', 'Medium', 'High', 'Critical']).default('Medium'),
        targetResolutionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const issue = await prisma.teamIssue.create({
        data: {
          id: crypto.randomUUID(),
          teamId: team.id,
          issueType: body.issueType,
          title: body.title,
          description: body.description,
          ownerEmployeeId: empId,
          priority: body.priority,
          targetResolutionDate: body.targetResolutionDate,
          evidenceName: '',
          status: 'Open',
          escalatedToManager: false,
        },
      });
      res.status(201).json({ issue, message: 'Team issue logged.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/escalations', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z.object({
        teamId: uuidSchema.optional(),
        category: z.string().trim().min(2).max(80).default('Delivery Risk'),
        subject: z.string().trim().min(2).max(180),
        details: z.string().trim().min(2).max(2000),
        priority: z.enum(['Low', 'Medium', 'High', 'Critical']).default('High'),
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const escalation = await prisma.teamEscalation.create({
        data: {
          id: crypto.randomUUID(),
          teamId: team.id,
          submittedByEmployeeId: empId,
          category: body.category,
          subject: body.subject,
          details: body.details,
          priority: body.priority,
          managerName: 'Department Manager',
          status: 'Open',
          managerResponse: '',
        },
      });
      res.status(201).json({ escalation, message: 'Escalation sent to manager.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reports', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const scope = await getAuthorizedTeamScope(prisma, empId);
      const schema = z.object({
        teamId: uuidSchema.optional(),
        reportType: z.enum(['Weekly', 'Sprint', 'Monthly']).default('Weekly'),
        periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        summary: z.string().trim().min(2).max(3000),
        achievements: z.string().trim().min(2).max(2000),
        challenges: z.string().trim().max(2000).optional().default(''),
      });
      const body = schema.parse(req.body);
      const team = resolvePrimaryTeam(scope.teams, body.teamId);
      const report = await prisma.teamReport.create({
        data: {
          id: crypto.randomUUID(),
          teamId: team.id,
          submittedByEmployeeId: empId,
          reportType: body.reportType,
          periodStart: body.periodStart,
          periodEnd: body.periodEnd,
          summary: body.summary,
          achievements: body.achievements,
          challenges: body.challenges,
          risks: '',
          resourceRequirements: '',
          managerFeedback: '',
        },
      });
      res.status(201).json({ report, message: 'Team status report submitted.' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
