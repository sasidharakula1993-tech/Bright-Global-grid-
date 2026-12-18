import React from 'react';
import {
  ArrowRight,
  CalendarOff,
  Clock,
  KeyRound,
  NotebookPen,
  Receipt,
  Wallet,
} from 'lucide-react';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface QuickActionsProps {
  recentActivities: DashboardOverviewData['widgets']['recentActivities'];
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

/**
 * Primary Quick Actions panel paired with recent employee audit activity.
 */
export const QuickActions: React.FC<QuickActionsProps> = ({ recentActivities, onNavigate }) => {
  const actions: Array<{
    id: EmployeeModuleId;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
    primary?: boolean;
  }> = [
    { id: 'attendance', label: 'Attendance Check-In / Out', icon: Clock, primary: true },
    { id: 'leaves', label: 'Apply Leave', icon: CalendarOff },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'payroll', label: 'Salary & Payslips', icon: Wallet },
    { id: 'it-requests', label: 'IT & Access Request', icon: KeyRound },
    { id: 'planner', label: 'Daily Planner', icon: NotebookPen },
  ];

  return (
    <div className="bgg-card">
      <div className="bgg-card-header">
        <div>
          <h3>Quick Actions</h3>
          <p className="bgg-muted-text">Frequent daily workflows</p>
        </div>
      </div>

      <div className="bgg-emp-quick-grid">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              type="button"
              className={`bgg-emp-quick-btn ${action.primary ? 'is-primary' : ''}`}
              onClick={() => onNavigate(action.id)}
            >
              <span className="bgg-emp-quick-btn-left">
                <Icon size={16} aria-hidden="true" />
                <span>{action.label}</span>
              </span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {recentActivities.length > 0 && (
        <div className="bgg-activity-list">
          <h4>Recent Audit Activity</h4>
          {recentActivities.slice(0, 4).map((act) => (
            <div key={act.id} className="bgg-activity-item">
              <span>{act.action.replace(/_/g, ' ')}</span>
              <span className="bgg-muted-text">
                {act.created_at.slice(0, 16).replace('T', ' ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
