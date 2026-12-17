import { apiRequest, buildApiUrl, type EntityId } from '../../utils/apiClient';

const request = apiRequest;

export const financeApi = {
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getOverview: () => request<Record<string, any>>('/api/finance/overview'),
  getPayroll: () =>
    request<{
      cycles: any[];
      salaries: any[];
      records: any[];
      hrCoordRequests: any[];
      employees: any[];
    }>('/api/finance/payroll'),
  createPayrollCycle: (payMonth: number, payYear: number) =>
    request<{ cycle: any }>('/api/finance/payroll/cycles', {
      method: 'POST',
      body: JSON.stringify({ payMonth, payYear }),
    }),
  advancePayrollCycle: (id: EntityId, nextStatus: string, paymentReference?: string) =>
    request<{ cycle: any }>(`/api/finance/payroll/cycles/${id}/advance`, {
      method: 'PATCH',
      body: JSON.stringify({ nextStatus, paymentReference }),
    }),
  updateSalaryStructure: (
    employeeId: EntityId,
    payload: {
      basicSalary: number;
      hra: number;
      otherAllowances: number;
      standardDeductions: number;
      taxRatePercent: number;
      revisionNote: string;
    },
  ) =>
    request<{ salary: any }>(`/api/finance/salaries/${employeeId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getExpenses: () => request<{ expenses: any[] }>('/api/finance/expenses'),
  reviewExpense: (id: EntityId, decision: 'Approved' | 'Rejected' | 'Paid', reason?: string, paymentRef?: string) =>
    request<{ expense: any }>(`/api/finance/expenses/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason, paymentRef }),
    }),
  getPayments: () => request<{ payments: any[] }>('/api/finance/payments'),
  createPayment: (payload: {
    paymentType: string;
    payeeName: string;
    amountUsd: number;
    paymentRef: string;
    confirmNow: boolean;
  }) =>
    request<{ payment: any }>('/api/finance/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getBudgets: () => request<{ departments: any[]; requests: any[] }>('/api/finance/budgets'),
  updateDeptBudget: (departmentId: EntityId, annualBudgetUsd: number) =>
    request<{ ok: boolean }>(`/api/finance/budgets/${departmentId}`, {
      method: 'PUT',
      body: JSON.stringify({ annualBudgetUsd }),
    }),
  reviewBudgetRequest: (id: EntityId, decision: 'Approved' | 'Rejected') =>
    request<{ request: any }>(`/api/finance/budgets/requests/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),
  getInvoicesVendors: () =>
    request<{ vendors: any[]; invoices: any[]; taxCompliance: any[] }>('/api/finance/invoices-vendors'),
  createVendor: (payload: { name: string; category: string; contactEmail: string; taxId: string }) =>
    request<{ vendor: any }>('/api/finance/vendors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createInvoice: (payload: {
    invoiceType: 'Customer' | 'Vendor';
    partyName: string;
    subtotalUsd: number;
    taxUsd: number;
    dueDate: string;
  }) =>
    request<{ invoice: any }>('/api/finance/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getNotifications: () => request<{ notifications: any[] }>('/api/finance/notifications'),
  markNotificationRead: (id: EntityId | 'all') =>
    request<{ ok: boolean }>(`/api/finance/notifications/${id}/read`, { method: 'PATCH' }),
  getProfile: () => request<{ profile: any }>('/api/finance/profile'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getSessions: () => request<{ sessions: any[]; loginHistory: any[] }>('/api/auth/sessions'),
  revokeSession: (sessionId: string) =>
    request<{ ok: boolean }>(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' }),
  exportUrl: (kind: string, format: 'csv' | 'html') =>
    buildApiUrl(`/api/finance/reports/export?kind=${encodeURIComponent(kind)}&format=${format}`),
};
