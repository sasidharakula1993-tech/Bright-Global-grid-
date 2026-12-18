import React from 'react';
import { Calendar, SlidersHorizontal } from 'lucide-react';
import type { EmployeeModuleId, EmployeeProfile } from '../types/employee';

interface WelcomeSectionProps {
  employee: EmployeeProfile;
  showCustomize: boolean;
  onToggleCustomize: () => void;
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

function getGreetingLabel(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Hero welcome header inside the light architectural sky backdrop.
 */
export const WelcomeSection: React.FC<WelcomeSectionProps> = ({
  employee,
  showCustomize,
  onToggleCustomize,
  onNavigate,
}) => {
  const firstName = employee.full_name.trim().split(/\s+/)[0] || employee.full_name;
  const formattedDate = formatDisplayDate(employee.currentDate);

  return (
    <div className="bgg-emp-hero-top">
      <div>
        <div className="bgg-emp-eyebrow">
          EMPLOYEE WORKSPACE <span>/ OVERVIEW</span>
        </div>

        <h2 className="bgg-emp-welcome-title">
          {getGreetingLabel()}, {firstName} <span aria-hidden="true">&#x1F44B;</span>
        </h2>
        <p className="bgg-emp-welcome-subtitle">
          Welcome back, {employee.full_name} &mdash; here&apos;s what&apos;s happening with your work today.
        </p>

        <div className="bgg-emp-meta-pills">
          <span className="bgg-emp-meta-pill">
            <strong>ID:</strong> {employee.employee_code}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Department:</strong> {employee.department_name}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Role:</strong> {employee.designation}
          </span>
          <button
            type="button"
            className="bgg-emp-meta-pill"
            onClick={() => onNavigate('profile')}
          >
            <strong>Profile:</strong> {employee.profileCompletion ?? 0}% complete
          </button>
        </div>
      </div>

      <div className="bgg-emp-hero-controls">
        <div className="bgg-emp-date-pill" title={`Current date: ${employee.currentDate}`}>
          <Calendar size={15} aria-hidden="true" />
          <span>{formattedDate}</span>
        </div>
        <button
          type="button"
          className="bgg-btn-outline"
          aria-expanded={showCustomize}
          onClick={onToggleCustomize}
        >
          <SlidersHorizontal size={15} />
          <span>Customize</span>
        </button>
      </div>
    </div>
  );
};
