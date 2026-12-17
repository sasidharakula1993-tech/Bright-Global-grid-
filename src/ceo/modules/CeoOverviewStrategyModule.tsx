import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CheckSquare,
  DollarSign,
  FolderKanban,
  Landmark,
  PieChart,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ceoApi } from '../services/ceoApi';
import type { CeoModuleId } from '../constants/navigation';

interface Props {
  subView: 'overview' | 'analytics' | 'departments' | 'workforce' | 'projects' | 'financials' | 'goals';
  overviewData: Record<string, any> | null;
  range: string;
  onRangeChange: (nextRange: string) => void;
  onNavigate: (id: CeoModuleId) => void;
  onChanged: () => void;
}

const DATE_RANGES = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'quarter', label: 'This Quarter' },
];

export const CeoOverviewStrategyModule: React.FC<Props> = ({
  subView,
  overviewData,
  range,
  onRangeChange,
  onNavigate,
  onChanged,
}) => {
  const [deptData, setDeptData] = useState<{ departments: any[]; leadership: any[] }>({ departments: [], leadership: [] });
  const [deptForm, setDeptForm] = useState({ code: '', name: '', mission: '', annualBudgetUsd: '150000' });
  const [deptMissionEdit, setDeptMissionEdit] = useState<Record<number, string>>({});

  const [workforce, setWorkforce] = useState<{ employees: any[]; stats: { total: number; presentToday: number; onLeaveToday: number } }>({
    employees: [],
    stats: { total: 0, presentToday: 0, onLeaveToday: 0 },
  });
  const [wfSearch, setWfSearch] = useState('');
  const [wfDeptFilter, setWfDeptFilter] = useState('All');
  const [mgrEditMap, setMgrEditMap] = useState<Record<number, string>>({});

  const [portfolio, setPortfolio] = useState<{ projects: any[]; proposals: any[]; departments: any[] }>({
    projects: [],
    proposals: [],
    departments: [],
  });
  const [projStatusFilter, setProjStatusFilter] = useState('All');
  const [projForm, setProjForm] = useState({
    name: '',
    description: '',
    departmentId: '1',
    managerName: 'Robert Miller',
    startDate: '2027-01-15',
    endDate: '2027-06-30',
  });

  const [finOversight, setFinOversight] = useState<{
    deptBudgets: any[];
    payrollSummary: any[];
    recentInvoices: any[];
    revenueEntries: any[];
  }>({ deptBudgets: [], payrollSummary: [], recentInvoices: [], revenueEntries: [] });

  const [goals, setGoals] = useState<any[]>([]);
  const [goalForm, setGoalForm] = useState({
    title: '',
    pillar: 'Enterprise Growth',
    ownerName: 'Claire Bennett',
    targetValue: '100',
    currentValue: '15',
    unit: '%',
    targetQuarter: 'Q1 2027',
  });
  const [goalEditVal, setGoalEditVal] = useState<Record<number, string>>({});
  const [goalEditStatus, setGoalEditStatus] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'departments') setDeptData(await ceoApi.getDepartments());
      else if (subView === 'workforce') setWorkforce(await ceoApi.getWorkforce());
      else if (subView === 'projects') {
        const res = await ceoApi.getProjects();
        setPortfolio(res);
        if (res.departments?.length > 0 && projForm.departmentId === '1') {
          setProjForm((f) => ({ ...f, departmentId: String(res.departments[0].id) }));
        }
      } else if (subView === 'financials') setFinOversight(await ceoApi.getFinancialOversight());
      else if (subView === 'goals') setGoals((await ceoApi.getGoals()).goals);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    setFeedback(null);
    loadData();
  }, [subView]);

  if ((subView === 'overview' || subView === 'analytics') && overviewData) {
    const { profile, summaryCards, deptAnalytics, charts, recentAudit, recentDecisions } = overviewData;
    const cards: Array<{
      label: string;
      value: string | number;
      icon: React.ComponentType<{ size?: number }>;
      target: CeoModuleId;
      accent?: boolean;
    }> = [
      { label: 'Total Company Workforce', value: summaryCards.totalEmployees, icon: Users, target: 'workforce', accent: true },
      { label: 'Active Departments', value: summaryCards.activeDepartments, icon: Building2, target: 'departments' },
      { label: 'Active Company Projects', value: summaryCards.activeProjects, icon: FolderKanban, target: 'projects' },
      { label: 'Completed Projects', value: summaryCards.completedProjects, icon: CheckCircle2, target: 'projects' },
      { label: 'Attendance Today (%)', value: `${summaryCards.overallAttendancePct}%`, icon: TrendingUp, target: 'workforce' },
      { label: 'Company Revenue', value: `$${Number(summaryCards.companyRevenue).toLocaleString()}`, icon: DollarSign, target: 'financials' },
      { label: 'Company Expenses', value: `$${Number(summaryCards.companyExpenses).toLocaleString()}`, icon: Landmark, target: 'financials' },
      { label: 'Available Budget', value: `$${Number(summaryCards.availableBudget).toLocaleString()}`, icon: PieChart, target: 'financials' },
      { label: 'Pending Executive Approvals', value: summaryCards.pendingExecutiveApprovals, icon: CheckSquare, target: 'approvals' },
      { label: 'Strategic Goals On Track', value: summaryCards.strategicGoalsOnTrack, icon: Target, target: 'goals' },
      { label: 'Critical Issues Open', value: summaryCards.criticalIssuesOpen, icon: AlertTriangle, target: 'risks' },
      { label: 'Task Completion Rate', value: `${summaryCards.taskCompletionRate}%`, icon: TrendingUp, target: 'analytics' },
    ];

    const taskBreak = charts?.taskBreakdown ?? { completed: 0, inProgress: 0, overdue: 0, total: 1 };
    const safeTotal = Math.max(1, Number(taskBreak.total));
    const compPct = Math.round((Number(taskBreak.completed) / safeTotal) * 100);
    const maxFin = Math.max(1, Number(summaryCards.companyRevenue), Number(summaryCards.annualBudgetTotal || summaryCards.availableBudget), Number(summaryCards.companyExpenses));

    return (
      <div className="bgg-module-stack">
        <section className="bgg-welcome-banner bgg-exec-hero-banner">
          <div className="bgg-welcome-main">
            <div className="bgg-welcome-badge"><span>BRIGHT GRID GLOBAL &bull; OFFICE OF THE CHIEF EXECUTIVE OFFICER</span></div>
            <h2>Welcome, {profile?.full_name}</h2>
            <p className="bgg-welcome-meta">
              <span><strong>Executive ID:</strong> {profile?.employee_code}</span>
              <span>&bull;</span>
              <span><strong>Authority:</strong> Enterprise-Wide Governance &amp; Operations</span>
              <span>&bull;</span>
              <span><strong>Date:</strong> {profile?.currentDate}</span>
            </p>
          </div>
          <div className="bgg-inline-actions">
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('approvals')}>Approvals Queue</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('goals')}>Strategic OKRs</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('announcements')}>Broadcast Notice</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('reports')}>Board Reports</button>
          </div>
        </section>

        <div className="bgg-card" style={{ padding: '12px 18px' }}>
          <div className="bgg-card-header" style={{ marginBottom: 0 }}>
            <strong>Reporting Horizon</strong>
            <div className="bgg-filter-bar" role="group" aria-label="Date range filter">
              {DATE_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`bgg-filter-pill ${range === r.id ? 'is-active' : ''}`}
                  onClick={() => onRangeChange(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <section className="bgg-kpi-grid" aria-label="CEO Enterprise Summary">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button key={c.label} type="button" className={`bgg-kpi-card ${c.accent ? 'is-accent' : ''}`} onClick={() => onNavigate(c.target)}>
                <div className="bgg-kpi-top">
                  <span className="bgg-kpi-label">{c.label}</span>
                  <span className="bgg-kpi-icon"><Icon size={18} /></span>
                </div>
                <strong className="bgg-kpi-value">{c.value}</strong>
              </button>
            );
          })}
        </section>

        <section className="bgg-two-col">
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Financial &amp; Budget Snapshot</h3>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('financials')}>Open Financial Oversight</button>
            </div>
            <div className="bgg-bar-chart" aria-label="Executive Financial Bar Chart">
              {[
                { label: 'Revenue', val: Number(summaryCards.companyRevenue) },
                { label: 'Annual Budget', val: Number(summaryCards.annualBudgetTotal || summaryCards.availableBudget) },
                { label: 'Utilized', val: Number(summaryCards.utilizedBudgetTotal || 0) },
                { label: 'Expenses', val: Number(summaryCards.companyExpenses) },
              ].map((b) => (
                <div key={b.label} className="bgg-bar-col">
                  <span className="bgg-bar-value">${Math.round(b.val / 1000)}k</span>
                  <div className="bgg-bar-track">
                    <div className="bgg-bar-fill" style={{ height: `${Math.max(8, Math.round((b.val / maxFin) * 100))}%` }} />
                  </div>
                  <span className="bgg-bar-label">{b.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Enterprise Task Execution</h3>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('projects')}>View Portfolio</button>
            </div>
            <div className="bgg-donut-wrap">
              <svg className="bgg-donut-svg" viewBox="0 0 120 120" aria-label="Enterprise Task Completion Donut">
                <circle cx="60" cy="60" r="46" fill="none" stroke="#E2E8F0" strokeWidth="14" />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#1264D8"
                  strokeWidth="14"
                  strokeDasharray={`${Math.round((compPct / 100) * 289)} 289`}
                  transform="rotate(-90 60 60)"
                />
                <text x="60" y="57" textAnchor="middle" className="bgg-donut-pct">{compPct}%</text>
                <text x="60" y="74" textAnchor="middle" className="bgg-donut-sub">Completed</text>
              </svg>
              <div className="bgg-donut-stats">
                <div><span className="bgg-dot bgg-dot-blue" /> Completed Tasks: <strong>{taskBreak.completed}</strong></div>
                <div><span className="bgg-dot bgg-dot-accent" /> In Progress / Review: <strong>{taskBreak.inProgress}</strong></div>
                <div><span className="bgg-dot bgg-dot-red" /> Overdue Tasks: <strong>{taskBreak.overdue}</strong></div>
                <div><span className="bgg-dot bgg-dot-slate" /> Total Company Tasks: <strong>{taskBreak.total}</strong></div>
              </div>
            </div>
          </div>
        </section>

        <section className="bgg-card">
          <div className="bgg-card-header">
            <h3>Cross-Department Performance &amp; Budget Comparison</h3>
            <button type="button" className="bgg-btn-secondary" onClick={() => onNavigate('departments')}>Manage Departments</button>
          </div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Department</th><th>Headcount</th><th>Projects</th><th>Tasks Completed</th><th>Annual Budget</th><th>Utilization</th></tr></thead>
              <tbody>
                {(deptAnalytics ?? []).map((d: any) => {
                  const pct = d.annual_budget_usd > 0 ? Math.min(100, Math.round((Number(d.utilized_budget_usd) / Number(d.annual_budget_usd)) * 100)) : 0;
                  return (
                    <tr key={d.id}>
                      <td><strong>{d.name}</strong> ({d.code})</td>
                      <td>{d.headcount}</td>
                      <td>{d.project_count}</td>
                      <td>{d.tasks_completed} / {d.total_tasks}</td>
                      <td>${Number(d.annual_budget_usd).toLocaleString()}</td>
                      <td>
                        <div className="bgg-progress-head"><span>${Number(d.utilized_budget_usd).toLocaleString()} ({pct}%)</span></div>
                        <div className="bgg-progress-track"><div className="bgg-progress-fill" style={{ width: `${pct}%` }} /></div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bgg-two-col">
          <div className="bgg-card">
            <div className="bgg-card-header"><h3>Recent Executive Decisions</h3></div>
            <div className="bgg-list-stack">
              {(recentDecisions ?? []).map((d: any, idx: number) => (
                <div key={idx} className="bgg-list-item">
                  <div><strong>{d.entity_type} #{d.entity_id}</strong><p>Issued by {d.decided_by_name}</p></div>
                  <span className="bgg-badge is-blue">{d.decision}</span>
                </div>
              ))}
              {(!recentDecisions || recentDecisions.length === 0) && <p className="bgg-muted">No recent executive decisions recorded.</p>}
            </div>
          </div>

          <div className="bgg-card">
            <div className="bgg-card-header"><h3>Enterprise Governance Audit Feed</h3></div>
            <div className="bgg-list-stack">
              {(recentAudit ?? []).map((a: any, idx: number) => (
                <div key={idx} className="bgg-list-item">
                  <div><strong>{a.action}</strong><p>{a.entity_type} #{a.entity_id}</p></div>
                  <span className="bgg-mono-small">{String(a.created_at).slice(0, 10)}</span>
                </div>
              ))}
              {(!recentAudit || recentAudit.length === 0) && <p className="bgg-muted">No recent audit logs.</p>}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {subView === 'departments' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Establish New Enterprise Department</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                try {
                  await ceoApi.createDepartment({ ...deptForm, annualBudgetUsd: Number(deptForm.annualBudgetUsd) });
                  setDeptForm({ code: '', name: '', mission: '', annualBudgetUsd: '150000' });
                  setFeedback({ type: 'ok', text: 'Department established and initialized.' });
                  await loadData();
                  onChanged();
                } catch (err) {
                  setFeedback({ type: 'err', text: (err as Error).message });
                }
              }}
            >
              <div className="bgg-form-field"><label>Department Code</label><input className="bgg-input" placeholder="e.g. RND" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Department Name</label><input className="bgg-input" placeholder="e.g. Applied AI Research" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Charter / Mission</label><input className="bgg-input" value={deptForm.mission} onChange={(e) => setDeptForm({ ...deptForm, mission: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Initial Annual Budget ($)</label><input className="bgg-input" type="number" value={deptForm.annualBudgetUsd} onChange={(e) => setDeptForm({ ...deptForm, annualBudgetUsd: e.target.value })} /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Create Department</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Department Command Summary &amp; Mission Governance</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Code</th><th>Department</th><th>Mission</th><th>Headcount</th><th>Projects</th><th>Update Charter</th></tr></thead>
                <tbody>
                  {deptData.departments.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.code}</strong></td>
                      <td>{d.name}</td>
                      <td>{d.mission || 'Corporate Operations'}</td>
                      <td>{d.headcount}</td>
                      <td>{d.project_count}</td>
                      <td>
                        <div className="bgg-inline-actions">
                          <input
                            className="bgg-input"
                            placeholder="Update mission..."
                            value={deptMissionEdit[d.id] ?? ''}
                            onChange={(e) => setDeptMissionEdit({ ...deptMissionEdit, [d.id]: e.target.value })}
                          />
                          <button
                            type="button"
                            className="bgg-btn-outline"
                            onClick={async () => {
                              await ceoApi.updateDepartment(d.id, { mission: deptMissionEdit[d.id] || d.mission });
                              setFeedback({ type: 'ok', text: `Updated charter for ${d.name}.` });
                              await loadData();
                            }}
                          >
                            Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Key Leadership Roster</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>ID</th><th>Name</th><th>Role</th><th>Designation</th><th>Department</th></tr></thead>
                <tbody>
                  {deptData.leadership.map((l) => (
                    <tr key={l.id}>
                      <td>{l.employee_code}</td><td><strong>{l.full_name}</strong></td><td><span className="bgg-badge is-blue">{l.role}</span></td><td>{l.designation}</td><td>{l.department_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'workforce' && (
        <>
          <section className="bgg-kpi-grid">
            <div className="bgg-kpi-card is-accent"><span className="bgg-kpi-label">Total Active Directory</span><strong className="bgg-kpi-value">{workforce.stats.total}</strong></div>
            <div className="bgg-kpi-card"><span className="bgg-kpi-label">Checked In Today</span><strong className="bgg-kpi-value">{workforce.stats.presentToday}</strong></div>
            <div className="bgg-kpi-card"><span className="bgg-kpi-label">Approved Leave Today</span><strong className="bgg-kpi-value">{workforce.stats.onLeaveToday}</strong></div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header">
              <div>
                <h3>Enterprise Workforce Directory (Executive Governance)</h3>
                <p className="bgg-muted">Confidential personal &amp; payroll fields are privacy-protected under HR/Finance governance.</p>
              </div>
              <div className="bgg-inline-actions">
                <input className="bgg-search-input" type="search" placeholder="Filter by name, ID, role..." value={wfSearch} onChange={(e) => setWfSearch(e.target.value)} />
                <select className="bgg-input bgg-compact-select" value={wfDeptFilter} onChange={(e) => setWfDeptFilter(e.target.value)}>
                  <option value="All">All Departments</option>
                  {Array.from(new Set(workforce.employees.map((w) => w.department_name))).map((dn) => (
                    <option key={dn} value={dn}>{dn}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Employee ID</th><th>Name</th><th>Department</th><th>Role</th><th>Reporting Manager</th><th>Reassign Reporting</th></tr></thead>
                <tbody>
                  {workforce.employees
                    .filter((w) => (wfDeptFilter === 'All' || w.department_name === wfDeptFilter) && (!wfSearch.trim() || `${w.full_name} ${w.employee_code} ${w.designation} ${w.role}`.toLowerCase().includes(wfSearch.toLowerCase())))
                    .map((w) => (
                      <tr key={w.id}>
                        <td>{w.employee_code}</td>
                        <td><strong>{w.full_name}</strong><div className="bgg-table-sub">{w.designation}</div></td>
                        <td>{w.department_name}</td>
                        <td><span className="bgg-badge is-blue">{w.role}</span></td>
                        <td>{w.reporting_manager_name}</td>
                        <td>
                          <div className="bgg-inline-actions">
                            <input
                              className="bgg-input"
                              placeholder="New manager..."
                              value={mgrEditMap[w.id] ?? ''}
                              onChange={(e) => setMgrEditMap({ ...mgrEditMap, [w.id]: e.target.value })}
                            />
                            <button
                              type="button"
                              className="bgg-btn-outline"
                              onClick={async () => {
                                if (!mgrEditMap[w.id]?.trim()) return;
                                await ceoApi.updateReportingLine(w.id, mgrEditMap[w.id].trim());
                                setFeedback({ type: 'ok', text: `Updated reporting manager for ${w.full_name}.` });
                                await loadData();
                              }}
                            >
                              Update
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'projects' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Launch Strategic Enterprise Initiative</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await ceoApi.createProject({ ...projForm, departmentId: Number(projForm.departmentId) });
                setProjForm({ ...projForm, name: '', description: '' });
                setFeedback({ type: 'ok', text: 'Strategic project launched.' });
                await loadData();
                onChanged();
              }}
            >
              <div className="bgg-form-field"><label>Project Name</label><input className="bgg-input" value={projForm.name} onChange={(e) => setProjForm({ ...projForm, name: e.target.value })} required /></div>
              <div className="bgg-form-field">
                <label>Department</label>
                <select className="bgg-input" value={projForm.departmentId} onChange={(e) => setProjForm({ ...projForm, departmentId: e.target.value })}>
                  {portfolio.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field"><label>Executive Sponsor / Lead</label><input className="bgg-input" value={projForm.managerName} onChange={(e) => setProjForm({ ...projForm, managerName: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Scope Summary</label><input className="bgg-input" value={projForm.description} onChange={(e) => setProjForm({ ...projForm, description: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Start Date</label><input className="bgg-input" type="date" value={projForm.startDate} onChange={(e) => setProjForm({ ...projForm, startDate: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Target Completion</label><input className="bgg-input" type="date" value={projForm.endDate} onChange={(e) => setProjForm({ ...projForm, endDate: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Launch Strategic Project</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header">
              <h3>Enterprise Project Portfolio</h3>
              <div className="bgg-filter-bar">
                {['All', 'Active', 'Planning', 'Completed', 'On Hold'].map((st) => (
                  <button key={st} type="button" className={`bgg-filter-pill ${projStatusFilter === st ? 'is-active' : ''}`} onClick={() => setProjStatusFilter(st)}>{st}</button>
                ))}
              </div>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Code</th><th>Project</th><th>Department</th><th>Lead</th><th>Timeline</th><th>Progress</th><th>Status</th></tr></thead>
                <tbody>
                  {portfolio.projects
                    .filter((p) => projStatusFilter === 'All' || p.status === projStatusFilter)
                    .map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.code}</strong></td>
                        <td>{p.name}</td>
                        <td>{p.department_name}</td>
                        <td>{p.manager_name}</td>
                        <td>{p.start_date} &rarr; {p.end_date}</td>
                        <td>{p.progress_percent}%</td>
                        <td>
                          <select
                            className="bgg-input bgg-compact-select"
                            value={p.status}
                            onChange={async (e) => {
                              await ceoApi.updateProject(p.id, { status: e.target.value });
                              setFeedback({ type: 'ok', text: `${p.code} status updated to ${e.target.value}.` });
                              await loadData();
                              onChanged();
                            }}
                          >
                            <option>Planning</option><option>Active</option><option>In Progress</option><option>On Hold</option><option>Completed</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'financials' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header">
              <div>
                <h3>Executive Financial Oversight &amp; Treasury Summary</h3>
                <p className="bgg-muted">Read-only ledger oversight. Payment confirmation and accounting remain enforced inside Finance.</p>
              </div>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Cycle</th><th>Period</th><th>Gross Payroll</th><th>Net Payroll</th><th>Status</th></tr></thead>
                <tbody>
                  {finOversight.payrollSummary.map((p) => (
                    <tr key={p.cycle_code}>
                      <td><strong>{p.cycle_code}</strong></td><td>{p.pay_month}/{p.pay_year}</td><td>${Number(p.total_gross_usd).toLocaleString()}</td><td>${Number(p.total_net_usd).toLocaleString()}</td><td><span className="bgg-badge is-green">{p.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bgg-two-col">
            <div className="bgg-card">
              <div className="bgg-card-header"><h3>Recorded Revenue Streams</h3></div>
              <div className="bgg-list-stack">
                {finOversight.revenueEntries.map((r, idx) => (
                  <div key={idx} className="bgg-list-item">
                    <div><strong>{r.source_name}</strong><p>{r.category} &bull; {r.recorded_date}</p></div>
                    <strong className="bgg-badge is-green">${Number(r.amount_usd).toLocaleString()}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="bgg-card">
              <div className="bgg-card-header"><h3>Recent Corporate Invoices</h3></div>
              <div className="bgg-table-wrap">
                <table className="bgg-table">
                  <thead><tr><th>Invoice #</th><th>Type</th><th>Party</th><th>Total</th><th>Status</th></tr></thead>
                  <tbody>
                    {finOversight.recentInvoices.map((i) => (
                      <tr key={i.invoice_number}>
                        <td><strong>{i.invoice_number}</strong></td><td>{i.invoice_type}</td><td>{i.party_name}</td><td>${Number(i.total_usd).toLocaleString()}</td><td><span className="bgg-badge is-blue">{i.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}

      {subView === 'goals' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Establish Company-Wide Strategic OKR</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await ceoApi.createGoal({
                  ...goalForm,
                  targetValue: Number(goalForm.targetValue),
                  currentValue: Number(goalForm.currentValue),
                });
                setGoalForm({ ...goalForm, title: '' });
                setFeedback({ type: 'ok', text: 'Company strategic OKR created.' });
                await loadData();
                onChanged();
              }}
            >
              <div className="bgg-form-field"><label>Objective Title</label><input className="bgg-input" value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Strategic Pillar</label><input className="bgg-input" value={goalForm.pillar} onChange={(e) => setGoalForm({ ...goalForm, pillar: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Executive Owner</label><input className="bgg-input" value={goalForm.ownerName} onChange={(e) => setGoalForm({ ...goalForm, ownerName: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Target Quarter</label><input className="bgg-input" value={goalForm.targetQuarter} onChange={(e) => setGoalForm({ ...goalForm, targetQuarter: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Target Value</label><input className="bgg-input" type="number" value={goalForm.targetValue} onChange={(e) => setGoalForm({ ...goalForm, targetValue: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Initial Value</label><input className="bgg-input" type="number" value={goalForm.currentValue} onChange={(e) => setGoalForm({ ...goalForm, currentValue: e.target.value })} /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Publish Strategic Goal</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Company Strategic Goals &amp; Interactive OKR Tracker</h3></div>
            <div className="bgg-progress-list">
              {goals.map((g) => {
                const cur = Number(goalEditVal[g.id] ?? g.current_value);
                const pct = g.target_value > 0 ? Math.min(100, Math.round((cur / Number(g.target_value)) * 100)) : 0;
                return (
                  <div key={g.id} className="bgg-note-bubble">
                    <div className="bgg-progress-head">
                      <strong>{g.goal_code}: {g.title}</strong>
                      <span>{g.pillar} &bull; Owner: {g.owner_name} &bull; {pct}% ({g.target_quarter})</span>
                    </div>
                    <div className="bgg-progress-track">
                      <div className="bgg-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="bgg-inline-actions">
                      <input
                        className="bgg-input"
                        style={{ maxWidth: 120 }}
                        type="number"
                        value={goalEditVal[g.id] ?? String(g.current_value)}
                        onChange={(e) => setGoalEditVal({ ...goalEditVal, [g.id]: e.target.value })}
                      />
                      <select
                        className="bgg-input bgg-compact-select"
                        value={goalEditStatus[g.id] ?? g.status}
                        onChange={(e) => setGoalEditStatus({ ...goalEditStatus, [g.id]: e.target.value })}
                      >
                        <option>On Track</option><option>Needs Attention</option><option>At Risk</option><option>Completed</option>
                      </select>
                      <button
                        type="button"
                        className="bgg-btn-primary"
                        onClick={async () => {
                          await ceoApi.updateGoal(g.id, {
                            currentValue: Number(goalEditVal[g.id] ?? g.current_value),
                            status: goalEditStatus[g.id] ?? g.status,
                          });
                          setFeedback({ type: 'ok', text: `Updated progress for ${g.goal_code}.` });
                          await loadData();
                          onChanged();
                        }}
                      >
                        Update Progress
                      </button>
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          if (!window.confirm(`Remove strategic goal "${g.title}"?`)) return;
                          await ceoApi.deleteGoal(g.id);
                          setFeedback({ type: 'ok', text: `Archived ${g.goal_code}.` });
                          await loadData();
                          onChanged();
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
