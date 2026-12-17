import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { hashJwtToken, type DbSessionWithAuthGraph } from '../src/middleware/auth.js';

const TEST_ENV = loadEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  DATABASE_URL: 'postgresql://user:pass@localhost:6543/postgres?pgbouncer=true',
  DIRECT_URL: 'postgresql://user:pass@localhost:5432/postgres',
  JWT_SECRET: 'phase2b-dashboard-test-secret-over-32-chars',
  JWT_EXPIRES_IN: '12h',
  COOKIE_NAME: 'bgg_v1_session',
  COOKIE_SECURE: 'false',
  CORS_ORIGIN: 'http://localhost:5173',
});

const IDS = {
  deptEng: '11111111-1111-4111-8111-111111111101',
  deptHr: '11111111-1111-4111-8111-111111111102',
  teamEng: '22222222-2222-4222-8222-222222222201',
  userCeo: '33333333-3333-4333-8333-333333333301',
  userHr: '33333333-3333-4333-8333-333333333302',
  userFin: '33333333-3333-4333-8333-333333333303',
  userPdo: '33333333-3333-4333-8333-333333333304',
  userMgr: '33333333-3333-4333-8333-333333333305',
  userTl: '33333333-3333-4333-8333-333333333306',
  userEmp: '33333333-3333-4333-8333-333333333307',
  userOtherEmp: '33333333-3333-4333-8333-333333333308',
  userAdmin: '33333333-3333-4333-8333-333333333309',
  empCeo: '44444444-4444-4444-8444-444444444401',
  empHr: '44444444-4444-4444-8444-444444444402',
  empFin: '44444444-4444-4444-8444-444444444403',
  empPdo: '44444444-4444-4444-8444-444444444404',
  empMgr: '44444444-4444-4444-8444-444444444405',
  empTl: '44444444-4444-4444-8444-444444444406',
  emp1: '44444444-4444-4444-8444-444444444407',
  empOutside: '44444444-4444-4444-8444-444444444408',
  empAdmin: '44444444-4444-4444-8444-444444444409',
  proj1: '55555555-5555-4555-8555-555555555501',
  otherPayslip: '66666666-6666-4666-8666-666666666601',
  otherPersonalDoc: '77777777-7777-4777-8777-777777777701',
  unownedMeeting: '88888888-8888-4888-8888-888888888801',
};

const ROLE_PERMS: Record<string, { isPrivileged: boolean; perms: string[]; userId: string; empId: string; deptId: string }> = {
  ADMIN: {
    isPrivileged: true,
    perms: [
      'employee.create', 'employee.read', 'employee.update', 'employee.deactivate',
      'role.assign', 'attendance.read', 'attendance.update', 'leave.create', 'leave.approve',
      'task.create', 'task.assign', 'task.update', 'payroll.read', 'payroll.manage',
      'expense.manage', 'project.manage', 'report.view', 'audit.read', 'system.manage',
    ],
    userId: IDS.userAdmin,
    empId: IDS.empAdmin,
    deptId: IDS.deptEng,
  },
  CEO: {
    isPrivileged: true,
    perms: ['employee.read', 'attendance.read', 'leave.approve', 'project.manage', 'payroll.read', 'report.view', 'audit.read'],
    userId: IDS.userCeo,
    empId: IDS.empCeo,
    deptId: IDS.deptEng,
  },
  HR: {
    isPrivileged: false,
    perms: ['employee.create', 'employee.read', 'employee.update', 'attendance.read', 'leave.create', 'leave.approve', 'report.view'],
    userId: IDS.userHr,
    empId: IDS.empHr,
    deptId: IDS.deptHr,
  },
  FINANCE: {
    isPrivileged: false,
    perms: ['employee.read', 'payroll.read', 'payroll.manage', 'expense.manage', 'report.view'],
    userId: IDS.userFin,
    empId: IDS.empFin,
    deptId: IDS.deptEng,
  },
  PDO: {
    isPrivileged: false,
    perms: ['project.manage', 'task.create', 'task.assign', 'task.update', 'report.view'],
    userId: IDS.userPdo,
    empId: IDS.empPdo,
    deptId: IDS.deptEng,
  },
  MANAGER: {
    isPrivileged: false,
    perms: ['employee.read', 'attendance.read', 'leave.approve', 'task.create', 'task.assign', 'task.update', 'project.manage', 'report.view'],
    userId: IDS.userMgr,
    empId: IDS.empMgr,
    deptId: IDS.deptEng,
  },
  TEAM_LEADER: {
    isPrivileged: false,
    perms: ['employee.read', 'attendance.read', 'task.create', 'task.assign', 'task.update', 'report.view'],
    userId: IDS.userTl,
    empId: IDS.empTl,
    deptId: IDS.deptEng,
  },
  EMPLOYEE: {
    isPrivileged: false,
    perms: ['attendance.update', 'leave.create', 'task.update'],
    userId: IDS.userEmp,
    empId: IDS.emp1,
    deptId: IDS.deptEng,
  },
};

