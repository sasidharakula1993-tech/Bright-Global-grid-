import type { TlOverviewData, TlSearchResult } from '../types/teamLeader';
import { apiRequest, type EntityId } from '../../utils/apiClient';

const tlFetch = apiRequest;

export const teamLeaderApi = {
  getOverview: () => tlFetch<TlOverviewData>('/api/team-leader/overview'),
  search: (q: string) => tlFetch<{ results: TlSearchResult[] }>(`/api/team-leader/search?q=${encodeURIComponent(q)}`),

  getTeam: () => tlFetch<{ teams: any[]; members: any[]; teamProjects: any[] }>('/api/team-leader/team'),
  getMemberDetail: (employeeId: EntityId) =>
    tlFetch<{ member: any; tasks: any[]; attendance: any[]; leaves: any[]; projects: any[]; reviews: any[] }>(
      `/api/team-leader/team/members/${employeeId}`,
    ),

  getTasks: () => tlFetch<{ tasks: any[]; comments: any[]; reviewHistory: any[] }>('/api/team-leader/tasks'),
  createTask: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (taskId: EntityId, payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>(`/api/team-leader/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  reviewTask: (taskId: EntityId, decision: string, comments: string) =>
    tlFetch<Record<string, any>>(`/api/team-leader/tasks/${taskId}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comments }),
    }),

  getProjects: () =>
    tlFetch<{ projects: any[]; milestones: any[]; members: any[]; discussions: any[] }>('/api/team-leader/projects'),
  createProject: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProject: (projectId: EntityId, payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>(`/api/team-leader/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  addMilestone: (projectId: EntityId, payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>(`/api/team-leader/projects/${projectId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getGoals: () => tlFetch<{ goals: any[] }>('/api/team-leader/goals'),
  createGoal: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/goals', { method: 'POST', body: JSON.stringify(payload) }),
  updateGoal: (goalId: EntityId, payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>(`/api/team-leader/goals/${goalId}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getAttendance: (view = 'all') =>
    tlFetch<{ records: any[]; corrections: any[]; canApproveCorrections: boolean }>(
      `/api/team-leader/attendance?view=${encodeURIComponent(view)}`,
    ),
  reviewCorrection: (id: EntityId, decision: string, remarks: string) =>
    tlFetch<Record<string, any>>(`/api/team-leader/attendance/corrections/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, remarks }),
    }),

  getLeaves: () =>
    tlFetch<{ requests: any[]; canApproveLeaves: boolean }>('/api/team-leader/leaves'),
  reviewLeave: (id: EntityId, action: string, remarks: string) =>
    tlFetch<Record<string, any>>(`/api/team-leader/leaves/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, remarks }),
    }),

  getPerformance: () =>
    tlFetch<{ memberProgress: any[]; goals: any[]; reviews: any[] }>('/api/team-leader/performance'),
  submitReview: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/performance/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTraining: () =>
    tlFetch<{ skills: any[]; progress: any[]; recommendations: any[] }>('/api/team-leader/training'),
  recommendTraining: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/training/recommend', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRecognition: () =>
    tlFetch<{ verifiedAwards: any[]; recommendations: any[] }>('/api/team-leader/recognition'),
  submitRecognition: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/recognition', { method: 'POST', body: JSON.stringify(payload) }),

  getCommunications: () =>
    tlFetch<{ messages: any[]; announcements: any[]; recipients: any[] }>('/api/team-leader/communications'),
  sendMessage: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/communications/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createAnnouncement: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/communications/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMeetings: () => tlFetch<{ meetings: any[]; actionItems: any[] }>('/api/team-leader/meetings'),
  createMeeting: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/meetings', { method: 'POST', body: JSON.stringify(payload) }),
  addMeetingActionItem: (meetingId: EntityId, payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>(`/api/team-leader/meetings/${meetingId}/action-items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDocuments: () => tlFetch<{ documents: any[] }>('/api/team-leader/documents'),
  uploadDocument: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/documents', { method: 'POST', body: JSON.stringify(payload) }),

  getIssues: () => tlFetch<{ issues: any[]; comments: any[] }>('/api/team-leader/issues'),
  createIssue: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/issues', { method: 'POST', body: JSON.stringify(payload) }),
  updateIssue: (id: EntityId, payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>(`/api/team-leader/issues/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getResources: () => tlFetch<{ assignedAssets: any[]; requests: any[] }>('/api/team-leader/resources'),
  requestResource: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/resources', { method: 'POST', body: JSON.stringify(payload) }),

  getEscalations: () => tlFetch<{ escalations: any[] }>('/api/team-leader/escalations'),
  submitEscalation: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/escalations', { method: 'POST', body: JSON.stringify(payload) }),

  getReports: () => tlFetch<{ reports: any[] }>('/api/team-leader/reports'),
  submitReport: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/reports', { method: 'POST', body: JSON.stringify(payload) }),

  getProfile: () => tlFetch<{ profile: any; assignedTeams: any[] }>('/api/team-leader/profile'),
  updateProfile: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/profile', { method: 'PUT', body: JSON.stringify(payload) }),

  getNotifications: () =>
    tlFetch<{ notifications: any[]; preferences: any }>('/api/team-leader/notifications'),
  markNotificationRead: (id: EntityId) =>
    tlFetch<Record<string, any>>(`/api/team-leader/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    tlFetch<Record<string, any>>('/api/team-leader/notifications/mark-all-read', { method: 'POST' }),
  saveNotificationPreferences: (payload: Record<string, unknown>) =>
    tlFetch<Record<string, any>>('/api/team-leader/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getSessions: () => tlFetch<Record<string, any>>('/api/auth/sessions'),
  revokeSession: (id: string) =>
    tlFetch<Record<string, any>>(`/api/auth/sessions/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    tlFetch<Record<string, any>>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  logout: () => tlFetch<{ message: string }>('/api/auth/logout', { method: 'POST' }),
};
