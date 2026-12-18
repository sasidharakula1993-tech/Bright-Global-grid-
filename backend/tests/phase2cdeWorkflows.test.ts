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
  JWT_SECRET: 'phase2cde-workflows-test-secret-over-32-chars',
  JWT_EXPIRES_IN: '12h',
  COOKIE_NAME: 'bgg_v1_session',
  COOKIE_SECURE: 'false',
  CORS_ORIGIN: 'http://localhost:5173',
});

const IDS = {
  deptEng: '11111111-1111-4111-8111-111111111101',
  deptOther: '11111111-1111-4111-8111-111111111102',
  teamEng: '22222222-2222-4222-8222-222222222201',
  userAdmin: '33333333-3333-4333-8333-333333333301',
  userHr: '33333333-3333-4333-8333-333333333302',
  userMgr: '33333333-3333-4333-8333-333333333303',
  userTl: '33333333-3333-4333-8333-333333333304',
  userEmp: '33333333-3333-4333-8333-333333333305',
  userTarget: '33333333-3333-4333-8333-333333333306',
  empAdmin: '44444444-4444-4444-8444-444444444401',
  empHr: '44444444-4444-4444-8444-444444444402',
  empMgr: '44444444-4444-4444-8444-444444444403',
  empTl: '44444444-4444-4444-8444-444444444404',
  emp1: '44444444-4444-4444-8444-444444444405',
  empTarget: '44444444-4444-4444-8444-444444444406',
  shiftDay: '55555555-5555-4555-8555-555555555501',
  attRec1: '66666666-6666-4666-8666-666666666601',
  break1: '66666666-6666-4666-8666-666666666602',
  corr1: '66666666-6666-4666-8666-666666666603',
  leave1: '77777777-7777-4777-8777-777777777701',
  leave2: '77777777-7777-4777-8777-777777777702',
  task1: '88888888-8888-4888-8888-888888888801',
};

const ROLE_META = {
  ADMIN: {
    userId: IDS.userAdmin,
    empId: IDS.empAdmin,
    isPrivileged: true,
    perms: [
      'employee.create', 'employee.read', 'employee.update', 'employee.deactivate',
      'role.assign', 'attendance.read', 'attendance.update', 'leave.create', 'leave.approve',
      'task.create', 'task.assign', 'task.update', 'payroll.read', 'payroll.manage',
      'expense.manage', 'project.manage', 'report.view', 'audit.read', 'system.manage',
    ],
  },
  HR: {
    userId: IDS.userHr,
    empId: IDS.empHr,
    isPrivileged: false,
    perms: ['employee.create', 'employee.read', 'employee.update', 'attendance.read', 'leave.create', 'leave.approve', 'report.view'],
  },
  MANAGER: {
    userId: IDS.userMgr,
    empId: IDS.empMgr,
    isPrivileged: false,
    perms: ['employee.read', 'attendance.read', 'leave.approve', 'task.create', 'task.assign', 'task.update', 'project.manage', 'report.view'],
  },
  TEAM_LEADER: {
    userId: IDS.userTl,
    empId: IDS.empTl,
    isPrivileged: false,
    perms: ['employee.read', 'attendance.read', 'task.create', 'task.assign', 'task.update', 'report.view'],
  },
  EMPLOYEE: {
    userId: IDS.userEmp,
    empId: IDS.emp1,
    isPrivileged: false,
    perms: ['attendance.update', 'leave.create', 'task.update'],
  },
} as const;

function makeProxy(overrides: Record<string, any> = {}) {
  return new Proxy(overrides, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'findMany') return async () => [];
      if (prop === 'findUnique' || prop === 'findFirst') return async () => null;
      if (prop === 'count') return async () => 0;
      if (prop === 'updateMany') return async () => ({ count: 0 });
      return async () => ({});
    },
  });
}

