import crypto from 'node:crypto';
import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import { requireEmployeeId } from '../../services/scopeService.js';
import {
  buildPaginationMeta,
  EmployeeIdParamSchema,
  fromPrismaEnum,
  NotificationIdParamSchema,
  PaginationQuerySchema,
  serializeEmployeeSelfProfile,
  serializeNotification,
  toIsoDate,
  toNum,
  UuidParamSchema,
  uuidSchema,
} from '../../utils/dto.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildSafeCsv, escapeHtml, sendSafeExport, validateExportFormat } from '../../utils/exportSecurity.js';

const PAYROLL_TRANSITIONS: Record<string, string[]> = {
  Draft: ['Calculated'],
  Calculated: ['Under Review'],
  'Under Review': ['Approved'],
  Approved: ['Payment Processing'],
  'Payment Processing': ['Paid'],
  Paid: [],
};

const CreatePayrollCycleSchema = z.object({
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2020).max(2100),
});

const UpdateSalarySchema = z.object({
  basicSalary: z.coerce.number().min(0),
  hra: z.coerce.number().min(0).optional().default(0),
  otherAllowances: z.coerce.number().min(0).optional().default(0),
  standardDeductions: z.coerce.number().min(0).optional().default(0),
  taxRatePercent: z.coerce.number().min(0).max(100).optional().default(10),
  bonusAnnual: z.coerce.number().min(0).optional().default(0),
  revisionNote: z.string().trim().max(500).optional().default('Updated by Finance'),
});

const ReviewExpenseSchema = z.object({
  decision: z.enum(['Under Review', 'Approved', 'Rejected', 'Paid']).default('Approved'),
  rejectionReason: z.string().trim().max(500).optional().default(''),
});

const CreatePaymentSchema = z.object({
  paymentType: z.string().trim().min(2).max(60).optional().default('Vendor Payout'),
  payeeName: z.string().trim().min(2).max(160),
  amountUsd: z.coerce.number().positive(),
  relatedEntityId: uuidSchema.optional(),
});

const UpdateBudgetSchema = z.object({
  annualBudgetUsd: z.coerce.number().min(0),
});

const ReviewBudgetRequestSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']).default('Approved'),
});

const CreateVendorSchema = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().max(80).optional().default('Operations'),
  contactEmail: z.string().trim().email(),
  taxId: z.string().trim().max(60).optional().default(''),
});

const CreateInvoiceSchema = z.object({
  invoiceType: z.enum(['Vendor', 'Customer']).default('Customer'),
  partyName: z.string().trim().min(2).max(160),
  subtotalUsd: z.coerce.number().positive(),
  taxUsd: z.coerce.number().min(0).optional().default(0),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vendorId: uuidSchema.optional(),
});

