import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PdoDashboard } from '../pdo/PdoDashboard';

describe('PdoDashboard UI & Module Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders PDO portfolio overview and navigates to Project Proposals and Quality & Testing', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/pdo/overview')) {
        return new Response(
          JSON.stringify({
            profile: {
              full_name: 'Nathaniel Cole',
              employee_code: 'BGG-PDO-0101',
              designation: 'Principal Project Development Officer',
              currentDate: '2026-12-13',
            },
            summaryCards: {
              totalAssignedProjects: 2,
              activeProjects: 2,
              inPlanning: 0,
              underDevelopment: 2,
              completedProjects: 0,
              delayedProjects: 0,
              upcomingMilestones: 2,
              pendingDeliverables: 3,
              openTechnicalIssues: 1,
              projectReviewRequests: 1,
              resourceRequests: 1,
              qaApprovedCount: 1,
            },
            projects: [{ id: 1, code: 'PRJ-01', name: 'AI Workforce Analytics', progress_percent: 72, end_date: '2027-03-01' }],
            upcomingMilestones: [],
            notifications: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/pdo/proposals')) {
        return new Response(
          JSON.stringify({
            proposals: [{ id: 1, proposal_code: 'PROP-2026-01', title: 'Zero-Latency Telemetry Mesh v2', department_name: 'PDO', estimated_budget_usd: 48000, start_date: '2026-12-20', target_end_date: '2027-03-20', status: 'Submitted for Approval' }],
            departments: [{ id: 3, name: 'Product & Delivery Operations' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/pdo/quality')) {
        return new Response(
          JSON.stringify({
            projects: [{ id: 1, name: 'AI Workforce Analytics' }],
            qaReviews: [{ id: 1, deliverable_title: 'Sprint 4 Role Isolation', project_name: 'AI Workforce Analytics', stage: 'Integration QA', checklist_summary: 'RBAC passed', qa_status: 'Pending QA' }],
            techDocs: [],
            defects: [],
            risks: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<PdoDashboard onLogout={vi.fn()} />);

    expect(await screen.findByText(/Welcome, Nathaniel Cole/i)).toBeInTheDocument();
    expect(screen.getByText('Total Assigned Projects')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Project Proposals' }));
    await waitFor(() => {
      expect(screen.getByText('Zero-Latency Telemetry Mesh v2')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Quality & Testing' }));
    await waitFor(() => {
      expect(screen.getByText('Sprint 4 Role Isolation')).toBeInTheDocument();
    });
  });
});
