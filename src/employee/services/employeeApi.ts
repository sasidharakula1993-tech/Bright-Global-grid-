import type { DashboardOverviewData, EmployeeModuleId, GlobalSearchResult } from '../types/employee';
import { apiRequest, type EntityId } from '../../utils/apiClient';

const apiFetch = apiRequest;

export const employeeApi = {
  // Overview & Search
  getOverview: () => apiFetch<DashboardOverviewData>('/api/employee/overview'),
  savePreferences: (hiddenWidgets: string[], pinnedShortcuts: string[]) =>
    apiFetch<{ hiddenWidgets: string[]; pinnedShortcuts: string[] }>('/api/employee/preferences', {
      method: 'PUT',
      body: JSON.stringify({ hiddenWidgets, pinnedShortcuts }),
    }),
  globalSearch: (q: string, category = 'all') =>
    apiFetch<{ results: GlobalSearchResult[] }>(
      `/api/employee/search?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`,
    ),

  // Attendance & Shifts
  getAttendance: (view = 'all') =>
    apiFetch<Record<string, any>>(`/api/employee/attendance?view=${encodeURIComponent(view)}`),
  getWorkSession: () =>
    apiFetch<{ workSession: import('../types/employee').WorkSessionState }>('/api/employee/attendance/work-session'),
  startWork: (payload: { workLocation?: string; remarks?: string } = {}) =>
    apiFetch<{ record: Record<string, any>; workSession: import('../types/employee').WorkSessionState; message: string }>(
      '/api/employee/attendance/start-work',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  endWork: (payload: { eodSummary?: string; remarks?: string } = {}) =>
    apiFetch<{
      record: Record<string, any>;
      workSession: import('../types/employee').WorkSessionState;
      workedSeconds: number;
      message: string;
    }>('/api/employee/attendance/end-work', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitManualLogin: (payload: {
    attendanceDate: string;
    manualLoginTime: string;
    workLocation: string;
    remarks: string;
  }) =>
    apiFetch<Record<string, any>>('/api/employee/attendance/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitManualLogout: (payload: {
    attendanceDate: string;
    manualLogoutTime: string;
    eodSummary: string;
    remarks: string;
  }) =>
    apiFetch<Record<string, any>>('/api/employee/attendance/logout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  startBreak: (payload: {
    attendanceDate: string;
    breakStart: string;
    breakType: string;
    notes: string;
  }) =>
    apiFetch<Record<string, any>>('/api/employee/attendance/breaks/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  endBreak: (payload: { breakId: EntityId; breakEnd: string }) =>
    apiFetch<Record<string, any>>('/api/employee/attendance/breaks/end', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitCorrection: (payload: {
    attendanceDate: string;
    requestedLoginTime?: string;
    requestedLogoutTime?: string;
    reason: string;
  }) =>
    apiFetch<Record<string, any>>('/api/employee/attendance/corrections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getShifts: () => apiFetch<Record<string, any>>('/api/employee/attendance/shifts'),
  requestShiftChange: (payload: {
    requestedShiftId: EntityId;
    effectiveDate: string;
    reason: string;
  }) =>
    apiFetch<Record<string, any>>('/api/employee/attendance/shifts/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Tasks, Projects & Work Reports
  getTasks: (status = 'All') =>
    apiFetch<Record<string, any>>(`/api/employee/tasks?status=${encodeURIComponent(status)}`),
  updateTask: (taskId: EntityId, payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>(`/api/employee/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getProjects: () => apiFetch<Record<string, any>>('/api/employee/projects'),
  postProjectDiscussion: (projectId: EntityId, message: string) =>
    apiFetch<Record<string, any>>(`/api/employee/projects/${projectId}/discussions`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  getWorkReports: () => apiFetch<Record<string, any>>('/api/employee/work-reports'),
  submitWorkReport: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/work-reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Leaves, Calendar & Meetings
  getLeaves: () => apiFetch<Record<string, any>>('/api/employee/leaves'),
  applyLeave: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/leaves', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cancelLeave: (leaveId: EntityId) =>
    apiFetch<Record<string, any>>(`/api/employee/leaves/${leaveId}/cancel`, { method: 'POST' }),
  getCalendar: () => apiFetch<Record<string, any>>('/api/employee/calendar'),
  respondCalendar: (eventId: EntityId, rsvpStatus: string) =>
    apiFetch<Record<string, any>>(`/api/employee/calendar/${eventId}/rsvp`, {
      method: 'PATCH',
      body: JSON.stringify({ rsvpStatus }),
    }),
  getMeetings: () => apiFetch<Record<string, any>>('/api/employee/meetings'),
  respondMeeting: (meetingId: EntityId, rsvpStatus: string, rescheduleReason = '') =>
    apiFetch<Record<string, any>>(`/api/employee/meetings/${meetingId}/rsvp`, {
      method: 'PATCH',
      body: JSON.stringify({ rsvpStatus, rescheduleReason }),
    }),

  // Payroll, Expenses & Travel
  getPayroll: () => apiFetch<Record<string, any>>('/api/employee/payroll'),
  submitTaxDeclaration: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/payroll/tax-declarations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitPayrollQuery: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/payroll/queries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getExpenses: () => apiFetch<Record<string, any>>('/api/employee/expenses'),
  submitExpense: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDraftExpense: (id: EntityId, payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>(`/api/employee/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getTravel: () => apiFetch<Record<string, any>>('/api/employee/travel'),
  submitTravel: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/travel', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Profile, Comms, Directory & Documents
  getProfile: () => apiFetch<Record<string, any>>('/api/employee/profile'),
  updateProfile: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAnnouncements: (scope = 'All') =>
    apiFetch<Record<string, any>>(`/api/employee/announcements?scope=${encodeURIComponent(scope)}`),
  getMessages: () => apiFetch<Record<string, any>>('/api/employee/messages'),
  sendMessage: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markMessageRead: (id: EntityId) =>
    apiFetch<Record<string, any>>(`/api/employee/messages/${id}/read`, { method: 'PATCH' }),
  getDirectory: (q = '', department = 'All') =>
    apiFetch<Record<string, any>>(
      `/api/employee/directory?q=${encodeURIComponent(q)}&department=${encodeURIComponent(department)}`,
    ),
  getDocuments: () => apiFetch<Record<string, any>>('/api/employee/documents'),
  uploadDocument: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  acknowledgeDocument: (id: EntityId) =>
    apiFetch<Record<string, any>>(`/api/employee/documents/${id}/acknowledge`, { method: 'POST' }),

  // Performance, Learning, Recognition, Assets, IT, Lifecycle, Surveys, Notifications, Support, Planner, Security
  getPerformance: () => apiFetch<{ goals: any[]; reviews: any[] }>('/api/employee/performance'),
  createGoal: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/performance/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGoal: (id: EntityId, payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>(`/api/employee/performance/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  submitSelfAssessment: (reviewId: EntityId, selfAssessment: string, requestDiscussion: boolean) =>
    apiFetch<Record<string, any>>(`/api/employee/performance/reviews/${reviewId}/self-assessment`, {
      method: 'POST',
      body: JSON.stringify({ selfAssessment, requestDiscussion }),
    }),
  getLearning: () =>
    apiFetch<{ courses: any[]; skills: any[]; mentorshipRequests?: any[] }>('/api/employee/learning'),
  requestMentorship: (payload: { focusArea: string; preferredMentor: string; goals: string }) =>
    apiFetch<Record<string, any>>('/api/employee/learning/mentorship', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCourseProgress: (courseId: EntityId, progressPercent: number) =>
    apiFetch<Record<string, any>>(`/api/employee/learning/courses/${courseId}/progress`, {
      method: 'POST',
      body: JSON.stringify({ progressPercent }),
    }),
  addSkill: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/learning/skills', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRecognition: () => apiFetch<Record<string, any>>('/api/employee/recognition'),
  getAssets: () => apiFetch<{ assets: any[]; requests: any[] }>('/api/employee/assets'),
  submitAssetRequest: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/assets/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getItRequests: () => apiFetch<{ tickets: any[] }>('/api/employee/it-requests'),
  submitItRequest: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/it-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getLifecycle: () => apiFetch<{ onboarding: any[]; offboarding: any[] }>('/api/employee/lifecycle'),
  toggleOnboardingItem: (id: EntityId, isCompleted: boolean) =>
    apiFetch<Record<string, any>>(`/api/employee/lifecycle/onboarding/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted }),
    }),
  submitOffboarding: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/lifecycle/offboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSurveys: () =>
    apiFetch<{ surveys: any[]; myResponses: any[]; wellbeing: any[] }>('/api/employee/surveys'),
  submitSurveyResponse: (surveyId: EntityId, rating: number, feedbackText: string) =>
    apiFetch<Record<string, any>>(`/api/employee/surveys/${surveyId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ rating, feedbackText }),
    }),
  getNotifications: () =>
    apiFetch<{ notifications: any[]; preferences: any }>('/api/employee/notifications'),
  markNotificationRead: (id: EntityId) =>
    apiFetch<Record<string, any>>(`/api/employee/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    apiFetch<Record<string, any>>('/api/employee/notifications/mark-all-read', { method: 'POST' }),
  saveNotificationPreferences: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getSupport: () => apiFetch<{ tickets: any[]; replies: any[] }>('/api/employee/support'),
  createSupportTicket: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/support', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  replySupportTicket: (id: EntityId, message: string) =>
    apiFetch<Record<string, any>>(`/api/employee/support/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  reopenSupportTicket: (id: EntityId) =>
    apiFetch<Record<string, any>>(`/api/employee/support/${id}/reopen`, { method: 'POST' }),
  getPlanner: () => apiFetch<Record<string, any>>('/api/employee/planner'),
  createNote: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>('/api/employee/planner', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNote: (id: EntityId, payload: Record<string, unknown>) =>
    apiFetch<Record<string, any>>(`/api/employee/planner/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteNote: (id: EntityId) =>
    apiFetch<Record<string, any>>(`/api/employee/planner/${id}`, { method: 'DELETE' }),

  // Auth & Security
  getSessions: () => apiFetch<Record<string, any>>('/api/auth/sessions'),
  revokeSession: (sessionId: string) =>
    apiFetch<Record<string, any>>(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, {
      method: 'POST',
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<Record<string, any>>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  logout: () => apiFetch<{ message: string }>('/api/auth/logout', { method: 'POST' }),
};

export type { EmployeeModuleId };