export function createFinanceRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('FINANCE'));

  router.get('/overview', requirePermission('payroll.read', 'report.view'), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const today = new Date().toISOString().slice(0, 10);
      const monthPrefix = today.slice(0, 7);
      const monthStart = new Date(`${monthPrefix}-01T00:00:00Z`);

      const [
        profile,
        revEntries,
        custInvoices,
        vendorInvoices,
        empExpenses,
        monthlyExpenses,
        deptBudgets,
        pendingPayments,
        completedPayments,
        pendingPayroll,
        completedPayroll,
        outstandingInvoices,
        transactionsCount,
        upcomingObligations,
        notifications,
      ] = await Promise.all([
        prisma.employee.findUnique({ where: { id: empId }, include: { department: { select: { name: true, code: true } } } }),
        prisma.financeRevenueEntry.aggregate({ _sum: { amountUsd: true } }),
        prisma.financeInvoice.aggregate({ where: { invoiceType: 'Customer', status: 'Paid' }, _sum: { totalUsd: true } }),
        prisma.financeInvoice.aggregate({ where: { invoiceType: 'Vendor', status: 'Paid' }, _sum: { totalUsd: true } }),
        prisma.expense.aggregate({ where: { status: { in: ['APPROVED', 'PAID'] } }, _sum: { amount: true } }),
        prisma.expense.aggregate({ where: { status: { in: ['APPROVED', 'PAID'] }, expenseDate: { gte: monthStart } }, _sum: { amount: true } }),
        prisma.departmentDetail.findMany({ include: { department: { select: { name: true } } } }),
        prisma.financePayment.count({ where: { status: 'Pending Confirmation' } }),
        prisma.financePayment.count({ where: { status: 'Completed' } }),
        prisma.financePayrollCycle.count({ where: { status: { not: 'Paid' } } }),
        prisma.financePayrollCycle.count({ where: { status: 'Paid' } }),
        prisma.financeInvoice.count({ where: { status: { in: ['Unpaid', 'Overdue'] } } }),
        prisma.financePayment.count(),
        prisma.financeTaxCompliance.count({ where: { status: { not: 'Filed' } } }),
        prisma.notification.findMany({ where: { employeeId: empId }, orderBy: { createdAt: 'desc' }, take: 8 }),
      ]);

      const totalRevenue = toNum(revEntries._sum.amountUsd) + toNum(custInvoices._sum.totalUsd);
      const totalExpenses = toNum(empExpenses._sum.amount) + toNum(vendorInvoices._sum.totalUsd);
      const totalAnnualBudget = deptBudgets.reduce((s, b) => s + toNum(b.annualBudgetUsd), 0);
      const totalUtilizedBudget = deptBudgets.reduce((s, b) => s + toNum(b.utilizedBudgetUsd), 0);
      const availableBudget = Math.max(0, totalAnnualBudget - totalUtilizedBudget);
      const budgetUtilizationPct = totalAnnualBudget > 0 ? Math.round((totalUtilizedBudget / totalAnnualBudget) * 100) : 0;

      res.json({
        profile: profile ? { ...serializeEmployeeSelfProfile(profile), currentDate: today } : null,
        summaryCards: {
          totalRevenue,
          totalExpenses,
          availableBudget,
          monthlyExpenses: toNum(monthlyExpenses._sum.amount),
          pendingPayments,
          completedPayments,
          pendingSalaryProcessing: pendingPayroll,
          payrollCompleted: completedPayroll,
          outstandingInvoices,
          budgetUtilizationPct,
          financialTransactions: transactionsCount,
          upcomingObligations: upcomingObligations + outstandingInvoices,
        },
        deptBudgets: deptBudgets.map((b) => ({
          department_id: b.departmentId,
          name: b.department.name,
          annual_budget_usd: toNum(b.annualBudgetUsd),
          utilized_budget_usd: toNum(b.utilizedBudgetUsd),
        })),
        notifications: notifications.map(serializeNotification),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payroll', requirePermission('payroll.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [cycles, salaries, records, hrCoordRequests, employees] = await Promise.all([
        prisma.financePayrollCycle.findMany({ orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }], take: limit }),
        prisma.financeSalaryStructure.findMany({
          include: { employee: { include: { department: { select: { name: true } } } } },
          orderBy: { employee: { fullName: 'asc' } },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.payrollRecord.findMany({
          include: { employee: { select: { fullName: true, employeeCode: true } } },
          orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }],
          take: limit,
        }),
        prisma.salaryCoordinationRequest.findMany({
          include: { employee: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
        prisma.employee.findMany({ orderBy: { fullName: 'asc' }, select: { id: true, employeeCode: true, fullName: true } }),
      ]);

      res.json({
        cycles: cycles.map((c) => ({
          ...c,
          cycle_code: c.cycleCode,
          pay_month: c.payMonth,
          pay_year: c.payYear,
          total_gross_usd: toNum(c.totalGrossUsd),
          total_net_usd: toNum(c.totalNetUsd),
          approved_by: c.approvedBy,
          payment_reference: c.paymentReference,
        })),
        salaries: salaries.map((s) => ({
          employee_id: s.employeeId,
          employee_code: s.employee.employeeCode,
          full_name: s.employee.fullName,
          designation: s.employee.designation,
          department_name: s.employee.department.name,
          basic_salary: toNum(s.basicSalary),
          hra: toNum(s.hra),
          other_allowances: toNum(s.otherAllowances),
          standard_deductions: toNum(s.standardDeductions),
          tax_rate_percent: toNum(s.taxRatePercent),
          bonus_annual: toNum(s.bonusAnnual),
          effective_date: s.effectiveDate,
          revision_note: s.revisionNote,
        })),
        records: records.map((r) => ({
          id: r.id,
          employee_id: r.employeeId,
          full_name: r.employee.fullName,
          employee_code: r.employee.employeeCode,
          pay_month: r.payMonth,
          pay_year: r.payYear,
          net_salary: toNum(r.netSalary),
          payment_status: r.paymentStatus,
          payment_date: r.paymentDate,
          payslip_number: r.payslipNumber,
        })),
        hrCoordRequests: hrCoordRequests.map((reqRow) => ({
          id: reqRow.id,
          employee_id: reqRow.employeeId,
          employee_name: reqRow.employee.fullName,
          change_type: reqRow.changeType,
          proposed_amount: toNum(reqRow.proposedAmount),
          effective_date: reqRow.effectiveDate,
          justification: reqRow.justification,
          finance_status: reqRow.financeStatus,
        })),
        employees: employees.map((e) => ({ id: e.id, employee_code: e.employeeCode, full_name: e.fullName })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payroll/cycles', requirePermission('payroll.manage'), validateBody(CreatePayrollCycleSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { payMonth, payYear } = req.body as z.infer<typeof CreatePayrollCycleSchema>;

      const existing = await prisma.financePayrollCycle.findUnique({
        where: { payMonth_payYear: { payMonth, payYear } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictError(`Payroll cycle for ${payMonth}/${payYear} already exists (duplicate prevented).`);
      }

      const structures = await prisma.financeSalaryStructure.findMany();
      const totals = structures.reduce(
        (acc, s) => {
          const gross = toNum(s.basicSalary) + toNum(s.hra) + toNum(s.otherAllowances);
          const tax = Number(((gross * toNum(s.taxRatePercent)) / 100).toFixed(2));
          const net = Number((gross - toNum(s.standardDeductions) - tax).toFixed(2));
          acc.gross += gross;
          acc.net += net;
          return acc;
        },
        { gross: 0, net: 0 },
      );

      const cycleCode = `PAY-${payYear}-${String(payMonth).padStart(2, '0')}`;
      const cycle = await prisma.$transaction(async (tx) => {
        const created = await tx.financePayrollCycle.create({
          data: {
            cycleCode,
            payMonth,
            payYear,
            status: 'Calculated',
            totalGrossUsd: totals.gross,
            totalNetUsd: totals.net,
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: 'FIN_PAYROLL_CYCLE_CREATED',
          entityType: 'finance_payroll_cycle',
          entityId: created.id,
          details: { cycleCode, payMonth, payYear },
          ipAddress: req.ip,
        });
        return created;
      });

      res.status(201).json({ cycle });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/payroll/cycles/:id/advance', requirePermission('payroll.manage'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const empId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const targetStatus = req.body?.status ? String(req.body.status).trim() : undefined;

      const cycle = await prisma.financePayrollCycle.findUnique({ where: { id } });
      if (!cycle) {
        throw new NotFoundError('Payroll cycle not found.');
      }

      const allowed = PAYROLL_TRANSITIONS[cycle.status] ?? [];
      const nextStatus = targetStatus ?? allowed[0];
      if (!nextStatus || !allowed.includes(nextStatus)) {
        throw new ValidationError(`Invalid payroll workflow transition from ${cycle.status}. Allowed: ${allowed.join(', ') || 'None'}.`);
      }

      const updated = await prisma.$transaction(async (tx) => {
        const paymentRef = nextStatus === 'Paid' ? `BGG-PAY-${cycle.cycleCode}-${Date.now().toString().slice(-4)}` : cycle.paymentReference;
        const nextCycle = await tx.financePayrollCycle.update({
          where: { id },
          data: {
            status: nextStatus,
            approvedBy: nextStatus === 'Approved' ? req.userAuth!.fullName : cycle.approvedBy,
            paymentReference: paymentRef,
          },
        });

        if (nextStatus === 'Paid') {
          const structures = await tx.financeSalaryStructure.findMany({ include: { employee: { select: { fullName: true } } } });
          const today = new Date().toISOString().slice(0, 10);
          for (const s of structures) {
            const gross = toNum(s.basicSalary) + toNum(s.hra) + toNum(s.otherAllowances);
            const tax = Number(((gross * toNum(s.taxRatePercent)) / 100).toFixed(2));
            const net = Number((gross - toNum(s.standardDeductions) - tax).toFixed(2));
            const payslipNum = `PSL-${cycle.payYear}-${String(cycle.payMonth).padStart(2, '0')}-${s.employeeId.slice(0, 6).toUpperCase()}`;

            await tx.payrollRecord.upsert({
              where: { employeeId_payMonth_payYear: { employeeId: s.employeeId, payMonth: cycle.payMonth, payYear: cycle.payYear } },
              create: {
                employeeId: s.employeeId,
                payMonth: cycle.payMonth,
                payYear: cycle.payYear,
                basicSalary: s.basicSalary,
                hra: s.hra,
                otherAllowances: s.otherAllowances,
                incentives: 0,
                deductions: s.standardDeductions,
                taxDeducted: tax,
                netSalary: net,
                paymentDate: today,
                paymentStatus: 'Paid',
                payslipNumber: payslipNum,
                revisionNote: `Disbursed via ${cycle.cycleCode}`,
              },
              update: {
                paymentStatus: 'Paid',
                paymentDate: today,
                revisionNote: `Disbursed via ${cycle.cycleCode}`,
              },
            });
          }

          await tx.financePayment.create({
            data: {
              paymentRef: `PMT-${cycle.cycleCode}`,
              paymentType: 'Payroll Batch',
              payeeName: `All Employees (${cycle.cycleCode})`,
              relatedEntityId: id,
              amountUsd: cycle.totalNetUsd,
              status: 'Completed',
              confirmedBy: req.userAuth!.fullName,
              paymentDate: today,
            },
          });
        }

        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: empId,
          action: `FIN_PAYROLL_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
          entityType: 'finance_payroll_cycle',
          entityId: id,
          details: { from: cycle.status, to: nextStatus },
          ipAddress: req.ip,
        });

        return nextCycle;
      });

      res.json({ cycle: updated });
    } catch (err) {
      next(err);
    }
  });

  router.put('/salaries/:employeeId', requirePermission('payroll.manage'), validateParams(EmployeeIdParamSchema), validateBody(UpdateSalarySchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { employeeId } = req.params as z.infer<typeof EmployeeIdParamSchema>;
      const body = req.body as z.infer<typeof UpdateSalarySchema>;

      const target = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
      if (!target) {
        throw new NotFoundError('Employee not found.');
      }

      const salary = await prisma.$transaction(async (tx) => {
        const upserted = await tx.financeSalaryStructure.upsert({
          where: { employeeId },
          create: {
            employeeId,
            basicSalary: body.basicSalary,
            hra: body.hra,
            otherAllowances: body.otherAllowances,
            standardDeductions: body.standardDeductions,
            taxRatePercent: body.taxRatePercent,
            bonusAnnual: body.bonusAnnual,
            effectiveDate: new Date().toISOString().slice(0, 10),
            revisionNote: body.revisionNote,
          },
          update: {
            basicSalary: body.basicSalary,
            hra: body.hra,
            otherAllowances: body.otherAllowances,
            standardDeductions: body.standardDeductions,
            taxRatePercent: body.taxRatePercent,
            bonusAnnual: body.bonusAnnual,
            effectiveDate: new Date().toISOString().slice(0, 10),
            revisionNote: body.revisionNote,
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: 'FIN_SALARY_UPDATED',
          entityType: 'finance_salary_structure',
          entityId: employeeId,
          details: { basicSalary: body.basicSalary },
          ipAddress: req.ip,
        });
        return upserted;
      });

      res.json({ salary });
    } catch (err) {
      next(err);
    }
  });

  router.get('/expenses', requirePermission('expense.manage'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [total, expenses] = await Promise.all([
        prisma.expense.count(),
        prisma.expense.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: { employee: { include: { department: { select: { name: true } } } } },
        }),
      ]);

      res.json({
        expenses: expenses.map((ex) => ({
          id: ex.id,
          employee_id: ex.employeeId,
          employee_name: ex.employee.fullName,
          employee_code: ex.employee.employeeCode,
          department_name: ex.employee.department.name,
          category: ex.category,
          amount: toNum(ex.amount),
          currency: ex.currency,
          description: ex.description,
          expense_date: toIsoDate(ex.expenseDate),
          status: fromPrismaEnum(ex.status),
          rejection_reason: ex.rejectionReason,
        })),
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/expenses/:id/review', requirePermission('expense.manage'), validateParams(UuidParamSchema), validateBody(ReviewExpenseSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { decision, rejectionReason } = req.body as z.infer<typeof ReviewExpenseSchema>;

      const existing = await prisma.expense.findUnique({ where: { id }, include: { employee: { select: { fullName: true } } } });
      if (!existing) {
        throw new NotFoundError('Expense claim not found.');
      }
      if (existing.status === 'PAID') {
        throw new ConflictError('Expense reimbursement has already been completed.');
      }

      const nextStatus = decision.toUpperCase().replace(/\s+/g, '_') as 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PAID';
      const today = new Date().toISOString().slice(0, 10);

      const updated = await prisma.$transaction(async (tx) => {
        const exp = await tx.expense.update({
          where: { id },
          data: {
            status: nextStatus,
            approvedBy: nextStatus === 'REJECTED' ? existing.approvedBy : req.userAuth!.fullName,
            rejectionReason: nextStatus === 'REJECTED' ? rejectionReason : '',
            reimbursementDate: nextStatus === 'PAID' ? new Date() : existing.reimbursementDate,
          },
        });
        if (nextStatus === 'PAID') {
          await tx.financePayment.create({
            data: {
              paymentRef: `PMT-EXP-${id.slice(0, 8).toUpperCase()}`,
              paymentType: 'Expense Reimbursement',
              payeeName: existing.employee.fullName,
              relatedEntityId: id,
              amountUsd: existing.amount,
              status: 'Completed',
              confirmedBy: req.userAuth!.fullName,
              paymentDate: today,
            },
          });
        }
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: `FIN_EXPENSE_${nextStatus}`,
          entityType: 'expense',
          entityId: id,
          details: { decision, rejectionReason },
          ipAddress: req.ip,
        });
        return exp;
      });

      res.json({ expense: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payments', requirePermission('payroll.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [total, payments] = await Promise.all([
        prisma.financePayment.count(),
        prisma.financePayment.findMany({ skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
      ]);
      res.json({
        payments: payments.map((p) => ({
          id: p.id,
          payment_ref: p.paymentRef,
          payment_type: p.paymentType,
          payee_name: p.payeeName,
          amount_usd: toNum(p.amountUsd),
          status: p.status,
          confirmed_by: p.confirmedBy,
          payment_date: p.paymentDate,
        })),
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments', requirePermission('payroll.manage'), validateBody(CreatePaymentSchema), async (req, res, next) => {
    try {
      const actorEmpId = requireEmployeeId(req);
      const body = req.body as z.infer<typeof CreatePaymentSchema>;
      const ref = `PMT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const today = new Date().toISOString().slice(0, 10);

      const payment = await prisma.$transaction(async (tx) => {
        const created = await tx.financePayment.create({
          data: {
            paymentRef: ref,
            paymentType: body.paymentType,
            payeeName: body.payeeName,
            relatedEntityId: body.relatedEntityId ?? null,
            amountUsd: body.amountUsd,
            status: 'Completed',
            confirmedBy: req.userAuth!.fullName,
            paymentDate: today,
          },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: actorEmpId,
          action: 'FIN_PAYMENT_EXECUTED',
          entityType: 'finance_payment',
          entityId: created.id,
          details: { ref, amountUsd: body.amountUsd },
          ipAddress: req.ip,
        });
        return created;
      });
      res.status(201).json({ payment });
    } catch (err) {
      next(err);
    }
  });

  router.get('/budgets', requirePermission('payroll.read'), async (_req, res, next) => {
    try {
      const [departments, requests] = await Promise.all([
        prisma.department.findMany({ include: { departmentDetail: true }, orderBy: { name: 'asc' } }),
        prisma.departmentBudgetRequest.findMany({
          include: { department: { select: { name: true } }, manager: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      res.json({
        departments: departments.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
          annual_budget_usd: toNum(d.departmentDetail?.annualBudgetUsd),
          utilized_budget_usd: toNum(d.departmentDetail?.utilizedBudgetUsd),
        })),
        requests: requests.map((r) => ({
          ...r,
          department_name: r.department.name,
          manager_name: r.manager.fullName,
          amount_usd: toNum(r.amountUsd),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/budgets/:departmentId', requirePermission('payroll.manage'), validateParams(z.object({ departmentId: uuidSchema })), validateBody(UpdateBudgetSchema), async (req, res, next) => {
    try {
      const { departmentId } = req.params as { departmentId: string };
      const { annualBudgetUsd } = req.body as z.infer<typeof UpdateBudgetSchema>;
      const dept = await prisma.department.findUnique({ where: { id: departmentId }, select: { id: true } });
      if (!dept) {
        throw new NotFoundError('Department not found.');
      }
      await prisma.departmentDetail.upsert({
        where: { departmentId },
        create: { departmentId, annualBudgetUsd, utilizedBudgetUsd: 0, status: 'Active' },
        update: { annualBudgetUsd },
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/budgets/requests/:id/review', requirePermission('payroll.manage'), validateParams(UuidParamSchema), validateBody(ReviewBudgetRequestSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const { decision } = req.body as z.infer<typeof ReviewBudgetRequestSchema>;
      const reqRow = await prisma.departmentBudgetRequest.findUnique({ where: { id } });
      if (!reqRow) {
        throw new NotFoundError('Budget request not found.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const resRow = await tx.departmentBudgetRequest.update({ where: { id }, data: { status: decision } });
        if (decision === 'Approved') {
          await tx.departmentDetail.updateMany({
            where: { departmentId: reqRow.departmentId },
            data: { annualBudgetUsd: { increment: reqRow.amountUsd } },
          });
        }
        return resRow;
      });
      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/invoices-vendors', requirePermission('report.view'), async (_req, res, next) => {
    try {
      const [vendors, invoices, taxCompliance] = await Promise.all([
        prisma.financeVendor.findMany({ orderBy: { name: 'asc' } }),
        prisma.financeInvoice.findMany({ orderBy: { issueDate: 'desc' } }),
        prisma.financeTaxCompliance.findMany({ orderBy: { dueDate: 'asc' } }),
      ]);
      res.json({
        vendors,
        invoices: invoices.map((i) => ({ ...i, subtotal_usd: toNum(i.subtotalUsd), tax_usd: toNum(i.taxUsd), total_usd: toNum(i.totalUsd) })),
        taxCompliance: taxCompliance.map((t) => ({ ...t, estimated_amount_usd: toNum(t.estimatedAmountUsd) })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/vendors', requirePermission('expense.manage'), validateBody(CreateVendorSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateVendorSchema>;
      const vendorCode = `VND-${crypto.randomInt(100, 9999)}`;
      const vendor = await prisma.financeVendor.create({
        data: { vendorCode, name: body.name, category: body.category, contactEmail: body.contactEmail, taxId: body.taxId, status: 'Active' },
      });
      res.status(201).json({ vendor });
    } catch (err) {
      next(err);
    }
  });

  router.post('/invoices', requirePermission('expense.manage'), validateBody(CreateInvoiceSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof CreateInvoiceSchema>;
      const invoiceNumber = `INV-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const invoice = await prisma.financeInvoice.create({
        data: {
          invoiceNumber,
          invoiceType: body.invoiceType,
          partyName: body.partyName,
          vendorId: body.vendorId ?? null,
          issueDate: new Date().toISOString().slice(0, 10),
          dueDate: body.dueDate,
          subtotalUsd: body.subtotalUsd,
          taxUsd: body.taxUsd,
          totalUsd: body.subtotalUsd + body.taxUsd,
          status: 'Unpaid',
        },
      });
      res.status(201).json({ invoice });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/export', requirePermission('report.view'), async (req, res, next) => {
    try {
      const kind = String(req.query.kind ?? 'Monthly Financial Report');
      const format = validateExportFormat(req.query.format ?? 'csv');
      const payments = await prisma.financePayment.findMany({ orderBy: { paymentDate: 'desc' } });

      if (format === 'html') {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(kind)}</title>
          <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
          <body><h1>BRIGHT GRID GLOBAL — ${escapeHtml(kind)}</h1>
          <p>Generated by Finance: ${escapeHtml(req.userAuth!.fullName)}</p>
          <table><tr><th>Ref</th><th>Type</th><th>Payee</th><th>Amount (USD)</th><th>Status</th><th>Date</th></tr>
          ${payments.map((p) => `<tr><td>${escapeHtml(p.paymentRef)}</td><td>${escapeHtml(p.paymentType)}</td><td>${escapeHtml(p.payeeName)}</td><td>$${toNum(p.amountUsd).toFixed(2)}</td><td>${escapeHtml(p.status)}</td><td>${escapeHtml(p.paymentDate)}</td></tr>`).join('')}
          </table></body></html>`;
        sendSafeExport(res, { format: 'html', filenameBase: 'bgg-finance-report', content: html });
        return;
      }

      const csv = buildSafeCsv(
        ['Reference', 'Type', 'Payee', 'AmountUSD', 'Status', 'Date'],
        payments.map((p) => [p.paymentRef, p.paymentType, p.payeeName, toNum(p.amountUsd), p.status, p.paymentDate]),
      );
      sendSafeExport(res, { format: 'csv', filenameBase: 'bgg-finance-report', content: csv });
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
