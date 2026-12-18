import React from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck,
  FolderKanban,
  Megaphone,
  Target,
  Timer,
  TrendingUp,
  UserCheck,
  Video,
} from 'lucide-react';
import { StatCard } from '../components/StatCard';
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

/**
 * Primary 4 daily focus cards followed by the 8 enterprise operational metrics.
 */
export const OverviewCards: React.FC<OverviewCardsProps> = ({ summaryCards, onNavigate }) => {
  const heroCards: Array<{
    label: string;
    value: string | number;
    sub: string;
    icon: React.ComponentType<{ size?: number }>;
    target: EmployeeModuleId;
    primary?: boolean;
  }> = [
    {
      label: "Today's Attendance",
      value: summaryCards.todaysAttendance,
      sub: 'Daily check-in status',
      icon: UserCheck,
      target: 'attendance',
      primary: true,
    },
    {
      label: 'Pending Tasks',
      value: summaryCards.pendingTasks,
      sub: 'Active & queued items',
      icon: Briefcase,
      target: 'tasks',
    },
    {
      label: 'Active Projects',
      value: summaryCards.activeProjects,
      sub: 'Assigned workspaces',
      icon: FolderKanban,
      target: 'projects',
    },
    {
      label: 'Leave Balance',
      value: `${summaryCards.leaveBalanceDays} Days`,
      sub: 'Available across policies',
      icon: Calendar,
      target: 'leaves',
    },
  ];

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
    <>
      <section className="bgg-emp-hero-grid" aria-label="Primary Daily Overview">
        {heroCards.map((card) => (
          <StatCard
            key={card.label}
            label={card.label}
            value={card.value}
            sub={card.sub}
            icon={card.icon}
            primary={card.primary}
            onClick={() => onNavigate(card.target)}
          />
        ))}
      </section>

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
    </>
  );
};
