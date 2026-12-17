import type { EmploymentStatus, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { assertCanAssignRole, type AuthenticatedUserContext } from '../middleware/auth.js';
import { writeAuditLog } from './auditService.js';
import { serializeEmployeeSelfProfile, toLowerRole, toPrismaEnum, toUpperRole, uuidSchema } from '../utils/dto.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { hashPasswordArgon2id } from '../utils/password.js';
import type { SupabaseAuthGateway } from './supabaseAuthClient.js';

export const ProvisionEmployeeSchema = z.object({
  email: z.string().trim().email('Valid corporate email is required.'),
  password: z.string().min(8, 'Initial password must be at least 8 characters.').optional(),
  inviteOnly: z.boolean().optional().default(false),
  fullName: z.string().trim().min(2).max(160),
  employeeCode: z.string().trim().min(2).max(32),
  departmentId: uuidSchema,
  roleName: z.string().trim().min(2).max(64).default('EMPLOYEE'),
  designation: z.string().trim().min(2).max(120),
  employmentType: z.string().trim().max(80).optional().default('Full-Time Permanent'),
  employmentStatus: z.enum(['ACTIVE', 'PROBATION']).optional().default('ACTIVE'),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reportingManagerName: z.string().trim().max(160).optional().default(''),
  workLocation: z.string().trim().max(120).optional().default('Headquarters'),
  grade: z.string().trim().max(32).optional().default('L1'),
  phone: z.string().trim().max(40).optional().default(''),
});

export type ProvisionEmployeeInput = z.infer<typeof ProvisionEmployeeSchema>;

export interface ProvisionEmployeeOptions {
  supabaseGateway?: SupabaseAuthGateway | null;
  inviteRedirectUrl?: string;
}

export async function provisionEmployeeAccount(
  prisma: PrismaClient,
  actor: AuthenticatedUserContext,
  input: ProvisionEmployeeInput,
  ipAddress: string,
  options: ProvisionEmployeeOptions = {},
) {
  const email = input.email.trim().toLowerCase();
  const upperRole = toUpperRole(input.roleName);
  const employeeCode = input.employeeCode.trim().toUpperCase();

  const [role, department, existingUser, existingCode] = await Promise.all([
    prisma.role.findUnique({ where: { name: upperRole }, select: { id: true, name: true, isPrivileged: true } }),
    prisma.department.findUnique({ where: { id: input.departmentId }, select: { id: true, name: true } }),
    prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } }),
    prisma.employee.findFirst({ where: { OR: [{ employeeCode }, { workEmail: email }] }, select: { id: true } }),
  ]);

  if (!role) {
    throw new NotFoundError(`RBAC role '${upperRole}' was not found.`);
  }

  // Enforce strict privilege escalation prevention (e.g. HR cannot assign ADMIN or CEO)
  assertCanAssignRole(actor.roles, role);

  if (!department) {
    throw new NotFoundError('Target department was not found.');
  }
  if (existingUser || existingCode) {
    throw new ConflictError('An account or employee record with this email or employee code already exists.');
  }

  const useSupabase = Boolean(options.supabaseGateway);
  if (!input.inviteOnly && !input.password) {
    throw new ValidationError('Initial password must be at least 8 characters unless inviteOnly is true.');
  }

  let supabaseAuthUserId: string | null = null;
  let emailConfirmedAt: Date | null = null;
  let passwordHash: string | null = null;

  if (useSupabase && options.supabaseGateway) {
    if (input.inviteOnly) {
      const invited = await options.supabaseGateway.inviteUserByEmail(email, {
        data: { full_name: input.fullName, employee_code: employeeCode },
        redirectTo: options.inviteRedirectUrl,
      });
      supabaseAuthUserId = invited.id;
      emailConfirmedAt = invited.emailConfirmedAt ? new Date(invited.emailConfirmedAt) : null;
    } else {
      const created = await options.supabaseGateway.createUser({
        email,
        password: input.password!,
        emailConfirm: true,
        userMetadata: { full_name: input.fullName, employee_code: employeeCode },
        appMetadata: { assigned_role: upperRole },
      });
      supabaseAuthUserId = created.id;
      emailConfirmedAt = created.emailConfirmedAt ? new Date(created.emailConfirmedAt) : new Date();
    }
  } else {
    passwordHash = await hashPasswordArgon2id(input.password!);
  }

  const joinDate = input.joiningDate ? new Date(`${input.joiningDate}T00:00:00Z`) : new Date();
  const currentYear = new Date().getFullYear();

  let result: { user: any; employee: any };
  try {
    result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          supabaseAuthUserId,
          authProvider: 'email',
          emailConfirmedAt,
          passwordHash,
          role: toLowerRole(role.name),
          isActive: true,
          status: input.inviteOnly ? 'PENDING_INVITATION' : 'ACTIVE',
          mfaEnabled: false,
        },
      });

    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        assignedBy: actor.userId,
      },
    });

    const employee = await tx.employee.create({
      data: {
        userId: user.id,
        employeeCode,
        fullName: input.fullName,
        workEmail: email,
        phone: input.phone,
        departmentId: department.id,
        designation: input.designation,
        employmentType: input.employmentType,
        reportingManagerName: input.reportingManagerName,
        joiningDate: joinDate,
        workLocation: input.workLocation,
        grade: input.grade,
        employmentStatus: input.employmentStatus as EmploymentStatus,
      },
      include: { department: { select: { name: true, code: true } } },
    });

    if (input.employmentStatus === 'PROBATION') {
      await tx.employeeProbationRecord.create({
        data: {
          employeeId: employee.id,
          isUnderProbation: true,
          probationEndDate: new Date(joinDate.getTime() + 90 * 86400_000).toISOString().slice(0, 10),
          reviewStatus: 'Scheduled',
        },
      });
    }

    const policies = await tx.leavePolicy.findMany();
    for (const p of policies) {
      await tx.leaveBalance.create({
        data: {
          employeeId: employee.id,
          year: currentYear,
          category: p.category,
          allocatedDays: p.annualQuota,
          usedDays: 0,
          pendingDays: 0,
        },
      });
    }

    await tx.notificationPreference.create({
      data: {
        employeeId: employee.id,
        emailEnabled: true,
        inAppEnabled: true,
        attendanceReminders: true,
        taskAlerts: true,
        payrollAlerts: true,
      },
    });

    await writeAuditLog(tx as unknown as PrismaClient, {
      userId: actor.userId,
      employeeId: actor.employeeId,
      action: 'EMPLOYEE_PROVISIONED',
      entityType: 'employee',
      entityId: employee.id,
      details: {
        employeeCode,
        departmentId: department.id,
        assignedRole: role.name,
        employmentStatus: input.employmentStatus,
      },
      ipAddress,
    });

    return { user, employee };
    });
  } catch (err) {
    if (supabaseAuthUserId && options.supabaseGateway) {
      await options.supabaseGateway.deleteUser(supabaseAuthUserId).catch(() => {});
    }
    throw err;
  }

  return {
    user: {
      id: result.user.id,
      supabaseAuthUserId: result.user.supabaseAuthUserId ?? null,
      email: result.user.email,
      assignedRole: result.user.role,
      status: result.user.status,
      isActive: result.user.isActive,
      authProvider: result.user.authProvider ?? 'email',
    },
    employee: serializeEmployeeSelfProfile(result.employee),
  };
}

export const ALLOWED_EMPLOYMENT_STATUSES = new Set<EmploymentStatus>([
  'ACTIVE',
  'PROBATION',
  'ON_LEAVE',
  'RESIGNED',
  'TERMINATED',
]);

export function parseEmploymentStatus(raw: string): EmploymentStatus {
  const mapped = toPrismaEnum(raw) as EmploymentStatus;
  if (!ALLOWED_EMPLOYMENT_STATUSES.has(mapped)) {
    throw new ValidationError('Invalid employment status value.');
  }
  return mapped;
}
