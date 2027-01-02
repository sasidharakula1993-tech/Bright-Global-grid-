import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  Landmark,
  ListTodo,
  Search,
  Wallet,
  XCircle,
} from 'lucide-react';
import { ceoApi } from '../services/ceoApi';

interface CeoModuleProps {
  subView: 'leaves' | 'tasks' | 'accounts';
  onChanged: () => void;
}

const ACCOUNTS_DATE_RANGES = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'quarter', label: 'This Quarter' },
];

export const CeoOperationsModules: React.FC<CeoModuleProps> = ({ subView, onChanged }) => {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Leave Management state
  const [leaveData, setLeaveData] = useState<{
    requests: any[];
    stats: { total: number; pending: number; approved: number; rejected: number };
    departments: any[];
  }>({ requests: [], stats: { total: 0, pending: 0, approved: 0, rejected: 0 }, departments: [] });
  const [leaveDeptFilter, setLeaveDeptFilter] = useState('All');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState('All');
  const [leaveEmpSearch, setLeaveEmpSearch] = useState('');
  const [leaveDateFilter, setLeaveDateFilter] = useState('');
  const [leaveNotes, setLeaveNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | number | null>(null);

  // Task Management state
  const [taskData, setTaskData] = useState<{
    tasks: any[];
    stats: {
      total: number;
      pending: number;
      inProgress: number;
      completed: number;
      overdue: number;
      cancelled: number;
      avgProgress: number;
    };
    departments: any[];
  }>({
    tasks: [],
    stats: { total: 0, pending: 0, inProgress: 0, completed: 0, overdue: 0, cancelled: 0, avgProgress: 0 },
    departments: [],
  });
  const [taskSearch, setTaskSearch] = useState('');
  const [taskDeptFilter, setTaskDeptFilter] = useState('All');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('All');
  const [taskStatusFilter, setTaskStatusFilter] = useState('All');

  // Accounts Dashboard state
  const [accRange, setAccRange] = useState('all');
  const [accStartDate, setAccStartDate] = useState('');
  const [accEndDate, setAccEndDate] = useState('');
  const [accDirectionFilter, setAccDirectionFilter] = useState<'all' | 'inflow' | 'outflow'>('all');
  const [accountsData, setAccountsData] = useState<{
    summary: {
      totalIncome: number;
      totalExpenses: number;
      currentBalance: number;
      availableBudget: number;
      annualBudgetTotal: number;
      utilizedBudgetTotal: number;
      pendingPaymentsCount: number;
      pendingPaymentsTotal: number;
      completedTransactionsCount: number;
      completedTransactionsTotal: number;
    };
    revenueSummary: Array<{ category: string; total: number }>;
    expenseSummary: Array<{ category: string; total: number }>;
    transactions: any[];
    payrollCycles: any[];
    deptBudgets: any[];
  }>({
    summary: {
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
    revenueSummary: [],
    expenseSummary: [],
    transactions: [],
    payrollCycles: [],
    deptBudgets: [],
  });

  const loadModule = async () => {
    try {
      if (subView === 'leaves') {
        setLeaveData(await ceoApi.getLeaves());
      } else if (subView === 'tasks') {
        setTaskData(await ceoApi.getTasks());
      } else if (subView === 'accounts') {
        setAccountsData(
          await ceoApi.getAccounts({
            range: accRange,
            ...(accStartDate ? { startDate: accStartDate } : {}),
            ...(accEndDate ? { endDate: accEndDate } : {}),
          }),
        );
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    setFeedback(null);
    void loadModule();
  }, [subView, accRange, accStartDate, accEndDate]);

  const filteredLeaves = useMemo(
    () =>
      leaveData.requests.filter((r) => {
        if (leaveDeptFilter !== 'All' && r.department_name !== leaveDeptFilter) return false;
        if (leaveStatusFilter !== 'All' && String(r.status).toLowerCase() !== leaveStatusFilter.toLowerCase()) {
          return false;
        }
        if (
          leaveEmpSearch.trim() &&
          !`${r.employee_name} ${r.employee_code} ${r.category} ${r.reason}`
            .toLowerCase()
            .includes(leaveEmpSearch.toLowerCase())
        ) {
          return false;
        }
        if (leaveDateFilter) {
          const s = String(r.start_date ?? '').slice(0, 10);
          const e = String(r.end_date ?? '').slice(0, 10);
          if (leaveDateFilter < s || leaveDateFilter > e) return false;
        }
        return true;
      }),
    [leaveData.requests, leaveDeptFilter, leaveStatusFilter, leaveEmpSearch, leaveDateFilter],
  );

  const filteredTasks = useMemo(
    () =>
      taskData.tasks.filter((t) => {
        if (taskDeptFilter !== 'All' && t.department_name !== taskDeptFilter) return false;
        if (taskPriorityFilter !== 'All' && String(t.priority).toLowerCase() !== taskPriorityFilter.toLowerCase()) {
          return false;
        }
        if (taskStatusFilter !== 'All' && String(t.status).toLowerCase() !== taskStatusFilter.toLowerCase()) {
          return false;
        }
        if (
          taskSearch.trim() &&
          !`${t.task_code} ${t.title} ${t.description} ${t.employee_name} ${t.team_leader_name}`
            .toLowerCase()
            .includes(taskSearch.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [taskData.tasks, taskDeptFilter, taskPriorityFilter, taskStatusFilter, taskSearch],
  );

  const filteredTransactions = useMemo(
    () =>
      accountsData.transactions.filter(
        (tx) => accDirectionFilter === 'all' || tx.direction === accDirectionFilter,
      ),
    [accountsData.transactions, accDirectionFilter],
  );

  const handleLeaveReview = async (id: string | number, decision: 'Approved' | 'Rejected') => {
    setFeedback(null);
    setReviewingId(id);
    try {
      await ceoApi.reviewLeave(id, decision, leaveNotes[String(id)] ?? '');
      setFeedback({ type: 'ok', text: `Leave request ${decision.toLowerCase()} by Executive Office.` });
      await loadModule();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {subView === 'leaves' && (
        <>
          <div className="bgg-ceo-card">
            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ceo-purple)' }}>
              BRIGHT GRID GLOBAL &bull; EXECUTIVE LEAVE OVERSIGHT
            </span>
            <h2 style={{ margin: '4px 0 2px', fontSize: '1.35rem', fontWeight: 800 }}>Leave Management</h2>
            <p className="bgg-muted" style={{ margin: 0 }}>
              Review company-wide employee leave applications, status trends, and execute executive approvals.
            </p>
          </div>

          <section className="bgg-ceo-stat-row-4" aria-label="Leave Statistics">
            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Pending Requests</span>
                <span className="bgg-ceo-kpi-icon-sq is-orange"><Clock size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{leaveData.stats.pending}</strong>
              <span className="bgg-ceo-kpi-sub">Awaiting leave decision</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Approved Leaves</span>
                <span className="bgg-ceo-kpi-icon-sq is-green"><CheckCircle2 size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{leaveData.stats.approved}</strong>
              <span className="bgg-ceo-kpi-sub">Approved leave applications</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Rejected Leaves</span>
                <span className="bgg-ceo-kpi-icon-sq is-red"><XCircle size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{leaveData.stats.rejected}</strong>
              <span className="bgg-ceo-kpi-sub">Declined leave requests</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Total Applications</span>
                <span className="bgg-ceo-kpi-icon-sq is-purple"><CalendarCheck size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{leaveData.stats.total}</strong>
              <span className="bgg-ceo-kpi-sub">All recorded employee requests</span>
            </div>
          </section>

          <section className="bgg-ceo-card">
            <div className="bgg-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Employee Leave Requests</h3>
              <div className="bgg-inline-actions" style={{ flexWrap: 'wrap' }}>
                <input
                  className="bgg-search-input"
                  type="search"
                  aria-label="Filter leave by employee"
                  placeholder="Search employee or reason..."
                  value={leaveEmpSearch}
                  onChange={(e) => setLeaveEmpSearch(e.target.value)}
                />
                <select
                  className="bgg-input bgg-compact-select"
                  aria-label="Filter leave by department"
                  value={leaveDeptFilter}
                  onChange={(e) => setLeaveDeptFilter(e.target.value)}
                >
                  <option value="All">All Departments</option>
                  {leaveData.departments.map((d) => (
                    <option key={d.id} value={d.name}>{d.name}</option>
                  ))}
                </select>
                <select
                  className="bgg-input bgg-compact-select"
                  aria-label="Filter leave by status"
                  value={leaveStatusFilter}
                  onChange={(e) => setLeaveStatusFilter(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
                <input
                  className="bgg-input bgg-compact-select"
                  type="date"
                  aria-label="Filter leave by date"
                  value={leaveDateFilter}
                  onChange={(e) => setLeaveDateFilter(e.target.value)}
                />
              </div>
            </div>

            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Leave Type &amp; Dates</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaves.map((r) => {
                    const isPending = String(r.status).toLowerCase() === 'pending';
                    return (
                      <tr key={r.id}>
                        <td>
                          <strong>{r.employee_name}</strong>
                          <div className="bgg-table-sub">{r.employee_code}</div>
                        </td>
                        <td>{r.department_name}</td>
                        <td>
                          <strong>{r.category}</strong>
                          <div className="bgg-table-sub">
                            {r.start_date} &rarr; {r.end_date} ({r.total_days}d)
                          </div>
                        </td>
                        <td>{r.reason}</td>
                        <td>
                          <span
                            className={`bgg-badge ${
                              String(r.status).toLowerCase() === 'approved'
                                ? 'is-green'
                                : String(r.status).toLowerCase() === 'rejected'
                                  ? 'is-amber'
                                  : 'is-blue'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td>
                          {isPending ? (
                            <div className="bgg-inline-actions">
                              <input
                                className="bgg-input"
                                placeholder="Remarks..."
                                value={leaveNotes[String(r.id)] ?? ''}
                                onChange={(e) => setLeaveNotes({ ...leaveNotes, [String(r.id)]: e.target.value })}
                              />
                              <button
                                type="button"
                                className="bgg-btn-primary"
                                disabled={reviewingId === r.id}
                                onClick={() => handleLeaveReview(r.id, 'Approved')}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="bgg-btn-outline"
                                disabled={reviewingId === r.id}
                                onClick={() => handleLeaveReview(r.id, 'Rejected')}
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="bgg-muted">{r.decision_notes || r.approver_name || 'Reviewed'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLeaves.length === 0 && (
                    <tr>
                      <td colSpan={6}>No employee leave requests match the selected filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'tasks' && (
        <>
          <div className="bgg-ceo-card">
            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ceo-purple)' }}>
              BRIGHT GRID GLOBAL &bull; ENTERPRISE WORK EXECUTION
            </span>
            <h2 style={{ margin: '4px 0 2px', fontSize: '1.35rem', fontWeight: 800 }}>Task Management</h2>
            <p className="bgg-muted" style={{ margin: 0 }}>
              Monitor company-wide task execution, team leader ownership, deadlines, and completion progress.
            </p>
          </div>

          <section className="bgg-ceo-stat-row-5" aria-label="Task Statistics">
            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Pending Tasks</span>
                <span className="bgg-ceo-kpi-icon-sq is-blue"><Clock size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{taskData.stats.pending}</strong>
              <span className="bgg-ceo-kpi-sub">Queued / accepted</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>In Progress</span>
                <span className="bgg-ceo-kpi-icon-sq is-purple"><ListTodo size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{taskData.stats.inProgress}</strong>
              <span className="bgg-ceo-kpi-sub">Active / under review</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Completed</span>
                <span className="bgg-ceo-kpi-icon-sq is-green"><CheckCircle2 size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{taskData.stats.completed}</strong>
              <span className="bgg-ceo-kpi-sub">Delivered tasks</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Overdue</span>
                <span className="bgg-ceo-kpi-icon-sq is-red"><AlertTriangle size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{taskData.stats.overdue}</strong>
              <span className="bgg-ceo-kpi-sub">Past target deadline</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Cancelled</span>
                <span className="bgg-ceo-kpi-icon-sq is-orange"><XCircle size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{taskData.stats.cancelled}</strong>
              <span className="bgg-ceo-kpi-sub">Closed / cancelled</span>
            </div>
          </section>

          <section className="bgg-ceo-card">
            <div className="bgg-progress-head">
              <strong>Task Progress Overview ({taskData.stats.total} Total Tasks)</strong>
              <span>{taskData.stats.avgProgress}% Average Progress</span>
            </div>
            <div className="bgg-progress-track">
              <div className="bgg-progress-fill" style={{ width: `${taskData.stats.avgProgress}%` }} />
            </div>
          </section>

          <section className="bgg-ceo-card">
            <div className="bgg-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Company-Wide Task Monitor</h3>
              <div className="bgg-inline-actions" style={{ flexWrap: 'wrap' }}>
                <div className="bgg-ceo-search-pill" style={{ width: 230 }}>
                  <Search size={14} />
                  <input
                    type="search"
                    aria-label="Search company tasks"
                    placeholder="Search title, employee, TL..."
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                  />
                </div>
                <select
                  className="bgg-input bgg-compact-select"
                  aria-label="Filter tasks by department"
                  value={taskDeptFilter}
                  onChange={(e) => setTaskDeptFilter(e.target.value)}
                >
                  <option value="All">All Departments</option>
                  {taskData.departments.map((d) => (
                    <option key={d.id} value={d.name}>{d.name}</option>
                  ))}
                </select>
                <select
                  className="bgg-input bgg-compact-select"
                  aria-label="Filter tasks by priority"
                  value={taskPriorityFilter}
                  onChange={(e) => setTaskPriorityFilter(e.target.value)}
                >
                  <option value="All">All Priorities</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <select
                  className="bgg-input bgg-compact-select"
                  aria-label="Filter tasks by status"
                  value={taskStatusFilter}
                  onChange={(e) => setTaskStatusFilter(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Assigned Employee</th>
                    <th>Team Leader</th>
                    <th>Department</th>
                    <th>Priority</th>
                    <th>Deadline</th>
                    <th>Status</th>
                    <th>Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.title}</strong>
                        <div className="bgg-table-sub">{t.task_code} &bull; {t.description}</div>
                      </td>
                      <td>
                        <strong>{t.employee_name}</strong>
                        <div className="bgg-table-sub">{t.employee_code}</div>
                      </td>
                      <td>{t.team_leader_name}</td>
                      <td>{t.department_name}</td>
                      <td>
                        <span className={`bgg-badge ${String(t.priority).toLowerCase() === 'critical' ? 'is-amber' : 'is-blue'}`}>
                          {t.priority}
                        </span>
                      </td>
                      <td>{t.due_date}</td>
                      <td>
                        <span className={`bgg-badge ${String(t.status).toLowerCase() === 'completed' ? 'is-green' : 'is-blue'}`}>
                          {t.status}
                        </span>
                      </td>
                      <td>{t.progress_percent}%</td>
                    </tr>
                  ))}
                  {filteredTasks.length === 0 && (
                    <tr>
                      <td colSpan={8}>No company tasks match the current filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'accounts' && (
        <>
          <div className="bgg-ceo-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ceo-purple)' }}>
                BRIGHT GRID GLOBAL &bull; CONSOLIDATED CORPORATE ACCOUNTS
              </span>
              <h2 style={{ margin: '4px 0 2px', fontSize: '1.35rem', fontWeight: 800 }}>Accounts Dashboard</h2>
              <p className="bgg-muted" style={{ margin: 0 }}>
                Executive income, expenditure, balance, pending payments, and full transaction ledger from Finance.
              </p>
            </div>
            <div className="bgg-inline-actions" style={{ flexWrap: 'wrap' }}>
              <a
                className="bgg-btn-outline"
                href={ceoApi.exportUrl('Financial Oversight Report', 'csv')}
                target="_blank"
                rel="noreferrer"
              >
                <Download size={14} /> Financial Report CSV
              </a>
              <a
                className="bgg-btn-outline"
                href={ceoApi.exportUrl('Financial Oversight Report', 'html')}
                target="_blank"
                rel="noreferrer"
              >
                <Download size={14} /> Financial Report PDF
              </a>
            </div>
          </div>

          <div className="bgg-ceo-card" style={{ padding: '12px 18px' }}>
            <div className="bgg-card-header" style={{ marginBottom: 0, flexWrap: 'wrap', gap: 10 }}>
              <div className="bgg-filter-bar" role="group" aria-label="Accounts date presets">
                {ACCOUNTS_DATE_RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`bgg-filter-pill ${accRange === r.id && !accStartDate && !accEndDate ? 'is-active' : ''}`}
                    onClick={() => {
                      setAccStartDate('');
                      setAccEndDate('');
                      setAccRange(r.id);
                    }}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="bgg-inline-actions" style={{ flexWrap: 'wrap' }}>
                <input
                  type="date"
                  aria-label="Accounts start date"
                  className="bgg-input bgg-compact-select"
                  value={accStartDate}
                  onChange={(e) => setAccStartDate(e.target.value)}
                />
                <input
                  type="date"
                  aria-label="Accounts end date"
                  className="bgg-input bgg-compact-select"
                  value={accEndDate}
                  onChange={(e) => setAccEndDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          <section className="bgg-ceo-stat-row-5" aria-label="Accounts Summary Cards">
            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Total Income</span>
                <span className="bgg-ceo-kpi-icon-sq is-green"><DollarSign size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">${Number(accountsData.summary.totalIncome).toLocaleString()}</strong>
              <span className="bgg-ceo-kpi-sub">Revenue &amp; paid client invoices</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Total Expenses</span>
                <span className="bgg-ceo-kpi-icon-sq is-red"><ArrowUpRight size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">${Number(accountsData.summary.totalExpenses).toLocaleString()}</strong>
              <span className="bgg-ceo-kpi-sub">Vendor bills &amp; expenses</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Current Balance</span>
                <span className="bgg-ceo-kpi-icon-sq is-purple"><Wallet size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">${Number(accountsData.summary.currentBalance).toLocaleString()}</strong>
              <span className="bgg-ceo-kpi-sub">Net income minus expenses</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Pending Payments</span>
                <span className="bgg-ceo-kpi-icon-sq is-orange"><Clock size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{accountsData.summary.pendingPaymentsCount}</strong>
              <span className="bgg-ceo-kpi-sub">${Number(accountsData.summary.pendingPaymentsTotal).toLocaleString()} awaiting clearance</span>
            </div>

            <div className="bgg-ceo-kpi-white">
              <div className="bgg-ceo-kpi-head">
                <span>Completed Transactions</span>
                <span className="bgg-ceo-kpi-icon-sq is-blue"><Landmark size={16} /></span>
              </div>
              <strong className="bgg-ceo-kpi-num">{accountsData.summary.completedTransactionsCount}</strong>
              <span className="bgg-ceo-kpi-sub">${Number(accountsData.summary.completedTransactionsTotal).toLocaleString()} settled</span>
            </div>
          </section>

          <section className="bgg-two-col">
            <div className="bgg-ceo-card">
              <div className="bgg-card-header">
                <h3 style={{ margin: 0 }}>Revenue Summary by Category</h3>
                <span className="bgg-badge is-green">
                  <ArrowDownLeft size={13} /> ${Number(accountsData.summary.totalIncome).toLocaleString()}
                </span>
              </div>
              <div className="bgg-list-stack">
                {accountsData.revenueSummary.map((r) => (
                  <div key={r.category} className="bgg-list-item">
                    <strong>{r.category}</strong>
                    <span className="bgg-badge is-green">${Number(r.total).toLocaleString()}</span>
                  </div>
                ))}
                {accountsData.revenueSummary.length === 0 && <p className="bgg-muted">No revenue recorded for selected dates.</p>}
              </div>
            </div>

            <div className="bgg-ceo-card">
              <div className="bgg-card-header">
                <h3 style={{ margin: 0 }}>Expense Summary by Category</h3>
                <span className="bgg-badge is-amber">
                  <ArrowUpRight size={13} /> ${Number(accountsData.summary.totalExpenses).toLocaleString()}
                </span>
              </div>
              <div className="bgg-list-stack">
                {accountsData.expenseSummary.map((e) => (
                  <div key={e.category} className="bgg-list-item">
                    <strong>{e.category}</strong>
                    <span className="bgg-badge is-blue">${Number(e.total).toLocaleString()}</span>
                  </div>
                ))}
                {accountsData.expenseSummary.length === 0 && <p className="bgg-muted">No expenses recorded for selected dates.</p>}
              </div>
            </div>
          </section>

          <section className="bgg-ceo-card">
            <div className="bgg-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Transaction History</h3>
              <div className="bgg-filter-bar">
                {(['all', 'inflow', 'outflow'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    className={`bgg-filter-pill ${accDirectionFilter === dir ? 'is-active' : ''}`}
                    onClick={() => setAccDirectionFilter(dir)}
                  >
                    {dir === 'all' ? 'All Transactions' : dir === 'inflow' ? 'Income / Inflow' : 'Expenses / Outflow'}
                  </button>
                ))}
              </div>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Type</th>
                    <th>Party / Source</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td><strong>{tx.ref}</strong></td>
                      <td>{tx.kind}</td>
                      <td>{tx.party}</td>
                      <td>{tx.category}</td>
                      <td>{tx.date}</td>
                      <td>
                        <strong style={{ color: tx.direction === 'inflow' ? '#059669' : '#B91C1C' }}>
                          {tx.direction === 'inflow' ? '+' : '-'}${Number(tx.amount_usd).toLocaleString()}
                        </strong>
                      </td>
                      <td><span className="bgg-badge is-blue">{tx.status}</span></td>
                    </tr>
                  ))}
                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan={7}>No financial transactions found for the selected date range.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
