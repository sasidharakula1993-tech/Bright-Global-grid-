import { apiRequest, buildApiUrl, type EntityId } from '../../utils/apiClient';

const request = apiRequest;

export const ceoApi = {
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getOverview: (range = 'all') => request<Record<string, any>>(`/api/ceo/overview?range=${encodeURIComponent(range)}`),
  search: (q: string) => request<{ results: Array<{ kind: string; title: string; subtitle: string; module: string }> }>(`/api/ceo/search?q=${encodeURIComponent(q)}`),
  getDepartments: () => request<{ departments: any[]; leadership: any[] }>('/api/ceo/departments'),
  createDepartment: (payload: { code: string; name: string; mission: string; annualBudgetUsd: number }) =>
    request<{ department: any }>('/api/ceo/departments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDepartment: (id: EntityId, payload: { mission?: string; status?: string }) =>
    request<{ ok: boolean }>(`/api/ceo/departments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getWorkforce: () =>
    request<{ employees: any[]; stats: { total: number; presentToday: number; onLeaveToday: number } }>('/api/ceo/workforce'),
  updateReportingLine: (employeeId: EntityId, reportingManagerName: string) =>
    request<{ ok: boolean }>(`/api/ceo/workforce/${employeeId}/reporting`, {
      method: 'PATCH',
      body: JSON.stringify({ reportingManagerName }),
    }),
  getProjects: () => request<{ projects: any[]; proposals: any[]; departments: any[] }>('/api/ceo/projects'),
  createProject: (payload: {
    name: string;
    description: string;
    departmentId: EntityId;
    managerName: string;
    startDate: string;
    endDate: string;
  }) =>
    request<{ project: any }>('/api/ceo/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (id: EntityId, payload: { status?: string; progressPercent?: number }) =>
    request<{ project: any }>(`/api/ceo/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getFinancialOversight: () =>
    request<{ deptBudgets: any[]; payrollSummary: any[]; recentInvoices: any[]; revenueEntries: any[] }>(
      '/api/ceo/financial-oversight',
    ),
  getGoals: () => request<{ goals: any[] }>('/api/ceo/goals'),
  createGoal: (payload: {
    title: string;
    pillar: string;
    ownerName: string;
    targetValue: number;
    currentValue: number;
    unit: string;
    targetQuarter: string;
  }) =>
    request<{ goal: any }>('/api/ceo/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGoal: (id: EntityId, payload: { currentValue?: number; status?: string }) =>
    request<{ goal: any }>(`/api/ceo/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteGoal: (id: EntityId) => request<{ ok: boolean }>(`/api/ceo/goals/${id}`, { method: 'DELETE' }),
  getApprovals: () =>
    request<{ proposals: any[]; pdoRequests: any[]; deptBudgetRequests: any[]; escalations: any[]; decisions: any[] }>(
      '/api/ceo/approvals',
    ),
  decideApproval: (
    kind: 'proposal' | 'pdo-request' | 'dept-budget' | 'escalation',
    id: EntityId,
    decision: 'Approved' | 'Rejected',
    rationale: string,
  ) =>
    request<{ ok: boolean; decision: string }>(`/api/ceo/approvals/${kind}/${id}`, {
      method: 'POST',
      body: JSON.stringify({ decision, rationale }),
    }),
  getRisks: () => request<{ issues: any[]; escalations: any[] }>('/api/ceo/risks'),
  updateIssueStatus: (id: EntityId, status: string) =>
    request<{ ok: boolean }>(`/api/ceo/risks/issue/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getCommunication: () => request<{ announcements: any[]; meetings: any[] }>('/api/ceo/communication'),
  postAnnouncement: (title: string, content: string, priority: 'Normal' | 'High', scope: 'Company' | 'Notice' | 'News' = 'Company') =>
    request<{ announcement: any }>('/api/ceo/announcements', {
      method: 'POST',
      body: JSON.stringify({ title, content, priority, scope }),
    }),
  scheduleMeeting: (payload: {
    title: string;
    meetingDate: string;
    startTime: string;
    endTime: string;
    location: string;
    meetingLink: string;
    agenda: string;
  }) =>
    request<{ meeting: any }>('/api/ceo/meetings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getNotifications: () => request<{ notifications: any[] }>('/api/ceo/notifications'),
  markNotificationRead: (id: EntityId | 'all') =>
    request<{ ok: boolean }>(`/api/ceo/notifications/${id}/read`, { method: 'PATCH' }),
  getProfile: () => request<{ profile: any; loginHistory: any[]; auditTrail: any[] }>('/api/ceo/profile'),
  updateProfile: (payload: { workLocation?: string; phone?: string }) =>
    request<{ profile: any }>('/api/ceo/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getSessions: () => request<{ sessions: any[]; loginHistory: any[] }>('/api/auth/sessions'),
  revokeSession: (sessionId: string) =>
    request<{ ok: boolean }>(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' }),
  exportUrl: (kind: string, format: 'csv' | 'html') =>
    buildApiUrl(`/api/ceo/reports/export?kind=${encodeURIComponent(kind)}&format=${format}`),
};
