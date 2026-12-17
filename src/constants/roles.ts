import type { RoleId, RoleOption } from '../types/auth';

export const ROLES: readonly RoleOption[] = [
  {
    id: 'employee',
    label: 'Employee',
    description: 'Your Work, Your Growth',
    dashboardTitle: 'Employee Dashboard',
    dashboardPath: '/dashboard/employee',
  },
  {
    id: 'team_leader',
    label: 'Team Leader',
    description: 'Lead Your Team',
    dashboardTitle: 'Team Leader Dashboard',
    dashboardPath: '/dashboard/team-leader',
  },
  {
    id: 'hr',
    label: 'HR',
    description: 'Manage People',
    dashboardTitle: 'HR Dashboard',
    dashboardPath: '/dashboard/hr',
  },
  {
    id: 'manager',
    label: 'Manager',
    description: 'Drive Performance',
    dashboardTitle: 'Manager Dashboard',
    dashboardPath: '/dashboard/manager',
  },
  {
    id: 'finance',
    label: 'Finance',
    description: 'Manage Finances',
    dashboardTitle: 'Finance Dashboard',
    dashboardPath: '/dashboard/finance',
  },
  {
    id: 'pdo',
    label: 'PDO',
    description: 'Plan & Deliver Projects',
    dashboardTitle: 'PDO Dashboard',
    dashboardPath: '/dashboard/pdo',
  },
  {
    id: 'ceo',
    label: 'CEO',
    description: 'Lead the Company',
    dashboardTitle: 'CEO Dashboard',
    dashboardPath: '/dashboard/ceo',
  },
] as const;

export const ROLE_MAP: Record<RoleId, RoleOption> = ROLES.reduce(
  (acc, role) => {
    acc[role.id] = role;
    return acc;
  },
  {} as Record<RoleId, RoleOption>,
);

export function isValidRoleId(value: unknown): value is RoleId {
  return typeof value === 'string' && value in ROLE_MAP;
}

export function normalizeRoleId(rawRole: unknown): RoleId | null {
  if (typeof rawRole !== 'string') {
    return null;
  }
  const normalized = rawRole.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return isValidRoleId(normalized) ? normalized : null;
}
