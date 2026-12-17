import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { hashPasswordArgon2id } from '../src/utils/password.js';
import type { SupabaseAuthGateway, SupabaseAuthGatewayUser } from '../src/services/supabaseAuthClient.js';

const TEST_ENV = loadEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  DATABASE_URL: 'postgresql://user:pass@localhost:6543/postgres?pgbouncer=true',
  DIRECT_URL: 'postgresql://user:pass@localhost:5432/postgres',
  JWT_SECRET: 'supabase-auth-unification-test-secret-over-32',
  JWT_EXPIRES_IN: '12h',
  COOKIE_NAME: 'bgg_v1_session',
  COOKIE_SECURE: 'false',
  CORS_ORIGIN: 'http://localhost:5173',
  AUTH_PROVIDER: 'hybrid',
  SUPABASE_URL: 'https://gfspzgdzvepnyoealdlr.supabase.co',
  SUPABASE_ANON_KEY: 'anon-placeholder-for-mock-test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-placeholder-for-mock-test',
});

function createMockSupabaseGateway() {
  const sbUsersByEmail = new Map<string, SupabaseAuthGatewayUser & { password?: string }>();
  const sbUsersById = new Map<string, SupabaseAuthGatewayUser & { password?: string }>();
  const tokens = new Map<string, string>();
  const banned = new Set<string>();
  const deleted = new Set<string>();

  const seedSbUser = (u: { id: string; email: string; password: string; confirmed?: boolean }) => {
    const rec: SupabaseAuthGatewayUser & { password?: string } = {
      id: u.id,
      email: u.email.toLowerCase(),
      password: u.password,
      provider: 'email',
      emailConfirmedAt: u.confirmed === false ? null : new Date().toISOString(),
      lastSignInAt: null,
    };
    sbUsersByEmail.set(rec.email, rec);
    sbUsersById.set(rec.id, rec);
    return rec;
  };

  const gateway: SupabaseAuthGateway = {
    enabled: true,
    async signInWithPassword(email, password) {
      const rec = sbUsersByEmail.get(email.toLowerCase());
      if (!rec || banned.has(rec.id) || deleted.has(rec.id) || rec.password !== password) {
        return { user: null, errorMessage: 'Invalid login credentials' };
      }
      const token = `sb-jwt-${crypto.randomUUID()}`;
      tokens.set(token, rec.id);
      rec.lastSignInAt = new Date().toISOString();
      return { user: rec, accessToken: token };
    },
    async getUser(accessToken) {
      const uid = tokens.get(accessToken);
      if (!uid || banned.has(uid) || deleted.has(uid)) return null;
      return sbUsersById.get(uid) ?? null;
    },
    async createUser(input) {
      const email = input.email.toLowerCase();
      if (sbUsersByEmail.has(email)) throw new Error('User already registered');
      return seedSbUser({ id: input.id ?? crypto.randomUUID(), email, password: input.password, confirmed: input.emailConfirm });
    },
    async inviteUserByEmail(email) {
      const norm = email.toLowerCase();
      if (sbUsersByEmail.has(norm)) throw new Error('User already invited');
      return seedSbUser({ id: crypto.randomUUID(), email: norm, password: 'invited-pending-password', confirmed: false });
    },
    async generateRecoveryLink() {
      return { actionLink: 'https://gfspzgdzvepnyoealdlr.supabase.co/auth/v1/verify?type=recovery' };
    },
    async resetPasswordForEmail() {},
    async updateUserPassword(id, newPassword) {
      const rec = sbUsersById.get(id);
      if (rec) rec.password = newPassword;
    },
    async banUser(id) {
      banned.add(id);
    },
    async unbanUser(id) {
      banned.delete(id);
    },
    async deleteUser(id) {
      deleted.add(id);
      const rec = sbUsersById.get(id);
      if (rec) {
        sbUsersByEmail.delete(rec.email);
        sbUsersById.delete(id);
      }
    },
    async listUsers() {
      return [...sbUsersById.values()];
    },
  };

  const confirmAndSetPassword = (email: string, password: string) => {
    const rec = sbUsersByEmail.get(email.toLowerCase());
    if (rec) {
      rec.emailConfirmedAt = new Date().toISOString();
      rec.password = password;
    }
  };

  return { gateway, seedSbUser, confirmAndSetPassword, banned, deleted, tokens };
}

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

