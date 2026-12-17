import crypto from 'node:crypto';
import { Router } from 'express';
import type { EmploymentStatus, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import {
  parseEmploymentStatus,
  ProvisionEmployeeSchema,
  provisionEmployeeAccount,
} from '../../services/employeeProvisioningService.js';
import type { SupabaseAuthGateway } from '../../services/supabaseAuthClient.js';
import { requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  fromPrismaEnum,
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
import { ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sendSafeExport, validateExportFormat } from '../../utils/exportSecurity.js';

const CANDIDATE_STATUSES = [
  'Applied',
  'Shortlisted',
  'Interview Scheduled',
  'Selected',
  'Rejected',
  'Offer Sent',
  'Offer Accepted',
] as const;

const CreateJobSchema = z.object({
  title: z.string().trim().min(2).max(160),
  departmentId: uuidSchema,
  description: z.string().trim().min(2).max(2000),
  requirements: z.string().trim().max(2000).optional().default(''),
  employmentType: z.string().trim().max(80).optional().default('Full-Time Permanent'),
  location: z.string().trim().max(120).optional().default('Headquarters'),
  openingsCount: z.coerce.number().int().min(1).max(100).optional().default(1),
});

const CreateCandidateSchema = z.object({
  jobId: uuidSchema,
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().email(),
  phone: z.string().trim().max(40).optional().default(''),
  resumeRef: z.string().trim().max(200).optional().default('resume.pdf'),
  experienceYears: z.coerce.number().min(0).max(60).optional().default(2),
});

const PatchCandidateSchema = z.object({
  status: z.enum(CANDIDATE_STATUSES),
  interviewDate: z.string().trim().max(40).optional(),
  interviewFeedback: z.string().trim().max(1000).optional(),
  offerSalaryProposed: z.coerce.number().min(0).optional(),
});

const UpdateHrEmployeeSchema = z.object({
  designation: z.string().trim().min(1).max(120).optional(),
  grade: z.string().trim().min(1).max(32).optional(),
  employmentStatus: z.string().trim().min(1).max(40).optional(),
  departmentId: uuidSchema.optional(),
  workLocation: z.string().trim().min(1).max(120).optional(),
  isUnderProbation: z.boolean().optional(),
  probationEndDate: z.string().trim().max(32).nullable().optional(),
});

const CreateOnboardingSchema = z.object({
  employeeId: uuidSchema,
  title: z.string().trim().min(2).max(200),
  category: z.string().trim().max(80).optional().default('Joining Formalities'),
});

const PatchOffboardingSchema = z.object({
  status: z.string().trim().min(2).max(60).optional().default('In Progress'),
  assetReturnStatus: z.string().trim().min(2).max(60).optional().default('Verified Returned'),
  exitInterviewDate: z.string().trim().max(32).nullable().optional(),
});

const ReviewCorrectionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  remarks: z.string().trim().max(500).optional().default(''),
});

const CreateLeavePolicySchema = z.object({
  category: z.string().trim().min(2).max(80),
  annualQuota: z.coerce.number().positive().max(365),
  description: z.string().trim().max(500).optional().default(''),
});

const ReviewLeaveSchema = z.object({
  decision: z.enum(['Approved', 'Rejected', 'Forward to Manager']),
  comments: z.string().trim().max(500).optional().default(''),
});

const CreatePayrollCoordSchema = z.object({
  employeeId: uuidSchema,
  changeType: z.string().trim().max(120).optional().default('Annual Appraisal Revision'),
  proposedAmount: z.coerce.number().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  justification: z.string().trim().min(2).max(1000),
});

const ALLOWED_EMP_STATUSES = new Set<EmploymentStatus>(['ACTIVE', 'PROBATION', 'ON_LEAVE', 'RESIGNED', 'TERMINATED']);

