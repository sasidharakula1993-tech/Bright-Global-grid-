import { apiRequest, buildApiUrl, type EntityId } from '../../utils/apiClient';

const request = apiRequest;

export const ceoApi = {
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getOverview: (range = 'all') => request<Record<string, any>>(`/api/ceo/overview?range=${encodeURIComponent(range)}`),
  search: (q: string, category: 'employees' | 'all' = 'employees') =>
    request<{ results: Array<{ kind: string; title: string; subtitle: string; module: string }> }>(
      `/api/ceo/search?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`,
    ),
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
  getFinancialOversight: async () => {
    const res = await request<Record<string, any>>('/api/ceo/financial-oversight');
    return {
      deptBudgets: Array.isArray(res?.deptBudgets) ? res.deptBudgets : [],
      payrollSummary: Array.isArray(res?.payrollSummary)
        ? res.payrollSummary
        : Array.isArray(res?.payrollCycles)
          ? res.payrollCycles
          : [],
      recentInvoices: Array.isArray(res?.recentInvoices)
        ? res.recentInvoices
        : Array.isArray(res?.invoices)
          ? res.invoices
          : [],
      revenueEntries: Array.isArray(res?.revenueEntries) ? res.revenueEntries : [],
    };
  },
  getLeaves: async () => {
    const res = await request<Record<string, any>>('/api/ceo/leaves');
    return {
      requests: Array.isArray(res?.requests) ? res.requests : [],
      stats: res?.stats ?? { total: 0, pending: 0, approved: 0, rejected: 0 },
      departments: Array.isArray(res?.departments) ? res.departments : [],
    };
  },
  reviewLeave: (id: EntityId, decision: 'Approved' | 'Rejected', comments = '') =>
    request<{ ok: boolean; application: any }>(`/api/ceo/leaves/${encodeURIComponent(String(id))}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comments }),
    }),
  getTasks: async () => {
    const res = await request<Record<string, any>>('/api/ceo/tasks');
    return {
      tasks: Array.isArray(res?.tasks) ? res.tasks : [],
      stats: res?.stats ?? {
        total: 0,
        pending: 0,
        inProgress: 0,
        completed: 0,
        overdue: 0,
        cancelled: 0,
        avgProgress: 0,
      },
      departments: Array.isArray(res?.departments) ? res.departments : [],
    };
  },
  getAccounts: async (params?: { range?: string; startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await request<Record<string, any>>(`/api/ceo/accounts${suffix}`);
    return {
      summary: res?.summary ?? {
        totalIncome: 0,
        totalExpenses: 0,
        currentBalance: 0,
        availableBudget: 0,
        annualBudgetTotal: 0,
        utilizedBudgetTotal: 0,
        pendingPaymentsCount: 0,
        pendingPaymentsTotal: 0,
        completedTransactionsCount: 0,
        completedTransactionsTotal: 0,
      },
      revenueSummary: Array.isArray(res?.revenueSummary) ? res.revenueSummary : [],
      expenseSummary: Array.isArray(res?.expenseSummary) ? res.expenseSummary : [],
      transactions: Array.isArray(res?.transactions) ? res.transactions : [],
      payrollCycles: Array.isArray(res?.payrollCycles) ? res.payrollCycles : [],
      deptBudgets: Array.isArray(res?.deptBudgets) ? res.deptBudgets : [],
    };
  },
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
  getApprovals: async () => {
    const res = await request<Record<string, any>>('/api/ceo/approvals');
    return {
      proposals: (Array.isArray(res?.proposals) ? res.proposals : []).map((p: any) => ({
        ...p,
        proposal_code: p.proposal_code ?? p.proposalCode ?? '',
        decision_notes: p.decision_notes ?? p.decisionNotes ?? '',
      })),
      pdoRequests: (Array.isArray(res?.pdoRequests) ? res.pdoRequests : []).map((r: any) => ({
        ...r,
        request_type: r.request_type ?? r.requestType ?? 'PDO Request',
      })),
      deptBudgetRequests: Array.isArray(res?.deptBudgetRequests) ? res.deptBudgetRequests : [],
      escalations: Array.isArray(res?.escalations) ? res.escalations : [],
      decisions: (Array.isArray(res?.decisions) ? res.decisions : []).map((d: any) => ({
        ...d,
        entity_type: d.entity_type ?? d.entityType ?? '',
        entity_id: d.entity_id ?? d.entityId ?? '',
        decided_by_name: d.decided_by_name ?? d.decidedByName ?? '',
        created_at: d.created_at ?? d.createdAt ?? '',
      })),
    };
  },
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
  getCommunication: async () => {
    const res = await request<Record<string, any>>('/api/ceo/communication');
    return {
      announcements: (Array.isArray(res?.announcements) ? res.announcements : []).map((a: any) => ({
        ...a,
        body: a.body ?? a.content ?? '',
        author_name: a.author_name ?? a.authorName ?? 'CEO Office',
      })),
      meetings: (Array.isArray(res?.meetings) ? res.meetings : []).map((m: any) => ({
        ...m,
        start_datetime: m.start_datetime ?? m.startDatetime ?? m.meeting_date ?? '',
        organizer_name: m.organizer_name ?? m.organizerName ?? 'CEO Office',
        meeting_link: m.meeting_link ?? m.meetingLink ?? '',
      })),
    };
  },
  postAnnouncement: (title: string, content: string, priority: 'Normal' | 'High', scope: 'Company' | 'Notice' | 'News' = 'Company') =>
    request<{ announcement: any }>('/api/ceo/announcements', {
      method: 'POST',
      body: JSON.stringify({ title, content, body: content, priority, scope }),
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
      body: JSON.stringify({
        ...payload,
        startDatetime: `${payload.meetingDate}T${payload.startTime || '10:00'}`,
        endDatetime: payload.endTime ? `${payload.meetingDate}T${payload.endTime}` : undefined,
      }),
    }),
  getNotifications: () => request<{ notifications: any[] }>('/api/ceo/notifications'),
  markNotificationRead: (id: EntityId | 'all') =>
    request<{ ok: boolean }>(`/api/ceo/notifications/${id}/read`, { method: 'PATCH' }),
  getProfile: async () => {
    const res = await request<Record<string, any>>('/api/ceo/profile');
    return {
      profile: res?.profile ?? null,
      loginHistory: (Array.isArray(res?.loginHistory) ? res.loginHistory : []).map((h: any) => ({
        ...h,
        ip_address: h.ip_address ?? h.ipAddress ?? '',
        created_at: h.created_at ?? h.createdAt ?? '',
      })),
      auditTrail: (Array.isArray(res?.auditTrail) ? res.auditTrail : []).map((a: any) => ({
        ...a,
        entity_type: a.entity_type ?? a.entityType ?? '',
        entity_id: a.entity_id ?? a.entityId ?? '',
        created_at: a.created_at ?? a.createdAt ?? '',
      })),
    };
  },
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
