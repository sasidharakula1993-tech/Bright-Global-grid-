export type EmployeeModuleId =
  | 'dashboard'
  | 'tasks'
  | 'projects'
  | 'planner'
  | 'work-reports'
  | 'attendance'
  | 'working-hours'
  | 'shifts'
  | 'leaves'
  | 'calendar'
  | 'profile'
  | 'payroll'
  | 'expenses'
  | 'travel'
  | 'documents'
  | 'assets'
  | 'it-requests'
  | 'meetings'
  | 'messages'
  | 'announcements'
  | 'directory'
  | 'notifications'
  | 'performance'
  | 'learning'
  | 'career'
  | 'recognition'
  | 'support'
  | 'feedback'
  | 'settings'
  | 'onboarding';

export interface EmployeeProfile {
  id: number;
  employee_code: string;
  full_name: string;
  avatar_url: string;
  dob: string;
  phone: string;
  personal_email: string;
  work_email: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relation: string;
  department_id: number;
  department_name: string;
  designation: string;
  employment_type: string;
  joining_date: string;
  reporting_manager_name: string;
  work_location: string;
  grade: string;
  employment_status: string;
  work_experience_years: number;
  privacy_show_phone: number;
  privacy_show_email: number;
  profileCompletion?: number;
  currentDate?: string;
}

export interface WorkSessionState {
  status: 'IDLE' | 'ACTIVE' | 'COMPLETED';
  active: boolean;
  attendanceId: string | null;
  attendanceDate: string;
  startedAt: string | null;
  endedAt: string | null;
  breakMinutes: number;
  priorSeconds?: number;
  sessionSeconds?: number;
  workedSeconds: number;
  totalWorkMinutes: number;
  shiftTargetSeconds?: number;
  workLocation: string | null;
}

export interface DashboardOverviewData {
  employee: EmployeeProfile;
  summaryCards: {
    todaysAttendance: string;
    todaysWorkingMinutes: number;
    monthlyWorkingMinutes: number;
    pendingTasks: number;
    completedTasks: number;
    activeProjects: number;
    upcomingMeetings: number;
    leaveBalanceDays: number;
    pendingApprovals: number;
    monthlyPerformanceProgress: number;
    upcomingDeadlinesCount: number;
    latestAnnouncementsCount: number;
  };
  charts: {
    attendanceSeries: Array<{ date: string; hours: number; overtimeHours: number }>;
    taskDistribution: {
      completed: number;
      inProgress: number;
      pending: number;
      overdue: number;
    };
  };
  widgets: {
    upcomingCalendar: Array<{
      id: number;
      title: string;
      event_type: string;
      start_datetime: string;
      location: string;
    }>;
    upcomingMeetings: Array<{
      id: number;
      title: string;
      start_datetime: string;
      location: string;
      rsvp_status: string;
    }>;
    priorityTasks: Array<{
      id: number;
      task_code: string;
      title: string;
      due_date: string;
      priority: string;
      status: string;
      progress_percent: number;
      project_name: string | null;
    }>;
    announcements: Array<{
      id: number;
      title: string;
      body: string;
      scope: string;
      author_name: string;
      is_pinned: number;
      published_at: string;
    }>;
    notifications: Array<{
      id: number;
      type: string;
      title: string;
      message: string;
      link_module: string;
      is_read: number;
      created_at: string;
    }>;
    recentActivities: Array<{
      id: number;
      action: string;
      entity_type: string;
      created_at: string;
    }>;
  };
  workSession?: WorkSessionState;
  preferences: {
    hiddenWidgets: string[];
    pinnedShortcuts: string[];
  };
}

export interface GlobalSearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  module: EmployeeModuleId;
}
