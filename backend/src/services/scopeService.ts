import type { PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { ForbiddenError } from '../utils/errors.js';

export function requireEmployeeId(req: Request): string {
  const empId = req.userAuth?.employeeId;
  if (!empId) {
    throw new ForbiddenError('Forbidden: Active employee profile linkage is required for this portal.');
  }
  return empId;
}

export interface TeamScopeResult {
  teams: Array<{
    id: string;
    team_code: string;
    name: string;
    department_id: string;
    department_name: string;
    leader_employee_id: string;
    description: string;
    can_approve_attendance_corrections: number;
    can_approve_leaves: number;
    created_at: string;
  }>;
  teamIds: string[];
  memberEmployeeIds: string[];
  canApproveLeaves: boolean;
  canApproveAttendanceCorrections: boolean;
}

export async function getAuthorizedTeamScope(
  prisma: PrismaClient,
  leaderEmployeeId: string,
): Promise<TeamScopeResult> {
  const teams = await prisma.team.findMany({
    where: { leaderEmployeeId },
    include: {
      department: { select: { name: true } },
      members: { select: { employeeId: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const memberSet = new Set<string>();
  const mappedTeams = teams.map((t) => {
    for (const m of t.members) {
      memberSet.add(m.employeeId);
    }
    return {
      id: t.id,
      team_code: t.teamCode,
      name: t.name,
      department_id: t.departmentId,
      department_name: t.department.name,
      leader_employee_id: t.leaderEmployeeId,
      description: t.description,
      can_approve_attendance_corrections: t.canApproveAttendanceCorrections ? 1 : 0,
      can_approve_leaves: t.canApproveLeaves ? 1 : 0,
      created_at: t.createdAt.toISOString(),
    };
  });

  return {
    teams: mappedTeams,
    teamIds: teams.map((t) => t.id),
    memberEmployeeIds: Array.from(memberSet),
    canApproveLeaves: teams.some((t) => t.canApproveLeaves),
    canApproveAttendanceCorrections: teams.some((t) => t.canApproveAttendanceCorrections),
  };
}

export interface ManagerScopeResult {
  departments: Array<{
    id: string;
    name: string;
    code: string;
    head_name: string;
    can_create_projects: number;
    can_approve_leaves: number;
    can_approve_attendance_corrections: number;
    can_view_project_budgets: number;
  }>;
  departmentIds: string[];
  teamIds: string[];
  teamLeaderIds: string[];
  employeeIds: string[];
  permissions: {
    canCreateProjects: boolean;
    canApproveLeaves: boolean;
    canApproveAttendanceCorrections: boolean;
    canViewProjectBudgets: boolean;
  };
}

export async function getAuthorizedManagerScope(
  prisma: PrismaClient,
  managerEmployeeId: string,
): Promise<ManagerScopeResult> {
  const assignments = await prisma.managerDepartment.findMany({
    where: { managerEmployeeId },
    include: {
      department: {
        select: {
          id: true,
          name: true,
          code: true,
          headName: true,
        },
      },
    },
    orderBy: { departmentId: 'asc' },
  });

  const departmentIds = assignments.map((a) => a.departmentId);
  if (departmentIds.length === 0) {
    return {
      departments: [],
      departmentIds: [],
      teamIds: [],
      teamLeaderIds: [],
      employeeIds: [],
      permissions: {
        canCreateProjects: false,
        canApproveLeaves: false,
        canApproveAttendanceCorrections: false,
        canViewProjectBudgets: false,
      },
    };
  }

  const [teams, employees] = await Promise.all([
    prisma.team.findMany({
      where: { departmentId: { in: departmentIds } },
      select: { id: true, leaderEmployeeId: true },
    }),
    prisma.employee.findMany({
      where: { departmentId: { in: departmentIds } },
      select: { id: true },
    }),
  ]);

  return {
    departments: assignments.map((a) => ({
      id: a.department.id,
      name: a.department.name,
      code: a.department.code,
      head_name: a.department.headName,
      can_create_projects: a.canCreateProjects ? 1 : 0,
      can_approve_leaves: a.canApproveLeaves ? 1 : 0,
      can_approve_attendance_corrections: a.canApproveAttendanceCorrection ? 1 : 0,
      can_view_project_budgets: a.canViewProjectBudgets ? 1 : 0,
    })),
    departmentIds,
    teamIds: teams.map((t) => t.id),
    teamLeaderIds: Array.from(new Set(teams.map((t) => t.leaderEmployeeId))),
    employeeIds: employees.map((e) => e.id),
    permissions: {
      canCreateProjects: assignments.some((a) => a.canCreateProjects),
      canApproveLeaves: assignments.some((a) => a.canApproveLeaves),
      canApproveAttendanceCorrections: assignments.some((a) => a.canApproveAttendanceCorrection),
      canViewProjectBudgets: assignments.some((a) => a.canViewProjectBudgets),
    },
  };
}

export async function isPdoAssignedToProject(
  prisma: PrismaClient,
  pdoEmployeeId: string,
  projectId: string,
): Promise<boolean> {
  const found = await prisma.pdoProjectAssignment.findFirst({
    where: { pdoEmployeeId, projectId },
    select: { id: true },
  });
  return Boolean(found);
}