function makeEmptyModelProxy(overrides: Record<string, any> = {}) {
  return new Proxy(overrides, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'findMany') return async () => [];
      if (prop === 'findUnique' || prop === 'findFirst') return async () => null;
      if (prop === 'count') return async () => 0;
      if (prop === 'aggregate') return async () => ({ _sum: { amountUsd: 0, totalUsd: 0, amount: 0 } });
      if (prop === 'updateMany') return async () => ({ count: 0 });
      return async () => ({});
    },
  });
}

function makeDashboardMockPrisma(opts: { managerCanViewBudget?: boolean } = {}) {
  const sessions = new Map<string, DbSessionWithAuthGraph>();

  const issueCookie = (roleName: keyof typeof ROLE_PERMS) => {
    const meta = ROLE_PERMS[roleName];
    const sid = `99999999-9999-4999-8999-99999999990${Object.keys(ROLE_PERMS).indexOf(roleName) + 1}`;
    const token = jwt.sign({ sub: meta.userId, sessionId: sid, email: `${roleName.toLowerCase()}@bgg.com` }, TEST_ENV.JWT_SECRET);
    sessions.set(sid, {
      id: sid,
      userId: meta.userId,
      tokenHash: hashJwtToken(token),
      expiresAt: new Date(Date.now() + 3600_000),
      revokedAt: null,
      user: {
        id: meta.userId,
        email: `${roleName.toLowerCase()}@bgg.com`,
        role: roleName.toLowerCase(),
        isActive: true,
        status: 'ACTIVE',
        mfaEnabled: false,
        employee: {
          id: meta.empId,
          employeeCode: `BGG-${roleName}`,
          fullName: `${roleName} User`,
          departmentId: meta.deptId,
        },
        userRoles: [
          {
            role: {
              name: roleName,
              isPrivileged: meta.isPrivileged,
              rolePermissions: meta.perms.map((permissionKey) => ({ permission: { permissionKey } })),
            },
          },
        ],
      },
    });
    return `${TEST_ENV.COOKIE_NAME}=${token}`;
  };

  const sampleEmpProfile = {
    id: IDS.emp1,
    employeeCode: 'BGG-0001',
    fullName: 'Alex Morgan',
    avatarUrl: '',
    dob: '1992-05-10',
    phone: '+1-555-0101',
    personalEmail: 'alex.p@example.com',
    workEmail: 'alex.morgan@bgg.com',
    address: '100 Grid Way',
    emergencyContactName: 'Sam Morgan',
    emergencyContactPhone: '+1-555-0199',
    emergencyContactRelation: 'Sibling',
    departmentId: IDS.deptEng,
    designation: 'Senior Engineer',
    employmentType: 'Full-Time',
    joiningDate: new Date('2024-01-15T00:00:00Z'),
    reportingManagerName: 'Manager User',
    workLocation: 'HQ',
    grade: 'L4',
    employmentStatus: 'ACTIVE',
    workExperienceYears: 5,
    privacyShowPhone: false,
    privacyShowEmail: true,
    department: { name: 'Engineering & AI Platform', code: 'ENG' },
  };

  const basePrisma: Record<string, any> = {
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(basePrisma),
    session: makeEmptyModelProxy({
      findUnique: async (args: any) => sessions.get(args?.where?.id) ?? null,
    }),
    user: makeEmptyModelProxy({
      findUnique: async () => ({ id: IDS.userEmp, email: 'emp@bgg.com', isActive: true, status: 'ACTIVE' }),
    }),
    role: makeEmptyModelProxy({
      findUnique: async () => ({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'EMPLOYEE', isPrivileged: false }),
    }),
    permission: makeEmptyModelProxy(),
    rolePermission: makeEmptyModelProxy(),
    userRole: makeEmptyModelProxy({
      upsert: async () => ({}),
    }),
    loginHistory: makeEmptyModelProxy(),
    auditLog: makeEmptyModelProxy({ create: async () => ({}) }),
    employee: makeEmptyModelProxy({
      findUnique: async (args: any) => {
        if (args?.where?.id === IDS.empCeo) {
          return {
            ...sampleEmpProfile,
            id: IDS.empCeo,
            fullName: 'CEO User',
            user: { userRoles: [{ role: { name: 'CEO', isPrivileged: true } }] },
          };
        }
        return { ...sampleEmpProfile, id: args?.where?.id ?? IDS.emp1 };
      },
      findMany: async () => [sampleEmpProfile],
      count: async () => 1,
    }),
    department: makeEmptyModelProxy({
      findMany: async () => [
        {
          id: IDS.deptEng,
          code: 'ENG',
          name: 'Engineering & AI Platform',
          headName: 'Manager User',
          departmentDetail: { annualBudgetUsd: 500000, utilizedBudgetUsd: 120000, mission: 'AI', status: 'Active' },
          employees: [{ id: IDS.emp1 }],
          _count: { employees: 1, projects: 1 },
        },
      ],
      count: async () => 1,
    }),
    managerDepartment: makeEmptyModelProxy({
      findMany: async () => [
        {
          departmentId: IDS.deptEng,
          canCreateProjects: true,
          canApproveLeaves: true,
          canApproveAttendanceCorrection: true,
          canViewProjectBudgets: opts.managerCanViewBudget ?? true,
          department: { id: IDS.deptEng, name: 'Engineering & AI Platform', code: 'ENG', headName: 'Manager User' },
        },
      ],
    }),
    team: makeEmptyModelProxy({
      findMany: async () => [
        {
          id: IDS.teamEng,
          teamCode: 'TEAM-ENG-1',
          name: 'Platform Core',
          departmentId: IDS.deptEng,
          leaderEmployeeId: IDS.empTl,
          description: 'Core team',
          canApproveAttendanceCorrections: true,
          canApproveLeaves: false,
          createdAt: new Date(),
          department: { name: 'Engineering & AI Platform' },
          members: [{ employeeId: IDS.emp1 }],
        },
      ],
    }),
    payrollRecord: makeEmptyModelProxy({
      findUnique: async (args: any) => {
        if (args?.where?.id === IDS.otherPayslip) {
          return {
            id: IDS.otherPayslip,
            employeeId: IDS.empOutside,
            payMonth: 11,
            payYear: 2026,
            basicSalary: 5000,
            hra: 1000,
            otherAllowances: 500,
            deductions: 200,
            taxDeducted: 500,
            netSalary: 5800,
            payslipNumber: 'PSL-OTHER-01',
            employee: { fullName: 'Other User', employeeCode: 'BGG-9999', designation: 'VP' },
          };
        }
        return null;
      },
    }),
    document: makeEmptyModelProxy({
      findUnique: async (args: any) => {
        if (args?.where?.id === IDS.otherPersonalDoc) {
          return {
            id: IDS.otherPersonalDoc,
            employeeId: IDS.empOutside,
            title: 'Private Contract',
            scope: 'Personal',
            category: 'Contract',
            fileName: 'contract.pdf',
            version: '1.0',
          };
        }
        return null;
      },
    }),
    meeting: makeEmptyModelProxy({
      findFirst: async () => null,
    }),
    message: makeEmptyModelProxy({
      findMany: async (args: any) => {
        // Assert query no longer has channelName: 'Engineering'
        const serialized = JSON.stringify(args?.where ?? {});
        if (serialized.includes('Engineering')) {
          throw new Error('Legacy Engineering channel leak detected in Prisma query');
        }
        return [];
      },
    }),
  };

  const prisma = new Proxy(basePrisma, {
    has() {
      return true;
    },
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return makeEmptyModelProxy();
    },
  });

  return { prisma, issueCookie };
}

