export type TeamLeaderModuleId =
  | 'dashboard'
  | 'profile'
  | 'my-team'
  | 'team-directory'
  | 'team-structure'
  | 'team-availability'
  | 'workload'
  | 'task-assignment'
  | 'task-monitoring'
  | 'task-reviews'
  | 'projects'
  | 'milestones'
  | 'goals'
  | 'team-attendance'
  | 'attendance-corrections'
  | 'team-leave-calendar'
  | 'leave-requests'
  | 'team-performance'
  | 'individual-progress'
  | 'feedback-reviews'
  | 'training'
  | 'recognition'
  | 'messages'
  | 'announcements'
  | 'meetings'
  | 'documents'
  | 'issues'
  | 'resources'
  | 'escalations'
  | 'reports'
  | 'notifications'
  | 'support'
  | 'settings';

export interface TlSearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  module: TeamLeaderModuleId;
}

export interface TlOverviewData {
  leader: Record<string, any>;
  teams: Array<Record<string, any>>;
  summaryCards: {
    totalTeamMembers: number;
    activeEmployees: number;
    employeesOnLeave: number;
    employeesAbsent: number;
    tasksAssigned: number;
    tasksCompleted: number;
    pendingTasks: number;
    overdueTasks: number;
    activeProjects: number;
    upcomingDeadlines: number;
    teamProductivity: number;
    pendingTeamRequests: number;
  };
  charts: {
    attendanceSeries: Array<{ attendance_date: string; present_count: number; total_hours: number }>;
    workloadDistribution: Array<{
      employeeId: number;
      fullName: string;
      capacityHours: number;
      allocatedHours: number;
      pendingTasks: number;
    }>;
    projectProgress: Array<{ name: string; progress: number; status: string }>;
    taskStatusDistribution: Array<{ status: string; count: number }>;
  };
  notifications: Array<Record<string, any>>;
}
