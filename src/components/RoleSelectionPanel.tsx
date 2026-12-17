import React from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Briefcase,
  ChevronRight,
  ClipboardCheck,
  Crown,
  TrendingUp,
  User,
  UserCog,
  Users,
} from 'lucide-react';
import { ROLES } from '../constants/roles';
import type { RoleId } from '../types/auth';

interface RoleSelectionPanelProps {
  selectedRole: RoleId;
  onSelectRole: (roleId: RoleId) => void;
  disabled?: boolean;
}

const ROLE_ICONS: Record<RoleId, LucideIcon> = {
  employee: User,
  team_leader: Users,
  hr: UserCog,
  manager: Briefcase,
  finance: TrendingUp,
  pdo: ClipboardCheck,
  ceo: Crown,
};

export const RoleSelectionPanel: React.FC<RoleSelectionPanelProps> = ({
  selectedRole,
  onSelectRole,
  disabled = false,
}) => {
  return (
    <aside className="bgg-role-panel" aria-label="Role selection">
      <div className="bgg-role-header">
        <div className="bgg-role-header-icon" aria-hidden="true">
          <Users size={26} strokeWidth={2} />
        </div>
        <div>
          <h2 className="bgg-role-heading">Select Your Role</h2>
          <p className="bgg-role-subheading">Choose your role to continue</p>
        </div>
      </div>

      <div className="bgg-role-list" role="radiogroup" aria-label="Company Roles">
        {ROLES.map((role) => {
          const IconComponent = ROLE_ICONS[role.id];
          const isSelected = selectedRole === role.id;

          return (
            <button
              key={role.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onSelectRole(role.id)}
              className={`bgg-role-card ${isSelected ? 'is-selected' : ''}`}
              data-role-id={role.id}
            >
              <span className="bgg-role-card-icon" aria-hidden="true">
                <IconComponent size={20} strokeWidth={2.1} />
              </span>
              <span className="bgg-role-card-text">
                <span className="bgg-role-card-title">{role.label}</span>
                <span className="bgg-role-card-desc">{role.description}</span>
              </span>
              <ChevronRight
                size={18}
                strokeWidth={2.3}
                className="bgg-role-card-chevron"
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </aside>
  );
};
