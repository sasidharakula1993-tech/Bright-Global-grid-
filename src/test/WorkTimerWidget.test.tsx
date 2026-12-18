import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkTimerWidget } from '../employee/components/WorkTimerWidget';
import { employeeApi } from '../employee/services/employeeApi';

describe('WorkTimerWidget (One-Click Working Hours)', () => {
  it('renders Start Work in IDLE state, transitions to ACTIVE on click, persists timer on remount, and ends cleanly', async () => {
    const serverStart = new Date(Date.now() - 3665 * 1000).toISOString(); // 01h 01m 05s ago
    const startSpy = vi.spyOn(employeeApi, 'startWork').mockResolvedValue({
      record: { id: 'att-1' },
      workSession: {
        status: 'ACTIVE',
        active: true,
        attendanceId: 'att-1',
        attendanceDate: '2026-12-18',
        startedAt: serverStart,
        endedAt: null,
        breakMinutes: 0,
        workedSeconds: 3665,
        totalWorkMinutes: 61,
        workLocation: 'Office',
      },
      message: 'Work session started. Working hours timer is running.',
    });

    const getSpy = vi.spyOn(employeeApi, 'getWorkSession').mockResolvedValue({
      workSession: {
        status: 'ACTIVE',
        active: true,
        attendanceId: 'att-1',
        attendanceDate: '2026-12-18',
        startedAt: serverStart,
        endedAt: null,
        breakMinutes: 0,
        workedSeconds: 3665,
        totalWorkMinutes: 61,
        workLocation: 'Office',
      },
    });

    const endSpy = vi.spyOn(employeeApi, 'endWork').mockResolvedValue({
      record: { id: 'att-1', reported_logout_time: '18:00' },
      workSession: {
        status: 'COMPLETED',
        active: false,
        attendanceId: 'att-1',
        attendanceDate: '2026-12-18',
        startedAt: serverStart,
        endedAt: new Date().toISOString(),
        breakMinutes: 0,
        workedSeconds: 3665,
        totalWorkMinutes: 61,
        workLocation: 'Office',
      },
      workedSeconds: 3665,
      message: 'Work session ended and daily attendance hours saved.',
    });

    const { unmount } = render(
      <WorkTimerWidget
        initialSession={{
          status: 'IDLE',
          active: false,
          attendanceId: null,
          attendanceDate: '2026-12-18',
          startedAt: null,
          endedAt: null,
          breakMinutes: 0,
          workedSeconds: 0,
          totalWorkMinutes: 0,
          workLocation: null,
        }}
      />,
    );

    expect(screen.getByText('READY TO START')).toBeTruthy();
    expect(screen.getByText('00:00:00')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Start Work/i }));

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText('WORK IN PROGRESS')).toBeTruthy();
      expect(screen.getByRole('button', { name: /End Work/i })).toBeTruthy();
    });
    expect(screen.getByText(/01:01:0[5-9]/)).toBeTruthy();

    // Simulate browser reload with null initialSession -> fetches persisted server startedAt
    unmount();
    render(<WorkTimerWidget initialSession={null} />);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalled();
      expect(screen.getByText('WORK IN PROGRESS')).toBeTruthy();
      expect(screen.getByRole('button', { name: /End Work/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /End Work/i }));

    await waitFor(() => {
      expect(endSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText('SHIFT COMPLETED')).toBeTruthy();
    });

    startSpy.mockRestore();
    getSpy.mockRestore();
    endSpy.mockRestore();
  });
});
