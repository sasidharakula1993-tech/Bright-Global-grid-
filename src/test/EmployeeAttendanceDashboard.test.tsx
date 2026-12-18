import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmployeeAttendanceDashboard } from '../employee/modules/EmployeeAttendanceDashboard';
import { employeeApi } from '../employee/services/employeeApi';

describe('EmployeeAttendanceDashboard (Dedicated Presence & Records UI)', () => {
  it('computes real summary metrics, renders calendar & clickable date details, filters history, submits corrections, and separates from Working Hours', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const monthPrefix = todayIso.slice(0, 7);
    const sampleDate = `${monthPrefix}-02`;

    const attSpy = vi.spyOn(employeeApi, 'getAttendance').mockResolvedValue({
      records: [
        {
          id: 'rec-today',
          attendance_date: todayIso,
          reported_login_time: '09:05',
          login_location: 'Office',
          login_remarks: '',
          login_server_submitted_at: `${todayIso}T09:05:00Z`,
          reported_logout_time: '18:05',
          logout_server_submitted_at: `${todayIso}T18:05:00Z`,
          total_work_minutes: 540,
          total_break_minutes: 30,
          status: 'Completed',
          is_late: 0,
          is_early_departure: 0,
          is_half_day: 0,
          overtime_minutes: 60,
          is_holiday_work: 0,
          missing_checkout: false,
        },
        {
          id: 'rec-late',
          attendance_date: sampleDate,
          reported_login_time: '09:40',
          login_location: 'Hybrid',
          login_remarks: 'Traffic delay',
          login_server_submitted_at: `${sampleDate}T09:40:00Z`,
          reported_logout_time: '18:10',
          logout_server_submitted_at: `${sampleDate}T18:10:00Z`,
          total_work_minutes: 510,
          total_break_minutes: 30,
          status: 'Present',
          is_late: 1,
          is_early_departure: 0,
          is_half_day: 0,
          overtime_minutes: 30,
          is_holiday_work: 0,
          missing_checkout: false,
        },
      ],
      corrections: [
        {
          id: 'corr-1',
          attendance_date: sampleDate,
          requested_login_time: '09:00',
          requested_logout_time: '18:00',
          reason: 'Gate badge reader delay',
          status: 'Pending',
          approver_name: 'Reporting Manager / HR',
        },
      ],
      missingLogoutDates: [],
    });

    const leavesSpy = vi.spyOn(employeeApi, 'getLeaves').mockResolvedValue({
      applications: [],
      holidays: [],
    });

    const corrSpy = vi.spyOn(employeeApi, 'submitCorrection').mockResolvedValue({
      message: 'Attendance correction request submitted for manager/HR approval.',
    });

    const onBack = vi.fn();

    render(
      <EmployeeAttendanceDashboard
        onBackToDashboard={onBack}
        onChanged={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Attendance' })).toBeInTheDocument();
      expect(screen.getByText('Present Days')).toBeInTheDocument();
      expect(screen.getAllByText('Late Arrivals').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Attendance History (2)')).toBeInTheDocument();
    });

    // Ensure Working Hours timer controls are NOT duplicated inside Attendance
    expect(screen.queryByRole('button', { name: /Start Work/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start Login Time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /End Work/i })).not.toBeInTheDocument();

    // Click a calendar date to inspect attendance details
    const dayBtn = screen.getByRole('button', { name: new RegExp(`^${todayIso}:`) });
    fireEvent.click(dayBtn);
    await waitFor(() => {
      expect(screen.getByRole('region', { name: `Details for ${todayIso}` })).toBeInTheDocument();
    });

    // Filter history by Late Arrivals
    const statusSelect = screen.getByLabelText('Filter attendance by status');
    fireEvent.change(statusSelect, { target: { value: 'late' } });
    await waitFor(() => {
      expect(screen.getByText('Attendance History (1)')).toBeInTheDocument();
    });

    // Expand View Details for record
    fireEvent.click(screen.getByRole('button', { name: /View Details/i }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Attendance Record Details' })).toBeInTheDocument();
    });

    // Submit attendance correction request
    fireEvent.change(
      screen.getByPlaceholderText(/Explain attendance discrepancy/i),
      { target: { value: 'Forgot to tap exit scanner' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit Correction Request/i }));
    await waitFor(() => {
      expect(corrSpy).toHaveBeenCalledTimes(1);
    });

    // Back to Dashboard works
    fireEvent.click(screen.getByRole('button', { name: /Back to Dashboard/i }));
    expect(onBack).toHaveBeenCalledTimes(1);

    attSpy.mockRestore();
    leavesSpy.mockRestore();
    corrSpy.mockRestore();
  });
});
