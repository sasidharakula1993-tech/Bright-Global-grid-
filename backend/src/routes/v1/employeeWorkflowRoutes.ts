import crypto from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient, TaskStatus } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { requireEmployeeId } from '../../services/scopeService.js';
import { fromPrismaEnum, toIsoDate, toNum, UuidParamSchema, uuidSchema } from '../../utils/dto.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';

const ALLOWED_DOC_EXTENSIONS = /\.(pdf|docx?|xlsx?|csv|png|jpe?g|txt)$/i;

const CreateLeaveSchema = z.object({
  category: z.string().trim().min(2).max(80),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isHalfDay: z.boolean().optional().default(false),
  reason: z.string().trim().min(2).max(1000),
  remarks: z.string().trim().max(500).optional().default(''),
  attachmentName: z.string().trim().max(200).optional().default(''),
  isExtension: z.boolean().optional().default(false),
  parentLeaveId: uuidSchema.nullable().optional(),
});

const PatchTaskSchema = z.object({
  action: z.enum(['accept', 'start', 'hold', 'update_progress', 'submit_review', 'request_extension', 'add_note']),
  progressPercent: z.coerce.number().int().min(0).max(100).optional(),
  note: z.string().trim().max(2000).optional().default(''),
  attachmentName: z.string().trim().max(200).optional().default(''),
  extensionRequestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  extensionReason: z.string().trim().max(1000).optional(),
});

const CreateWorkReportSchema = z.object({
  reportType: z.enum(['Daily', 'Weekly', 'Monthly']).default('Daily'),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.string().trim().min(2).max(3000),
  accomplishments: z.string().trim().min(2).max(3000),
  blockers: z.string().trim().max(2000).optional().default(''),
});

const CreateExpenseSchema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.string().trim().min(2).max(80),
  amount: z.coerce.number().positive(),
  description: z.string().trim().min(2).max(1000),
  projectId: uuidSchema.nullable().optional(),
  receiptName: z.string().trim().max(200).optional().default(''),
  paymentMethod: z.string().trim().max(80).optional().default('Personal Card Reimbursement'),
  asDraft: z.boolean().optional().default(false),
});

const CreateTravelSchema = z.object({
  purpose: z.string().trim().min(2).max(500),
  destination: z.string().trim().min(2).max(200),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  estimatedBudget: z.coerce.number().positive(),
  projectId: uuidSchema.nullable().optional(),
  travelPreference: z.string().trim().max(120).optional().default(''),
  accommodationRequest: z.string().trim().max(200).optional().default(''),
  supportingDocName: z.string().trim().max(200).optional().default(''),
});