export function createHrRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
  supabaseGateway?: SupabaseAuthGateway | null,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('HR'));

  // Explicit separation-of-duties blocks
  router.post('/payroll/execute-payment', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: Salary calculation and payment execution are controlled exclusively by Finance.'));
  });
  router.put('/payroll/:id', (_req, _res, next) => {
    next(new ForbiddenError('Forbidden: HR cannot directly alter Finance payroll calculation records. Submit a coordination request instead.'));
  });

  router.get('/overview', requirePermission('employee.read', 'report.view'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const today = new Date().toISOString().slice(0, 10);
      const todayDate = new Date(`${today}T00:00:00Z`);
      const ninetyDaysAgo = new Date(Date.now() - 90 * 86400_000);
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
        notifications,
      ] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.employee.findMany({ select: { id: true, departmentId: true, employmentStatus: true, joiningDate: true, dob: true } }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
        prisma.leaveRequest.findMany({
          where: { status: 'APPROVED', startDate: { lte: todayDate }, endDate: { gte: todayDate } },
          distinct: ['employeeId'],
          select: { employeeId: true },
        }),
        prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
        prisma.jobOpening.count({ where: { status: 'Open' } }),
        prisma.candidate.findMany({ select: { status: true } }),
        prisma.employeeProbationRecord.count({ where: { isUnderProbation: true } }),
        prisma.onboardingItem.count({ where: { isCompleted: false } }),
        prisma.offboardingRequest.count({ where: { status: { not: 'Completed' } } }),
        prisma.calendarEvent.count({ where: { startDatetime: { gte: today } } }),
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 8 }),
      ]);

      const deptCounts = new Map<string, number>();
      for (const e of employees) {
        deptCounts.set(e.departmentId, (deptCounts.get(e.departmentId) ?? 0) + 1);
      }
      const candCounts = new Map<string, number>();
      for (const c of candidates) {
        candCounts.set(c.status, (candCounts.get(c.status) ?? 0) + 1);
      }

      res.json({
        hrProfile: hrProfile ? { ...serializeEmployeeSelfProfile(hrProfile), currentDate: today } : null,
        summaryCards: {
          totalEmployees: employees.length,
          activeEmployees: employees.filter((e) => e.employmentStatus === 'ACTIVE').length,
          newJoiners: employees.filter((e) => e.joiningDate >= ninetyDaysAgo).length,
          employeesOnLeave: onLeaveRows.length,
          pendingLeaveRequests: pendingLeaves,
          openJobPositions: openJobs,
          totalApplicants: candidates.length,
          candidatesInInterview: candCounts.get('Interview Scheduled') ?? 0,
          employeesUnderProbation: underProbation,
          upcomingBirthdays: employees.filter((e) => e.dob && e.dob.slice(5, 7) === currentMonth).length,
          pendingHrTasks: pendingOnboarding + pendingOffboarding,
          upcomingEvents,
        },
        charts: {
          deptHeadcount: departments
            .map((d) => ({ name: d.name, count: deptCounts.get(d.id) ?? 0 }))
            .sort((a, b) => b.count - a.count),
          pipeline: CANDIDATE_STATUSES.map((st) => ({ status: st, count: candCounts.get(st) ?? 0 })),
        },
        notifications: notifications.map(serializeNotification),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', requirePermission('employee.read'), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      if (!q) {
        res.json({ results: [] });
        return;
      }
      const [employees, jobs, candidates] = await Promise.all([
        prisma.employee.findMany({
          where: { OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { employeeCode: { contains: q, mode: 'insensitive' } }, { designation: { contains: q, mode: 'insensitive' } }] },
          take: 6,
          select: { id: true, fullName: true, employeeCode: true, designation: true },
        }),
        prisma.jobOpening.findMany({
          where: { OR: [{ title: { contains: q, mode: 'insensitive' } }, { jobCode: { contains: q, mode: 'insensitive' } }] },
          take: 5,
          select: { id: true, title: true, status: true },
        }),
        prisma.candidate.findMany({
          where: { OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] },
          take: 5,
          select: { id: true, fullName: true, status: true },
        }),
      ]);

      res.json({
        results: [
          ...employees.map((e) => ({ kind: 'Employee', title: e.fullName, subtitle: `${e.employeeCode} • ${e.designation}`, module: 'employees' })),
          ...jobs.map((j) => ({ kind: 'Job Opening', title: j.title, subtitle: j.status, module: 'recruitment' })),
          ...candidates.map((c) => ({ kind: 'Candidate', title: c.fullName, subtitle: c.status, module: 'recruitment' })),
        ],
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/recruitment', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const [jobs, candidates, departments] = await Promise.all([
        prisma.jobOpening.findMany({ include: { department: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }),
        prisma.candidate.findMany({ include: { job: { select: { title: true, jobCode: true } } }, orderBy: { createdAt: 'desc' } }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
      ]);
      res.json({
        jobs: jobs.map((j) => ({ ...j, department_name: j.department.name })),
        candidates: candidates.map((c) => ({ ...c, job_title: c.job.title, job_code: c.job.jobCode, experience_years: toNum(c.experienceYears), offer_salary_proposed: c.offerSalaryProposed ? toNum(c.offerSalaryProposed) : null })),
        departments,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/recruitment/jobs', requirePermission('employee.update'), validateBody(CreateJobSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreateJobSchema>;
      const dept = await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } });
      if (!dept) throw new NotFoundError('Department not found.');
      const job = await prisma.jobOpening.create({
        data: {
          jobCode: `JOB-${new Date().getFullYear()}-${crypto.randomInt(100, 9999)}`,
          title: body.title,
          departmentId: body.departmentId,
          description: body.description,
          requirements: body.requirements,
          employmentType: body.employmentType,
          location: body.location,
          openingsCount: body.openingsCount,
          status: 'Open',
          createdByEmployeeId: empId,
        },
      });
      res.status(201).json({ job });
    } catch (err) {
      next(err);
    }
  });

  router.post('/recruitment/candidates', requirePermission('employee.update'), validateBody(CreateCandidateSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateCandidateSchema>;
      const job = await prisma.jobOpening.findUnique({ where: { id: body.jobId }, select: { id: true } });
      if (!job) throw new NotFoundError('Job opening not found.');
      const candidate = await prisma.candidate.create({
        data: {
          jobId: body.jobId,
          fullName: body.fullName,
          email: body.email,
          phone: body.phone,
          resumeRef: body.resumeRef,
          experienceYears: body.experienceYears,
          status: 'Applied',
        },
      });
      res.status(201).json({ candidate });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/recruitment/candidates/:id', requirePermission('employee.update'), validateParams(UuidParamSchema), validateBody(PatchCandidateSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof PatchCandidateSchema>;
      const existing = await prisma.candidate.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Candidate not found.');

      const offerLetterRef =
        body.status === 'Offer Sent' || body.status === 'Offer Accepted'
          ? `BGG-OFFER-${id.slice(0, 8).toUpperCase()}`
          : existing.offerLetterRef;
      const candidate = await prisma.candidate.update({
        where: { id },
        data: {
          status: body.status,
          interviewDate: body.interviewDate ?? existing.interviewDate,
          interviewFeedback: body.interviewFeedback ?? existing.interviewFeedback,
          offerSalaryProposed: body.offerSalaryProposed ?? existing.offerSalaryProposed,
          offerLetterRef,
        },
      });
      res.json({ candidate });
    } catch (err) {
      next(err);
    }
  });

  router.get('/employees', requirePermission('employee.read'), validateQuery(SearchQuerySchema), async (req, res, next) => {
    try {
      const { q, department, page, limit } = req.query as unknown as z.infer<typeof SearchQuerySchema>;
      const whereClause: Record<string, unknown> = {
        ...(department && department !== 'All' ? { department: { name: department } } : {}),
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' } },
                { employeeCode: { contains: q, mode: 'insensitive' } },
                { designation: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };

      const [total, employees, departments] = await Promise.all([
        prisma.employee.count({ where: whereClause }),
        prisma.employee.findMany({
          where: whereClause,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { fullName: 'asc' },
          include: {
            department: { select: { name: true } },
            probationRecord: true,
            teamMemberships: {
              take: 1,
              include: { team: { include: { leaderEmployee: { select: { fullName: true } } } } },
            },
          },
        }),
        prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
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
          probation_end_date: e.probationRecord?.probationEndDate ?? null,
        })),
        departments,
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/employees/:id', requirePermission('employee.read'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const [employee, documents, history] = await Promise.all([
        prisma.employee.findUnique({
          where: { id },
          include: { department: { select: { name: true, code: true } }, probationRecord: true },
        }),
        prisma.document.findMany({ where: { employeeId: id, scope: 'Personal' }, orderBy: { uploadedAt: 'desc' } }),
        prisma.designationHistory.findMany({ where: { employeeId: id }, orderBy: { effectiveDate: 'desc' } }),
      ]);
      if (!employee) throw new NotFoundError('Employee not found.');
      res.json({
        employee: {
          ...serializeEmployeeSelfProfile(employee),
          is_under_probation: employee.probationRecord?.isUnderProbation ? 1 : 0,
          probation_end_date: employee.probationRecord?.probationEndDate ?? null,
        },
        documents,
        history,
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/employees/:id', requirePermission('employee.update'), validateParams(UuidParamSchema), validateBody(UpdateHrEmployeeSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof UpdateHrEmployeeSchema>;

      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { user: { include: { userRoles: { include: { role: { select: { name: true, isPrivileged: true } } } } } } },
      });
      if (!existing) throw new NotFoundError('Employee not found.');

      const targetIsPrivileged = existing.user.userRoles.some((ur) => ur.role.isPrivileged || ur.role.name === 'ADMIN' || ur.role.name === 'CEO');
      if (targetIsPrivileged && body.employmentStatus !== undefined) {
        throw new ForbiddenError('Forbidden: HR cannot alter employment status of privileged ADMIN or CEO accounts.');
      }

      const nextStatus = body.employmentStatus ? (toPrismaEnum(body.employmentStatus) as EmploymentStatus) : existing.employmentStatus;
      if (!ALLOWED_EMP_STATUSES.has(nextStatus)) {
        throw new ValidationError('Invalid employment status.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: {
            designation: body.designation ?? existing.designation,
            grade: body.grade ?? existing.grade,
            employmentStatus: nextStatus,
            departmentId: body.departmentId ?? existing.departmentId,
            workLocation: body.workLocation ?? existing.workLocation,
          },
          include: { department: { select: { name: true, code: true } } },
        });

        if (
          (body.designation && body.designation !== existing.designation) ||
          (body.grade && body.grade !== existing.grade)
        ) {
          await tx.designationHistory.create({
            data: {
              employeeId: id,
              previousDesignation: existing.designation,
              newDesignation: body.designation ?? existing.designation,
              previousGrade: existing.grade,
              newGrade: body.grade ?? existing.grade,
              effectiveDate: new Date().toISOString().slice(0, 10),
              approvedBy: req.userAuth!.fullName,
              notes: 'Updated by HR Administration',
            },
          });
        }

        if (body.isUnderProbation !== undefined) {
          await tx.employeeProbationRecord.upsert({
            where: { employeeId: id },
            create: {
              employeeId: id,
              isUnderProbation: body.isUnderProbation,
              probationEndDate: body.probationEndDate ?? null,
              reviewStatus: 'Updated by HR',
            },
            update: {
              isUnderProbation: body.isUnderProbation,
              probationEndDate: body.probationEndDate ?? null,
            },
          });
        }

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: 'HR_EMPLOYEE_RECORD_UPDATED',
          entityType: 'employee',
          entityId: id,
          details: { designation: emp.designation, grade: emp.grade, employmentStatus: emp.employmentStatus },
          ipAddress: req.ip,
        });

        return emp;
      });

      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });

  // Phase 2C: Employee registration / provisioning (HR cannot assign ADMIN or CEO privileges)
  router.post('/employees', requirePermission('employee.create'), validateBody(ProvisionEmployeeSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof ProvisionEmployeeSchema>;
      const provisioned = await provisionEmployeeAccount(prisma, req.userAuth!, body, req.ip || '127.0.0.1', {
        supabaseGateway,
      });
      res.status(201).json(provisioned);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/employees/:id/status', requirePermission('employee.update'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const nextStatus = parseEmploymentStatus(String(req.body?.employmentStatus ?? ''));

      const existing = await prisma.employee.findUnique({
        where: { id },
        include: { user: { include: { userRoles: { include: { role: { select: { name: true, isPrivileged: true } } } } } } },
      });
      if (!existing) throw new NotFoundError('Employee not found.');

      const targetIsPrivileged = existing.user.userRoles.some((ur) => ur.role.isPrivileged || ur.role.name === 'ADMIN' || ur.role.name === 'CEO');
      if (targetIsPrivileged) {
        throw new ForbiddenError('Forbidden: HR cannot alter employment status of privileged ADMIN or CEO accounts.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: { employmentStatus: nextStatus },
          include: { department: { select: { name: true, code: true } } },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: 'HR_EMPLOYEE_STATUS_UPDATED',
          entityType: 'employee',
          entityId: id,
          details: { from: existing.employmentStatus, to: nextStatus },
          ipAddress: req.ip,
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/employees/:id/department', requirePermission('employee.update'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const departmentId = uuidSchema.parse(req.body?.departmentId);

      const [existing, dept] = await Promise.all([
        prisma.employee.findUnique({ where: { id }, select: { id: true, departmentId: true } }),
        prisma.department.findUnique({ where: { id: departmentId }, select: { id: true, name: true } }),
      ]);
      if (!existing) throw new NotFoundError('Employee not found.');
      if (!dept) throw new NotFoundError('Target department not found.');

      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: { departmentId },
          include: { department: { select: { name: true, code: true } } },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: 'HR_EMPLOYEE_DEPARTMENT_TRANSFERRED',
          entityType: 'employee',
          entityId: id,
          details: { fromDepartmentId: existing.departmentId, toDepartmentId: departmentId },
          ipAddress: req.ip,
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/employees/:id/history', requirePermission('employee.read'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const exists = await prisma.employee.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundError('Employee not found.');
      const [designationHistory, auditLogs] = await Promise.all([
        prisma.designationHistory.findMany({ where: { employeeId: id }, orderBy: { effectiveDate: 'desc' } }),
        prisma.auditLog.findMany({ where: { OR: [{ employeeId: id }, { entityType: 'employee', entityId: id }] }, orderBy: { createdAt: 'desc' }, take: 30 }),
      ]);
      res.json({ designationHistory, auditLogs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/departments', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const departments = await prisma.department.findMany({
        orderBy: { name: 'asc' },
        include: { _count: { select: { employees: true, teams: true } } },
      });
      res.json({ departments });
    } catch (err) {
      next(err);
    }
  });

  router.get('/lifecycle', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const [onboarding, offboarding] = await Promise.all([
        prisma.onboardingItem.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { id: 'desc' } }),
        prisma.offboardingRequest.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({
        onboarding: onboarding.map((o) => ({ ...o, employee_name: o.employee.fullName, employee_code: o.employee.employeeCode, is_completed: o.isCompleted ? 1 : 0 })),
        offboarding: offboarding.map((o) => ({ ...o, employee_name: o.employee.fullName, employee_code: o.employee.employeeCode })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/lifecycle/onboarding', requirePermission('employee.update'), validateBody(CreateOnboardingSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateOnboardingSchema>;
      const item = await prisma.onboardingItem.create({
        data: { employeeId: body.employeeId, title: body.title, category: body.category, isCompleted: false },
      });
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/lifecycle/offboarding/:id', requirePermission('employee.update'), validateParams(UuidParamSchema), validateBody(PatchOffboardingSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const body = req.body as z.infer<typeof PatchOffboardingSchema>;
      const existing = await prisma.offboardingRequest.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Offboarding request not found.');
      const offboarding = await prisma.offboardingRequest.update({
        where: { id },
        data: {
          status: body.status,
          assetReturnStatus: body.assetReturnStatus,
          exitInterviewDate: body.exitInterviewDate ?? existing.exitInterviewDate,
        },
      });
      res.json({ offboarding });
    } catch (err) {
      next(err);
    }
  });

  router.get('/attendance', requirePermission('attendance.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [records, corrections, auditLogs] = await Promise.all([
        prisma.attendanceRecord.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { attendanceDate: 'desc' },
          include: { employee: { include: { department: { select: { name: true } } } } },
        }),
        prisma.attendanceCorrection.findMany({
          orderBy: { createdAt: 'desc' },
          take: limit,
          include: { employee: { select: { fullName: true, employeeCode: true } }, attendance: { select: { reportedLoginTime: true, reportedLogoutTime: true } } },
        }),
        prisma.attendanceAuditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 30,
          include: { employee: { select: { fullName: true } } },
        }),
      ]);

      res.json({
        records: records.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, department_name: r.employee.department.name })),
        corrections: corrections.map((c) => ({ ...c, employee_name: c.employee.fullName, employee_code: c.employee.employeeCode, original_login_time: c.attendance?.reportedLoginTime ?? null, original_logout_time: c.attendance?.reportedLogoutTime ?? null })),
        auditLogs: auditLogs.map((a) => ({ ...a, employee_name: a.employee.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/attendance/corrections/:id/review', requirePermission('attendance.read'), validateParams(UuidParamSchema), validateBody(ReviewCorrectionSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { decision, remarks } = req.body as z.infer<typeof ReviewCorrectionSchema>;

      const corr = await prisma.attendanceCorrection.findUnique({ where: { id } });
      if (!corr) throw new NotFoundError('Correction request not found.');
      if (corr.employeeId === empId) {
        throw new ForbiddenError('Forbidden: HR cannot approve their own attendance corrections.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.attendanceCorrection.update({
          where: { id },
          data: { status: decision, approverName: `${req.userAuth!.fullName} (HR: ${remarks || decision})`, reviewedAt: new Date() },
        });
        await tx.attendanceAuditLog.create({
          data: {
            attendanceId: corr.attendanceId,
            employeeId: corr.employeeId,
            action: `HR_CORRECTION_${decision.toUpperCase()}`,
            previousDataJson: { originalPreserved: true },
            newDataJson: { decision, remarks },
            actorUserId: req.userAuth!.userId,
          },
        });
        return resRow;
      });
      res.json({ correction: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/leaves', requirePermission('employee.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [requests, policies] = await Promise.all([
        prisma.leaveRequest.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: { employee: { include: { department: { select: { name: true } } } } },
        }),
        prisma.leavePolicy.findMany({ orderBy: { category: 'asc' } }),
      ]);
      res.json({
        requests: requests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, department_name: r.employee.department.name, status: fromPrismaEnum(r.status), start_date: toIsoDate(r.startDate), end_date: toIsoDate(r.endDate), total_days: toNum(r.totalDays) })),
        policies: policies.map((p) => ({ ...p, annual_quota: toNum(p.annualQuota), carry_forward_limit: toNum(p.carryForwardLimit) })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/leaves/policies', requirePermission('leave.approve'), validateBody(CreateLeavePolicySchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateLeavePolicySchema>;
      await prisma.leavePolicy.upsert({
        where: { category: body.category },
        create: { category: body.category, annualQuota: body.annualQuota, description: body.description, carryForwardLimit: 0, requiresDocument: false },
        update: { annualQuota: body.annualQuota, description: body.description },
      });
      const policies = await prisma.leavePolicy.findMany({ orderBy: { category: 'asc' } });
      res.json({ policies });
    } catch (err) {
      next(err);
    }
  });

  router.post('/leaves/:id/review', requirePermission('leave.approve'), validateParams(UuidParamSchema), validateBody(ReviewLeaveSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { decision, comments } = req.body as z.infer<typeof ReviewLeaveSchema>;

      const leave = await prisma.leaveRequest.findUnique({ where: { id } });
      if (!leave) throw new NotFoundError('Leave application not found.');
      if (leave.employeeId === empId) {
        throw new ForbiddenError('Forbidden: HR cannot approve their own leave requests.');
      }

      const year = new Date().getFullYear();
      const updated = await prisma.$transaction(async (tx) => {
        if (decision === 'Forward to Manager') {
          return tx.leaveRequest.update({
            where: { id },
            data: { approverRole: 'Reporting Manager Review', decisionNotes: `Forwarded to Manager by HR (${req.userAuth!.fullName}): ${comments}` },
          });
        }
        const nextStatus = decision === 'Approved' ? 'APPROVED' : 'REJECTED';
        const resRow = await tx.leaveRequest.update({
          where: { id },
          data: { status: nextStatus, approverName: req.userAuth!.fullName, approverRole: 'HR Administration', decisionNotes: comments || decision },
        });
        if (leave.status === 'PENDING') {
          const bal = await tx.leaveBalance.findFirst({ where: { employeeId: leave.employeeId, year, category: leave.category } });
          if (bal) {
            const nextPending = Math.max(0, toNum(bal.pendingDays) - toNum(leave.totalDays));
            const nextUsed = decision === 'Approved' ? toNum(bal.usedDays) + toNum(leave.totalDays) : toNum(bal.usedDays);
            await tx.leaveBalance.update({
              where: { id: bal.id },
              data: { pendingDays: nextPending, usedDays: nextUsed },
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

  router.get('/payroll-coordination', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const [coordinationRequests, payslipStatus, payrollQueries] = await Promise.all([
        prisma.salaryCoordinationRequest.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: 'desc' } }),
        prisma.payrollRecord.findMany({
          orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }],
          select: { id: true, payslipNumber: true, payMonth: true, payYear: true, paymentStatus: true, paymentDate: true, employee: { select: { fullName: true, employeeCode: true } } },
        }),
        prisma.payrollQuery.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({
        coordinationRequests: coordinationRequests.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode, proposed_amount: toNum(r.proposedAmount) })),
        payslipStatus: payslipStatus.map((p) => ({ id: p.id, payslip_number: p.payslipNumber, pay_month: p.payMonth, pay_year: p.payYear, payment_status: p.paymentStatus, payment_date: p.paymentDate, employee_name: p.employee.fullName, employee_code: p.employee.employeeCode })),
        payrollQueries: payrollQueries.map((q) => ({ ...q, employee_name: q.employee.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payroll-coordination', requirePermission('employee.update'), validateBody(CreatePayrollCoordSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreatePayrollCoordSchema>;
      const requestRow = await prisma.salaryCoordinationRequest.create({
        data: {
          employeeId: body.employeeId,
          requestedByEmployeeId: empId,
          changeType: body.changeType,
          proposedAmount: body.proposedAmount,
          effectiveDate: body.effectiveDate,
          justification: body.justification,
          financeStatus: 'Pending Finance Processing',
        },
      });
      res.status(201).json({ request: requestRow });
    } catch (err) {
      next(err);
    }
  });

  router.get('/performance', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const [cycles, reviews, history] = await Promise.all([
        prisma.appraisalCycle.findMany({ orderBy: { startDate: 'desc' } }),
        prisma.performanceReview.findMany({ include: { employee: { select: { fullName: true, employeeCode: true } } }, orderBy: { createdAt: 'desc' } }),
        prisma.designationHistory.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { effectiveDate: 'desc' } }),
      ]);
      res.json({
        cycles,
        reviews: reviews.map((r) => ({ ...r, employee_name: r.employee.fullName, employee_code: r.employee.employeeCode })),
        history: history.map((h) => ({ ...h, employee_name: h.employee.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/performance/cycles', requirePermission('employee.update'), async (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(2).max(160),
        cyclePeriod: z.string().trim().min(2).max(80),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      });
      const parsed = schema.parse(req.body);
      const cycle = await prisma.appraisalCycle.create({ data: { ...parsed, status: 'Active' } });
      res.status(201).json({ cycle });
    } catch (err) {
      next(err);
    }
  });

  router.get('/training', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const [courses, enrollments, skills] = await Promise.all([
        prisma.course.findMany({ orderBy: { title: 'asc' } }),
        prisma.employeeLearning.findMany({ include: { employee: { select: { fullName: true } }, course: { select: { title: true } } } }),
        prisma.employeeSkill.findMany({ include: { employee: { select: { fullName: true } } } }),
      ]);
      res.json({
        courses: courses.map((c) => ({ ...c, duration_hours: toNum(c.durationHours) })),
        enrollments: enrollments.map((e) => ({ ...e, employee_name: e.employee.fullName, course_title: e.course.title })),
        skills: skills.map((s) => ({ ...s, employee_name: s.employee.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/training/courses', requirePermission('employee.update'), async (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(2).max(160),
        category: z.string().trim().max(80).optional().default('Compliance & HR'),
        trainingType: z.string().trim().max(80).optional().default('Self-Paced'),
        durationHours: z.coerce.number().positive().optional().default(4),
        provider: z.string().trim().max(120).optional().default('Bright Grid Academy'),
      });
      const parsed = schema.parse(req.body);
      const course = await prisma.course.create({ data: { ...parsed, isAssigned: true } });
      res.status(201).json({ course });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const documents = await prisma.document.findMany({
        include: { employee: { select: { fullName: true } } },
        orderBy: { uploadedAt: 'desc' },
      });
      res.json({ documents: documents.map((d) => ({ ...d, employee_name: d.employee?.fullName ?? null })) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents', requirePermission('employee.update'), async (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(2).max(200),
        category: z.string().trim().max(80).optional().default('HR Policy'),
        scope: z.enum(['Company', 'Personal']).optional().default('Company'),
        fileName: z.string().trim().min(3).max(200),
        requiresAck: z.boolean().optional().default(true),
        employeeId: uuidSchema.nullable().optional(),
      });
      const parsed = schema.parse(req.body);
      const document = await prisma.document.create({
        data: {
          employeeId: parsed.scope === 'Company' ? null : (parsed.employeeId ?? null),
          title: parsed.title,
          category: parsed.category,
          scope: parsed.scope,
          fileName: parsed.fileName,
          version: '1.0',
          requiresAck: parsed.requiresAck,
        },
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.get('/engagement', requirePermission('employee.read'), async (_req, res, next) => {
    try {
      const [surveys, announcements, events, recognitions] = await Promise.all([
        prisma.survey.findMany({ orderBy: { title: 'asc' } }),
        prisma.announcement.findMany({ orderBy: { publishedAt: 'desc' }, take: 20 }),
        prisma.calendarEvent.findMany({ where: { isCompanyWide: true }, orderBy: { startDatetime: 'asc' }, take: 20 }),
        prisma.recognition.findMany({ include: { employee: { select: { fullName: true } } }, orderBy: { awardedDate: 'desc' }, take: 20 }),
      ]);
      res.json({
        surveys,
        announcements,
        events,
        recognitions: recognitions.map((r) => ({ ...r, employee_name: r.employee.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/engagement/announcements', requirePermission('employee.update'), async (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(2).max(200),
        body: z.string().trim().min(2).max(3000),
        scope: z.enum(['Company', 'News', 'Notice']).optional().default('Company'),
      });
      const parsed = schema.parse(req.body);
      const announcement = await prisma.announcement.create({
        data: { ...parsed, authorName: `${req.userAuth!.fullName} (HR)`, isPinned: false },
      });
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  });

  router.post('/engagement/surveys', requirePermission('employee.update'), async (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(2).max(200),
        category: z.string().trim().max(80).optional().default('Engagement'),
        description: z.string().trim().max(2000).optional().default(''),
        isAnonymous: z.boolean().optional().default(true),
      });
      const parsed = schema.parse(req.body);
      const survey = await prisma.survey.create({ data: { ...parsed, isActive: true } });
      res.status(201).json({ survey });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requirePermission('report.view'), async (req, res, next) => {
    try {
      const kind = String(req.query.kind ?? 'HR Workforce Report');
      const format = validateExportFormat(req.query.format ?? 'csv');
      const employees = await prisma.employee.findMany({
        include: { department: { select: { name: true } } },
        orderBy: { fullName: 'asc' },
      });

      if (format === 'html') {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL — ${escapeHtml(kind)}</h1>
          <p>HR Export by ${escapeHtml(req.userAuth!.fullName)}</p>
          <table><tr><th>Code</th><th>Name</th><th>Department</th><th>Designation</th><th>Status</th><th>Joining Date</th></tr>
          ${employees.map((e) => `<tr><td>${escapeHtml(e.employeeCode)}</td><td>${escapeHtml(e.fullName)}</td><td>${escapeHtml(e.department.name)}</td><td>${escapeHtml(e.designation)}</td><td>${escapeHtml(fromPrismaEnum(e.employmentStatus))}</td><td>${escapeHtml(toIsoDate(e.joiningDate))}</td></tr>`).join('')}
          </table></body></html>`;
        sendSafeExport(res, { format: 'html', filenameBase: 'bgg-hr-report', content: html });
        return;
      }

      const csv = buildSafeCsv(
        ['EmployeeCode', 'FullName', 'Department', 'Designation', 'Status', 'JoiningDate'],
        employees.map((e) => [e.employeeCode, e.fullName, e.department.name, e.designation, fromPrismaEnum(e.employmentStatus), toIsoDate(e.joiningDate)]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bgg-hr-report', content: csv });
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
