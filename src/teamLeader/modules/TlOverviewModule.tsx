import React from 'react';
import {
  AlertCircle,
  Bell,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  FolderKanban,
  Gauge,
  Send,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
  Video,
} from 'lucide-react';
import { TlAttendanceChart, TlProgressBarsChart } from '../components/TlCharts';
import type { TeamLeaderModuleId, TlOverviewData } from '../types/teamLeader';

interface TlOverviewModuleProps {
  data: TlOverviewData;
  onNavigate: (moduleId: TeamLeaderModuleId) => void;
}

export const TlOverviewModule: React.FC<TlOverviewModuleProps> = ({ data, onNavigate }) => {
  const { leader, teams, summaryCards, charts, notifications } = data;

  const kpiCards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    target: TeamLeaderModuleId;
    accent?: boolean;
  }> = [
    { label: 'Total Team Members', value: summaryCards.totalTeamMembers, sub: 'Authorized squad scope', icon: Users, target: 'my-team', accent: true },
    { label: 'Active Employees', value: summaryCards.activeEmployees, sub: 'Checked in today', icon: UserCheck, target: 'team-attendance' },
    { label: 'Employees on Leave', value: summaryCards.employeesOnLeave, sub: 'Approved leave today', icon: CalendarOff, target: 'team-leave-calendar' },
    { label: 'Employees Absent', value: summaryCards.employeesAbsent, sub: 'Not checked in / on leave', icon: UserX, target: 'team-attendance' },
    { label: 'Tasks Assigned', value: summaryCards.tasksAssigned, sub: 'Active team assignments', icon: ClipboardCheck, target: 'task-monitoring' },
    { label: 'Tasks Completed', value: summaryCards.tasksCompleted, sub: 'Verified completions', icon: CheckCircle2, target: 'task-reviews' },
    { label: 'Pending Tasks', value: summaryCards.pendingTasks, sub: 'In progress & queued', icon: Clock, target: 'task-monitoring' },
    { label: 'Overdue Tasks', value: summaryCards.overdueTasks, sub: 'Requires follow-up', icon: AlertCircle, target: 'task-monitoring' },
    { label: 'Active Projects', value: summaryCards.activeProjects, sub: 'Team-scoped projects', icon: FolderKanban, target: 'projects' },
    { label: 'Upcoming Deadlines', value: summaryCards.upcomingDeadlines, sub: 'Scheduled due dates', icon: Gauge, target: 'milestones' },
    { label: 'Team Productivity', value: `${summaryCards.teamProductivity}%`, sub: 'Average task progress', icon: TrendingUp, target: 'team-performance' },
    { label: 'Pending Team Requests', value: summaryCards.pendingTeamRequests, sub: 'Reviews, corrections & leaves', icon: Bell, target: 'task-reviews' },
  ];

  return (
    <div className="bgg-module-stack">
      {/* Executive Team Leader Welcome Header */}
      <section className="bgg-welcome-banner" aria-label="Team Leader Overview">
        <div className="bgg-welcome-main">
          <div className="bgg-welcome-badge">
            <span>BRIGHT GRID GLOBAL &bull; TEAM LEADER OPERATIONS CENTER</span>
          </div>
          <h2>Welcome Back, {leader.full_name}</h2>
          <p className="bgg-welcome-meta">
            <span><strong>Team Leader ID:</strong> {leader.employee_code}</span>
            <span>&bull;</span>
            <span><strong>Department:</strong> {leader.department_name}</span>
            <span>&bull;</span>
            <span><strong>Team:</strong> {(leader.teamNames ?? []).join(', ') || 'Unassigned'}</span>
            <span>&bull;</span>
            <span><strong>Reporting Manager:</strong> {leader.reporting_manager_name}</span>
          </p>
          <p className="bgg-welcome-meta">
            <span><strong>Assigned Members:</strong> {summaryCards.totalTeamMembers}</span>
            <span>&bull;</span>
            <span><strong>Date:</strong> {leader.currentDate}</span>
            <span>&bull;</span>
            <span><strong>Current Projects:</strong> {summaryCards.activeProjects}</span>
          </p>
        </div>

        {/* Quick Actions Panel */}
        <div className="bgg-tl-quick-panel">
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('task-assignment')}>
            <FilePlus2 size={15} /> Assign New Task
          </button>
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('projects')}>
            <FolderKanban size={15} /> Create Project
          </button>
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('my-team')}>
            <Users size={15} /> View Team
          </button>
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('meetings')}>
            <Video size={15} /> Schedule Meeting
          </button>
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('task-reviews')}>
            <ClipboardCheck size={15} /> Review Work
          </button>
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('reports')}>
            <Send size={15} /> Submit Team Report
          </button>
        </div>
      </section>

      {/* 12 Live Team Summary Cards */}
      <section className="bgg-kpi-grid" aria-label="Team Leader Summary Metrics">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              className={`bgg-kpi-card ${card.accent ? 'is-accent' : ''}`}
              onClick={() => onNavigate(card.target)}
            >
              <div className="bgg-kpi-top">
                <span className="bgg-kpi-label">{card.label}</span>
                <span className="bgg-kpi-icon"><Icon size={17} /></span>
              </div>
              <div className="bgg-kpi-value">{card.value}</div>
              <div className="bgg-kpi-sub">{card.sub}</div>
            </button>
          );
        })}
      </section>

      {/* Charts Grid */}
      <section className="bgg-two-col">
        <div className="bgg-card">
          <div className="bgg-card-header">
            <div>
              <h3>Team Attendance & Logged Hours</h3>
              <p className="bgg-muted-text">Recent employee-reported daily totals</p>
            </div>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('team-attendance')}>
              Monitor Attendance
            </button>
          </div>
          <TlAttendanceChart data={charts.attendanceSeries} />
        </div>

        <div className="bgg-card">
          <div className="bgg-card-header">
            <div>
              <h3>Employee Workload Distribution (Effort vs Capacity)</h3>
              <p className="bgg-muted-text">Estimated task effort hours against weekly capacity</p>
            </div>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('workload')}>
              Rebalance Workload
            </button>
          </div>
          <TlProgressBarsChart
            title="Workload"
            items={charts.workloadDistribution.map((w) => ({
              label: w.fullName,
              value: Math.round((w.allocatedHours / Math.max(1, w.capacityHours)) * 100),
              meta: `${w.allocatedHours}h / ${w.capacityHours}h (${w.pendingTasks} tasks)`,
            }))}
          />
        </div>
      </section>

      <section className="bgg-two-col">
        <div className="bgg-card">
          <div className="bgg-card-header">
            <div>
              <h3>Project Progress & Task Status Distribution</h3>
              <p className="bgg-muted-text">Authorized squad projects ({teams.map((t) => t.name).join(', ')})</p>
            </div>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('projects')}>
              Open Projects
            </button>
          </div>
          <TlProgressBarsChart
            title="Projects"
            items={charts.projectProgress.map((p) => ({
              label: `${p.name} (${p.status})`,
              value: p.progress,
            }))}
          />
          <div className="bgg-filter-bar" style={{ marginTop: 14 }}>
            {charts.taskStatusDistribution.map((s) => (
              <span key={s.status} className="bgg-badge">
                {s.status}: {s.count}
              </span>
            ))}
          </div>
        </div>

        <div className="bgg-card">
          <div className="bgg-card-header">
            <h3>Recent Team Alerts & Reviews Required</h3>
            <button type="button" className="bgg-link-btn" onClick={() => onNavigate('notifications')}>
              All Notifications
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="bgg-empty-inline">No pending alerts.</p>
          ) : (
            <div className="bgg-list-stack">
              {notifications.slice(0, 5).map((n) => (
                <div key={n.id} className="bgg-list-row">
                  <div>
                    <strong>[{n.type}] {n.title}</strong>
                    <p className="bgg-muted-text">{n.message}</p>
                  </div>
                  {!n.is_read && <span className="bgg-badge bgg-badge-high">Unread</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