describe('Phase 2B Seven Role Dashboards + Admin APIs, RBAC & Isolation Tests', () => {
  it('enforces authentication (401) across all 8 portals', async () => {
    const { prisma } = makeDashboardMockPrisma();
    const app = createApp({ env: TEST_ENV, prisma: prisma as any });

    for (const path of [
      '/api/ceo/overview',
      '/api/hr/overview',
      '/api/finance/overview',
      '/api/pdo/overview',
      '/api/manager/overview',
      '/api/team-leader/overview',
      '/api/employee/overview',
      '/api/admin/overview',
    ]) {
      const res = await request(app).get(path);
      expect(res.status, `Expected 401 on ${path}`).toBe(401);
    }
  });

  it('serves overview endpoints (200) for all 8 authorized roles with empty-state resilience and expected response keys', async () => {
    const { prisma, issueCookie } = makeDashboardMockPrisma();
    const app = createApp({ env: TEST_ENV, prisma: prisma as any });

    const ceoRes = await request(app).get('/api/ceo/overview?range=month').set('Cookie', issueCookie('CEO'));
    expect(ceoRes.status).toBe(200);
    expect(ceoRes.body.summaryCards).toBeDefined();
    expect(ceoRes.body.deptAnalytics).toHaveLength(1);

    const hrRes = await request(app).get('/api/hr/overview').set('Cookie', issueCookie('HR'));
    expect(hrRes.status).toBe(200);
    expect(hrRes.body.summaryCards.totalEmployees).toBe(1);

    const finRes = await request(app).get('/api/finance/overview').set('Cookie', issueCookie('FINANCE'));
    expect(finRes.status).toBe(200);
    expect(finRes.body.summaryCards).toBeDefined();

    const pdoRes = await request(app).get('/api/pdo/overview').set('Cookie', issueCookie('PDO'));
    expect(pdoRes.status).toBe(200);
    expect(pdoRes.body.summaryCards.totalAssignedProjects).toBe(0);

    const mgrRes = await request(app).get('/api/manager/overview?range=week').set('Cookie', issueCookie('MANAGER'));
    expect(mgrRes.status).toBe(200);
    expect(mgrRes.body.permissions.canViewProjectBudgets).toBe(true);

    const tlRes = await request(app).get('/api/team-leader/overview').set('Cookie', issueCookie('TEAM_LEADER'));
    expect(tlRes.status).toBe(200);
    expect(tlRes.body.summaryCards.totalTeamMembers).toBe(1);

    const empRes = await request(app).get('/api/employee/overview').set('Cookie', issueCookie('EMPLOYEE'));
    expect(empRes.status).toBe(200);
    expect(empRes.body.employee.employee_code).toBe('BGG-0001');
    expect(empRes.body.summaryCards).toBeDefined();

    const admRes = await request(app).get('/api/admin/overview').set('Cookie', issueCookie('ADMIN'));
    expect(admRes.status).toBe(200);
    expect(admRes.body.summaryCards).toBeDefined();
  });

  it('enforces cross-role isolation, separation-of-duties 403 guards, and CEO.is_privileged non-bypass', async () => {
    const { prisma, issueCookie } = makeDashboardMockPrisma();
    const app = createApp({ env: TEST_ENV, prisma: prisma as any });

    const ceoCookie = issueCookie('CEO');
    const hrCookie = issueCookie('HR');
    const empCookie = issueCookie('EMPLOYEE');
    const tlCookie = issueCookie('TEAM_LEADER');
    const pdoCookie = issueCookie('PDO');
    const mgrCookie = issueCookie('MANAGER');

    // Cross-portal denials (including CEO is_privileged non-bypass)
    expect((await request(app).get('/api/finance/overview').set('Cookie', ceoCookie)).status).toBe(403);
    expect((await request(app).get('/api/finance/payroll').set('Cookie', ceoCookie)).status).toBe(403);
    expect((await request(app).get('/api/admin/overview').set('Cookie', ceoCookie)).status).toBe(403);
    expect((await request(app).get('/api/admin/overview').set('Cookie', hrCookie)).status).toBe(403);
    expect((await request(app).get('/api/ceo/overview').set('Cookie', empCookie)).status).toBe(403);

    // Explicit separation-of-duties 403 blocks
    expect((await request(app).post('/api/ceo/finance/execute-payment').set('Cookie', ceoCookie)).status).toBe(403);
    expect((await request(app).post('/api/hr/payroll/execute-payment').set('Cookie', hrCookie)).status).toBe(403);
    expect((await request(app).put(`/api/hr/payroll/${IDS.otherPayslip}`).set('Cookie', hrCookie)).status).toBe(403);
    expect((await request(app).post(`/api/pdo/proposals/${IDS.proj1}/approve`).set('Cookie', pdoCookie)).status).toBe(403);
    expect((await request(app).get('/api/manager/payroll').set('Cookie', mgrCookie)).status).toBe(403);
    expect((await request(app).put(`/api/team-leader/payroll/${IDS.otherPayslip}`).set('Cookie', tlCookie)).status).toBe(403);
    expect((await request(app).put(`/api/employee/payroll/${IDS.otherPayslip}`).set('Cookie', empCookie)).status).toBe(403);
    expect((await request(app).post(`/api/employee/leaves/${IDS.proj1}/approve`).set('Cookie', empCookie)).status).toBe(403);

    // HR cannot alter status of privileged CEO/ADMIN employee record
    const hrMutateCeo = await request(app)
      .put(`/api/hr/employees/${IDS.empCeo}`)
      .set('Cookie', hrCookie)
      .send({ employmentStatus: 'Terminated' });
    expect(hrMutateCeo.status).toBe(403);
  });

  it('prevents IDOR, enforces team/department ownership, blocks Engineering channel leak, and validates UUIDs/queries (422)', async () => {
    const { prisma, issueCookie } = makeDashboardMockPrisma({ managerCanViewBudget: false });
    const app = createApp({ env: TEST_ENV, prisma: prisma as any });

    const tlCookie = issueCookie('TEAM_LEADER');
    const mgrCookie = issueCookie('MANAGER');
    const empCookie = issueCookie('EMPLOYEE');
    const ceoCookie = issueCookie('CEO');

    // Team Leader ownership checks
    expect((await request(app).get(`/api/team-leader/team/members/${IDS.empOutside}`).set('Cookie', tlCookie)).status).toBe(403);
    const tlMeetingIdor = await request(app)
      .post(`/api/team-leader/meetings/${IDS.unownedMeeting}/action-items`)
      .set('Cookie', tlCookie)
      .send({ title: 'Follow up', ownerName: 'Someone', dueDate: '2026-12-30' });
    expect(tlMeetingIdor.status).toBe(403);

    // Manager department & budget flag checks
    expect((await request(app).get(`/api/manager/employees/${IDS.empOutside}`).set('Cookie', mgrCookie)).status).toBe(403);
    expect((await request(app).get('/api/manager/budget').set('Cookie', mgrCookie)).status).toBe(403);

    // Employee payslip & personal doc IDOR checks
    expect((await request(app).get(`/api/employee/payroll/${IDS.otherPayslip}/payslip-document`).set('Cookie', empCookie)).status).toBe(403);
    expect((await request(app).get(`/api/employee/documents/${IDS.otherPersonalDoc}/download`).set('Cookie', empCookie)).status).toBe(403);

    // Employee messages check (no Engineering hardcoded leak)
    expect((await request(app).get('/api/employee/messages').set('Cookie', empCookie)).status).toBe(200);

    // Invalid UUIDs -> 422
    expect((await request(app).get('/api/hr/employees/42').set('Cookie', issueCookie('HR'))).status).toBe(422);
    expect((await request(app).get('/api/manager/employees/bad-id').set('Cookie', mgrCookie)).status).toBe(422);
    expect((await request(app).get('/api/team-leader/team/members/99').set('Cookie', tlCookie)).status).toBe(422);
    expect((await request(app).get('/api/employee/payroll/100/payslip-document').set('Cookie', empCookie)).status).toBe(422);

    // Invalid query params -> 422
    expect((await request(app).get('/api/ceo/overview?range=hacked').set('Cookie', ceoCookie)).status).toBe(422);
    expect((await request(app).get('/api/hr/employees?page=0').set('Cookie', issueCookie('HR'))).status).toBe(422);

    // Safe HTML & CSV export headers
    const exportHtml = await request(app)
      .get('/api/ceo/reports/export?format=html&kind=%3Cscript%3Ealert(1)%3C%2Fscript%3E')
      .set('Cookie', ceoCookie);
    expect(exportHtml.status).toBe(200);
    expect(exportHtml.text).not.toContain('<script>');
    expect(exportHtml.headers['x-content-type-options']).toBe('nosniff');
  });
});
