export type ManagerModuleId =
  | 'overview'
  | 'department'
  | 'team-leaders'
  | 'employees'
  | 'projects'
  | 'tasks'
  | 'attendance'
  | 'leaves'
  | 'performance'
  | 'workload'
  | 'meetings'
  | 'reports'
  | 'issues'
  | 'budget'
  | 'notifications'
  | 'profile'
  | 'settings';

export interface ManagerSearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  module: ManagerModuleId;
}

export interface ManagerOverviewData {
  manager: Record<string, any>;
  departments: Array<Record<string, any>>;
  permissions: {
    canCreateProjects: boolean;
    canApproveLeaves: boolean;
    canApproveAttendanceCorrections: boolean;
    canViewProjectBudgets: boolean;
  };
  dateRange: { range: string; start: string; end: string };
  themeMode: 'light' | 'dark';
  summaryCards: {
    totalEmployees: number;
    totalTeamLeaders: number;
    activeProjects: number;
    completedProjects: number;
    pendingProjects: number;
    totalAssignedTasks: number;
    completedTasks: number;
    overdueTasks: number;
    attendanceSummaryCount: number;
    pendingLeaveRequests: number;
    departmentPerformanceScore: number;
    openDepartmentIssues: number;
  };
  charts: {
    attendanceTrends: Array<{ date: string; count: number; hours: number }>;
    projectStatus: Array<{ name: string; progress: number; status: string }>;
    taskCompletion: { completed: number; inProgress: number; review: number; overdue: number };
    workloadDistribution: Array<{
      employeeId: number;
      fullName: string;
      pendingTasks: number;
      allocatedHours: number;
    }>;
    departmentGoals: Array<Record<string, any>>;
  };
  notifications: Array<Record<string, any>>;
}
