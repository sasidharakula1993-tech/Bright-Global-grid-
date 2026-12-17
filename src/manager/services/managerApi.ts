import type { ManagerOverviewData, ManagerSearchResult } from '../types/manager';
import { apiRequest, type EntityId } from '../../utils/apiClient';

const mgrFetch = apiRequest;

export const managerApi = {
  getOverview: (range = 'month', startDate = '', endDate = '') => {
    const qs = new URLSearchParams({ range });
    if (startDate) qs.set('startDate', startDate);
    if (endDate) qs.set('endDate', endDate);
    return mgrFetch<ManagerOverviewData>(`/api/manager/overview?${qs.toString()}`);
  },
  saveTheme: (themeMode: 'light' | 'dark') =>
    mgrFetch<{ themeMode: 'light' | 'dark' }>('/api/manager/preferences', {
      method: 'PUT',
      body: JSON.stringify({ themeMode }),
    }),
  search: (q: string) =>
    mgrFetch<{ results: ManagerSearchResult[] }>(`/api/manager/search?q=${encodeURIComponent(q)}`),

  getDepartment: () =>
    mgrFetch<{ departments: any[]; details: any[]; goals: any[]; teams: any[]; announcements: any[] }>(
      '/api/manager/department',
    ),
  updateDepartment: (payload: Record<string, unknown>) =>
    mgrFetch<{ message: string }>('/api/manager/department', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getTeamLeaders: () =>
    mgrFetch<{ teamLeaders: any[]; teamReports: any[]; feedback: any[] }>('/api/manager/team-leaders'),
  sendTlFeedback: (tlId: EntityId, payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>(`/api/manager/team-leaders/${tlId}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reviewTeamReport: (reportId: EntityId, feedback: string) =>
    mgrFetch<Record<string, any>>(`/api/manager/team-leaders/reports/${reportId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    }),

  getEmployees: (q = '') =>
    mgrFetch<{ employees: any[] }>(`/api/manager/employees?q=${encodeURIComponent(q)}`),
  getEmployeeDetail: (id: EntityId) =>
    mgrFetch<{ employee: any; tasks: any[]; projects: any[]; attendance: any[]; leaves: any[]; reviews: any[] }>(
      `/api/manager/employees/${id}`,
    ),

  getProjects: () =>
    mgrFetch<{ projects: any[]; milestones: any[]; members: any[]; risks: any[]; canCreateProjects: boolean }>(
      '/api/manager/projects',
    ),
  createProject: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProject: (id: EntityId, payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>(`/api/manager/projects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getTasks: () => mgrFetch<{ tasks: any[]; activity: any[] }>('/api/manager/tasks'),
  createTask: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id: EntityId, payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>(`/api/manager/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getAttendance: () =>
    mgrFetch<{ records: any[]; corrections: any[]; auditLogs: any[]; canApproveCorrections: boolean }>(
      '/api/manager/attendance',
    ),
  reviewCorrection: (id: EntityId, decision: string, remarks: string) =>
    mgrFetch<Record<string, any>>(`/api/manager/attendance/corrections/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, remarks }),
    }),

  getLeaves: () =>
    mgrFetch<{ requests: any[]; canApproveLeaves: boolean }>('/api/manager/leaves'),
  reviewLeave: (id: EntityId, decision: string, comments: string) =>
    mgrFetch<Record<string, any>>(`/api/manager/leaves/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comments }),
    }),

  getPerformance: () => mgrFetch<{ kpis: any; goals: any[] }>('/api/manager/performance'),
  createGoal: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/performance/goals', { method: 'POST', body: JSON.stringify(payload) }),

  getWorkload: () =>
    mgrFetch<{ capacity: any[]; assignableTasks: any[] }>('/api/manager/workload'),

  getCommunications: () =>
    mgrFetch<{ meetings: any[]; actionItems: any[]; announcements: any[]; messages: any[] }>(
      '/api/manager/communications',
    ),
  createAnnouncement: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/communications/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createMeeting: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/communications/meetings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendMessage: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/communications/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getIssues: () => mgrFetch<{ issues: any[]; escalations: any[] }>('/api/manager/issues'),
  createIssue: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/issues', { method: 'POST', body: JSON.stringify(payload) }),
  escalateIssue: (id: EntityId, details: string) =>
    mgrFetch<Record<string, any>>(`/api/manager/issues/${id}/escalate`, {
      method: 'POST',
      body: JSON.stringify({ details }),
    }),

  getBudget: () =>
    mgrFetch<{ budgetDetails: any[]; expenses: any[]; requests: any[] }>('/api/manager/budget'),
  submitBudgetRequest: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/budget/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNotifications: () =>
    mgrFetch<{ notifications: any[]; preferences: any }>('/api/manager/notifications'),
  markNotificationRead: (id: EntityId) =>
    mgrFetch<Record<string, any>>(`/api/manager/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    mgrFetch<Record<string, any>>('/api/manager/notifications/mark-all-read', { method: 'POST' }),
  saveNotificationPreferences: (payload: Record<string, unknown>) =>
    mgrFetch<Record<string, any>>('/api/manager/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getProfile: () =>
    mgrFetch<{ profile: any; assignedDepartments: any[] }>('/api/manager/profile'),
  updateProfile: (payload: Record<string, unknown>) =>
    mgrFetch<{ message: string }>('/api/manager/profile', { method: 'PUT', body: JSON.stringify(payload) }),

  getSessions: () => mgrFetch<Record<string, any>>('/api/auth/sessions'),
  revokeSession: (id: string) =>
    mgrFetch<Record<string, any>>(`/api/auth/sessions/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    mgrFetch<Record<string, any>>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  logout: () => mgrFetch<{ message: string }>('/api/auth/logout', { method: 'POST' }),
};
