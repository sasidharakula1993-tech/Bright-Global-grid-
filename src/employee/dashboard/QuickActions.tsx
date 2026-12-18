import React from 'react';
import { CalendarCheck, CalendarPlus, Receipt } from 'lucide-react';
import type { EmployeeModuleId } from '../types/employee';

interface QuickActionsProps {
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

/**
 * 3-tile Quick Actions card (Attendance, Apply Leave, Expenses) matching the reference layout.
 */
export const QuickActions: React.FC<QuickActionsProps> = ({ onNavigate }) => {
  const tiles: Array<{
    id: EmployeeModuleId;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
  }> = [
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'leaves', label: 'Apply Leave', icon: CalendarPlus },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
  ];

  return (
    <div className="bgg-card">
      <div className="bgg-card-header">
        <div className="bgg-emp-section-title">
          <span className="bgg-emp-accent-bar" aria-hidden="true" />
          <h3>Quick Actions</h3>
        </div>
      </div>

      <div className="bgg-emp-qa-tiles">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.id}
              type="button"
              className="bgg-emp-qa-tile"
              aria-label={`Quick Action: ${tile.label}`}
              onClick={() => onNavigate(tile.id)}
            >
              <span className="bgg-emp-qa-icon-box" aria-hidden="true">
                <Icon size={20} />
              </span>
              <span>{tile.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
