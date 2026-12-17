import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ key: string; module: string; description: string }> = [
  { key: 'employee.create', module: 'employees', description: 'Create new employee & user onboarding records' },
  { key: 'employee.read', module: 'employees', description: 'Read employee records within authorized scope' },
  { key: 'employee.update', module: 'employees', description: 'Update permitted employee details' },
  { key: 'employee.deactivate', module: 'employees', description: 'Deactivate user/employee accounts' },
  { key: 'role.assign', module: 'rbac', description: 'Assign standard roles (privileged roles restricted to ADMIN)' },
  { key: 'attendance.read', module: 'attendance', description: 'View attendance records within authorized scope' },
  { key: 'attendance.update', module: 'attendance', description: 'Submit or adjust authorized attendance entries' },
  { key: 'leave.create', module: 'leave', description: 'Submit leave requests' },
  { key: 'leave.approve', module: 'leave', description: 'Approve or reject leave requests' },
  { key: 'task.create', module: 'tasks', description: 'Create work tasks' },
  { key: 'task.assign', module: 'tasks', description: 'Assign tasks to team members' },
  { key: 'task.update', module: 'tasks', description: 'Update task status and deliverables' },
  { key: 'payroll.read', module: 'finance', description: 'Read authorized payroll records' },
  { key: 'payroll.manage', module: 'finance', description: 'Calculate, approve, and process payroll' },
  { key: 'expense.manage', module: 'finance', description: 'Approve or reimburse company expenses' },
  { key: 'project.manage', module: 'projects', description: 'Create and manage projects and milestones' },
  { key: 'report.view', module: 'reports', description: 'View organizational analytics and executive reports' },
  { key: 'audit.read', module: 'security', description: 'Inspect security and system audit logs' },
  { key: 'system.manage', module: 'admin', description: 'Manage global system settings and privileged roles' },
];

const ROLE_DEFINITIONS: Array<{
  name: string;
  description: string;
  isPrivileged: boolean;
  permissions: string[];
}> = [
  {
    name: 'ADMIN',
    description: 'System Administrator with user, role, audit, and system configuration governance',
    isPrivileged: true,
    permissions: PERMISSIONS.map((p) => p.key),
  },
  {
    name: 'CEO',
    description: 'Chief Executive Officer with company-wide analytics, strategic oversight, and executive approvals',
    isPrivileged: true,
    permissions: [
      'employee.read',
      'attendance.read',
      'leave.approve',
      'project.manage',
      'payroll.read',
      'report.view',
      'audit.read',
    ],
  },
  {
    name: 'HR',
    description: 'Human Resources coordinator managing recruitment, onboarding, employee records, and leave',
    isPrivileged: false,
    permissions: [
      'employee.create',
      'employee.read',
      'employee.update',
      'attendance.read',
      'leave.create',
      'leave.approve',
      'report.view',
    ],
  },
  {
    name: 'FINANCE',
    description: 'Corporate Finance managing payroll runs, salaries, budgets, invoices, and expenses',
    isPrivileged: false,
    permissions: ['employee.read', 'payroll.read', 'payroll.manage', 'expense.manage', 'report.view'],
  },
  {
    name: 'PDO',
    description: 'Project Development Officer managing assigned projects, milestones, QA, and delivery',
    isPrivileged: false,
    permissions: ['project.manage', 'task.create', 'task.assign', 'task.update', 'report.view'],
  },
  {
    name: 'MANAGER',
    description: 'Department Manager governing assigned department projects, teams, and approvals',
    isPrivileged: false,
    permissions: [
      'employee.read',
      'attendance.read',
      'leave.approve',
      'task.create',
      'task.assign',
      'task.update',
      'project.manage',
      'report.view',
    ],
  },
  {
    name: 'TEAM_LEADER',
    description: 'Team Leader coordinating team tasks, reviews, attendance monitoring, and reports',
    isPrivileged: false,
    permissions: ['employee.read', 'attendance.read', 'task.create', 'task.assign', 'task.update', 'report.view'],
  },
  {
    name: 'EMPLOYEE',
    description: 'Standard Employee managing attendance, tasks, leave, and self-service records',
    isPrivileged: false,
    permissions: ['attendance.update', 'leave.create', 'task.update'],
  },
];

async function main() {
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { permissionKey: p.key },
      update: { module: p.module, description: p.description },
      create: { permissionKey: p.key, module: p.module, description: p.description },
    });
  }

  for (const r of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description, isPrivileged: r.isPrivileged },
      create: { name: r.name, description: r.description, isPrivileged: r.isPrivileged },
    });

    for (const permKey of r.permissions) {
      const perm = await prisma.permission.findUnique({ where: { permissionKey: permKey } });
      if (!perm) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }

  const defaultDepts = [
    { code: 'ENG', name: 'Engineering & AI Platform' },
    { code: 'HR', name: 'Human Resources & People Ops' },
    { code: 'FIN', name: 'Corporate Finance & Treasury' },
    { code: 'PDO', name: 'Product & Delivery Operations' },
  ];
  for (const d of defaultDepts) {
    await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name },
      create: { code: d.code, name: d.name },
    });
  }

  const leaveTypes = [
    { name: 'Casual Leave', annualQuota: 12, requiresDoc: false },
    { name: 'Sick Leave', annualQuota: 10, requiresDoc: true },
    { name: 'Earned Leave', annualQuota: 15, requiresDoc: false },
  ];
  for (const lt of leaveTypes) {
    await prisma.leaveType.upsert({
      where: { name: lt.name },
      update: { annualQuota: lt.annualQuota, requiresDoc: lt.requiresDoc },
      create: lt,
    });
  }

  console.log('[Bright Grid Global] Idempotent PostgreSQL RBAC & organization seed complete.');
}

main()
  .catch((err) => {
    console.error('[Seed Error]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
