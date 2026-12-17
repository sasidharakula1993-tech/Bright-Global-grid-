import React, { useState } from 'react';
import {
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck,
  FolderKanban,
  Megaphone,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  UserCheck,
  Video,
} from 'lucide-react';
import { AttendanceOverviewChart, TaskCompletionDonut } from '../components/EnterpriseCharts';
import { employeeApi } from '../services/employeeApi';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface HomeOverviewModuleProps {
  data: DashboardOverviewData;
  onNavigate: (moduleId: EmployeeModuleId) => void;
  onRefresh: () => void;
}

function formatMinutes(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

const WIDGET_LABELS: Record<string, string> = {
  charts: 'Analytics & Charts',
  tasks: 'Priority Tasks & Deadlines',
  calendar: 'Upcoming Calendar & Meetings',
  comms: 'Company Updates & Notifications',
  activity: 'Recent Activity & Shortcuts',
};

export const HomeOverviewModule: React.FC<HomeOverviewModuleProps> = ({
  data,
  onNavigate,
  onRefresh,
}) => {
  const { employee, summaryCards, charts, widgets, preferences } = data;
  const [hiddenWidgets, setHiddenWidgets] = useState<string[]>(preferences.hiddenWidgets);
  const [showCustomize, setShowCustomize] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const toggleWidget = async (widgetId: string) => {
    const next = hiddenWidgets.includes(widgetId)
      ? hiddenWidgets.filter((id) => id !== widgetId)
      : [...hiddenWidgets, widgetId];
    setHiddenWidgets(next);
    setSavingPrefs(true);
    try {
      await employeeApi.savePreferences(next, preferences.pinnedShortcuts);
      onRefresh();
    } finally {
      setSavingPrefs(false);
    }
  };

  const kpiCards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    target: EmployeeModuleId;
    accent?: boolean;
  }> = [
    {
      label: "Today's Attendance",
      value: summaryCards.todaysAttendance,
      sub: 'Employee-reported log',
      icon: UserCheck,
      target: 'attendance',
      accent: true,
    },
    {
      label: "Today's Working Hours",
      value: formatMinutes(summaryCards.todaysWorkingMinutes),
      sub: 'Net after breaks',
      icon: Clock,
      target: 'working-hours',
    },
    {
      label: 'Monthly Working Hours',
      value: formatMinutes(summaryCards.monthlyWorkingMinutes),
      sub: 'Current calendar month',
      icon: Timer,
      target: 'working-hours',
    },
    {
      label: 'Pending Tasks',
      value: summaryCards.pendingTasks,
      sub: 'Active & queued',
      icon: Briefcase,
      target: 'tasks',
    },
    {
      label: 'Completed Tasks',
      value: summaryCards.completedTasks,
      sub: 'Verified completions',
      icon: CheckCircle2,
      target: 'tasks',
    },
    {
      label: 'Active Projects',
      value: summaryCards.activeProjects,
      sub: 'Authorized workspaces',
      icon: FolderKanban,
      target: 'projects',
    },
    {
      label: 'Upcoming Meetings',
      value: summaryCards.upcomingMeetings,
      sub: 'Scheduled invitations',
      icon: Video,
      target: 'meetings',
    },
    {
      label: 'Leave Balance',
      value: `${summaryCards.leaveBalanceDays} Days`,
      sub: 'Available across policies',
      icon: Calendar,
      target: 'leaves',
    },
    {
      label: 'Pending Approvals',
      value: summaryCards.pendingApprovals,
      sub: 'Leave, claims & corrections',
      icon: FileCheck,
      target: 'leaves',
    },
    {
      label: 'Monthly Performance',
      value: `${summaryCards.monthlyPerformanceProgress}%`,
      sub: 'OKR & goal progress',
      icon: Target,
      target: 'performance',
    },
    {
      label: 'Upcoming Deadlines',
      value: summaryCards.upcomingDeadlinesCount,
      sub: 'Priority deliverables',
      icon: TrendingUp,
      target: 'tasks',
    },
    {
      label: 'Latest Announcements',
      value: summaryCards.latestAnnouncementsCount,
      sub: 'Company & dept notices',
      icon: Megaphone,
      target: 'announcements',
    },
  ];

  return (
    <div className="bgg-module-stack">
      {/* Personalized Enterprise Welcome Header */}
      <section className="bgg-welcome-banner" aria-label="Employee Overview Banner">
        <div className="bgg-welcome-main">
          <div className="bgg-welcome-badge">
            <Sparkles size={14} aria-hidden="true" />
            <span>BRIGHT GRID GLOBAL EMPLOYEE PORTAL</span>
          </div>
          <h2>Welcome back, {employee.full_name}</h2>
          <p className="bgg-welcome-meta">
            <span><strong>ID:</strong> {employee.employee_code}</span>
            <span>&bull;</span>
            <span><strong>Department:</strong> {employee.department_name}</span>
            <span>&bull;</span>
            <span><strong>Designation:</strong> {employee.designation}</span>
            <span>&bull;</span>
            <span><strong>Manager:</strong> {employee.reporting_manager_name}</span>
          </p>
          <p className="bgg-welcome-meta">
            <span><strong>Date:</strong> {employee.currentDate}</span>
            <span>&bull;</span>
            <span><strong>Location:</strong> {employee.work_location}</span>
          </p>
        </div>

        <div className="bgg-welcome-side">
          <div className="bgg-completion-box">
            <div className="bgg-completion-header">
              <span>Profile Completion</span>
              <strong>{employee.profileCompletion ?? 0}%</strong>
            </div>
            <div className="bgg-progress-track">
              <div
                className="bgg-progress-fill"
                style={{ width: `${employee.profileCompletion ?? 0}%` }}
              />
            </div>
            <button
              type="button"
              className="bgg-link-btn"
              onClick={() => onNavigate('profile')}
            >
              Review Self-Service Profile
            </button>
          </div>

          <button
            type="button"
            className="bgg-btn-outline"
            onClick={() => setShowCustomize((p) => !p)}
          >
            <SlidersHorizontal size={15} />
            <span>Customize Widgets</span>
          </button>
        </div>
      </section>

      {showCustomize && (
        <section className="bgg-card bgg-customize-drawer">
          <div className="bgg-card-header">
            <h3>Dashboard Widget Visibility</h3>
            <span className="bgg-muted-text">
              {savingPrefs ? 'Saving preferences...' : 'Saved automatically per employee'}
            </span>
          </div>
          <div className="bgg-toggle-chips">
            {Object.entries(WIDGET_LABELS).map(([id, label]) => {
              const visible = !hiddenWidgets.includes(id);
              return (
                <label key={id} className={`bgg-chip-toggle ${visible ? 'is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={() => toggleWidget(id)}
                  />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
        </section>
      )}

      {/* 12 Executive Summary KPI Cards */}
      <section className="bgg-kpi-grid" aria-label="Employee Summary Metrics">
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
                <span className="bgg-kpi-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
              </div>
              <div className="bgg-kpi-value">{card.value}</div>
              <div className="bgg-kpi-sub">{card.sub}</div>
            </button>
          );
        })}
      </section>

      {/* Analytics & Charts */}
      {!hiddenWidgets.includes('charts') && (
        <section className="bgg-two-col">
          <div className="bgg-card">
            <div className="bgg-card-header">
              <div>
                <h3>Attendance & Weekly Productivity Overview</h3>
                <p className="bgg-muted-text">Employee-reported daily work & overtime hours</p>
              </div>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('attendance')}>
                Open Attendance
              </button>
            </div>
            <AttendanceOverviewChart data={charts.attendanceSeries} />
          </div>

          <div className="bgg-card">
            <div className="bgg-card-header">
              <div>
                <h3>Monthly Task Completion</h3>
                <p className="bgg-muted-text">Live status breakdown across assigned tasks</p>
              </div>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('tasks')}>
                Manage Tasks
              </button>
            </div>
            <TaskCompletionDonut {...charts.taskDistribution} />
          </div>
        </section>
      )}

      {/* Priority Tasks & Calendar/Meetings */}
      <section className="bgg-two-col">
        {!hiddenWidgets.includes('tasks') && (
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Priority Tasks & Upcoming Deadlines</h3>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('tasks')}>
                View All
              </button>
            </div>
            {widgets.priorityTasks.length === 0 ? (
              <p className="bgg-empty-inline">All assigned tasks are completed.</p>
            ) : (
              <div className="bgg-list-stack">
                {widgets.priorityTasks.map((task) => (
                  <div key={task.id} className="bgg-list-row">
                    <div>
                      <strong>{task.task_code}: {task.title}</strong>
                      <p className="bgg-muted-text">
                        {task.project_name ?? 'General'} &bull; Due {task.due_date}
                      </p>
                    </div>
                    <span className={`bgg-badge bgg-badge-${task.priority.toLowerCase()}`}>
                      {task.status} ({task.progress_percent}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!hiddenWidgets.includes('calendar') && (
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Upcoming Calendar & Meetings</h3>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('calendar')}>
                Open Calendar
              </button>
            </div>
            <div className="bgg-list-stack">
              {widgets.upcomingMeetings.map((m) => (
                <div key={`m-${m.id}`} className="bgg-list-row">
                  <div>
                    <strong>{m.title}</strong>
                    <p className="bgg-muted-text">
                      {m.start_datetime.slice(0, 16).replace('T', ' ')} &bull; {m.location}
                    </p>
                  </div>
                  <span className="bgg-badge">{m.rsvp_status}</span>
                </div>
              ))}
              {widgets.upcomingCalendar.map((ev) => (
                <div key={`c-${ev.id}`} className="bgg-list-row">
                  <div>
                    <strong>{ev.title}</strong>
                    <p className="bgg-muted-text">
                      {ev.event_type} &bull; {ev.start_datetime.slice(0, 10)}
                    </p>
                  </div>
                  <span className="bgg-badge">{ev.location}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Announcements, Notifications & Quick Shortcuts */}
      <section className="bgg-two-col">
        {!hiddenWidgets.includes('comms') && (
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Company Updates & Important Notifications</h3>
              <button type="button" className="bgg-link-btn" onClick={() => onNavigate('notifications')}>
                All Alerts
              </button>
            </div>
            <div className="bgg-list-stack">
              {widgets.announcements.slice(0, 2).map((a) => (
                <div key={`ann-${a.id}`} className="bgg-list-row">
                  <div>
                    <strong>[{a.scope}] {a.title}</strong>
                    <p className="bgg-muted-text">{a.body}</p>
                  </div>
                </div>
              ))}
              {widgets.notifications.slice(0, 3).map((n) => (
                <div key={`notif-${n.id}`} className="bgg-list-row">
                  <div className="bgg-inline-icon-text">
                    <Bell size={15} className="bgg-text-primary" />
                    <div>
                      <strong>{n.title}</strong>
                      <p className="bgg-muted-text">{n.message}</p>
                    </div>
                  </div>
                  {!n.is_read && <span className="bgg-badge bgg-badge-high">Unread</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {!hiddenWidgets.includes('activity') && (
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Quick Access Shortcuts & Recent Activity</h3>
            </div>
            <div className="bgg-shortcut-grid">
              <button type="button" className="bgg-shortcut-btn" onClick={() => onNavigate('attendance')}>
                Log Manual Attendance
              </button>
              <button type="button" className="bgg-shortcut-btn" onClick={() => onNavigate('leaves')}>
                Apply for Leave
              </button>
              <button type="button" className="bgg-shortcut-btn" onClick={() => onNavigate('payroll')}>
                Download Payslip
              </button>
              <button type="button" className="bgg-shortcut-btn" onClick={() => onNavigate('expenses')}>
                Submit Expense Claim
              </button>
              <button type="button" className="bgg-shortcut-btn" onClick={() => onNavigate('it-requests')}>
                Request IT Access
              </button>
              <button type="button" className="bgg-shortcut-btn" onClick={() => onNavigate('planner')}>
                Daily Planner
              </button>
            </div>

            <div className="bgg-activity-list">
              <h4>Recent Audit Activity</h4>
              {widgets.recentActivities.slice(0, 4).map((act) => (
                <div key={act.id} className="bgg-activity-item">
                  <span>{act.action.replace(/_/g, ' ')}</span>
                  <span className="bgg-muted-text">{act.created_at.slice(0, 16).replace('T', ' ')}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