export function createEmployeeWorkflowRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { requirePermission } = authMiddleware;

  // Leaves
  router.post('/leaves', requirePermission('leave.create'), validateBody(CreateLeaveSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateLeaveSchema>;
      const start = new Date(`${body.startDate}T00:00:00Z`);
      const end = new Date(`${body.endDate}T00:00:00Z`);
      if (end.getTime() < start.getTime()) {
        throw new ValidationError('End date cannot be earlier than start date.');
      }
      const daysDiff = Math.floor((end.getTime() - start.getTime()) / 86400_000) + 1;
      const totalDays = body.isHalfDay ? 0.5 : daysDiff;
      const currentYear = new Date().getFullYear();

      const [balance, emp] = await Promise.all([
        prisma.leaveBalance.findFirst({ where: { employeeId: empId, year: currentYear, category: body.category } }),
        prisma.employee.findUnique({ where: { id: empId }, select: { reportingManagerName: true } }),
      ]);

      if (balance && body.category !== 'Unpaid Leave') {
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
            status: 'PENDING',
            approverName: emp?.reportingManagerName || 'Reporting Manager',
            approverRole: 'Reporting Manager / HR',
            isExtension: body.isExtension,
            parentLeaveId: body.parentLeaveId ?? null,
          },
        });
        if (balance) {
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: { pendingDays: { increment: totalDays } },
          });
        }
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'LEAVE_APPLIED',
          entityType: 'leave_application',
          entityId: created.id,
          details: { category: body.category, startDate: body.startDate, endDate: body.endDate, totalDays },
          ipAddress: req.ip,
        });
        return created;
      });

      res.status(201).json({
        application: {
          ...application,
          status: fromPrismaEnum(application.status),
          start_date: toIsoDate(application.startDate),
          end_date: toIsoDate(application.endDate),
          total_days: toNum(application.totalDays),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/leaves/:id/cancel', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const leave = await prisma.leaveRequest.findFirst({ where: { id, employeeId: empId } });
      if (!leave) throw new NotFoundError('Leave application not found.');
      if (leave.status !== 'PENDING') {
        throw new ValidationError(`Only pending leave requests can be cancelled (current status: ${fromPrismaEnum(leave.status)}).`);
      }

      const year = new Date().getFullYear();
      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.leaveRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
        const bal = await tx.leaveBalance.findFirst({ where: { employeeId: empId, year, category: leave.category } });
        if (bal) {
          await tx.leaveBalance.update({
            where: { id: bal.id },
            data: { pendingDays: Math.max(0, toNum(bal.pendingDays) - toNum(leave.totalDays)) },
          });
        }
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'LEAVE_CANCELLED',
          entityType: 'leave_application',
          entityId: id,
          details: {},
          ipAddress: req.ip,
        });
        return resRow;
      });

      res.json({ application: { ...updated, status: fromPrismaEnum(updated.status) } });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/calendar/:eventId/rsvp', validateParams(z.object({ eventId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { eventId } = req.params as { eventId: string };
      const rsvpStatus = z.enum(['Accepted', 'Declined', 'Confirmed']).parse(req.body?.rsvpStatus);
      const existing = await prisma.calendarEvent.findFirst({
        where: { id: eventId, OR: [{ employeeId: empId }, { isCompanyWide: true }] },
      });
      if (!existing) throw new NotFoundError('Calendar event not found.');
      const event = await prisma.calendarEvent.update({ where: { id: eventId }, data: { rsvpStatus } });
      res.json({ event });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/meetings/:meetingId/rsvp', validateParams(z.object({ meetingId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { meetingId } = req.params as { meetingId: string };
      const rsvpStatus = z.enum(['Accepted', 'Declined', 'Reschedule Requested']).parse(req.body?.rsvpStatus);
      const rescheduleReason = String(req.body?.rescheduleReason ?? '').trim();
      if (rsvpStatus === 'Reschedule Requested' && !rescheduleReason) {
        throw new ValidationError('Please provide a reason or preferred window for rescheduling.');
      }
      const participant = await prisma.meetingParticipant.findFirst({ where: { meetingId, employeeId: empId } });
      if (!participant) throw new NotFoundError('Meeting invitation not found for this employee.');

      const updated = await prisma.meetingParticipant.update({
        where: { id: participant.id },
        data: { rsvpStatus, rescheduleReason },
        include: { meeting: true },
      });
      res.json({ meeting: { ...updated.meeting, rsvp_status: updated.rsvpStatus, reschedule_reason: updated.rescheduleReason } });
    } catch (err) {
      next(err);
    }
  });

  // Tasks, Projects & Work Reports
  router.patch('/tasks/:taskId', requirePermission('task.update'), validateParams(z.object({ taskId: uuidSchema })), validateBody(PatchTaskSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { taskId } = req.params as { taskId: string };
      const body = req.body as z.infer<typeof PatchTaskSchema>;

      const task = await prisma.task.findFirst({ where: { id: taskId, employeeId: empId } });
      if (!task) throw new NotFoundError('Task not found for this employee.');

      let nextStatus: TaskStatus = task.status;
      let nextProgress = body.progressPercent ?? task.progressPercent;

      switch (body.action) {
        case 'accept':
          nextStatus = 'ACCEPTED';
          break;
        case 'start':
          nextStatus = 'IN_PROGRESS';
          nextProgress = Math.max(10, nextProgress);
          break;
        case 'hold':
          nextStatus = 'ON_HOLD';
          break;
        case 'update_progress':
          nextStatus = nextProgress === 100 ? 'SUBMITTED' : 'IN_PROGRESS';
          break;
        case 'submit_review':
          nextStatus = 'SUBMITTED';
          nextProgress = 100;
          break;
        case 'request_extension':
          if (!body.extensionRequestedDate || !body.extensionReason) {
            throw new ValidationError('Extension date and reason are required.');
          }
          break;
        case 'add_note':
          if (!body.note && !body.attachmentName) {
            throw new ValidationError('Note text or deliverable attachment name is required.');
          }
          break;
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedTask =
          body.action === 'request_extension'
            ? await tx.task.update({
                where: { id: taskId },
                data: {
                  extensionRequestedDate: new Date(`${body.extensionRequestedDate}T00:00:00Z`),
                  extensionReason: body.extensionReason,
                  extensionStatus: 'Pending Manager Approval',
                },
              })
            : body.action === 'add_note'
              ? task
              : await tx.task.update({
                  where: { id: taskId },
                  data: { status: nextStatus, progressPercent: nextProgress },
                });

        if (body.note || body.attachmentName) {
          await tx.taskComment.create({
            data: {
              taskId,
              employeeId: empId,
              authorName: req.userAuth!.fullName,
              commentType: body.attachmentName ? 'Deliverable' : 'Work Note',
              content: body.note || `Uploaded deliverable: ${body.attachmentName}`,
              attachmentName: body.attachmentName,
            },
          });
        }

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: `TASK_${body.action.toUpperCase()}`,
          entityType: 'task',
          entityId: taskId,
          details: { nextStatus, nextProgress },
          ipAddress: req.ip,
        });

        const comments = await tx.taskComment.findMany({ where: { taskId }, orderBy: { createdAt: 'desc' } });
        return { task: { ...updatedTask, status: fromPrismaEnum(updatedTask.status) }, comments };
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/projects/:projectId/discussions', validateParams(z.object({ projectId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { projectId } = req.params as { projectId: string };
      const message = z.string().trim().min(1, 'Discussion message cannot be empty.').max(2000).parse(req.body?.message);

      const membership = await prisma.projectMember.findFirst({ where: { projectId, employeeId: empId }, select: { id: true } });
      if (!membership) throw new ForbiddenError('Forbidden: you are not assigned to this project.');

      const discussion = await prisma.projectDiscussion.create({
        data: { projectId, authorEmployeeId: empId, authorName: req.userAuth!.fullName, message },
      });
      res.status(201).json({ discussion });
    } catch (err) {
      next(err);
    }
  });

  router.post('/work-reports', validateBody(CreateWorkReportSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateWorkReportSchema>;
      const report = await prisma.workReport.create({
        data: {
          employeeId: empId,
          reportType: body.reportType,
          periodStart: new Date(`${body.periodStart}T00:00:00Z`),
          periodEnd: new Date(`${body.periodEnd}T00:00:00Z`),
          summary: body.summary,
          accomplishments: body.accomplishments,
          blockers: body.blockers,
        },
      });
      res.status(201).json({ report });
    } catch (err) {
      next(err);
    }
  });

  // Finance self-service (tax declarations, queries, expenses, travel)
  router.post('/payroll/tax-declarations', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        financialYear: z.string().trim().min(4).max(20),
        regime: z.string().trim().max(80).optional().default('Standard Itemized'),
        section80cAmount: z.coerce.number().min(0).optional().default(0),
        section80dAmount: z.coerce.number().min(0).optional().default(0),
        hraClaimed: z.coerce.number().min(0).optional().default(0),
        otherExemptions: z.coerce.number().min(0).optional().default(0),
        proofFileName: z.string().trim().max(200).optional().default(''),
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
          status: 'Submitted for Finance Review',
        },
      });
      res.status(201).json({ declaration });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payroll/queries', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        payMonth: z.string().trim().min(2).max(32),
        subject: z.string().trim().min(2).max(200),
        description: z.string().trim().min(2).max(2000),
      });
      const body = schema.parse(req.body);
      const query = await prisma.payrollQuery.create({
        data: { employeeId: empId, ...body, status: 'Open' },
      });
      res.status(201).json({ query });
    } catch (err) {
      next(err);
    }
  });

  router.post('/expenses', validateBody(CreateExpenseSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateExpenseSchema>;
      const expense = await prisma.expense.create({
        data: {
          employeeId: empId,
          projectId: body.projectId ?? null,
          expenseDate: new Date(`${body.expenseDate}T00:00:00Z`),
          category: body.category,
          amount: body.amount,
          currency: 'USD',
          description: body.description,
          receiptName: body.receiptName,
          paymentMethod: body.paymentMethod,
          status: body.asDraft ? 'DRAFT' : 'SUBMITTED',
        },
      });
      res.status(201).json({ expense: { ...expense, amount: toNum(expense.amount), status: fromPrismaEnum(expense.status) } });
    } catch (err) {
      next(err);
    }
  });

  router.put('/expenses/:id', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.expense.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError('Expense claim not found.');
      if (existing.status !== 'DRAFT') throw new ValidationError('Only Draft expense claims can be edited.');

      const schema = z.object({
        category: z.string().trim().min(2).max(80),
        amount: z.coerce.number().positive(),
        description: z.string().trim().min(2).max(1000),
        submitNow: z.boolean().optional().default(false),
      });
      const body = schema.parse(req.body);
      const expense = await prisma.expense.update({
        where: { id },
        data: {
          category: body.category,
          amount: body.amount,
          description: body.description,
          status: body.submitNow ? 'SUBMITTED' : 'DRAFT',
        },
      });
      res.json({ expense: { ...expense, amount: toNum(expense.amount), status: fromPrismaEnum(expense.status) } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/travel', validateBody(CreateTravelSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateTravelSchema>;
      if (body.returnDate < body.departureDate) {
        throw new ValidationError('Return date cannot be before departure date.');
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
          status: 'Submitted',
          approvalStatus: 'Pending Manager & Travel Desk Approval',
          itineraryNotes: 'Pending booking authorization (not yet confirmed).',
          bookingConfirmed: false,
          settlementStatus: 'Not Started',
        },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  // Communications & Documents
  router.post('/messages', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        recipientEmployeeId: uuidSchema.nullable().optional(),
        channelName: z.string().trim().max(80).optional().default('Direct'),
        subject: z.string().trim().min(1).max(200),
        body: z.string().trim().min(1).max(4000),
      });
      const body = schema.parse(req.body);
      const messageRecord = await prisma.message.create({
        data: {
          channelName: body.channelName,
          senderEmployeeId: empId,
          recipientEmployeeId: body.recipientEmployeeId ?? null,
          departmentId: req.userAuth!.departmentId,
          subject: body.subject,
          body: body.body,
          isRead: false,
        },
      });
      res.status(201).json({ messageRecord });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/messages/:id/read', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      await prisma.message.updateMany({ where: { id, recipientEmployeeId: empId }, data: { isRead: true } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        title: z.string().trim().min(2).max(200),
        category: z.string().trim().max(80).optional().default('Certificates'),
        fileName: z.string().trim().min(3).max(200),
        expiryDate: z.string().trim().max(32).nullable().optional(),
      });
      const body = schema.parse(req.body);
      if (!ALLOWED_DOC_EXTENSIONS.test(body.fileName)) {
        throw new ValidationError('Unsupported file type. Allowed extensions: .pdf, .doc, .docx, .xls, .xlsx, .csv, .png, .jpg, .txt.');
      }
      // Strictly enforces scope: 'Personal' so employees cannot upload company-wide policies
      const document = await prisma.document.create({
        data: {
          employeeId: empId,
          title: body.title,
          category: body.category,
          scope: 'Personal',
          fileName: body.fileName,
          version: '1.0',
          expiryDate: body.expiryDate ?? null,
          requiresAck: false,
        },
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/acknowledge', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const doc = await prisma.document.findUnique({ where: { id } });
      if (!doc || (doc.scope === 'Personal' && doc.employeeId !== empId)) {
        throw new NotFoundError('Authorized document not found.');
      }
      const document = await prisma.document.update({ where: { id }, data: { acknowledgedAt: new Date() } });
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  // Growth, Assets, IT, Lifecycle, Surveys, Support & Planner
  router.post('/performance/goals', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        cycle: z.string().trim().max(80).optional().default(`Q2 ${new Date().getFullYear()}`),
        objectiveTitle: z.string().trim().min(2).max(200),
        keyResults: z.array(z.any()).optional().default([]),
        deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        isDraft: z.boolean().optional().default(true),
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
          status: body.isDraft ? 'Draft' : 'On Track',
          isDraft: body.isDraft,
        },
      });
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/performance/goals/:id', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.goalOkr.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError('Goal not found.');
      const progressPercent = Math.min(100, Math.max(0, Number(req.body?.progressPercent ?? 0)));
      const nextDraft = req.body?.submitFinal ? false : existing.isDraft;
      const status = progressPercent === 100 ? 'Completed' : nextDraft ? 'Draft' : 'On Track';
      const goal = await prisma.goalOkr.update({ where: { id }, data: { progressPercent, isDraft: nextDraft, status } });
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  });

  router.post('/performance/reviews/:id/self-assessment', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const selfAssessment = z.string().trim().min(1).max(4000).parse(req.body?.selfAssessment);
      const existing = await prisma.performanceReview.findFirst({ where: { id, employeeId: empId }, select: { id: true } });
      if (!existing) throw new NotFoundError('Review record not found.');
      const review = await prisma.performanceReview.update({
        where: { id },
        data: { selfAssessment, discussionRequested: Boolean(req.body?.requestDiscussion) },
      });
      res.json({ review });
    } catch (err) {
      next(err);
    }
  });

  router.post('/learning/mentorship', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        focusArea: z.string().trim().min(2).max(200),
        preferredMentor: z.string().trim().max(160).optional().default(''),
        goals: z.string().trim().min(2).max(2000),
      });
      const body = schema.parse(req.body);
      const requestRow = await prisma.mentorshipRequest.create({
        data: { employeeId: empId, ...body, status: 'Pending L&D Review' },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/learning/courses/:courseId/progress', validateParams(z.object({ courseId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { courseId } = req.params as { courseId: string };
      const progressPercent = Math.min(100, Math.max(0, Number(req.body?.progressPercent ?? 0)));
      const status = progressPercent === 100 ? 'Completed' : 'In Progress';
      const certificateCode = progressPercent === 100 ? `BGG-CERT-${empId.slice(0, 6).toUpperCase()}-${courseId.slice(0, 6).toUpperCase()}` : '';
      const completedAt = progressPercent === 100 ? new Date().toISOString() : null;
      await prisma.employeeLearning.upsert({
        where: { employeeId_courseId: { employeeId: empId, courseId } },
        create: { employeeId: empId, courseId, progressPercent, status, certificateCode, completedAt },
        update: { progressPercent, status, ...(certificateCode ? { certificateCode, completedAt } : {}) },
      });
      res.json({ ok: true, progressPercent, status, certificateCode });
    } catch (err) {
      next(err);
    }
  });

  router.post('/learning/skills', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        skillName: z.string().trim().min(2).max(120),
        skillType: z.enum(['Technical', 'Professional', 'Certification']).default('Technical'),
        proficiency: z.string().trim().max(60).optional().default('Intermediate'),
        certificationName: z.string().trim().max(160).optional().default(''),
        issuedBy: z.string().trim().max(160).optional().default(''),
      });
      const body = schema.parse(req.body);
      const skill = await prisma.employeeSkill.create({ data: { employeeId: empId, ...body, verified: false } });
      res.status(201).json({ skill });
    } catch (err) {
      next(err);
    }
  });

  router.post('/assets/requests', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        assetId: uuidSchema.nullable().optional(),
        requestType: z.string().trim().min(2).max(80),
        itemType: z.string().trim().min(2).max(120),
        reason: z.string().trim().min(2).max(1000),
      });
      const body = schema.parse(req.body);
      const requestRow = await prisma.assetRequest.create({
        data: { employeeId: empId, assetId: body.assetId ?? null, requestType: body.requestType, itemType: body.itemType, reason: body.reason, status: 'Pending IT Approval' },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/it-requests', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        category: z.string().trim().min(2).max(80),
        priority: z.string().trim().max(40).optional().default('Medium'),
        subject: z.string().trim().min(2).max(200),
        description: z.string().trim().min(2).max(2000),
      });
      const body = schema.parse(req.body);
      const ticketNumber = `IT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const ticket = await prisma.itRequest.create({
        data: { employeeId: empId, ticketNumber, ...body, assignedTeam: 'IT Service Desk', status: 'Open' },
      });
      res.status(201).json({ ticket });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/lifecycle/onboarding/:id', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.onboardingItem.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError('Onboarding checklist item not found.');
      const isCompleted = Boolean(req.body?.isCompleted);
      const item = await prisma.onboardingItem.update({
        where: { id },
        data: { isCompleted, completedAt: isCompleted ? new Date().toISOString() : null },
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  });

  router.post('/lifecycle/offboarding', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        lastWorkingDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().trim().min(2).max(2000),
        handoverNotes: z.string().trim().max(2000).optional().default(''),
      });
      const body = schema.parse(req.body);
      const requestRow = await prisma.offboardingRequest.create({
        data: {
          employeeId: empId,
          resignationDate: new Date().toISOString().slice(0, 10),
          lastWorkingDay: body.lastWorkingDay,
          reason: body.reason,
          handoverNotes: body.handoverNotes,
          assetReturnStatus: 'Pending Asset Clearance',
          settlementStatus: 'Pending Exit & Finance Clearance',
          status: 'Submitted to HR & Reporting Manager',
        },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/surveys/:surveyId/respond', validateParams(z.object({ surveyId: uuidSchema })), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { surveyId } = req.params as { surveyId: string };
      const survey = await prisma.survey.findUnique({ where: { id: surveyId } });
      if (!survey) throw new NotFoundError('Survey not found.');
      const rating = z.coerce.number().int().min(1).max(5).parse(req.body?.rating);
      const feedbackText = String(req.body?.feedbackText ?? '').trim();
      const responseRow = await prisma.surveyResponse.create({
        data: {
          surveyId,
          employeeId: survey.isAnonymous ? null : empId,
          isAnonymous: survey.isAnonymous,
          rating,
          feedbackText,
        },
      });
      res.status(201).json({ response: responseRow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/support', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        category: z.string().trim().min(2).max(80),
        priority: z.string().trim().max(40).optional().default('Medium'),
        subject: z.string().trim().min(2).max(200),
        description: z.string().trim().min(2).max(2000),
        attachmentName: z.string().trim().max(200).optional().default(''),
      });
      const body = schema.parse(req.body);
      const ticketNumber = `SUP-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const ticket = await prisma.supportTicket.create({
        data: { employeeId: empId, ticketNumber, ...body, status: 'Open' },
      });
      res.status(201).json({ ticket });
    } catch (err) {
      next(err);
    }
  });

  router.post('/support/:id/reply', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const ticket = await prisma.supportTicket.findFirst({ where: { id, employeeId: empId } });
      if (!ticket) throw new NotFoundError('Support ticket not found.');
      const message = z.string().trim().min(1).max(2000).parse(req.body?.message);
      const reply = await prisma.supportTicketReply.create({
        data: { ticketId: id, senderName: req.userAuth!.fullName, senderRole: 'Employee', message },
      });
      res.status(201).json({ reply });
    } catch (err) {
      next(err);
    }
  });

  router.post('/support/:id/reopen', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const ticket = await prisma.supportTicket.findFirst({ where: { id, employeeId: empId } });
      if (!ticket) throw new NotFoundError('Support ticket not found.');
      if (ticket.status !== 'Resolved') throw new ValidationError('Only resolved tickets can be reopened.');
      const updated = await prisma.supportTicket.update({ where: { id }, data: { status: 'Reopened' } });
      res.json({ ticket: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/planner', async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const schema = z.object({
        title: z.string().trim().min(1).max(200),
        content: z.string().trim().max(4000).optional().default(''),
        noteType: z.enum(['Note', 'Planner', 'Reminder', 'Todo', 'Link']).default('Note'),
        dueDate: z.string().trim().max(32).nullable().optional(),
        priority: z.string().trim().max(40).optional().default('Medium'),
      });
      const body = schema.parse(req.body);
      const note = await prisma.personalNote.create({
        data: { employeeId: empId, ...body, dueDate: body.dueDate ?? null, isCompleted: false, isPinned: false },
      });
      res.status(201).json({ note });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/planner/:id', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.personalNote.findFirst({ where: { id, employeeId: empId } });
      if (!existing) throw new NotFoundError('Personal note not found.');
      const note = await prisma.personalNote.update({
        where: { id },
        data: {
          isCompleted: req.body?.isCompleted !== undefined ? Boolean(req.body.isCompleted) : existing.isCompleted,
          isPinned: req.body?.isPinned !== undefined ? Boolean(req.body.isPinned) : existing.isPinned,
        },
      });
      res.json({ note });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/planner/:id', validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const existing = await prisma.personalNote.findFirst({ where: { id, employeeId: empId }, select: { id: true } });
      if (!existing) throw new NotFoundError('Personal note not found.');
      await prisma.personalNote.delete({ where: { id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Unused ConflictError import guard check - verify if needed cleanly
  void ConflictError;

  return router;
}
