import React from 'react';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import type { EmployeeModuleId, EmployeeProfile } from '../types/employee';

interface WelcomeSectionProps {
  employee: EmployeeProfile;
  showCustomize: boolean;
  onToggleCustomize: () => void;
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

/**
 * Clean White/Charcoal/Neon-Blue hero header with employee context and profile completion.
 */
export const WelcomeSection: React.FC<WelcomeSectionProps> = ({
  employee,
  showCustomize,
  onToggleCustomize,
  onNavigate,
}) => {
  const completionPct = employee.profileCompletion ?? 0;

  return (
    <section className="bgg-emp-welcome" aria-label="Employee Overview Banner">
      <div>
        <div className="bgg-emp-eyebrow">
          <Sparkles size={13} aria-hidden="true" />
          <span>BRIGHT GRID &middot; EMPLOYEE WORKSPACE / OVERVIEW</span>
        </div>

        <h2 className="bgg-emp-welcome-title">Welcome back, {employee.full_name}</h2>
        <p className="bgg-emp-welcome-subtitle">
          Here&apos;s what&apos;s happening with your work today.
        </p>

        <div className="bgg-emp-meta-pills">
          <span className="bgg-emp-meta-pill">
            <strong>ID:</strong> {employee.employee_code}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Department:</strong> {employee.department_name}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Designation:</strong> {employee.designation}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Manager:</strong> {employee.reporting_manager_name}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Date:</strong> {employee.currentDate}
          </span>
          <span className="bgg-emp-meta-pill">
            <strong>Location:</strong> {employee.work_location}
          </span>
        </div>
      </div>

      <div className="bgg-emp-welcome-side">
        <div className="bgg-emp-completion-card">
          <div className="bgg-emp-completion-top">
            <span>Profile Completion</span>
            <strong>{completionPct}%</strong>
          </div>
          <div className="bgg-progress-track">
            <div className="bgg-progress-fill" style={{ width: `${completionPct}%` }} />
          </div>
          <button
            type="button"
            className="bgg-link-btn"
            onClick={() => onNavigate('profile')}
          >
            Review Self-Service Profile
          </button>
        </div>

        <button
          type="button"
          className="bgg-btn-outline"
          aria-expanded={showCustomize}
          onClick={onToggleCustomize}
        >
          <SlidersHorizontal size={15} />
          <span>Customize Widgets</span>
        </button>
      </div>
    </section>
  );
};
