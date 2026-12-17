import { apiRequest, buildApiUrl, type EntityId } from '../../utils/apiClient';

const request = apiRequest;

export const pdoApi = {
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getOverview: () => request<Record<string, any>>('/api/pdo/overview'),
  getProposals: () => request<{ proposals: any[]; departments: any[] }>('/api/pdo/proposals'),
  createProposal: (payload: {
    title: string;
    departmentId: EntityId;
    objectives: string;
    scope: string;
    deliverablesSummary: string;
    dependenciesNote: string;
    estimatedBudgetUsd: number;
    startDate: string;
    targetEndDate: string;
    submitNow: boolean;
  }) =>
    request<{ proposal: any }>('/api/pdo/proposals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitProposal: (id: EntityId) =>
    request<{ proposal: any }>(`/api/pdo/proposals/${id}/submit`, { method: 'PATCH' }),
  getProjects: () =>
    request<{
      projects: any[];
      milestones: any[];
      members: any[];
      tasks: any[];
      discussions: any[];
    }>('/api/pdo/projects'),
  updateProject: (id: EntityId, payload: { progressPercent?: number; status?: string; description?: string }) =>
    request<{ project: any }>(`/api/pdo/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  createMilestone: (payload: { projectId: EntityId; title: string; dueDate: string; deliverables: string }) =>
    request<{ milestone: any }>('/api/pdo/milestones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMilestone: (id: EntityId, status: string) =>
    request<{ milestone: any }>(`/api/pdo/milestones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  createTask: (payload: {
    projectId: EntityId;
    employeeId: EntityId;
    title: string;
    description: string;
    dueDate: string;
    priority: string;
  }) =>
    request<{ task: any }>('/api/pdo/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reviewTask: (id: EntityId, decision: 'Completed' | 'Rework Required', feedback: string) =>
    request<{ task: any }>(`/api/pdo/tasks/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, feedback }),
    }),
  getQuality: () =>
    request<{ projects: any[]; qaReviews: any[]; techDocs: any[]; defects: any[]; risks: any[] }>('/api/pdo/quality'),
  createQaReview: (payload: { projectId: EntityId; deliverableTitle: string; stage: string; checklistSummary: string }) =>
    request<{ qaReview: any }>('/api/pdo/qa-reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  decideQaReview: (id: EntityId, qaStatus: 'QA Approved' | 'Changes Required', checklistSummary?: string) =>
    request<{ qaReview: any }>(`/api/pdo/qa-reviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ qaStatus, checklistSummary }),
    }),
  createTechDoc: (payload: { projectId: EntityId; docType: string; title: string; version: string; summary: string }) =>
    request<{ doc: any }>('/api/pdo/tech-docs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createDefect: (payload: { projectId: EntityId; title: string; severity: string; assignedToName: string }) =>
    request<{ defect: any }>('/api/pdo/defects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDefect: (id: EntityId, status: string) =>
    request<{ defect: any }>(`/api/pdo/defects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getResources: () => request<{ requests: any[] }>('/api/pdo/resources'),
  createBudgetRequest: (payload: {
    projectId: EntityId;
    requestType: 'Resource Request' | 'Budget Adjustment';
    title: string;
    amountUsd: number;
    justification: string;
  }) =>
    request<{ request: any }>('/api/pdo/budget-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  postDiscussion: (projectId: EntityId, message: string) =>
    request<{ discussion: any }>('/api/pdo/discussions', {
      method: 'POST',
      body: JSON.stringify({ projectId, message }),
    }),
  getNotifications: () => request<{ notifications: any[] }>('/api/pdo/notifications'),
  markNotificationRead: (id: EntityId | 'all') =>
    request<{ ok: boolean }>(`/api/pdo/notifications/${id}/read`, { method: 'PATCH' }),
  getProfile: () => request<{ profile: any }>('/api/pdo/profile'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getSessions: () => request<{ sessions: any[]; loginHistory: any[] }>('/api/auth/sessions'),
  revokeSession: (sessionId: string) =>
    request<{ ok: boolean }>(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' }),
  exportUrl: (kind: string, format: 'csv' | 'html') =>
    buildApiUrl(`/api/pdo/reports/export?kind=${encodeURIComponent(kind)}&format=${format}`),
};
