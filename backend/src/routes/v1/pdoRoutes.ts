import crypto from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient, ProjectStatus, TaskPriority, TaskStatus } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { isPdoAssignedToProject, requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  fromPrismaEnum,
  NotificationIdParamSchema,
  PaginationQuerySchema,
  serializeEmployeeSelfProfile,
  serializeNotification,
  toIsoDate,
  toNum,
  toPrismaEnum,
  UuidParamSchema,
  uuidSchema,
} from '../../utils/dto.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sendSafeExport, validateExportFormat } from '../../utils/exportSecurity.js';

const CreateProposalSchema = z.object({
  title: z.string().trim().min(2).max(200),
  departmentId: uuidSchema,
  objectives: z.string().trim().min(2).max(2000),
  scope: z.string().trim().max(2000).optional().default(''),
  deliverablesSummary: z.string().trim().max(2000).optional().default(''),
  dependenciesNote: z.string().trim().max(1000).optional().default(''),
  estimatedBudgetUsd: z.coerce.number().min(0).optional().default(0),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const PatchPdoProjectSchema = z.object({
  status: z.string().trim().min(2).max(40).optional(),
  progressPercent: z.coerce.number().int().min(0).max(100).optional(),
});

const CreateMilestoneSchema = z.object({
  projectId: uuidSchema,
  title: z.string().trim().min(2).max(200),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  deliverables: z.string().trim().max(1000).optional().default(''),
});

const PatchMilestoneSchema = z.object({
  status: z.string().trim().min(2).max(40),
});

const CreatePdoTaskSchema = z.object({
  projectId: uuidSchema,
  employeeId: uuidSchema,
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional().default('Medium'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const ReviewPdoTaskSchema = z.object({
  decision: z.enum(['Completed', 'Rework Required']).default('Completed'),
  feedback: z.string().trim().max(1000).optional().default(''),
});

const CreateQaReviewSchema = z.object({
  projectId: uuidSchema,
  milestoneId: uuidSchema.optional(),
  deliverableTitle: z.string().trim().min(2).max(200),
  stage: z.string().trim().max(80).optional().default('System QA'),
  checklistSummary: z.string().trim().max(1000).optional().default(''),
});

const PatchQaReviewSchema = z.object({
  qaStatus: z.enum(['Pending Review', 'QA Approved', 'Rework Required']),
});

const CreateTechDocSchema = z.object({
  projectId: uuidSchema,
  docType: z.string().trim().max(80).optional().default('Architecture Spec'),
  title: z.string().trim().min(2).max(200),
  version: z.string().trim().max(32).optional().default('v1.0'),
  summary: z.string().trim().max(2000).optional().default(''),
});

const CreateDefectSchema = z.object({
  projectId: uuidSchema,
  title: z.string().trim().min(2).max(200),
  severity: z.enum(['Low', 'Medium', 'High', 'Critical']).optional().default('Medium'),
  assignedToName: z.string().trim().max(160).optional().default('Engineering Team'),
});

const PatchDefectSchema = z.object({
  status: z.enum(['Open', 'In Progress', 'Resolved', 'Verified', 'Closed']),
});

const CreatePdoBudgetReqSchema = z.object({
  projectId: uuidSchema,
  requestType: z.string().trim().max(80).optional().default('Additional Resource'),
  title: z.string().trim().min(2).max(200),
  amountUsd: z.coerce.number().positive(),
  justification: z.string().trim().min(2).max(2000),
});

const CreateDiscussionSchema = z.object({
  projectId: uuidSchema,
  message: z.string().trim().min(1).max(2000),
});

const ALLOWED_PROJECT_STATUSES = new Set<ProjectStatus>(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']);

export function createPdoRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('PDO'));

  router.get('/overview', requirePermission('project.manage', 'report.view'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const today = new Date().toISOString().slice(0, 10);

      const [profile, assignments, resourceRequests, notifications] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.pdoProjectAssignment.findMany({
          where: { pdoEmployeeId: empId },
          include: { project: { include: { department: { select: { name: true } } } } },
          orderBy: { project: { endDate: 'asc' } },
        }),
        prisma.pdoBudgetRequest.count({ where: { pdoEmployeeId: empId, status: 'Pending Approval' } }),
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 8 }),
      ]);

      const projects = assignments.map((a) => a.project);
      const projectIds = projects.map((p) => p.id);

      const [upcomingMilestones, pendingDeliverables, openDefects, pendingQa, qaApprovedCount] =
        projectIds.length > 0
          ? await Promise.all([
              prisma.projectMilestone.findMany({
                where: { projectId: { in: projectIds }, status: { not: 'Completed' } },
                include: { project: { select: { name: true } } },
                orderBy: { dueDate: 'asc' },
              }),
              prisma.task.count({
                where: { projectId: { in: projectIds }, status: { in: ['NEW', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'REWORK_REQUIRED'] } },
              }),
              prisma.pdoDefect.count({ where: { projectId: { in: projectIds }, status: { notIn: ['Verified', 'Closed'] } } }),
              prisma.pdoQaReview.count({ where: { projectId: { in: projectIds }, qaStatus: { not: 'QA Approved' } } }),
              prisma.pdoQaReview.count({ where: { projectId: { in: projectIds }, qaStatus: 'QA Approved' } }),
            ])
          : [[], 0, 0, 0, 0];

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
        progress_percent: p.progressPercent,
      }));

      res.json({
        profile: profile ? { ...serializeEmployeeSelfProfile(profile), currentDate: today } : null,
        summaryCards: {
          totalAssignedProjects: projects.length,
          activeProjects: projects.filter((p) => p.status === 'ACTIVE').length,
          inPlanning: projects.filter((p) => p.status === 'PLANNING').length,
          underDevelopment: projects.filter((p) => p.status === 'ACTIVE').length,
          completedProjects: projects.filter((p) => p.status === 'COMPLETED').length,
          delayedProjects: projects.filter((p) => p.status !== 'COMPLETED' && toIsoDate(p.endDate) < today).length,
          upcomingMilestones: upcomingMilestones.length,
          pendingDeliverables,
          openTechnicalIssues: openDefects,
          projectReviewRequests: pendingQa,
          resourceRequests,
          qaApprovedCount,
        },
        projects: serializedProjects,
        upcomingMilestones: upcomingMilestones.map((m) => ({
          id: m.id,
          project_id: m.projectId,
          project_name: m.project.name,
          title: m.title,
          due_date: m.dueDate,
          status: m.status,
          deliverables: m.deliverables,
        })),
        notifications: notifications.map(serializeNotification),
      });
    } catch (err) {
      next(err);
    }
  });

  // Explicit separation-of-duties blocks
  router.post('/proposals/:id/approve', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Project proposal approval requires CEO or authorized Executive sign-off.'));
  });
  router.post('/budget-requests/:id/approve', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Budget approvals belong to Finance / CEO authority.'));
  });
  router.post('/roles/assign', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: PDO cannot change user roles or HR employment records.'));
  });

  router.get('/proposals', requirePermission('project.manage'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const [proposals, departments] = await Promise.all([
        prisma.projectProposal.findMany({
          where: { submittedByEmployeeId: empId },
          include: { department: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
      ]);
      res.json({
        proposals: proposals.map((p) => ({
          ...p,
          department_name: p.department.name,
          estimated_budget_usd: toNum(p.estimatedBudgetUsd),
        })),
        departments,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/proposals', requirePermission('project.manage'), validateBody(CreateProposalSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateProposalSchema>;
      const dept = await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } });
      if (!dept) throw new NotFoundError('Department not found.');

      const proposalCode = `PROP-${new Date().getFullYear()}-${crypto.randomInt(100, 9999)}`;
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
          status: 'Draft',
        },
      });
      res.status(201).json({ proposal });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/proposals/:id/submit', requirePermission('project.manage'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.projectProposal.findFirst({ where: { id, submittedByEmployeeId: empId } });
      if (!existing) throw new NotFoundError('Proposal not found.');
      const proposal = await prisma.projectProposal.update({
        where: { id },
        data: { status: 'Submitted for Approval' },
      });
      res.json({ proposal });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects', requirePermission('project.manage'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const assignments = await prisma.pdoProjectAssignment.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { include: { department: { select: { name: true } } } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { project: { endDate: 'asc' } },
      });
      const projects = assignments.map((a) => a.project);
      const projectIds = projects.map((p) => p.id);

      const [milestones, tasks, discussions, employees] =
        projectIds.length > 0
          ? await Promise.all([
              prisma.projectMilestone.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { dueDate: 'asc' } }),
              prisma.task.findMany({ where: { projectId: { in: projectIds } }, include: { assignee: { select: { fullName: true } }, project: { select: { name: true } } }, orderBy: { dueDate: 'asc' } }),
              prisma.projectDiscussion.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 30 }),
              prisma.employee.findMany({ where: { employmentStatus: 'ACTIVE' }, orderBy: { fullName: 'asc' }, select: { id: true, fullName: true, designation: true, departmentId: true } }),
            ])
          : [[], [], [], []];

      res.json({
        projects: projects.map((p) => ({ ...p, department_name: p.department.name, status: fromPrismaEnum(p.status), start_date: toIsoDate(p.startDate), end_date: toIsoDate(p.endDate), progress_percent: p.progressPercent })),
        milestones: milestones.map((m) => ({ ...m, project_name: m.project.name, due_date: m.dueDate })),
        tasks: tasks.map((t) => ({ ...t, assignee_name: t.assignee.fullName, project_name: t.project?.name ?? '', status: fromPrismaEnum(t.status), priority: fromPrismaEnum(t.priority), due_date: toIsoDate(t.dueDate), progress_percent: t.progressPercent })),
        discussions: discussions.map((d) => ({ ...d, project_name: d.project.name })),
        employees: employees.map((e) => ({ id: e.id, full_name: e.fullName, designation: e.designation, department_id: e.departmentId })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/projects/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchPdoProjectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, id))) {
        throw new ForbiddenError('Forbidden: Project is not assigned to this PDO.');
      }
      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Project not found.');
      const body = req.body as z.infer<typeof PatchPdoProjectSchema>;
      const status = body.status ? (toPrismaEnum(body.status) as ProjectStatus) : existing.status;
      if (!ALLOWED_PROJECT_STATUSES.has(status)) throw new ValidationError('Invalid project status.');
      const project = await prisma.project.update({
        where: { id },
        data: { status, progressPercent: body.progressPercent ?? existing.progressPercent },
      });
      res.json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.post('/milestones', requirePermission('project.manage'), validateBody(CreateMilestoneSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateMilestoneSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project is not assigned to this PDO.');
      }
      const milestone = await prisma.projectMilestone.create({
        data: { projectId: body.projectId, title: body.title, dueDate: body.dueDate, status: 'Pending', deliverables: body.deliverables },
      });
      res.status(201).json({ milestone });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/milestones/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchMilestoneSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.projectMilestone.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Milestone not found.');
      if (!(await isPdoAssignedToProject(prisma, empId, existing.projectId))) {
        throw new ForbiddenError('Forbidden: Milestone outside assigned PDO project.');
      }
      const milestone = await prisma.projectMilestone.update({
        where: { id },
        data: { status: (req.body as z.infer<typeof PatchMilestoneSchema>).status },
      });
      res.json({ milestone });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tasks', requirePermission('task.create', 'task.assign'), validateBody(CreatePdoTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreatePdoTaskSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project not assigned to this PDO.');
      }
      const proj = await prisma.project.findUnique({ where: { id: body.projectId }, select: { departmentId: true } });
      if (!proj) throw new NotFoundError('Project not found.');
      const taskCode = `TSK-PDO-${crypto.randomInt(1000, 9999)}`;
      const task = await prisma.task.create({
        data: {
          taskCode,
          employeeId: body.employeeId,
          projectId: body.projectId,
          departmentId: proj.departmentId,
          title: body.title,
          description: body.description,
          assignedBy: req.userAuth!.fullName,
          createdById: empId,
          priority: body.priority.toUpperCase() as TaskPriority,
          status: 'NEW',
          dueDate: new Date(`${body.dueDate}T00:00:00Z`),
        },
      });
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/tasks/:id/review', requirePermission('task.update'), validateParams(UuidParamSchema), validateBody(ReviewPdoTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.task.findUnique({ where: { id } });
      if (!existing || !existing.projectId || !(await isPdoAssignedToProject(prisma, empId, existing.projectId))) {
        throw new ForbiddenError('Forbidden: Task outside assigned PDO projects.');
      }
      const body = req.body as z.infer<typeof ReviewPdoTaskSchema>;
      const status: TaskStatus = body.decision === 'Completed' ? 'COMPLETED' : 'REWORK_REQUIRED';
      const task = await prisma.task.update({
        where: { id },
        data: { status, managerFeedback: body.feedback },
      });
      res.json({ task });
    } catch (err) {
      next(err);
    }
  });

  router.get('/quality', requirePermission('project.manage'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const assignments = await prisma.pdoProjectAssignment.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { select: { id: true, code: true, name: true } } },
      });
      const projects = assignments.map((a) => a.project);
      const projectIds = projects.map((p) => p.id);

      const [qaReviews, techDocs, defects, risks] =
        projectIds.length > 0
          ? await Promise.all([
              prisma.pdoQaReview.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
              prisma.pdoTechDoc.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { updatedAt: 'desc' } }),
              prisma.pdoDefect.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
              prisma.teamIssue.findMany({ where: { projectId: { in: projectIds } }, include: { project: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
            ])
          : [[], [], [], []];

      res.json({
        projects,
        qaReviews: qaReviews.map((q) => ({ ...q, project_name: q.project.name })),
        techDocs: techDocs.map((d) => ({ ...d, project_name: d.project.name })),
        defects: defects.map((d) => ({ ...d, project_name: d.project.name })),
        risks: risks.map((r) => ({ ...r, project_name: r.project?.name ?? '' })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/qa-reviews', requirePermission('project.manage'), validateBody(CreateQaReviewSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateQaReviewSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project not assigned to this PDO.');
      }
      const qaReview = await prisma.pdoQaReview.create({
        data: {
          projectId: body.projectId,
          milestoneId: body.milestoneId ?? null,
          deliverableTitle: body.deliverableTitle,
          stage: body.stage,
          qaStatus: 'Pending Review',
          checklistSummary: body.checklistSummary,
          reviewerName: req.userAuth!.fullName,
        },
      });
      res.status(201).json({ qaReview });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/qa-reviews/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchQaReviewSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.pdoQaReview.findUnique({ where: { id } });
      if (!existing || !(await isPdoAssignedToProject(prisma, empId, existing.projectId))) {
        throw new ForbiddenError('Forbidden: QA review outside assigned PDO projects.');
      }
      const qaReview = await prisma.pdoQaReview.update({
        where: { id },
        data: {
          qaStatus: (req.body as z.infer<typeof PatchQaReviewSchema>).qaStatus,
          reviewerName: req.userAuth!.fullName,
          reviewedAt: new Date().toISOString().slice(0, 10),
        },
      });
      res.json({ qaReview });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tech-docs', requirePermission('project.manage'), validateBody(CreateTechDocSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateTechDocSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project not assigned to this PDO.');
      }
      const doc = await prisma.pdoTechDoc.create({
        data: { projectId: body.projectId, docType: body.docType, title: body.title, version: body.version, summary: body.summary, authorName: req.userAuth!.fullName },
      });
      res.status(201).json({ doc });
    } catch (err) {
      next(err);
    }
  });

  router.post('/defects', requirePermission('project.manage'), validateBody(CreateDefectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateDefectSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project not assigned to this PDO.');
      }
      const defect = await prisma.pdoDefect.create({
        data: {
          projectId: body.projectId,
          defectCode: `DEF-${crypto.randomInt(100, 9999)}`,
          title: body.title,
          severity: body.severity,
          status: 'Open',
          assignedToName: body.assignedToName,
          reportedByName: req.userAuth!.fullName,
        },
      });
      res.status(201).json({ defect });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/defects/:id', requirePermission('project.manage'), validateParams(UuidParamSchema), validateBody(PatchDefectSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.pdoDefect.findUnique({ where: { id } });
      if (!existing || !(await isPdoAssignedToProject(prisma, empId, existing.projectId))) {
        throw new ForbiddenError('Forbidden: Defect outside assigned PDO projects.');
      }
      const defect = await prisma.pdoDefect.update({
        where: { id },
        data: { status: (req.body as z.infer<typeof PatchDefectSchema>).status },
      });
      res.json({ defect });
    } catch (err) {
      next(err);
    }
  });

  router.get('/resources', requirePermission('project.manage'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const requests = await prisma.pdoBudgetRequest.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
      res.json({
        requests: requests.map((r) => ({ ...r, project_name: r.project.name, amount_usd: toNum(r.amountUsd) })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/budget-requests', requirePermission('project.manage'), validateBody(CreatePdoBudgetReqSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreatePdoBudgetReqSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project not assigned to this PDO.');
      }
      const requestRow = await prisma.pdoBudgetRequest.create({
        data: {
          projectId: body.projectId,
          pdoEmployeeId: empId,
          requestType: body.requestType,
          title: body.title,
          amountUsd: body.amountUsd,
          justification: body.justification,
          status: 'Pending Approval',
        },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/discussions', requirePermission('project.manage'), validateBody(CreateDiscussionSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateDiscussionSchema>;
      if (!(await isPdoAssignedToProject(prisma, empId, body.projectId))) {
        throw new ForbiddenError('Forbidden: Project not assigned to this PDO.');
      }
      const discussion = await prisma.projectDiscussion.create({
        data: { projectId: body.projectId, authorEmployeeId: empId, authorName: req.userAuth!.fullName, message: body.message },
      });
      res.status(201).json({ discussion });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requirePermission('report.view'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const kind = String(req.query.kind ?? 'PDO Delivery Report');
      const format = validateExportFormat(req.query.format ?? 'csv');
      const assignments = await prisma.pdoProjectAssignment.findMany({
        where: { pdoEmployeeId: empId },
        include: { project: { include: { department: { select: { name: true } } } } },
        orderBy: { project: { endDate: 'asc' } },
      });
      const projects = assignments.map((a) => a.project);

      if (format === 'html') {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL — ${escapeHtml(kind)}</h1>
          <p>PDO: ${escapeHtml(req.userAuth!.fullName)}</p>
          <table><tr><th>Code</th><th>Project</th><th>Department</th><th>Status</th><th>Progress</th><th>Target End</th></tr>
          ${projects.map((p) => `<tr><td>${escapeHtml(p.code)}</td><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.department.name)}</td><td>${escapeHtml(fromPrismaEnum(p.status))}</td><td>${p.progressPercent}%</td><td>${escapeHtml(toIsoDate(p.endDate))}</td></tr>`).join('')}
          </table></body></html>`;
        sendSafeExport(res, { format: 'html', filenameBase: 'bgg-pdo-report', content: html });
        return;
      }

      const csv = buildSafeCsv(
        ['Code', 'Project', 'Department', 'Status', 'Progress', 'EndDate'],
        projects.map((p) => [p.code, p.name, p.department.name, fromPrismaEnum(p.status), `${p.progressPercent}%`, toIsoDate(p.endDate)]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bgg-pdo-report', content: csv });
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
      const profile = await prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } });
      res.json({ profile: profile ? serializeEmployeeSelfProfile(profile) : null });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
