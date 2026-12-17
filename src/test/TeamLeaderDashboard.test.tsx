import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TeamLeaderDashboard } from '../teamLeader/TeamLeaderDashboard';

const MOCK_TL_OVERVIEW = {
  leader: {
    id: 5,
    employee_code: 'BGG-TL-0301',
    full_name: 'Sarah Jenkins',
    designation: 'Engineering Team Leader',
    department_name: 'Engineering & AI Platform',
    reporting_manager_name: 'Claire Bennett',
    teamNames: ['Core AI & Security Squad'],
    currentDate: '2026-12-12',
  },
  teams: [{ id: 1, name: 'Core AI & Security Squad', team_code: 'TEAM-ENG-ALPHA' }],
  summaryCards: {
    totalTeamMembers: 1,
    activeEmployees: 1,
    employeesOnLeave: 0,
    employeesAbsent: 0,
    tasksAssigned: 5,
    tasksCompleted: 1,
    pendingTasks: 4,
    overdueTasks: 0,
    activeProjects: 2,
    upcomingDeadlines: 4,
    teamProductivity: 64,
    pendingTeamRequests: 2,
  },
  charts: {
    attendanceSeries: [{ attendance_date: '2026-12-11', present_count: 1, total_hours: 8.5 }],
    workloadDistribution: [
      { employeeId: 1, fullName: 'Alex Morgan', capacityHours: 40, allocatedHours: 24, pendingTasks: 3 },
    ],
    projectProgress: [{ name: 'AI Workforce Analytics Platform', progress: 72, status: 'Active' }],
    taskStatusDistribution: [{ status: 'Submitted', count: 1 }],
  },
  notifications: [
    {
      id: 1,
      type: 'Task Review Required',
      title: 'TASK-409 Submitted for Review',
      message: 'Alex Morgan submitted work.',
      link_module: 'task-reviews',
      is_read: 0,
    },
  ],
};

describe('TeamLeaderDashboard UI & Module Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Welcome Back header, 12 live KPI summary cards, and navigates across Team Leader modules', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/team-leader/overview')) {
        return new Response(JSON.stringify(MOCK_TL_OVERVIEW), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/team-leader/team')) {
        return new Response(
          JSON.stringify({
            teams: MOCK_TL_OVERVIEW.teams,
            members: [{ id: 1, full_name: 'Alex Morgan', employee_code: 'BGG-EMP-1042' }],
            teamProjects: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/team-leader/tasks')) {
        return new Response(
          JSON.stringify({
            tasks: [
              {
                id: 10,
                task_code: 'TASK-409',
                title: 'Rate Limiter Benchmark',
                employee_name: 'Alex Morgan',
                status: 'Submitted',
                priority: 'High',
                due_date: '2026-12-15',
                progress_percent: 100,
                expected_deliverables: 'Report',
              },
            ],
            comments: [],
            reviewHistory: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/team-leader/projects')) {
        return new Response(JSON.stringify({ projects: [], milestones: [], members: [], discussions: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/team-leader/goals')) {
        return new Response(JSON.stringify({ goals: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/team-leader/attendance')) {
        return new Response(JSON.stringify({ records: [], corrections: [], canApproveCorrections: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/team-leader/leaves')) {
        return new Response(JSON.stringify({ requests: [], canApproveLeaves: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<TeamLeaderDashboard onLogout={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome Back, Sarah Jenkins/i)).toBeInTheDocument();
    });

    expect(screen.getByText('Total Team Members')).toBeInTheDocument();
    expect(screen.getByText('Team Productivity')).toBeInTheDocument();
    expect(screen.getByText('Pending Team Requests')).toBeInTheDocument();

    // Navigate to Task Reviews
    await user.click(screen.getByRole('button', { name: /^Task Reviews$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Approve Work/i })).toBeInTheDocument();
    });

    // Navigate to Team Attendance
    await user.click(screen.getByRole('button', { name: /^Team Attendance$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Team Attendance Monitoring/i)).toBeInTheDocument();
    });
  });
});
