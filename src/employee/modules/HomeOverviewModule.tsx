import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  FolderKanban,
  Laptop,
  Megaphone,
  ShieldCheck,
} from 'lucide-react';
import { AttendanceOverviewChart, TaskCompletionDonut } from '../components/EnterpriseCharts';
import { EmptyState } from '../components/EmptyState';
import { WorkTimerWidget } from '../components/WorkTimerWidget';
import { MyWorkSection } from '../dashboard/MyWorkSection';
import { OperationalMetricsRow, OverviewCards } from '../dashboard/OverviewCards';
import { QuickActions } from '../dashboard/QuickActions';
import { WelcomeSection } from '../dashboard/WelcomeSection';
import { employeeApi } from '../services/employeeApi';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface HomeOverviewModuleProps {
  data: DashboardOverviewData;
  onNavigate: (moduleId: EmployeeModuleId) => void;
  onRefresh: () => void;
}

interface FeaturedProject {
  id: number;
  name: string;
  status: string;
  progress_percent: number;
}

const WIDGET_LABELS: Record<string, string> = {
  tasks: "Today's Work & Quick Actions",
  projects: 'My Projects & Announcements',
  metrics: 'Operational Metrics Strip',
  charts: 'Analytics & Charts',
  calendar: 'Upcoming Calendar & Meetings',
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
  const [featuredProject, setFeaturedProject] = useState<FeaturedProject | null>(null);

  useEffect(() => {
    let active = true;
    employeeApi
      .getProjects()
      .then((res) => {
        if (!active) return;
        const first = Array.isArray(res?.projects) ? res.projects[0] : null;
        if (first) {
          setFeaturedProject({
            id: Number(first.id ?? 1),
            name: String(first.name ?? 'Assigned Project'),
            status: String(first.status ?? 'In Progress'),
            progress_percent: Number(first.progress_percent ?? 0),
          });
        }
      })
      .catch(() => {
        // Keep overview resilient when project endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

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

  const latestAnnouncement = widgets.announcements[0] ?? null;
  const hasUpcomingSchedule =
    widgets.upcomingMeetings.length > 0 || widgets.upcomingCalendar.length > 0;

  return (
    <div>
      {/* Top Light Architectural Hero Stage + 4 Primary KPI Cards */}
      <section className="bgg-emp-hero-stage" aria-label="Employee Workspace Overview">
        <svg
          className="bgg-emp-hero-skyline"
          viewBox="0 0 440 220"
          fill="none"
          aria-hidden="true"
        >
          <path d="M210 220V60L275 35V220H210Z" fill="#B8CCF0" fillOpacity="0.45" />
          <path d="M275 220V35L320 55V220H275Z" fill="#93B4EB" fillOpacity="0.4" />
          <path d="M330 220V82L385 65V220H330Z" fill="#A5C2F2" fillOpacity="0.42" />
          <path d="M150 220V115L202 96V220H150Z" fill="#CADAF6" fillOpacity="0.5" />
          <path
            d="M225 75H262M225 95H262M225 115H262M225 135H262M342 96H374M342 116H374"
            stroke="#FFFFFF"
            strokeOpacity="0.65"
            strokeWidth="2"
          />
        </svg>

        <div className="bgg-emp-hero-content">
          <WelcomeSection
            employee={employee}
            showCustomize={showCustomize}
            onToggleCustomize={() => setShowCustomize((p) => !p)}
            onNavigate={onNavigate}
          />
          <OverviewCards summaryCards={summaryCards} onNavigate={onNavigate} />
        </div>
      </section>

      {/* Main Content Workspace */}
      <div className="bgg-emp-inner">
        <div className="bgg-module-stack">
          <WorkTimerWidget
            initialSession={data.workSession ?? null}
            onSessionUpdated={() => onRefresh()}
          />

          {showCustomize && (
            <section className="bgg-card bgg-customize-drawer">
              <div className="bgg-card-header">
                <div className="bgg-emp-section-title">
                  <span className="bgg-emp-accent-bar" aria-hidden="true" />
                  <h3>Dashboard Widget Visibility</h3>
                </div>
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

          {/* Row 1: Today's Work | Quick Actions */}
          {!hiddenWidgets.includes('tasks') && (
            <section className="bgg-two-col">
              <MyWorkSection priorityTasks={widgets.priorityTasks} onNavigate={onNavigate} />
              <QuickActions onNavigate={onNavigate} />
            </section>
          )}

          {/* Row 2: My Projects | Announcements */}
          {!hiddenWidgets.includes('projects') && (
            <section className="bgg-two-col">
              <div className="bgg-card">
                <div className="bgg-card-header">
                  <div className="bgg-emp-section-title">
                    <span className="bgg-emp-accent-bar" aria-hidden="true" />
                    <h3>My Projects</h3>
                  </div>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    aria-label="View all projects"
                    onClick={() => onNavigate('projects')}
                  >
                    <span className="bgg-inline-icon-text">
                      <span>View all</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </button>
                </div>

                {featuredProject ? (
                  <div className="bgg-emp-project-feature">
                    <div className="bgg-emp-project-thumb" aria-hidden="true">
                      <Laptop size={30} />
                    </div>
                    <div className="bgg-emp-project-info">
                      <strong>{featuredProject.name}</strong>
                      <p>{featuredProject.status}</p>
                      <div className="bgg-emp-project-progress-row">
                        <div className="bgg-progress-track">
                          <div
                            className="bgg-progress-fill"
                            style={{ width: `${featuredProject.progress_percent}%` }}
                          />
                        </div>
                        <span className="bgg-emp-project-pct">
                          {featuredProject.progress_percent}%
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    icon={FolderKanban}
                    title={`${summaryCards.activeProjects} Active Projects`}
                    description="Open My Projects to view milestones, teammates, and project discussions."
                    actionLabel="Open My Projects"
                    onAction={() => onNavigate('projects')}
                  />
                )}
              </div>

              <div className="bgg-card">
                <div className="bgg-card-header">
                  <div className="bgg-emp-section-title">
                    <span className="bgg-emp-accent-bar" aria-hidden="true" />
                    <h3>Announcements</h3>
                  </div>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    aria-label="View all announcements"
                    onClick={() => onNavigate('announcements')}
                  >
                    <span className="bgg-inline-icon-text">
                      <span>View all</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </button>
                </div>

                {latestAnnouncement ? (
                  <div className="bgg-emp-announcement-row">
                    <span className="bgg-emp-announcement-badge" aria-hidden="true">
                      <Megaphone size={21} />
                    </span>
                    <div className="bgg-emp-announcement-body">
                      <strong>{latestAnnouncement.title}</strong>
                      <p>{latestAnnouncement.body}</p>
                      <span className="bgg-emp-announcement-time">
                        <Clock size={13} aria-hidden="true" />
                        <span>
                          {latestAnnouncement.published_at.slice(0, 10)} &bull;{' '}
                          {latestAnnouncement.scope}
                        </span>
                      </span>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    icon={Megaphone}
                    title="No active announcements"
                    description="Company-wide and department notices will appear here."
                    actionLabel="Open Announcements"
                    onAction={() => onNavigate('announcements')}
                  />
                )}
              </div>
            </section>
          )}

          {/* Row 3: Compact 8 Operational Metrics (preserving all 12 KPIs) */}
          {!hiddenWidgets.includes('metrics') && (
            <OperationalMetricsRow summaryCards={summaryCards} onNavigate={onNavigate} />
          )}

          {/* Row 4: Analytics & Charts */}
          {!hiddenWidgets.includes('charts') && (
            <section className="bgg-two-col">
              <div className="bgg-card">
                <div className="bgg-card-header">
                  <div className="bgg-emp-section-title">
                    <span className="bgg-emp-accent-bar" aria-hidden="true" />
                    <h3>Attendance &amp; Weekly Productivity</h3>
                  </div>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={() => onNavigate('attendance')}
                  >
                    Open Attendance
                  </button>
                </div>
                <AttendanceOverviewChart data={charts.attendanceSeries} />
              </div>

              <div className="bgg-card">
                <div className="bgg-card-header">
                  <div className="bgg-emp-section-title">
                    <span className="bgg-emp-accent-bar" aria-hidden="true" />
                    <h3>Monthly Task Completion</h3>
                  </div>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={() => onNavigate('tasks')}
                  >
                    Manage Tasks
                  </button>
                </div>
                <TaskCompletionDonut {...charts.taskDistribution} />
              </div>
            </section>
          )}

          {/* Row 5: Upcoming Calendar & Recent Activity */}
          {!hiddenWidgets.includes('calendar') && (
            <section className="bgg-two-col">
              <div className="bgg-card">
                <div className="bgg-card-header">
                  <div className="bgg-emp-section-title">
                    <span className="bgg-emp-accent-bar" aria-hidden="true" />
                    <h3>Upcoming Calendar &amp; Meetings</h3>
                  </div>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={() => onNavigate('calendar')}
                  >
                    Open Calendar
                  </button>
                </div>
                {!hasUpcomingSchedule ? (
                  <EmptyState
                    icon={Calendar}
                    title="No upcoming meetings or events"
                    description="Scheduled meetings and company holidays will appear here."
                    actionLabel="Open Calendar"
                    onAction={() => onNavigate('calendar')}
                  />
                ) : (
                  <div className="bgg-list-stack">
                    {widgets.upcomingMeetings.map((m) => (
                      <div key={`m-${m.id}`} className="bgg-list-row">
                        <div>
                          <strong>{m.title}</strong>
                          <p className="bgg-muted-text">
                            {m.start_datetime.slice(0, 16).replace('T', ' ')} &bull; {m.location}
                          </p>
                        </div>
                        <span className="bgg-badge is-blue">{m.rsvp_status}</span>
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
                )}
              </div>

              <div className="bgg-card">
                <div className="bgg-card-header">
                  <div className="bgg-emp-section-title">
                    <span className="bgg-emp-accent-bar" aria-hidden="true" />
                    <h3>Recent Workspace Activity</h3>
                  </div>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={() => onNavigate('notifications')}
                  >
                    Notifications
                  </button>
                </div>
                {widgets.recentActivities.length === 0 ? (
                  <EmptyState
                    icon={Clock}
                    title="No recent workspace activity"
                    description="Attendance logs, leave updates, and task actions appear here."
                  />
                ) : (
                  <div className="bgg-list-stack">
                    {widgets.recentActivities.slice(0, 4).map((act) => (
                      <div key={act.id} className="bgg-activity-item">
                        <span>{act.action.replace(/_/g, ' ')}</span>
                        <span className="bgg-muted-text">
                          {act.created_at.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Verified Live Workspace Footer Strip */}
          <footer className="bgg-emp-footer-bar">
            <span className="bgg-emp-footer-left">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Bright Grid Global Employee Workspace &mdash; Live verified data</span>
            </span>
            <span>
              Department: <strong>{employee.department_name}</strong> &bull; Manager:{' '}
              <strong>{employee.reporting_manager_name}</strong>
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
};