function buildWorkflowTestEnv() {
  const sessions = new Map<string, DbSessionWithAuthGraph>();
  const usersByEmail = new Map<string, any>();
  const employees = new Map<string, any>();
  const attendanceRecords = new Map<string, any>();
  const attendanceBreaks: any[] = [];
  const attendanceCorrections = new Map<string, any>();
  const leaveBalances: any[] = [
    { id: 'lb-1', employeeId: IDS.emp1, year: new Date().getFullYear(), category: 'Annual Leave', allocatedDays: 18, usedDays: 2, pendingDays: 0 },
  ];
  const leaveRequests = new Map<string, any>();
  const tasks = new Map<string, any>();
  const auditLogs: any[] = [];

  employees.set(IDS.empAdmin, {
    id: IDS.empAdmin,
    userId: IDS.userAdmin,
    employeeCode: 'BGG-0001',
    fullName: 'System Admin',
    departmentId: IDS.deptEng,
    employmentStatus: 'ACTIVE',
    user: { userRoles: [{ role: { name: 'ADMIN' } }] },
  });
  employees.set(IDS.emp1, {
    id: IDS.emp1,
    userId: IDS.userEmp,
    employeeCode: 'BGG-0005',
    fullName: 'Alex Morgan',
    departmentId: IDS.deptEng,
    employmentStatus: 'ACTIVE',
    workLocation: 'Office',
    user: { userRoles: [{ role: { name: 'EMPLOYEE' } }] },
  });
  employees.set(IDS.empTarget, {
    id: IDS.empTarget,
    userId: IDS.userTarget,
    employeeCode: 'BGG-0006',
    fullName: 'Target Worker',
    departmentId: IDS.deptEng,
    employmentStatus: 'ACTIVE',
    user: { userRoles: [{ role: { name: 'EMPLOYEE' } }] },
  });
  employees.set(IDS.empMgr, {
    id: IDS.empMgr,
    userId: IDS.userMgr,
    employeeCode: 'BGG-0003',
    fullName: 'Manager User',
    departmentId: IDS.deptEng,
    employmentStatus: 'ACTIVE',
    user: { userRoles: [{ role: { name: 'MANAGER' } }] },
  });
  employees.set(IDS.empTl, {
    id: IDS.empTl,
    userId: IDS.userTl,
    employeeCode: 'BGG-0004',
    fullName: 'Team Lead',
    departmentId: IDS.deptEng,
    employmentStatus: 'ACTIVE',
    user: { userRoles: [{ role: { name: 'TEAM_LEADER' } }] },
  });

  usersByEmail.set('existing@bgg.com', { id: 'existing-u', email: 'existing@bgg.com' });

  const issueCookie = (role: keyof typeof ROLE_META) => {
    const meta = ROLE_META[role];
    const sid = `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${Object.keys(ROLE_META).indexOf(role) + 1}`;
    const token = jwt.sign({ sub: meta.userId, sessionId: sid, email: `${role.toLowerCase()}@bgg.com` }, TEST_ENV.JWT_SECRET);
    sessions.set(sid, {
      id: sid,
      userId: meta.userId,
      tokenHash: hashJwtToken(token),
      expiresAt: new Date(Date.now() + 3600_000),
      revokedAt: null,
      user: {
        id: meta.userId,
        email: `${role.toLowerCase()}@bgg.com`,
        role: role.toLowerCase(),
        isActive: true,
        status: 'ACTIVE',
        mfaEnabled: false,
        employee: { id: meta.empId, employeeCode: `BGG-${role}`, fullName: `${role} User`, departmentId: IDS.deptEng },
        userRoles: [
          {
            role: {
              name: role,
              isPrivileged: meta.isPrivileged,
              rolePermissions: meta.perms.map((permissionKey) => ({ permission: { permissionKey } })),
            },
          },
        ],
      },
    });
    return `${TEST_ENV.COOKIE_NAME}=${token}`;
  };

  const prisma: Record<string, any> = {
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(prisma),
    session: makeProxy({
      findUnique: async (args: any) => sessions.get(args?.where?.id) ?? null,
      updateMany: async () => ({ count: 1 }),
    }),
    loginHistory: makeProxy(),
    project: makeProxy({
      create: async (args: any) => ({ id: '55555555-5555-4555-8555-555555555599', ...args.data }),
    }),
    projectMember: makeProxy(),
    projectMilestone: makeProxy(),
    departmentDetail: makeProxy(),
    departmentGoal: makeProxy(),
    teamLeaderFeedback: makeProxy(),
    teamProject: makeProxy(),
    teamGoal: makeProxy(),
    teamIssue: makeProxy(),
    teamEscalation: makeProxy(),
    teamReport: makeProxy(),
    auditLog: makeProxy({
      create: async (args: any) => {
        auditLogs.push(args.data);
        return { id: 'audit-1', ...args.data };
      },
    }),
    attendanceAuditLog: makeProxy({ create: async (args: any) => ({ id: 'aa-1', ...args.data }) }),
    department: makeProxy({
      findUnique: async (args: any) => (args?.where?.id === IDS.deptEng ? { id: IDS.deptEng, name: 'Engineering', code: 'ENG' } : null),
      findMany: async () => [{ id: IDS.deptEng, name: 'Engineering', code: 'ENG', _count: { employees: 4, teams: 1, projects: 1 } }],
    }),
    role: makeProxy({
      findUnique: async (args: any) => {
        const name = args?.where?.name;
        if (name === 'ADMIN' || name === 'CEO') return { id: `role-${name}`, name, isPrivileged: true };
        return { id: `role-${name}`, name, isPrivileged: false };
      },
    }),
    user: makeProxy({
      findUnique: async (args: any) => {
        if (args?.where?.email) return usersByEmail.get(args.where.email) ?? null;
        return null;
      },
      findFirst: async (args: any) => {
        const emailVal = args?.where?.email?.equals ?? args?.where?.email;
        if (typeof emailVal === 'string') return usersByEmail.get(emailVal.toLowerCase()) ?? null;
        return null;
      },
      create: async (args: any) => {
        const row = { id: args.data.id ?? 'new-user-id', ...args.data };
        usersByEmail.set(row.email, row);
        return row;
      },
      update: async (args: any) => ({ id: args.where.id, ...args.data }),
    }),
    userRole: makeProxy({ create: async (args: any) => args.data }),
    employee: makeProxy({
      findUnique: async (args: any) => employees.get(args?.where?.id) ?? null,
      findFirst: async (args: any) => {
        const orList = args?.where?.OR ?? [];
        for (const cond of orList) {
          if (cond?.workEmail === 'existing@bgg.com') return employees.get(IDS.empTarget);
        }
        return args?.where?.workEmail === 'existing@bgg.com' ? employees.get(IDS.empTarget) : null;
      },
      findMany: async () => [...employees.values()],
      create: async (args: any) => {
        const row = { id: args.data.id ?? 'new-emp-id', ...args.data };
        employees.set(row.id, row);
        return row;
      },
      update: async (args: any) => {
        const cur = employees.get(args.where.id) ?? { id: args.where.id };
        const updated = { ...cur, ...args.data };
        employees.set(args.where.id, updated);
        return updated;
      },
    }),
    employeeProbationRecord: makeProxy({ create: async (args: any) => args.data }),
    notificationPreference: makeProxy({ create: async (args: any) => args.data }),
    leavePolicy: makeProxy({ findMany: async () => [{ category: 'Annual Leave', annualQuota: 18 }] }),
    leaveBalance: makeProxy({
      create: async (args: any) => {
        leaveBalances.push(args.data);
        return args.data;
      },
      findFirst: async (args: any) =>
        leaveBalances.find((b) => b.employeeId === args.where.employeeId && b.category === args.where.category) ?? null,
      update: async (args: any) => {
        const row = leaveBalances.find((b) => b.id === args.where.id);
        if (row) {
          for (const [k, v] of Object.entries(args.data)) {
            if (v && typeof v === 'object' && 'increment' in (v as any)) {
              row[k] = Number(row[k] ?? 0) + Number((v as any).increment);
            } else {
              row[k] = v;
            }
          }
        }
        return row;
      },
    }),
    calendarEvent: makeProxy(),
    managerDepartment: makeProxy({
      findMany: async () => [
        {
          departmentId: IDS.deptEng,
          canCreateProjects: true,
          canApproveLeaves: true,
          canApproveAttendanceCorrection: true,
          canViewProjectBudgets: true,
          department: { id: IDS.deptEng, name: 'Engineering', code: 'ENG', headName: 'Manager User' },
        },
      ],
    }),
    team: makeProxy({
      findMany: async () => [
        {
          id: IDS.teamEng,
          teamCode: 'ENG-1',
          name: 'Platform Core',
          departmentId: IDS.deptEng,
          leaderEmployeeId: IDS.empTl,
          description: '',
          canApproveAttendanceCorrections: true,
          canApproveLeaves: false,
          createdAt: new Date(),
          department: { name: 'Engineering' },
          members: [{ employeeId: IDS.emp1 }],
        },
      ],
    }),
    employeeShift: makeProxy({
      findFirst: async () => ({
        isActive: true,
        shift: { id: IDS.shiftDay, name: 'Core Day', startTime: '09:00', endTime: '18:00', isNightShift: false, graceMinutes: 15 },
      }),
    }),
    attendanceRecord: makeProxy({
      findUnique: async (args: any) => {
        const key = args?.where?.employeeId_attendanceDate
          ? `${args.where.employeeId_attendanceDate.employeeId}:${args.where.employeeId_attendanceDate.attendanceDate}`
          : args?.where?.id;
        return attendanceRecords.get(key) ?? null;
      },
      findFirst: async (args: any) => {
        const unique = Array.from(new Map([...attendanceRecords.values()].map((r) => [r.id, r])).values());
        return unique.find((r) => (!args?.where?.employeeId || r.employeeId === args.where.employeeId)) ?? null;
      },
      create: async (args: any) => {
        const id = args.data.id ?? `att-${attendanceRecords.size + 1}`;
        const row = {
          id,
          totalWorkMinutes: 0,
          totalBreakMinutes: 0,
          reportedLogoutTime: null,
          logoutServerSubmittedAt: null,
          eodWorkSummary: null,
          logoutRemarks: null,
          isLate: false,
          isEarlyDeparture: false,
          isHalfDay: false,
          overtimeMinutes: 0,
          isHolidayWork: false,
          ...args.data,
        };
        attendanceRecords.set(`${row.employeeId}:${row.attendanceDate}`, row);
        attendanceRecords.set(row.id, row);
        return row;
      },
      update: async (args: any) => {
        const cur = attendanceRecords.get(args.where.id);
        const updated = { ...cur, ...args.data };
        attendanceRecords.set(updated.id, updated);
        attendanceRecords.set(`${updated.employeeId}:${updated.attendanceDate}`, updated);
        return updated;
      },
      findMany: async (args: any) => {
        const unique = Array.from(new Map([...attendanceRecords.values()].map((r) => [r.id, r])).values());
        const filtered = unique.filter((r) => {
          if (args?.where?.employeeId) {
            if (typeof args.where.employeeId === 'string' && r.employeeId !== args.where.employeeId) return false;
            if (args.where.employeeId?.in && !args.where.employeeId.in.includes(r.employeeId)) return false;
          }
          if (args?.where?.attendanceDate && typeof args.where.attendanceDate === 'string' && r.attendanceDate !== args.where.attendanceDate) {
            return false;
          }
          return true;
        });
        return filtered.map((r) =>
          args?.include?.employee
            ? {
                ...r,
                employee: {
                  fullName: employees.get(r.employeeId)?.fullName ?? 'Alex Morgan',
                  employeeCode: employees.get(r.employeeId)?.employeeCode ?? 'BGG-EMP-1042',
                },
              }
            : r,
        );
      },
    }),
    attendanceBreak: makeProxy({
      findFirst: async (args: any) => {
        if (args?.where?.breakEnd === null) return attendanceBreaks.find((b) => b.attendanceId === args.where.attendanceId && b.breakEnd === null) ?? null;
        if (args?.where?.id) return attendanceBreaks.find((b) => b.id === args.where.id) ?? null;
        return null;
      },
      findUnique: async (args: any) => attendanceBreaks.find((b) => b.id === args?.where?.id) ?? null,
      create: async (args: any) => {
        const row = { id: IDS.break1, breakEnd: null, durationMinutes: 0, ...args.data };
        attendanceBreaks.push(row);
        return row;
      },
      update: async (args: any) => {
        const row = attendanceBreaks.find((b) => b.id === args.where.id);
        if (row) Object.assign(row, args.data);
        return row;
      },
      aggregate: async (args: any) => ({
        _sum: {
          durationMinutes: attendanceBreaks
            .filter((b) => b.attendanceId === args?.where?.attendanceId)
            .reduce((acc, b) => acc + Number(b.durationMinutes ?? 0), 0),
        },
      }),
      findMany: async () => attendanceBreaks,
    }),
    attendanceCorrection: makeProxy({
      findUnique: async (args: any) => attendanceCorrections.get(args?.where?.id) ?? null,
      create: async (args: any) => {
        const row = { id: IDS.corr1, ...args.data };
        attendanceCorrections.set(row.id, row);
        return row;
      },
      update: async (args: any) => {
        const row = attendanceCorrections.get(args.where.id);
        if (row) Object.assign(row, args.data);
        return row;
      },
    }),
    leaveRequest: makeProxy({
      findFirst: async (args: any) => leaveRequests.get(args?.where?.id) ?? null,
      findUnique: async (args: any) => leaveRequests.get(args?.where?.id) ?? null,
      create: async (args: any) => {
        const id = leaveRequests.size === 0 ? IDS.leave1 : IDS.leave2;
        const row = { id, createdAt: new Date(), ...args.data };
        leaveRequests.set(id, row);
        return row;
      },
      update: async (args: any) => {
        const row = leaveRequests.get(args.where.id);
        if (row) Object.assign(row, args.data);
        return row;
      },
    }),
    leaveApproval: makeProxy({ create: async (args: any) => args.data }),
    task: makeProxy({
      findFirst: async (args: any) => tasks.get(args?.where?.id) ?? null,
      findUnique: async (args: any) => tasks.get(args?.where?.id) ?? null,
      create: async (args: any) => {
        const row = { id: IDS.task1, ...args.data };
        tasks.set(row.id, row);
        return row;
      },
      update: async (args: any) => {
        const row = tasks.get(args.where.id);
        if (row) Object.assign(row, args.data);
        return row;
      },
    }),
    taskAssignment: makeProxy({ create: async (args: any) => args.data }),
    taskTlDetail: makeProxy({ create: async (args: any) => args.data }),
    taskActivityLog: makeProxy({ create: async (args: any) => args.data }),
    taskReviewHistory: makeProxy({ create: async (args: any) => args.data }),
    taskComment: makeProxy({ create: async (args: any) => args.data }),
    personalNote: makeProxy({
      create: async (args: any) => ({ id: '99999999-9999-4999-8999-999999999901', ...args.data }),
    }),
  };

  return { app: createApp({ env: TEST_ENV, prisma: prisma as any }), issueCookie, auditLogs, leaveBalances, attendanceRecords };
}

