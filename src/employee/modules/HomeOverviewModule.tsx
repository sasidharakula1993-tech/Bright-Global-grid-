import React, { useState } from 'react';
import { Bell, Calendar, Megaphone } from 'lucide-react';
import { AttendanceOverviewChart, TaskCompletionDonut } from '../components/EnterpriseCharts';
import { EmptyState } from '../components/EmptyState';
import { MyWorkSection } from '../dashboard/MyWorkSection';
import { OverviewCards } from '../dashboard/OverviewCards';
import { QuickActions } from '../dashboard/QuickActions';
import { WelcomeSection } from '../dashboard/WelcomeSection';
import { employeeApi } from '../services/employeeApi';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface HomeOverviewModuleProps {
  data: DashboardOverviewData;
  onNavigate: (moduleId: EmployeeModuleId) => void;
  onRefresh: () => void;
}

const WIDGET_LABELS: Record<string, string> = {
  tasks: "Today's Work & Quick Actions",
  charts: 'Analytics & Charts',
  calendar: 'Upcoming Calendar & Meetings',
  comms: 'Company Updates & Notifications',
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

  const hasUpcomingSchedule =
    widgets.upcomingMeetings.length > 0 || widgets.upcomingCalendar.length > 0;
  const hasUpdates =
    widgets.announcements.length > 0 || widgets.notifications.length > 0;

  return (
    <div className="bgg-module-stack">
      <WelcomeSection
        employee={employee}
        showCustomize={showCustomize}
        onToggleCustomize={() => setShowCustomize((p) => !p)}
        onNavigate={onNavigate}
      />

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

      <OverviewCards summaryCards={summaryCards} onNavigate={onNavigate} />

      {!hiddenWidgets.includes('tasks') && (
        <section className="bgg-emp-work-split">
          <MyWorkSection priorityTasks={widgets.priorityTasks} onNavigate={onNavigate} />
          <QuickActions recentActivities={widgets.recentActivities} onNavigate={onNavigate} />
        </section>
      )}

      {!hiddenWidgets.includes('charts') && (
        <section className="bgg-two-col">
          <div className="bgg-card">
            <div className="bgg-card-header">
              <div>
                <h3>Attendance &amp; Weekly Productivity Overview</h3>
                <p className="bgg-muted-text">Employee-reported daily work &amp; overtime hours</p>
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

      <section className="bgg-two-col">
        {!hiddenWidgets.includes('calendar') && (
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Upcoming Calendar &amp; Meetings</h3>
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
                description="Scheduled team meetings and company holidays will appear here."
                actionLabel="View Calendar"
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
        )}

        {!hiddenWidgets.includes('comms') && (
          <div className="bgg-card">
            <div className="bgg-card-header">
              <h3>Company Updates &amp; Notifications</h3>
              <button
                type="button"
                className="bgg-link-btn"
                onClick={() => onNavigate('notifications')}
              >
                All Alerts
              </button>
            </div>
            {!hasUpdates ? (
              <EmptyState
                icon={Megaphone}
                title="No new announcements or alerts"
                description="Company notices and personal notifications will appear here."
              />
            ) : (
              <div className="bgg-list-stack">
                {widgets.announcements.slice(0, 2).map((a) => (
                  <div key={`ann-${a.id}`} className="bgg-list-row">
                    <div>
                      <strong>
                        [{a.scope}] {a.title}
                      </strong>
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
            )}
          </div>
        )}
      </section>
    </div>
  );
};
