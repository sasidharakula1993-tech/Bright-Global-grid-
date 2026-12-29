import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Download,
  Landmark,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { CeoModuleId } from '../constants/navigation';
import { ceoApi } from '../services/ceoApi';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ExecutiveCalendarCard: React.FC<{
  meetings: any[];
  decisions?: any[];
  onNavigate: (m: CeoModuleId) => void;
}> = ({ meetings, decisions = [], onNavigate }) => {
  const [viewDate, setViewDate] = useState<Date>(() => new Date());
  const [selectedIso, setSelectedIso] = useState<string>(() => toIsoDate(new Date()));

  const [liveMeetings, setLiveMeetings] = useState<any[]>(meetings);

  useEffect(() => {
    setLiveMeetings(meetings);
  }, [meetings]);

  useEffect(() => {
    if (meetings.length > 0) return;
    let active = true;
    ceoApi
      .getCommunication()
      .then((res) => {
        if (active && Array.isArray(res?.meetings)) {
          setLiveMeetings(res.meetings);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [meetings.length]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const eventDates = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of liveMeetings) {
      const raw = String(m.meeting_date ?? m.start_datetime ?? '').slice(0, 10);
      if (raw) map.set(raw, (map.get(raw) ?? 0) + 1);
    }
    for (const d of decisions) {
      const raw = String(d.created_at ?? '').slice(0, 10);
      if (raw) map.set(raw, (map.get(raw) ?? 0) + 1);
    }
    return map;
  }, [liveMeetings, decisions]);

  const cells = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const start = new Date(year, month, 1 - startOffset);
    const list: Array<{ iso: string; day: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      list.push({
        iso: toIsoDate(cur),
        day: cur.getDate(),
        inMonth: cur.getMonth() === month,
      });
    }
    return list;
  }, [year, month]);

  const selectedMeetings = useMemo(
    () =>
      liveMeetings.filter(
        (m) => String(m.meeting_date ?? m.start_datetime ?? '').slice(0, 10) === selectedIso,
      ),
    [liveMeetings, selectedIso],
  );

  return (
    <div className="bgg-ceo-card">
      <div className="bgg-ceo-cal-head">
        <h2>{monthLabel}</h2>
        <div className="bgg-ceo-cal-nav">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setViewDate(now);
              setSelectedIso(toIsoDate(now));
            }}
          >
            Today
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="bgg-ceo-cal-weekdays">
        {WEEKDAYS.map((wd) => (
          <div key={wd}>{wd}</div>
        ))}
      </div>

      <div className="bgg-ceo-cal-grid" role="grid" aria-label="Executive Calendar">
        {cells.map((cell) => {
          const isSelected = cell.iso === selectedIso;
          const hasEvents = eventDates.has(cell.iso);
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => setSelectedIso(cell.iso)}
              className={`bgg-ceo-cal-day ${!cell.inMonth ? 'is-muted' : ''} ${isSelected ? 'is-active' : ''}`}
              aria-label={cell.iso}
            >
              <span>{cell.day}</span>
              {hasEvents && <i className="bgg-ceo-cal-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--ceo-border)' }}>
        <div className="bgg-card-header" style={{ marginBottom: 8 }}>
          <strong style={{ fontSize: '0.88rem' }}>
            Executive Schedule &bull; {selectedIso}
          </strong>
          <button type="button" className="bgg-link-btn" onClick={() => onNavigate('meetings')}>
            Manage Meetings
          </button>
        </div>
        {selectedMeetings.length > 0 ? (
          <div className="bgg-list-stack">
            {selectedMeetings.map((m, idx) => (
              <div key={m.id ?? idx} className="bgg-list-item">
                <div>
                  <strong>{m.title}</strong>
                  <p>
                    {m.location || 'Executive Boardroom'} &bull; {m.organizer_name || 'CEO Office'}
                  </p>
                </div>
                <span className="bgg-badge is-blue">{m.status || 'Scheduled'}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="bgg-list-item">
            <div>
              <strong>
                {liveMeetings.length > 0
                  ? `Next meeting: ${liveMeetings[0].title}`
                  : 'No meetings scheduled for this date'}
              </strong>
              <p>
                {liveMeetings.length > 0
                  ? `${String(liveMeetings[0].meeting_date ?? liveMeetings[0].start_datetime ?? '').slice(0, 10)} • ${liveMeetings[0].location || 'Global HQ'}`
                  : 'Open Leadership Meetings to schedule an executive review.'}
              </p>
            </div>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('meetings')}>
              Schedule
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const CeoAttendanceSection: React.FC<{
  overviewData: any;
  onNavigate: (m: CeoModuleId) => void;
}> = ({ overviewData, onNavigate }) => {
  const [workforce, setWorkforce] = useState<{
    stats: { total: number; presentToday: number; onLeaveToday: number };
    employees: any[];
  }>({ stats: { total: 0, presentToday: 0, onLeaveToday: 0 }, employees: [] });
  const [meetings, setMeetings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([ceoApi.getWorkforce(), ceoApi.getCommunication()])
      .then(([wf, comm]) => {
        setWorkforce(wf);
        setMeetings(comm.meetings ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const summaryCards = overviewData?.summaryCards ?? {};
  const deptAnalytics = overviewData?.deptAnalytics ?? [];
  const attendancePct =
    summaryCards.overallAttendancePct ??
    (workforce.stats.total > 0 ? Math.round((workforce.stats.presentToday / workforce.stats.total) * 100) : 0);

  return (
    <div className="bgg-module-stack">
      <div className="bgg-ceo-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ceo-purple)' }}>
            BRIGHT GRID GLOBAL &bull; ATTENDANCE &amp; PRESENCE
          </span>
          <h2 style={{ margin: '4px 0 2px', fontSize: '1.35rem', fontWeight: 800 }}>Attendance</h2>
          <p className="bgg-muted" style={{ margin: 0 }}>
            Live company-wide attendance presence, leave coverage, and department capacity.
          </p>
        </div>
        <a
          className="bgg-btn-outline"
          href={ceoApi.exportUrl('Workforce & Attendance Summary', 'csv')}
          target="_blank"
          rel="noreferrer"
        >
          <Download size={15} /> Download report
        </a>
      </div>

      <section className="bgg-ceo-stat-row-4">
        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Attendance Today</span>
            <span className="bgg-ceo-kpi-icon-sq is-green"><CheckCircle2 size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{attendancePct}%</strong>
          <span className="bgg-ceo-kpi-sub">Active daily attendance rate</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Total Workforce</span>
            <span className="bgg-ceo-kpi-icon-sq is-purple"><Users size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{workforce.stats.total || summaryCards.totalEmployees || 0}</strong>
          <span className="bgg-ceo-kpi-sub">Across all departments</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Checked In Today</span>
            <span className="bgg-ceo-kpi-icon-sq is-blue"><UserCheck size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{workforce.stats.presentToday}</strong>
          <span className="bgg-ceo-kpi-sub">Active work sessions</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>On Leave Today</span>
            <span className="bgg-ceo-kpi-icon-sq is-orange"><Clock size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{workforce.stats.onLeaveToday}</strong>
          <span className="bgg-ceo-kpi-sub">Approved leave coverage</span>
        </div>
      </section>

      <section className="bgg-ceo-overview-grid">
        <ExecutiveCalendarCard meetings={meetings} onNavigate={onNavigate} />

        <div className="bgg-ceo-right-rail">
          <div className="bgg-ceo-purple-hero">
            <small>DAILY WORKFORCE PRESENCE</small>
            <strong>{attendancePct}%</strong>
            <span style={{ fontSize: '0.8rem', opacity: 0.9 }}>
              {loading
                ? 'Syncing live presence...'
                : `${workforce.stats.presentToday} checked in • ${workforce.stats.onLeaveToday} on leave`}
            </span>
            <button type="button" className="bgg-ceo-white-pill-btn" onClick={() => onNavigate('workforce')}>
              Open Workforce Directory
            </button>
          </div>

          <div className="bgg-ceo-card">
            <div className="bgg-card-header">
              <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Department Headcount</h3>
            </div>
            <div className="bgg-list-stack">
              {deptAnalytics.slice(0, 5).map((d: any) => (
                <div key={d.id} className="bgg-list-item">
                  <div>
                    <strong>{d.name}</strong>
                    <p>{d.project_count} active projects</p>
                  </div>
                  <span className="bgg-badge is-blue">{d.headcount} staff</span>
                </div>
              ))}
              {deptAnalytics.length === 0 && <p className="bgg-muted">No department analytics available.</p>}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export const PayrollInsightsSection: React.FC<{
  summaryCards: any;
  deptAnalytics: any[];
  finOversight: {
    deptBudgets?: any[];
    payrollSummary?: any[];
    revenueEntries?: any[];
    recentInvoices?: any[];
  };
  onNavigate: (m: CeoModuleId) => void;
}> = ({ summaryCards, deptAnalytics, finOversight, onNavigate }) => {
  const [chartTab, setChartTab] = useState<'budget' | 'utilized' | 'payroll'>('budget');

  const payrollSummary = finOversight?.payrollSummary ?? [];
  const revenueEntries = finOversight?.revenueEntries ?? [];
  const recentInvoices = finOversight?.recentInvoices ?? [];
  const deptRows = (deptAnalytics?.length ? deptAnalytics : finOversight?.deptBudgets) ?? [];

  const bars = useMemo(() => {
    if (chartTab === 'payroll') {
      return payrollSummary.slice(0, 6).map((p: any) => ({
        label: p.cycle_code ?? 'CYCLE',
        value: Number(p.total_gross_usd || 0),
      }));
    }
    return deptRows.slice(0, 6).map((d: any) => ({
      label: d.code || d.name || 'DEPT',
      value: Number(chartTab === 'budget' ? d.annual_budget_usd : d.utilized_budget_usd) || 0,
    }));
  }, [chartTab, deptRows, payrollSummary]);

  const maxBar = Math.max(1, ...bars.map((b) => b.value));
  const annualBudget = Number(summaryCards?.annualBudgetTotal || summaryCards?.availableBudget || 0);
  const utilizedBudget = Number(summaryCards?.utilizedBudgetTotal || 0);
  const utilPct = annualBudget > 0 ? Math.min(100, Math.round((utilizedBudget / annualBudget) * 100)) : 0;

  return (
    <section className="bgg-ceo-payroll-grid" aria-label="Executive Financial & Payroll Overview">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Company Revenue</span>
            <span className="bgg-ceo-kpi-icon-sq is-green"><DollarSign size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">${Number(summaryCards?.companyRevenue || 0).toLocaleString()}</strong>
          <span className="bgg-ceo-kpi-sub">{revenueEntries.length} recorded streams</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Annual Budget</span>
            <span className="bgg-ceo-kpi-icon-sq is-blue"><Landmark size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">${annualBudget.toLocaleString()}</strong>
          <span className="bgg-ceo-kpi-sub">Approved departmental pool</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Utilized Budget</span>
            <span className="bgg-ceo-kpi-icon-sq is-purple"><TrendingUp size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">${utilizedBudget.toLocaleString()}</strong>
          <span className="bgg-ceo-kpi-sub">{utilPct}% enterprise utilization</span>
        </div>
      </div>

      <div className="bgg-ceo-card">
        <div className="bgg-card-header">
          <div>
            <h3 style={{ margin: 0 }}>Financial &amp; Payroll Analytics</h3>
            <p className="bgg-muted" style={{ margin: '2px 0 0', fontSize: '0.8rem' }}>
              Live treasury metrics across Bright Grid Global departments and payroll cycles
            </p>
          </div>
          <div className="bgg-filter-bar">
            {(['budget', 'utilized', 'payroll'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`bgg-filter-pill ${chartTab === t ? 'is-active' : ''}`}
                onClick={() => setChartTab(t)}
              >
                {t === 'budget' ? 'Budget' : t === 'utilized' ? 'Utilized' : 'Payroll'}
              </button>
            ))}
          </div>
        </div>

        <div className="bgg-bar-chart" style={{ minHeight: 205 }}>
          {bars.map((b) => (
            <div key={b.label} className="bgg-bar-col">
              <span className="bgg-bar-value">${Math.round(b.value / 1000)}k</span>
              <div className="bgg-bar-track">
                <div
                  className="bgg-bar-fill"
                  style={{
                    height: `${Math.max(8, Math.round((b.value / maxBar) * 100))}%`,
                    background: 'linear-gradient(180deg, #8B5CF6 0%, #6C47FF 100%)',
                  }}
                />
              </div>
              <span className="bgg-bar-label">{b.label}</span>
            </div>
          ))}
          {bars.length === 0 && <p className="bgg-muted">No financial chart entries recorded yet.</p>}
        </div>
      </div>

      <div className="bgg-ceo-ai-banner">
        <div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', opacity: 0.9 }}>
            <Sparkles size={14} /> BRIGHT GRID AI INSIGHTS
          </span>
          <h3 style={{ marginTop: 10 }}>Executive Treasury Brief</h3>
          <p>
            Tracking {payrollSummary.length} payroll cycles, {recentInvoices.length} recent
            invoices, and {utilPct}% budget utilization across {deptRows.length} departments.
          </p>
        </div>
        <button type="button" className="bgg-ceo-white-pill-btn" onClick={() => onNavigate('reports')}>
          Export Board Reports <ArrowRight size={14} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
        </button>
      </div>
    </section>
  );
};

export const HrEmployeeDetailModal: React.FC<{
  employee: any | null;
  onClose: () => void;
  onSaveReportingLine: (employeeId: number, reportingManagerName: string) => Promise<void>;
}> = ({ employee, onClose, onSaveReportingLine }) => {
  const [managerName, setManagerName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setManagerName(employee?.reporting_manager_name ?? '');
  }, [employee]);

  if (!employee) return null;

  return (
    <div className="bgg-ceo-modal-backdrop" role="dialog" aria-modal="true" aria-label="Employee Governance Profile">
      <div className="bgg-ceo-modal">
        <div className="bgg-card-header" style={{ marginBottom: 0 }}>
          <div>
            <span className="bgg-badge is-blue">{employee.role}</span>
            <h3 style={{ margin: '6px 0 2px' }}>{employee.full_name}</h3>
            <p className="bgg-muted" style={{ margin: 0 }}>
              {employee.employee_code} &bull; {employee.designation}
            </p>
          </div>
          <button type="button" className="bgg-icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="bgg-ceo-kv-row">
          <span>Department</span>
          <strong>{employee.department_name}</strong>
        </div>
        <div className="bgg-ceo-kv-row">
          <span>Current Manager</span>
          <strong>{employee.reporting_manager_name || 'Executive Office'}</strong>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!managerName.trim()) return;
            setSaving(true);
            try {
              await onSaveReportingLine(employee.id, managerName.trim());
              onClose();
            } finally {
              setSaving(false);
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6 }}
        >
          <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reassign Reporting Manager</label>
          <input
            className="bgg-input"
            value={managerName}
            onChange={(e) => setManagerName(e.target.value)}
            placeholder="Enter new reporting manager name..."
            required
          />
          <div className="bgg-inline-actions" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="bgg-btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="bgg-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Update Reporting Line'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const HrWorkforceDirectorySection: React.FC<{
  workforce: { stats: { total: number; presentToday: number; onLeaveToday: number }; employees: any[] };
  deptAnalytics: any[];
  wfSearch: string;
  setWfSearch: (v: string) => void;
  wfDeptFilter: string;
  setWfDeptFilter: (v: string) => void;
  mgrEditMap: Record<number, string>;
  setMgrEditMap: (v: Record<number, string>) => void;
  onUpdateReportingLine: (employeeId: number, reportingManagerName: string) => Promise<void>;
  onNavigate: (m: CeoModuleId) => void;
}> = ({
  workforce,
  deptAnalytics,
  wfSearch,
  setWfSearch,
  wfDeptFilter,
  setWfDeptFilter,
  mgrEditMap,
  setMgrEditMap,
  onUpdateReportingLine,
  onNavigate,
}) => {
  const [selectedEmp, setSelectedEmp] = useState<any | null>(null);
  const [roleFilter, setRoleFilter] = useState('All');
  const [orgView, setOrgView] = useState(false);

  const uniqueDepts = Array.from(new Set(workforce.employees.map((w) => w.department_name).filter(Boolean)));
  const uniqueRoles = Array.from(new Set(workforce.employees.map((w) => w.role).filter(Boolean)));

  const filtered = workforce.employees.filter((w) => {
    const matchesDept = wfDeptFilter === 'All' || w.department_name === wfDeptFilter;
    const matchesRole = roleFilter === 'All' || w.role === roleFilter;
    const matchesSearch =
      !wfSearch.trim() ||
      `${w.full_name} ${w.employee_code} ${w.designation} ${w.role} ${w.department_name}`
        .toLowerCase()
        .includes(wfSearch.toLowerCase());
    return matchesDept && matchesRole && matchesSearch;
  });

  return (
    <div className="bgg-module-stack">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div className="bgg-ceo-subpills">
          <button type="button" className="bgg-ceo-subpill is-active">
            <Users size={14} /> People
          </button>
          <button type="button" className="bgg-ceo-subpill" onClick={() => onNavigate('departments')}>
            <Building2 size={14} /> Departments
          </button>
          <button type="button" className="bgg-ceo-subpill" onClick={() => onNavigate('attendance')}>
            <Clock size={14} /> Attendance
          </button>
        </div>
        <button
          type="button"
          className={`bgg-ceo-subpill ${orgView ? 'is-active' : ''}`}
          onClick={() => setOrgView((v) => !v)}
        >
          {orgView ? 'Directory Table' : 'Org Chart'}
        </button>
      </div>

      <section className="bgg-ceo-stat-row-5">
        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Total headcount</span>
            <span className="bgg-ceo-kpi-icon-sq is-purple"><Users size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{workforce.stats.total}</strong>
          <span className="bgg-ceo-kpi-sub">Active company roster</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Present today</span>
            <span className="bgg-ceo-kpi-icon-sq is-green"><UserCheck size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{workforce.stats.presentToday}</strong>
          <span className="bgg-ceo-kpi-sub">Checked in today</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>On leave today</span>
            <span className="bgg-ceo-kpi-icon-sq is-orange"><Clock size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{workforce.stats.onLeaveToday}</strong>
          <span className="bgg-ceo-kpi-sub">Approved leave</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Departments</span>
            <span className="bgg-ceo-kpi-icon-sq is-blue"><Building2 size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{uniqueDepts.length || deptAnalytics.length}</strong>
          <span className="bgg-ceo-kpi-sub">Operational units</span>
        </div>

        <div className="bgg-ceo-kpi-white">
          <div className="bgg-ceo-kpi-head">
            <span>Roles tracked</span>
            <span className="bgg-ceo-kpi-icon-sq is-purple"><CheckCircle2 size={16} /></span>
          </div>
          <strong className="bgg-ceo-kpi-num">{uniqueRoles.length}</strong>
          <span className="bgg-ceo-kpi-sub">RBAC company roles</span>
        </div>
      </section>

      {orgView ? (
        <section className="bgg-grid-3">
          {uniqueDepts.map((dept) => {
            const members = filtered.filter((e) => e.department_name === dept);
            return (
              <div key={dept} className="bgg-ceo-card">
                <div className="bgg-card-header">
                  <strong>{dept}</strong>
                  <span className="bgg-badge is-blue">{members.length}</span>
                </div>
                <div className="bgg-list-stack">
                  {members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="bgg-ceo-quick-link"
                      onClick={() => setSelectedEmp(m)}
                    >
                      <div>
                        <strong>{m.full_name}</strong>
                        <span>{m.designation} &bull; Reports to: {m.reporting_manager_name || 'CEO'}</span>
                      </div>
                      <span className="bgg-badge is-blue">{m.role}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ) : (
        <section className="bgg-ceo-card">
          <div className="bgg-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ margin: 0 }}>Enterprise Workforce Directory</h3>
              <p className="bgg-muted" style={{ margin: '2px 0 0', fontSize: '0.8rem' }}>
                Confidential personal &amp; payroll fields are privacy-protected under HR/Finance governance.
              </p>
            </div>
            <div className="bgg-inline-actions" style={{ flexWrap: 'wrap' }}>
              <input
                className="bgg-search-input"
                type="search"
                placeholder="Filter by name, ID, role..."
                value={wfSearch}
                onChange={(e) => setWfSearch(e.target.value)}
              />
              <select className="bgg-input bgg-compact-select" value={wfDeptFilter} onChange={(e) => setWfDeptFilter(e.target.value)}>
                <option value="All">All Departments</option>
                {uniqueDepts.map((dn) => (
                  <option key={dn} value={dn}>{dn}</option>
                ))}
              </select>
              <select className="bgg-input bgg-compact-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="All">All Roles</option>
                {uniqueRoles.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th>Reporting Manager</th>
                  <th>Reassign Reporting</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.full_name}</strong>
                      <div className="bgg-table-sub">{w.employee_code} &bull; {w.designation}</div>
                    </td>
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
                          onClick={() => {
                            if (!mgrEditMap[w.id]?.trim()) return;
                            void onUpdateReportingLine(w.id, mgrEditMap[w.id].trim());
                          }}
                        >
                          Update
                        </button>
                      </div>
                    </td>
                    <td>
                      <button type="button" className="bgg-btn-outline" onClick={() => setSelectedEmp(w)}>
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6}>No workforce records match your current filter.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <HrEmployeeDetailModal
        employee={selectedEmp}
        onClose={() => setSelectedEmp(null)}
        onSaveReportingLine={onUpdateReportingLine}
      />
    </div>
  );
};

export const ItRiskDashboardSection: React.FC<{
  risks: { issues: any[]; escalations: any[] };
  onStatusChange: (issueId: number, status: string) => Promise<void>;
  onNavigateApprovals?: () => void;
}> = ({ risks, onStatusChange }) => {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const c = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const iss of risks.issues) {
      const p = String(iss.priority || '').toLowerCase();
      if (p.includes('crit')) c.Critical += 1;
      else if (p.includes('high')) c.High += 1;
      else if (p.includes('med')) c.Medium += 1;
      else c.Low += 1;
    }
    return c;
  }, [risks.issues]);

  const filteredIssues = useMemo(
    () =>
      risks.issues.filter((i) => {
        const matchesStatus = statusFilter === 'All' || i.status === statusFilter;
        const matchesText =
          !search.trim() ||
          `${i.title} ${i.description} ${i.department_name} ${i.priority}`.toLowerCase().includes(search.toLowerCase());
        return matchesStatus && matchesText;
      }),
    [risks.issues, statusFilter, search],
  );

  return (
    <div className="bgg-module-stack">
      <div className="bgg-ceo-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ceo-purple)' }}>
            BRIGHT GRID GLOBAL &bull; IT &amp; OPERATIONAL RISK
          </span>
          <h2 style={{ margin: '4px 0 2px', fontSize: '1.35rem', fontWeight: 800 }}>IT &amp; Risk Escalation Dashboard</h2>
          <p className="bgg-muted" style={{ margin: 0 }}>
            Track enterprise operational risks, security alerts, and escalated department incidents.
          </p>
        </div>
        <a
          className="bgg-btn-export-green"
          href={ceoApi.exportUrl('Executive Board Summary', 'csv')}
          target="_blank"
          rel="noreferrer"
        >
          <Download size={15} /> Export
        </a>
      </div>

      <div className="bgg-ceo-subpills">
        {['All', 'Open', 'Investigating', 'In Progress', 'Blocked', 'Resolved'].map((st) => (
          <button
            key={st}
            type="button"
            className={`bgg-ceo-subpill ${statusFilter === st ? 'is-active' : ''}`}
            onClick={() => setStatusFilter(st)}
          >
            {st === 'All' ? `All Issues (${risks.issues.length})` : st}
          </button>
        ))}
      </div>

      <section className="bgg-two-col">
        <div className="bgg-ceo-card">
          <div className="bgg-card-header">
            <h3 style={{ margin: 0 }}>Issues Breakdown</h3>
            <span className="bgg-badge is-blue">{risks.issues.length} Total</span>
          </div>
          <div className="bgg-ceo-priority-grid">
            <div className="bgg-ceo-prio-tile is-critical"><span>Critical</span><strong>{counts.Critical}</strong></div>
            <div className="bgg-ceo-prio-tile is-high"><span>High</span><strong>{counts.High}</strong></div>
            <div className="bgg-ceo-prio-tile is-medium"><span>Medium</span><strong>{counts.Medium}</strong></div>
            <div className="bgg-ceo-prio-tile is-low"><span>Low</span><strong>{counts.Low}</strong></div>
          </div>
          <div className="bgg-list-stack" style={{ marginTop: 12 }}>
            <div className="bgg-list-item">
              <div><strong>Open &amp; Active Risks</strong><p>Requiring executive oversight</p></div>
              <span className="bgg-badge is-amber">
                {risks.issues.filter((i) => !['Resolved', 'Closed'].includes(i.status)).length}
              </span>
            </div>
            <div className="bgg-list-item">
              <div><strong>Department Escalations</strong><p>Escalated by department managers</p></div>
              <span className="bgg-badge is-blue">{risks.escalations.length}</span>
            </div>
          </div>
        </div>

        <div className="bgg-ceo-card">
          <div className="bgg-card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Company-Wide Critical Operational Issues</h3>
            <div className="bgg-ceo-search-pill" style={{ width: 220 }}>
              <Search size={14} />
              <input
                type="search"
                placeholder="Search issues..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="bgg-list-stack">
            {filteredIssues.map((i) => (
              <div key={`iss-${i.id}`} className="bgg-list-item">
                <div>
                  <strong>[{i.priority}] {i.title}</strong>
                  <p>{i.department_name} &bull; {i.description}</p>
                </div>
                <select
                  className="bgg-input bgg-compact-select"
                  value={i.status}
                  onChange={(e) => onStatusChange(i.id, e.target.value)}
                >
                  <option>Open</option>
                  <option>Investigating</option>
                  <option>In Progress</option>
                  <option>Blocked</option>
                  <option>Resolved</option>
                  <option>Closed</option>
                </select>
              </div>
            ))}
            {filteredIssues.length === 0 && <p className="bgg-muted">No matching operational issues.</p>}
          </div>
        </div>
      </section>

      <section className="bgg-ceo-card">
        <div className="bgg-card-header">
          <h3 style={{ margin: 0 }}>Department Escalations</h3>
          <span className="bgg-ceo-kpi-icon-sq is-orange"><AlertTriangle size={16} /></span>
        </div>
        <div className="bgg-list-stack">
          {risks.escalations.map((e) => (
            <div key={`esc-${e.id}`} className="bgg-list-item">
              <div>
                <strong>{e.subject}</strong>
                <p>{e.department_name} ({e.manager_name}) &bull; {e.details}</p>
              </div>
              <span className="bgg-badge is-blue">{e.status}</span>
            </div>
          ))}
          {risks.escalations.length === 0 && <p className="bgg-muted">No active department escalations.</p>}
        </div>
      </section>
    </div>
  );
};

export const CeoQuickStatStrip: React.FC<{
  cards: Array<{ label: string; value: string | number; icon: any; target: CeoModuleId }>;
  onNavigate: (m: CeoModuleId) => void;
}> = ({ cards, onNavigate }) => {
  const tones = ['is-purple', 'is-blue', 'is-green', 'is-orange', 'is-red'];
  return (
    <section className="bgg-ceo-stat-row-4" aria-label="CEO Enterprise Summary">
      {cards.map((c, idx) => {
        const Icon = c.icon;
        return (
          <button
            key={c.label}
            type="button"
            className="bgg-ceo-kpi-white"
            onClick={() => onNavigate(c.target)}
          >
            <div className="bgg-ceo-kpi-head">
              <span>{c.label}</span>
              <span className={`bgg-ceo-kpi-icon-sq ${tones[idx % tones.length]}`}>
                <Icon size={16} />
              </span>
            </div>
            <strong className="bgg-ceo-kpi-num">{c.value}</strong>
          </button>
        );
      })}
    </section>
  );
};

function formatDurationHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}h ${m}m ${s}s`;
}

export const CeoOverviewGreetingAndRail: React.FC<{
  profile: any;
  summaryCards: any;
  overdueTasks?: number;
  range: string;
  onRangeChange: (next: string) => void;
  dateRanges: ReadonlyArray<{ id: string; label: string }>;
  meetings: any[];
  decisions: any[];
  onNavigate: (m: CeoModuleId) => void;
}> = ({ profile, summaryCards, overdueTasks = 0, range, onRangeChange, dateRanges, meetings, decisions, onNavigate }) => {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const pendingCount = Number(summaryCards?.pendingExecutiveApprovals ?? 0);
  const openTasksCount = Number(overdueTasks) + pendingCount;

  const storageKey = `bgg-ceo-session-${profile?.employee_code ?? 'CEO-001'}`;
  const todayIso = toIsoDate(new Date());

  const [sessionState, setSessionState] = useState<{
    date: string;
    startedAt: number | null;
    accumulatedMs: number;
  }>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === todayIso) {
          return {
            date: todayIso,
            startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : null,
            accumulatedMs: typeof parsed.accumulatedMs === 'number' ? parsed.accumulatedMs : 0,
          };
        }
      }
    } catch {
      // ignore storage errors in restricted contexts
    }
    return { date: todayIso, startedAt: null, accumulatedMs: 0 };
  });

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!sessionState.startedAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [sessionState.startedAt]);

  const elapsedMs =
    sessionState.accumulatedMs + (sessionState.startedAt ? Math.max(0, nowMs - sessionState.startedAt) : 0);

  const toggleClock = () => {
    const ts = Date.now();
    setNowMs(ts);
    const next = sessionState.startedAt
      ? {
          date: todayIso,
          startedAt: null,
          accumulatedMs: sessionState.accumulatedMs + Math.max(0, ts - sessionState.startedAt),
        }
      : {
          date: todayIso,
          startedAt: ts,
          accumulatedMs: sessionState.accumulatedMs,
        };
    setSessionState(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      <div className="bgg-ceo-greeting">
        <h1>{greeting}, {profile?.full_name ?? 'Chief Executive Officer'}</h1>
        <p>
          Welcome, {profile?.full_name ?? 'Chief Executive Officer'} &bull; You have {openTasksCount} open tasks today. Here&apos;s your workday at a glance.
        </p>
      </div>

      <section className="bgg-ceo-overview-grid">
        <ExecutiveCalendarCard meetings={meetings} decisions={decisions} onNavigate={onNavigate} />

        <aside className="bgg-ceo-right-rail" aria-label="Executive Quick Status Rail">
          <div className="bgg-ceo-card bgg-ceo-profile-card">
            <div className="bgg-ceo-profile-top">
              <div className="bgg-ceo-avatar-sq">
                {(profile?.full_name ?? 'CB').slice(0, 2).toUpperCase()}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: '0.94rem' }}>{profile?.full_name ?? 'Chief Executive Officer'}</strong>
                  <span className="bgg-ceo-online-pill">&bull; ONLINE</span>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--ceo-muted)' }}>
                  {profile?.designation ?? 'Chief Executive Officer'}
                </span>
              </div>
            </div>
            <div className="bgg-ceo-kv-row">
              <span>Employee ID</span>
              <strong>{profile?.employee_code ?? 'CEO-001'}</strong>
            </div>
            <div className="bgg-ceo-kv-row">
              <span>Location</span>
              <strong>{profile?.work_location || 'Global HQ'}</strong>
            </div>
          </div>

          <div className="bgg-ceo-purple-hero">
            <div className="bgg-ceo-hours-top">
              <small>TODAY&apos;S HOURS</small>
              <span className="bgg-ceo-hours-badge" aria-hidden="true" />
            </div>
            <strong>{formatDurationHms(elapsedMs)}</strong>
            <button type="button" className="bgg-ceo-white-pill-btn" onClick={toggleClock}>
              {sessionState.startedAt ? 'Clock Out' : 'Clock In'}
            </button>
          </div>

          <div className="bgg-ceo-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ceo-muted)' }}>Pending Approvals</span>
              <CalendarIcon size={15} color="var(--ceo-muted)" />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <strong style={{ fontSize: '1.65rem', fontWeight: 800 }}>{pendingCount}</strong>
                <span style={{ fontSize: '0.8rem', color: 'var(--ceo-muted)', marginLeft: 6 }}>awaiting review</span>
              </div>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('approvals')}>
                Review
              </button>
            </div>
          </div>
        </aside>
      </section>

      <div className="bgg-ceo-card" style={{ padding: '12px 18px' }}>
        <div className="bgg-card-header" style={{ marginBottom: 0, flexWrap: 'wrap', gap: 10 }}>
          <strong style={{ fontSize: '0.9rem' }}>Reporting Horizon</strong>
          <div className="bgg-filter-bar" role="group" aria-label="Date range filter">
            {dateRanges.map((r) => (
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
    </>
  );
};