describe('Phase 2C–2E Employee Management, Attendance & Workflow APIs', () => {
  it('Phase 2C: HR creates EMPLOYEE (201), duplicate email fails (409), HR cannot assign ADMIN (403), ADMIN deactivates user (200)', async () => {
    const { app, issueCookie, auditLogs } = buildWorkflowTestEnv();
    const hrCookie = issueCookie('HR');
    const adminCookie = issueCookie('ADMIN');

    const created = await request(app)
      .post('/api/hr/employees')
      .set('Cookie', hrCookie)
      .send({
        fullName: 'Priya Sharma',
        email: 'priya@bgg.com',
        employeeCode: 'BGG-0101',
        password: 'StrongPassword#2026',
        departmentId: IDS.deptEng,
        designation: 'Software Engineer',
        roleName: 'EMPLOYEE',
      });
    expect(created.status).toBe(201);
    expect(created.body.user.email).toBe('priya@bgg.com');

    const dup = await request(app)
      .post('/api/hr/employees')
      .set('Cookie', hrCookie)
      .send({
        fullName: 'Dup User',
        email: 'existing@bgg.com',
        employeeCode: 'BGG-0102',
        password: 'StrongPassword#2026',
        departmentId: IDS.deptEng,
        designation: 'Analyst',
        roleName: 'EMPLOYEE',
      });
    expect(dup.status).toBe(409);

    const escalation = await request(app)
      .post('/api/hr/employees')
      .set('Cookie', hrCookie)
      .send({
        fullName: 'Escalation Attempt',
        email: 'escalate@bgg.com',
        employeeCode: 'BGG-0103',
        password: 'StrongPassword#2026',
        departmentId: IDS.deptEng,
        designation: 'Admin',
        roleName: 'ADMIN',
      });
    expect(escalation.status).toBe(403);

    const selfDeact = await request(app)
      .post(`/api/admin/employees/${IDS.empAdmin}/deactivate`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Self check' });
    expect(selfDeact.status).toBe(403);

    const deact = await request(app)
      .post(`/api/admin/employees/${IDS.empTarget}/deactivate`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Contract ended' });
    expect(deact.status).toBe(200);
    expect(auditLogs.some((l) => l.action === 'ADMIN_EMPLOYEE_DEACTIVATED')).toBe(true);
  });

  it('Phase 2D: Employee manual login/break/logout calculates net minutes, correction approved by Manager (self blocked)', async () => {
    const { app, issueCookie } = buildWorkflowTestEnv();
    const empCookie = issueCookie('EMPLOYEE');
    const mgrCookie = issueCookie('MANAGER');

    const loginRes = await request(app)
      .post('/api/employee/attendance/login')
      .set('Cookie', empCookie)
      .send({ attendanceDate: '2026-12-17', manualLoginTime: '09:00', workLocation: 'Office', remarks: 'In office' });
    expect(loginRes.status).toBe(201);

    const dupLogin = await request(app)
      .post('/api/employee/attendance/login')
      .set('Cookie', empCookie)
      .send({ attendanceDate: '2026-12-17', manualLoginTime: '09:05', workLocation: 'Office', remarks: '' });
    expect(dupLogin.status).toBe(409);

    const brkStart = await request(app)
      .post('/api/employee/attendance/breaks/start')
      .set('Cookie', empCookie)
      .send({ attendanceDate: '2026-12-17', breakStart: '12:30', breakType: 'Lunch', notes: 'Lunch' });
    expect(brkStart.status).toBe(201);

    const brkEnd = await request(app)
      .post('/api/employee/attendance/breaks/end')
      .set('Cookie', empCookie)
      .send({ breakId: IDS.break1, breakEnd: '13:00' });
    expect(brkEnd.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/employee/attendance/logout')
      .set('Cookie', empCookie)
      .send({ attendanceDate: '2026-12-17', manualLogoutTime: '17:00', eodSummary: 'Completed API integration tests' });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.record.totalWorkMinutes).toBeLessThanOrEqual(480);

    const corrRes = await request(app)
      .post('/api/employee/attendance/corrections')
      .set('Cookie', empCookie)
      .send({ attendanceDate: '2026-12-17', requestedLoginTime: '08:55', reason: 'Badge sync delay' });
    expect(corrRes.status).toBe(201);

    const reviewRes = await request(app)
      .post(`/api/manager/attendance/corrections/${IDS.corr1}/review`)
      .set('Cookie', mgrCookie)
      .send({ decision: 'Approved', comments: 'Verified gate log' });
    expect(reviewRes.status).toBe(200);
  });

  it('Phase 2E: Leave apply -> TL blocked (403) -> Manager approve updates balance; Team task -> employee submit -> TL approve', async () => {
    const { app, issueCookie, leaveBalances } = buildWorkflowTestEnv();
    const empCookie = issueCookie('EMPLOYEE');
    const mgrCookie = issueCookie('MANAGER');
    const tlCookie = issueCookie('TEAM_LEADER');

    const applyLeave = await request(app)
      .post('/api/employee/leaves')
      .set('Cookie', empCookie)
      .send({ category: 'Annual Leave', startDate: '2026-12-21', endDate: '2026-12-22', reason: 'Family travel' });
    expect(applyLeave.status).toBe(201);
    expect(leaveBalances[0].pendingDays).toBe(2);

    const tlLeaveBlock = await request(app)
      .post(`/api/team-leader/leaves/${IDS.leave1}/review`)
      .set('Cookie', tlCookie)
      .send({ decision: 'Approved', comments: 'Attempted' });
    expect(tlLeaveBlock.status).toBe(403);

    const mgrApprove = await request(app)
      .post(`/api/manager/leaves/${IDS.leave1}/review`)
      .set('Cookie', mgrCookie)
      .send({ decision: 'Approved', comments: 'Enjoy your time off' });
    expect(mgrApprove.status).toBe(200);
    expect(leaveBalances[0].pendingDays).toBe(0);
    expect(leaveBalances[0].usedDays).toBe(4);

    const applySecond = await request(app)
      .post('/api/employee/leaves')
      .set('Cookie', empCookie)
      .send({ category: 'Annual Leave', startDate: '2026-12-28', endDate: '2026-12-28', reason: 'Errand' });
    expect(applySecond.status).toBe(201);

    const cancelSecond = await request(app).post(`/api/employee/leaves/${IDS.leave2}/cancel`).set('Cookie', empCookie);
    expect(cancelSecond.status).toBe(200);

    const assignTask = await request(app)
      .post('/api/team-leader/tasks')
      .set('Cookie', tlCookie)
      .send({ employeeId: IDS.emp1, title: 'Ship RBAC suite', dueDate: '2026-12-20', priority: 'HIGH' });
    expect(assignTask.status).toBe(201);
    const createdTaskId = assignTask.body.task.id as string;

    const empSubmitTask = await request(app)
      .patch(`/api/employee/tasks/${createdTaskId}`)
      .set('Cookie', empCookie)
      .send({ action: 'submit_review', progressPercent: 100, note: 'All assertions green' });
    expect(empSubmitTask.status).toBe(200);

    const tlApproveTask = await request(app)
      .post(`/api/team-leader/tasks/${createdTaskId}/review`)
      .set('Cookie', tlCookie)
      .send({ decision: 'Approved', comments: 'Clean work' });
    expect(tlApproveTask.status).toBe(200);
    expect(tlApproveTask.body.task.status).toBe('Completed');

    const plannerRes = await request(app)
      .post('/api/employee/planner')
      .set('Cookie', empCookie)
      .send({ title: 'Release notes', content: 'Draft v1 summary', noteType: 'Todo', priority: 'Medium' });
    expect(plannerRes.status).toBe(201);
  });

  it('One-Click Work Timer: auth does NOT start timer, Start Work creates server session, blocks duplicate, persists on refresh, End Work saves duration, TL sees missing checkout', async () => {
    const { app, issueCookie, attendanceRecords } = buildWorkflowTestEnv();
    const empCookie = issueCookie('EMPLOYEE');
    const tlCookie = issueCookie('TEAM_LEADER');

    // Website login alone does not create an active work session
    const initialSession = await request(app)
      .get('/api/employee/attendance/work-session')
      .set('Cookie', empCookie);
    expect(initialSession.status).toBe(200);
    expect(initialSession.body.workSession.status).toBe('IDLE');
    expect(initialSession.body.workSession.active).toBe(false);

    // Seed an unclosed past attendance record to verify Missing Checkout reporting for TL
    attendanceRecords.set(`${IDS.emp1}:2026-12-01`, {
      id: 'att-past-missing',
      employeeId: IDS.emp1,
      attendanceDate: '2026-12-01',
      reportedLoginTime: '09:00',
      loginLocation: 'Office',
      loginRemarks: 'One-click Start Work',
      loginServerSubmittedAt: new Date('2026-12-01T09:00:00Z'),
      reportedLogoutTime: null,
      logoutServerSubmittedAt: null,
      eodWorkSummary: null,
      logoutRemarks: null,
      totalWorkMinutes: 0,
      totalBreakMinutes: 0,
      status: 'Work In Progress',
      isLate: false,
      isEarlyDeparture: false,
      isHalfDay: false,
      overtimeMinutes: 0,
      isHolidayWork: false,
    });

    // One-click Start Work creates server-timestamped active session
    const startRes = await request(app)
      .post('/api/employee/attendance/start-work')
      .set('Cookie', empCookie)
      .send({ workLocation: 'Office' });
    expect(startRes.status).toBe(201);
    expect(startRes.body.workSession.status).toBe('ACTIVE');
    expect(startRes.body.workSession.active).toBe(true);
    expect(typeof startRes.body.workSession.startedAt).toBe('string');

    // Duplicate Start Work while active is rejected (409 Conflict)
    const dupStart = await request(app)
      .post('/api/employee/attendance/start-work')
      .set('Cookie', empCookie)
      .send({});
    expect(dupStart.status).toBe(409);

    // Browser refresh reload picks up active session with server startedAt
    const refreshSession = await request(app)
      .get('/api/employee/attendance/work-session')
      .set('Cookie', empCookie);
    expect(refreshSession.status).toBe(200);
    expect(refreshSession.body.workSession.status).toBe('ACTIVE');
    expect(refreshSession.body.workSession.startedAt).toBe(startRes.body.workSession.startedAt);

    // Team Leader sees active session + past missing checkout + serialized fields
    const tlAtt = await request(app)
      .get('/api/team-leader/attendance')
      .set('Cookie', tlCookie);
    expect(tlAtt.status).toBe(200);
    const missingRow = tlAtt.body.records.find((r: any) => r.attendance_date === '2026-12-01');
    expect(missingRow).toBeDefined();
    expect(missingRow.missing_checkout).toBe(true);
    expect(missingRow.employee_name).toBe('Alex Morgan');

    // Employee blocked from Team Leader attendance endpoint
    const empForbidden = await request(app)
      .get('/api/team-leader/attendance')
      .set('Cookie', empCookie);
    expect(empForbidden.status).toBe(403);

    // One-click End Work closes active session and computes duration
    const endRes = await request(app)
      .post('/api/employee/attendance/end-work')
      .set('Cookie', empCookie)
      .send({ eodSummary: 'Wrapped sprint tasks' });
    expect(endRes.status).toBe(200);
    expect(endRes.body.workSession.status).toBe('COMPLETED');
    expect(endRes.body.workSession.active).toBe(false);
    expect(typeof endRes.body.workSession.endedAt).toBe('string');
    expect(endRes.body.record.reported_logout_time).toBeTruthy();

    // Clicking Start Login Time after COMPLETED reopens session cleanly and accumulates prior work
    const restartRes = await request(app)
      .post('/api/employee/attendance/start-work')
      .set('Cookie', empCookie)
      .send({});
    expect(restartRes.status).toBe(200);
    expect(restartRes.body.workSession.status).toBe('ACTIVE');
    expect(restartRes.body.workSession.active).toBe(true);
  });
});
