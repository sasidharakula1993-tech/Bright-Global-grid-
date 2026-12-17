import { apiRequest, type EntityId } from '../../utils/apiClient';

const hrFetch = apiRequest;

export const hrApi = {
  getOverview: () => hrFetch<Record<string, any>>('/api/hr/overview'),
  search: (q: string) => hrFetch<{ results: any[] }>(`/api/hr/search?q=${encodeURIComponent(q)}`),

  getRecruitment: () =>
    hrFetch<{ jobs: any[]; candidates: any[]; departments: any[] }>('/api/hr/recruitment'),
  createJob: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/recruitment/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  addCandidate: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/recruitment/candidates', { method: 'POST', body: JSON.stringify(payload) }),
  updateCandidate: (id: EntityId, payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>(`/api/hr/recruitment/candidates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getEmployees: (q = '', dept = 'All') =>
    hrFetch<{ employees: any[]; departments: any[] }>(
      `/api/hr/employees?q=${encodeURIComponent(q)}&department=${encodeURIComponent(dept)}`,
    ),
  getEmployeeDetail: (id: EntityId) =>
    hrFetch<{ employee: any; documents: any[]; history: any[] }>(`/api/hr/employees/${id}`),
  updateEmployee: (id: EntityId, payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>(`/api/hr/employees/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  getLifecycle: () => hrFetch<{ onboarding: any[]; offboarding: any[] }>('/api/hr/lifecycle'),
  addOnboardingTask: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/lifecycle/onboarding', { method: 'POST', body: JSON.stringify(payload) }),
  updateOffboarding: (id: EntityId, payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>(`/api/hr/lifecycle/offboarding/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAttendance: () =>
    hrFetch<{ records: any[]; corrections: any[]; auditLogs: any[] }>('/api/hr/attendance'),
  reviewCorrection: (id: EntityId, decision: string, remarks: string) =>
    hrFetch<Record<string, any>>(`/api/hr/attendance/corrections/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, remarks }),
    }),

  getLeaves: () => hrFetch<{ requests: any[]; policies: any[] }>('/api/hr/leaves'),
  saveLeavePolicy: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/leaves/policies', { method: 'POST', body: JSON.stringify(payload) }),
  reviewLeave: (id: EntityId, decision: string, comments: string) =>
    hrFetch<Record<string, any>>(`/api/hr/leaves/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comments }),
    }),

  getPayrollCoordination: () =>
    hrFetch<{ coordinationRequests: any[]; payslipStatus: any[]; payrollQueries: any[] }>(
      '/api/hr/payroll-coordination',
    ),
  submitPayrollCoordination: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/payroll-coordination', { method: 'POST', body: JSON.stringify(payload) }),

  getPerformance: () => hrFetch<{ cycles: any[]; reviews: any[]; history: any[] }>('/api/hr/performance'),
  createCycle: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/performance/cycles', { method: 'POST', body: JSON.stringify(payload) }),

  getTraining: () => hrFetch<{ courses: any[]; enrollments: any[]; skills: any[] }>('/api/hr/training'),
  createCourse: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/training/courses', { method: 'POST', body: JSON.stringify(payload) }),

  getDocuments: () => hrFetch<{ documents: any[] }>('/api/hr/documents'),
  uploadDocument: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/documents', { method: 'POST', body: JSON.stringify(payload) }),

  getEngagement: () =>
    hrFetch<{ surveys: any[]; announcements: any[]; events: any[]; recognitions: any[] }>('/api/hr/engagement'),
  createAnnouncement: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/engagement/announcements', { method: 'POST', body: JSON.stringify(payload) }),
  createSurvey: (payload: Record<string, unknown>) =>
    hrFetch<Record<string, any>>('/api/hr/engagement/surveys', { method: 'POST', body: JSON.stringify(payload) }),

  getNotifications: () => hrFetch<{ notifications: any[] }>('/api/hr/notifications'),
  markNotificationRead: (id: EntityId) =>
    hrFetch<Record<string, any>>(`/api/hr/notifications/${id}/read`, { method: 'PATCH' }),
  getProfile: () => hrFetch<{ profile: any }>('/api/hr/profile'),
  getSessions: () => hrFetch<Record<string, any>>('/api/auth/sessions'),
  changePassword: (currentPassword: string, newPassword: string) =>
    hrFetch<Record<string, any>>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  logout: () => hrFetch<{ message: string }>('/api/auth/logout', { method: 'POST' }),
};
