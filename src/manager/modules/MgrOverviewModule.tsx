import React from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarOff,
  CheckCircle2,
  CheckSquare,
  Clock,
  FolderKanban,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { ManagerBarTrendChart, ManagerProgressList } from '../components/ManagerCharts';
import type { ManagerModuleId, ManagerOverviewData } from '../types/manager';

interface MgrOverviewModuleProps {
  data: ManagerOverviewData;
  range: string;
  customStart: string;
  customEnd: string;
  onRangeChange: (range: string, start?: string, end?: string) => void;
  onNavigate: (id: ManagerModuleId) => void;
}

export const MgrOverviewModule: React.FC<MgrOverviewModuleProps> = ({
  data,
  range,
  customStart,
  customEnd,
  onRangeChange,
  onNavigate,
}) => {
  const { manager, departments, summaryCards, charts } = data;

  const cards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    target: ManagerModuleId;
    accent?: boolean;
  }> = [
    { label: 'Total Department Employees', value: summaryCards.totalEmployees, sub: 'Assigned dept scope', icon: Users, target: 'employees', accent: true },
    { label: 'Total Team Leaders', value: summaryCards.totalTeamLeaders, sub: 'Squad leads in dept', icon: UserCheck, target: 'team-leaders' },
    { label: 'Active Projects', value: summaryCards.activeProjects, sub: 'Planning & in-progress', icon: FolderKanban, target: 'projects' },
    { label: 'Completed Projects', value: summaryCards.completedProjects, sub: 'Closed deliverables', icon: CheckCircle2, target: 'projects' },
    { label: 'Pending Projects', value: summaryCards.pendingProjects, sub: 'Queued / on hold', icon: Clock, target: 'projects' },
    { label: 'Total Assigned Tasks', value: summaryCards.totalAssignedTasks, sub: 'Department workload', icon: CheckSquare, target: 'tasks' },
    { label: 'Completed Tasks', value: summaryCards.completedTasks, sub: 'Verified completions', icon: CheckCircle2, target: 'tasks' },
    { label: 'Overdue Tasks', value: summaryCards.overdueTasks, sub: 'Past due date', icon: AlertTriangle, target: 'tasks' },
    { label: 'Dept Attendance Today', value: summaryCards.attendanceSummaryCount, sub: 'Logged today', icon: Clock, target: 'attendance' },
    { label: 'Pending Leave Requests', value: summaryCards.pendingLeaveRequests, sub: 'Awaiting review', icon: CalendarOff, target: 'leaves' },
    { label: 'Department Performance', value: `${summaryCards.departmentPerformanceScore}%`, sub: 'Avg task progress', icon: TrendingUp, target: 'performance' },
    { label: 'Open Department Issues', value: summaryCards.openDepartmentIssues, sub: 'Active risks & blockers', icon: AlertTriangle, target: 'issues' },
  ];

  return (
    <div className="bgg-module-stack">
      <section className="bgg-welcome-banner" aria-label="Manager Department Overview">
        <div className="bgg-welcome-main">
          <div className="bgg-welcome-badge">
            <Building2 size={14} />
            <span>BRIGHT GRID GLOBAL &bull; DEPARTMENT MANAGER PORTAL</span>
          </div>
          <h2>Welcome Back, {manager.full_name}</h2>
          <p className="bgg-welcome-meta">
            <span><strong>Manager ID:</strong> {manager.employee_code}</span>
            <span>&bull;</span>
            <span><strong>Assigned Department(s):</strong> {departments.map((d) => d.name).join(', ')}</span>
            <span>&bull;</span>
            <span><strong>Reporting Authority:</strong> {manager.reporting_manager_name}</span>
            <span>&bull;</span>
            <span><strong>Date:</strong> {manager.currentDate}</span>
          </p>
        </div>

        {/* Date Range Filters */}
        <div className="bgg-mgr-date-panel">
          <div className="bgg-filter-bar">
            {(
              [
                ['today', 'Today'],
                ['week', 'This Week'],
                ['month', 'This Month'],
                ['quarter', 'This Quarter'],
                ['custom', 'Custom'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={`bgg-filter-pill ${range === val ? 'is-active' : ''}`}
                onClick={() => onRangeChange(val)}
              >
                {lbl}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className="bgg-inline-actions" style={{ marginTop: 8 }}>
              <input
                type="date"
                aria-label="Custom start date"
                value={customStart}
                onChange={(e) => onRangeChange('custom', e.target.value, customEnd)}
              />
              <input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => onRangeChange('custom', customStart, e.target.value)}
              />
            </div>
          )}
        </div>
      </section>

      <section className="bgg-kpi-grid" aria-label="Department Summary Cards">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              className={`bgg-kpi-card ${c.accent ? 'is-accent' : ''}`}
              onClick={() => onNavigate(c.target)}
            >
              <div className="bgg-kpi-top">
                <span className="bgg-kpi-label">{c.label}</span>
                <span className="bgg-kpi-icon"><Icon size={17} /></span>
              </div>
              <div className="bgg-kpi-value">{c.value}</div>
              <div className="bgg-kpi-sub">{c.sub}</div>
            </button>
          );
        })}
      </section>

      <section className="bgg-two-col">
        <div className="bgg-card">
          <div className="bgg-card-header">
            <div>
              <h3>Department Attendance Trends</h3>
              <p className="bgg-muted-text">Window: {data.dateRange.start} &rarr; {data.dateRange.end}</p>
            </div>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('attendance')}>
              Open Attendance
            </button>
          </div>
          <ManagerBarTrendChart data={charts.attendanceTrends} />
        </div>

        <div className="bgg-card">
          <div className="bgg-card-header">
            <div>
              <h3>Project Completion & Task Analytics</h3>
              <p className="bgg-muted-text">Real completion percentages from backend</p>
            </div>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('projects')}>
              All Projects
            </button>
          </div>
          <ManagerProgressList
            items={charts.projectStatus.map((p) => ({
              label: `${p.name} (${p.status})`,
              value: p.progress,
            }))}
          />
          <div className="bgg-filter-bar" style={{ marginTop: 12 }}>
            <span className="bgg-badge bgg-badge-ok">Completed: {charts.taskCompletion.completed}</span>
            <span className="bgg-badge">In Progress: {charts.taskCompletion.inProgress}</span>
            <span className="bgg-badge">Review: {charts.taskCompletion.review}</span>
            <span className="bgg-badge bgg-badge-high">Overdue: {charts.taskCompletion.overdue}</span>
          </div>
        </div>
      </section>

      <section className="bgg-two-col">
        <div className="bgg-card">
          <div className="bgg-card-header">
            <h3>Department Workload Distribution</h3>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('workload')}>
              Manage Workload
            </button>
          </div>
          <ManagerProgressList
            items={charts.workloadDistribution.map((w) => ({
              label: w.fullName,
              value: Math.round((w.allocatedHours / 40) * 100),
              meta: `${w.allocatedHours}h est. (${w.pendingTasks} pending)`,
            }))}
          />
        </div>

        <div className="bgg-card">
          <div className="bgg-card-header">
            <h3>Monthly Department Goals & Progress</h3>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('performance')}>
              Performance Center
            </button>
          </div>
          <ManagerProgressList
            items={charts.departmentGoals.map((g) => ({
              label: g.title,
              value: Math.round((Number(g.current_value) / Math.max(1, Number(g.target_value))) * 100),
              meta: `${g.current_value} / ${g.target_value} ${g.metric_label}`,
            }))}
          />
        </div>
      </section>
    </div>
  );
};
