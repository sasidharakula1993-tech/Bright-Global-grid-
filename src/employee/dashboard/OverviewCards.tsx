import React from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  FileCheck,
  Folder,
  Megaphone,
  Palmtree,
  Target,
  Timer,
  TrendingUp,
  Video,
} from 'lucide-react';
import { StatCard, type StatWatermarkKind } from '../components/StatCard';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface OverviewCardsProps {
  summaryCards: DashboardOverviewData['summaryCards'];
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

function formatMinutes(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function padTwo(val: number): string {
  return String(val).padStart(2, '0');
}

/**
 * Top 4 Hero KPI cards matching the clean White/Neon-Blue reference design.
 */
export const OverviewCards: React.FC<OverviewCardsProps> = ({ summaryCards, onNavigate }) => {
  const lowerAtt = summaryCards.todaysAttendance.toLowerCase();
  const isCheckedIn =
    (lowerAtt.includes('checked in') || lowerAtt.includes('work in progress')) &&
    !lowerAtt.includes('not');
  const isCheckedOut = lowerAtt.includes('checked out');

  const heroCards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    target: EmployeeModuleId;
    softIcon?: boolean;
    pillTone: 'blue' | 'green' | 'neutral';
    watermark: StatWatermarkKind;
  }> = [
    {
      label: "Today's Attendance",
      value: summaryCards.todaysAttendance,
      sub: isCheckedIn ? 'Checked In' : isCheckedOut ? 'Shift Completed' : 'Daily check-in log',
      icon: Clock,
      target: 'attendance',
      pillTone: isCheckedIn ? 'green' : 'blue',
      watermark: 'calendar',
    },
    {
      label: 'My Tasks',
      value: padTwo(summaryCards.pendingTasks),
      sub: 'Pending tasks',
      icon: Check,
      target: 'tasks',
      pillTone: 'blue',
      watermark: 'checklist',
    },
    {
      label: 'Active Projects',
      value: padTwo(summaryCards.activeProjects),
      sub: 'In progress',
      icon: Folder,
      target: 'projects',
      pillTone: 'blue',
      watermark: 'laptop',
    },
    {
      label: 'Leave Balance',
      value: summaryCards.leaveBalanceDays > 0 ? `${summaryCards.leaveBalanceDays} Days` : '—',
      sub: 'Available balance',
      icon: Palmtree,
      target: 'leaves',
      softIcon: true,
      pillTone: 'neutral',
      watermark: 'palm',
    },
  ];

  return (
    <section className="bgg-emp-hero-grid" aria-label="Employee Summary Metrics">
      {heroCards.map((card) => (
        <StatCard
          key={card.label}
          label={card.label}
          value={card.value}
          sub={card.sub}
          icon={card.icon}
          softIcon={card.softIcon}
          pillTone={card.pillTone}
          watermark={card.watermark}
          onClick={() => onNavigate(card.target)}
        />
      ))}
    </section>
  );
};

/**
 * Compact 8-metric operational row preserving all 12 real-data KPIs.
 */
export const OperationalMetricsRow: React.FC<OverviewCardsProps> = ({
  summaryCards,
  onNavigate,
}) => {
  const secondaryMetrics: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    target: EmployeeModuleId;
  }> = [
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
      label: 'Completed Tasks',
      value: summaryCards.completedTasks,
      sub: 'Verified completions',
      icon: CheckCircle2,
      target: 'tasks',
    },
    {
      label: 'Upcoming Meetings',
      value: summaryCards.upcomingMeetings,
      sub: 'Scheduled invitations',
      icon: Video,
      target: 'meetings',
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
    <section className="bgg-emp-mini-grid" aria-label="Operational Metrics Summary">
      {secondaryMetrics.map((metric) => (
        <StatCard
          key={metric.label}
          label={metric.label}
          value={metric.value}
          sub={metric.sub}
          icon={metric.icon}
          compact
          onClick={() => onNavigate(metric.target)}
        />
      ))}
    </section>
  );
};
