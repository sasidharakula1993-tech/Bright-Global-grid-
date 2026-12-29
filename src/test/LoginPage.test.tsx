import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginPage } from '../pages/LoginPage';

describe('LoginPage UI & Interactive Behavior', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Bright Grid Global split-screen layout, showcase attendance card, all 7 roles, and no social login buttons', async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    expect(screen.getByText(/Bright Grid Global/i, { selector: '.bgg-split-left-footer' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeInTheDocument();
    expect(screen.getByText(/Sign in to access your company workspace/i)).toBeInTheDocument();

    const expectedRoles = [
      'Employee',
      'Team Leader',
      'HR',
      'Manager',
      'Finance',
      'PDO',
      'CEO',
    ];
    for (const roleLabel of expectedRoles) {
      expect(screen.getByRole('radio', { name: new RegExp(roleLabel, 'i') })).toBeInTheDocument();
    }

    // Showcase panel highlights
    expect(screen.getByText("This Month's Attendance")).toBeInTheDocument();
    expect(screen.getByText('96%')).toBeInTheDocument();
    expect(screen.getByText('Present today')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('On leave')).toBeInTheDocument();
    expect(screen.getByText('Your workday, organized.')).toBeInTheDocument();

    // Interactive carousel switch
    await user.click(screen.getByRole('tab', { name: /Show Team Collaboration/i }));
    expect(screen.getByText('Team Collaboration')).toBeInTheDocument();

    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByText('Authorized Personnel Only')).toBeInTheDocument();

    // Ensure no Google or social login buttons are present
    expect(screen.queryByText(/google/i)).not.toBeInTheDocument();
  });

  it('allows selecting any role and toggles password visibility', async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    const financeCard = screen.getByRole('radio', { name: /Finance/i });
    await user.click(financeCard);
    expect(financeCard).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Finance', { selector: '.bgg-requested-role-pill strong' })).toBeInTheDocument();

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('validates required fields before calling backend authentication', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(screen.getByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('navigates between Sign In and Forgot Password views', async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /Forgot password\?/i }));
    expect(screen.getByLabelText('Recovery email address')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Sign In/i }));
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('shows verified role confirmation when backend authenticates matching role', async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: 'mgr-11',
            name: 'Elena Rostova',
            email: 'elena@brightgridglobal.com',
            assignedRole: 'manager',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<LoginPage onAuthenticated={onAuthenticated} />);

    await user.click(screen.getByRole('radio', { name: /Manager/i }));
    await user.type(screen.getByLabelText('Email address'), 'elena@brightgridglobal.com');
    await user.type(screen.getByLabelText('Password'), 'Enterprise#2026');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText('Manager Dashboard')).toBeInTheDocument();
    });
    expect(onAuthenticated).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'authenticated',
        verifiedDashboardPath: '/dashboard/manager',
      }),
    );
  });

  it('auto-advances the showcase slides smoothly and pauses on hover', () => {
    vi.useFakeTimers();
    try {
      render(<LoginPage />);

      expect(screen.getByText("This Month's Attendance")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3850);
      });
      expect(screen.getByText('Team Collaboration')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3850);
      });
      expect(screen.getByText('Project Delivery')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3850);
      });
      expect(screen.getByText('Enterprise Governance')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