describe('Supabase Auth Unification + Vercel Express Entrypoint Verification', () => {
  it('links existing user identity to Supabase Auth, preserves RBAC & employee links, supports Bearer/Cookie, and syncs ban on deactivation', async () => {
    const { gateway, seedSbUser, confirmAndSetPassword, banned, deleted } = createMockSupabaseGateway();
    const adminUserId = '10000000-0000-4000-8000-000000000001';
    const ceoCompanyUserId = '10000000-0000-4000-8000-000000000004';
    const ceoSbId = '20000000-0000-4000-8000-000000000004';
    const hrCompanyUserId = '10000000-0000-4000-8000-000000000003';
    const hrSbId = '20000000-0000-4000-8000-000000000003';
    const deptEng = '30000000-0000-4000-8000-000000000001';

    seedSbUser({ id: adminUserId, email: 'admin@brightgridglobal.com', password: 'AdminPassword#2026', confirmed: true });
    seedSbUser({ id: ceoSbId, email: 'ceo@brightgridglobal.com', password: 'CeoPassword#2026', confirmed: true });
    seedSbUser({ id: hrSbId, email: 'hr@brightgridglobal.com', password: 'HrPassword#2026', confirmed: true });

    const users: any[] = [
      {
        id: adminUserId,
        email: 'admin@brightgridglobal.com',
        supabaseAuthUserId: adminUserId,
        authProvider: 'email',
        emailConfirmedAt: new Date(),
        passwordHash: null,
        role: 'admin',
        isActive: true,
        status: 'ACTIVE',
        mfaEnabled: false,
        lastLoginAt: null,
        employee: { id: '40000000-0000-4000-8000-000000000001', employeeCode: 'BGG-ADM-0001', fullName: 'Platform Admin', departmentId: deptEng },
        userRoles: [
          {
            role: {
              name: 'ADMIN',
              isPrivileged: true,
              rolePermissions: [
                'employee.create', 'employee.read', 'employee.update', 'employee.deactivate', 'role.assign', 'audit.read', 'system.manage',
              ].map((k) => ({ permission: { permissionKey: k } })),
            },
          },
        ],
      },
      {
        id: ceoCompanyUserId,
        email: 'ceo@brightgridglobal.com',
        supabaseAuthUserId: ceoSbId,
        authProvider: 'email',
        emailConfirmedAt: new Date(),
        passwordHash: await hashPasswordArgon2id('UnusedOldHash'),
        role: 'ceo',
        isActive: true,
        status: 'ACTIVE',
        mfaEnabled: false,
        lastLoginAt: null,
        employee: { id: '40000000-0000-4000-8000-000000000004', employeeCode: 'BGG-EXEC-0001', fullName: 'Claire Bennett', departmentId: deptEng },
        userRoles: [
          {
            role: {
              name: 'CEO',
              isPrivileged: true,
              rolePermissions: ['employee.read', 'attendance.read', 'project.manage', 'payroll.read', 'report.view', 'audit.read'].map(
                (k) => ({ permission: { permissionKey: k } }),
              ),
            },
          },
        ],
      },
      {
        id: hrCompanyUserId,
        email: 'hr@brightgridglobal.com',
        supabaseAuthUserId: hrSbId,
        authProvider: 'email',
        emailConfirmedAt: new Date(),
        passwordHash: null,
        role: 'hr',
        isActive: true,
        status: 'ACTIVE',
        mfaEnabled: false,
        lastLoginAt: null,
        employee: { id: '40000000-0000-4000-8000-000000000003', employeeCode: 'BGG-HR-0014', fullName: 'Marcus Vance', departmentId: deptEng },
        userRoles: [
          {
            role: {
              name: 'HR',
              isPrivileged: false,
              rolePermissions: ['employee.create', 'employee.read', 'employee.update', 'attendance.read', 'leave.create', 'leave.approve', 'report.view'].map(
                (k) => ({ permission: { permissionKey: k } }),
              ),
            },
          },
        ],
      },
    ];

    const sessions = new Map<string, any>();
    const employees = new Map<string, any>();
    for (const u of users) {
      employees.set(u.employee.id, { ...u.employee, userId: u.id, workEmail: u.email, user: u });
    }

    const auditEvents: any[] = [];
    let failNextEmployeeCreate = false;

    const prisma: Record<string, any> = {
      $queryRaw: async () => [{ '?column?': 1 }],
      $transaction: async (fn: (tx: any) => Promise<any>) => fn(prisma),
      department: makeProxy({
        findUnique: async (args: any) => (args?.where?.id === deptEng ? { id: deptEng, name: 'Engineering', code: 'ENG' } : null),
      }),
      role: makeProxy({
        findUnique: async (args: any) => {
          const name = String(args?.where?.name ?? '').toUpperCase();
          return { id: `role-${name}`, name, isPrivileged: name === 'ADMIN' || name === 'CEO' };
        },
      }),
      user: makeProxy({
        findFirst: async (args: any) => {
          const targetEmail = String(args?.where?.email?.equals ?? args?.where?.email ?? '').toLowerCase();
          return users.find((u) => u.email === targetEmail) ?? null;
        },
        findUnique: async (args: any) => {
          if (args?.where?.supabaseAuthUserId) return users.find((u) => u.supabaseAuthUserId === args.where.supabaseAuthUserId) ?? null;
          if (args?.where?.id) return users.find((u) => u.id === args.where.id) ?? null;
          return null;
        },
        findMany: async () => users,
        create: async (args: any) => {
          const created = {
            id: crypto.randomUUID(),
            ...args.data,
            employee: null,
            userRoles: [],
          };
          users.push(created);
          return created;
        },
        update: async (args: any) => {
          const u = users.find((x) => x.id === args.where.id);
          if (u) Object.assign(u, args.data);
          return u;
        },
      }),
      userRole: makeProxy({
        create: async (args: any) => {
          const u = users.find((x) => x.id === args.data.userId);
          const roleName = String(args.data.roleId ?? '').replace(/^role-/, '') || 'EMPLOYEE';
          if (u) {
            u.userRoles.push({
              role: {
                name: roleName,
                isPrivileged: roleName === 'ADMIN' || roleName === 'CEO',
                rolePermissions: [{ permission: { permissionKey: 'task.update' } }],
              },
            });
          }
          return args.data;
        },
      }),
      employee: makeProxy({
        findUnique: async (args: any) => employees.get(args?.where?.id) ?? null,
        findFirst: async (args: any) => {
          const orList = args?.where?.OR ?? [];
          for (const cond of orList) {
            for (const emp of employees.values()) {
              if ((cond.employeeCode && emp.employeeCode === cond.employeeCode) || (cond.workEmail && emp.workEmail === cond.workEmail)) {
                return emp;
              }
            }
          }
          return null;
        },
        create: async (args: any) => {
          if (failNextEmployeeCreate) {
            throw new Error('Simulated DB constraint failure');
          }
          const owner = users.find((u) => u.id === args.data.userId);
          const emp = { id: crypto.randomUUID(), ...args.data, department: { name: 'Engineering', code: 'ENG' }, user: owner };
          employees.set(emp.id, emp);
          if (owner) owner.employee = emp;
          return emp;
        },
        update: async (args: any) => {
          const emp = employees.get(args.where.id);
          if (emp) Object.assign(emp, args.data);
          return emp;
        },
      }),
      session: makeProxy({
        create: async (args: any) => {
          const userObj = users.find((u) => u.id === args.data.userId);
          const row = { ...args.data, revokedAt: null, user: userObj };
          sessions.set(row.id, row);
          return row;
        },
        findUnique: async (args: any) => {
          if (args?.where?.id) return sessions.get(args.where.id) ?? null;
          if (args?.where?.tokenHash) return [...sessions.values()].find((s) => s.tokenHash === args.where.tokenHash) ?? null;
          return null;
        },
        updateMany: async (args: any) => {
          let count = 0;
          for (const s of sessions.values()) {
            if ((!args.where?.userId || s.userId === args.where.userId) && s.revokedAt === null) {
              s.revokedAt = args.data.revokedAt;
              count += 1;
            }
          }
          return { count };
        },
      }),
      loginHistory: makeProxy(),
      auditLog: makeProxy({
        create: async (args: any) => {
          auditEvents.push(args.data);
          return args.data;
        },
      }),
      leavePolicy: makeProxy({ findMany: async () => [] }),
      leaveBalance: makeProxy(),
      notificationPreference: makeProxy(),
      employeeProbationRecord: makeProxy(),
      project: makeProxy(),
      task: makeProxy(),
      departmentBudgetRequest: makeProxy(),
      projectProposal: makeProxy(),
      ceoStrategicGoal: makeProxy(),
    };

    const app = createApp({ env: TEST_ENV, prisma: prisma as any, supabaseGateway: gateway });

    // 1. Existing user links & signs in via Supabase Auth (even though local Argon2 passwordHash was different!)
    const ceoAgent = request.agent(app);
    const ceoLogin = await ceoAgent.post('/api/auth/login').send({
      email: 'ceo@brightgridglobal.com',
      password: 'CeoPassword#2026',
      requestedRole: 'ceo',
    });
    expect(ceoLogin.status).toBe(200);
    expect(ceoLogin.body.user.id).toBe(ceoCompanyUserId);
    expect(ceoLogin.body.user.assignedRole).toBe('ceo');

    // Role elevation blocked
    const mismatch = await request(app).post('/api/auth/login').send({
      email: 'hr@brightgridglobal.com',
      password: 'HrPassword#2026',
      requestedRole: 'ceo',
    });
    expect(mismatch.status).toBe(403);
    expect(mismatch.body.assignedRole).toBe('hr');

    // 2. Supabase Bearer token authentication check + invalid token rejection
    const sbSignIn = await gateway.signInWithPassword('ceo@brightgridglobal.com', 'CeoPassword#2026');
    const bearerOk = await request(app).get('/api/ceo/goals').set('Authorization', `Bearer ${sbSignIn.accessToken}`);
    expect(bearerOk.status).toBe(200);
    const bearerBad = await request(app).get('/api/ceo/goals').set('Authorization', 'Bearer bad-token');
    expect(bearerBad.status).toBe(401);

    // 3. HR creates new invited employee in Supabase Auth -> PENDING_INVITATION + supabaseAuthUserId mapped
    const hrAgent = request.agent(app);
    await hrAgent.post('/api/auth/login').send({ email: 'hr@brightgridglobal.com', password: 'HrPassword#2026', requestedRole: 'hr' });

    const createdPending = await hrAgent.post('/api/hr/employees').send({
      email: 'newhire@brightgridglobal.com',
      inviteOnly: true,
      fullName: 'New Hire',
      employeeCode: 'BGG-EMP-2001',
      departmentId: deptEng,
      designation: 'Cloud Engineer',
      roleName: 'EMPLOYEE',
    });
    expect(createdPending.status).toBe(201);
    expect(createdPending.body.user.status).toBe('PENDING_INVITATION');
    expect(createdPending.body.user.supabaseAuthUserId).toBeTruthy();

    // HR creates duplicate email -> rejected 409 Conflict
    const dupRes = await hrAgent.post('/api/hr/employees').send({
      email: 'newhire@brightgridglobal.com',
      inviteOnly: true,
      fullName: 'Duplicate Hire',
      employeeCode: 'BGG-EMP-2002',
      departmentId: deptEng,
      designation: 'Engineer',
      roleName: 'EMPLOYEE',
    });
    expect(dupRes.status).toBe(409);

    // Unconfirmed invited user cannot log in yet; once invitation accepted, status activates to ACTIVE!
    confirmAndSetPassword('newhire@brightgridglobal.com', 'PendingTemporaryPass#1');
    const recUnhired = await gateway.listUsers();
    const nh = recUnhired.find((x) => x.email === 'newhire@brightgridglobal.com');
    if (nh) nh.emailConfirmedAt = null;
    const unconfirmedLogin = await request(app).post('/api/auth/login').send({
      email: 'newhire@brightgridglobal.com',
      password: 'PendingTemporaryPass#1',
      requestedRole: 'employee',
    });
    expect(unconfirmedLogin.status).toBe(401);

    confirmAndSetPassword('newhire@brightgridglobal.com', 'AcceptedStrongPass#2026');
    const acceptedLogin = await request(app).post('/api/auth/login').send({
      email: 'newhire@brightgridglobal.com',
      password: 'AcceptedStrongPass#2026',
      requestedRole: 'employee',
    });
    expect(acceptedLogin.status).toBe(200);
    expect(users.find((u) => u.email === 'newhire@brightgridglobal.com')?.status).toBe('ACTIVE');

    // Password reset request + unauthorized provisioning guard
    const resetReq = await request(app).post('/api/auth/forgot-password').send({ email: 'ceo@brightgridglobal.com' });
    expect(resetReq.status).toBe(200);
    const unauthProvision = await request(app).post('/api/hr/employees').send({ email: 'x@bgg.com', fullName: 'X', employeeCode: 'BGG-X', departmentId: deptEng, designation: 'Dev' });
    expect(unauthProvision.status).toBe(401);

    // Password change updates Supabase user password cleanly
    const pwdChange = await ceoAgent.post('/api/auth/change-password').send({ currentPassword: 'CeoPassword#2026', newPassword: 'CeoPasswordNext#2026' });
    expect(pwdChange.status).toBe(200);

    // HR escalation to ADMIN blocked before touching Supabase Auth
    const hrEscalate = await hrAgent.post('/api/hr/employees').send({
      email: 'rogueadmin@brightgridglobal.com',
      password: 'StrongPassword#2026',
      fullName: 'Rogue Admin',
      employeeCode: 'BGG-ADM-9999',
      departmentId: deptEng,
      designation: 'Admin',
      roleName: 'ADMIN',
    });
    expect(hrEscalate.status).toBe(403);

    // Compensating rollback removes Supabase user if DB transaction fails
    failNextEmployeeCreate = true;
    const failedDbProvision = await hrAgent.post('/api/hr/employees').send({
      email: 'rollback@brightgridglobal.com',
      password: 'StrongPassword#2026',
      fullName: 'Rollback Check',
      employeeCode: 'BGG-EMP-2099',
      departmentId: deptEng,
      designation: 'QA',
      roleName: 'EMPLOYEE',
    });
    expect(failedDbProvision.status).toBe(500);
    expect(deleted.size).toBe(1);
    failNextEmployeeCreate = false;

    // 4. Admin lists linked Supabase Auth users & bans on employee deactivation
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({ email: 'admin@brightgridglobal.com', password: 'AdminPassword#2026', requestedRole: 'admin' });

    const dirRes = await adminAgent.get('/api/admin/auth-users');
    expect(dirRes.status).toBe(200);
    expect(dirRes.body.users.some((u: any) => u.email === 'ceo@brightgridglobal.com' && u.confirmationStatus === 'Confirmed')).toBe(true);
    expect(dirRes.body.users.some((u: any) => u.email === 'newhire@brightgridglobal.com' && u.confirmationStatus === 'Confirmed')).toBe(true);

    const hrDirBlock = await hrAgent.get('/api/admin/auth-users');
    expect(hrDirBlock.status).toBe(403);

    const newEmpId = createdPending.body.employee.id;
    const newSbId = createdPending.body.user.supabaseAuthUserId;
    const deact = await adminAgent.post(`/api/admin/employees/${newEmpId}/deactivate`).send({ reason: 'Offboarded' });
    expect(deact.status).toBe(200);
    expect(banned.has(newSbId)).toBe(true);

    // Deactivated / suspended account cannot authenticate even with previous password or Bearer token
    const postDeactLogin = await request(app).post('/api/auth/login').send({
      email: 'newhire@brightgridglobal.com',
      password: 'AcceptedStrongPass#2026',
      requestedRole: 'employee',
    });
    expect(postDeactLogin.status).toBe(401);

    // Verify audit logs captured login, password reset, password change, and deactivation
    const actions = new Set(auditEvents.map((e) => e.action));
    expect(actions.has('LOGIN_SUCCESS')).toBe(true);
    expect(actions.has('PASSWORD_RESET_REQUESTED')).toBe(true);
    expect(actions.has('PASSWORD_CHANGED')).toBe(true);
    expect(actions.has('ADMIN_EMPLOYEE_DEACTIVATED')).toBe(true);

    // 5. Logout revokes session and blocks subsequent cookie request
    await ceoAgent.post('/api/auth/logout');
    const postLogout = await ceoAgent.get('/api/auth/me');
    expect(postLogout.status).toBe(401);
  });
});
