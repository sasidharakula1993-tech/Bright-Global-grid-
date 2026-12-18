import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { SIDEBAR_GROUPS } from '../constants/navigation';
import type { EmployeeModuleId } from '../types/employee';

interface EmployeeSidebarProps {
  activeModule: EmployeeModuleId;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (moduleId: EmployeeModuleId) => void;
  onLogout: () => void;
}

const GROUP_DISPLAY_TITLES: Record<string, string> = {
  workspace: '',
  'time-attendance': 'Time & Attendance',
  'leave-benefits': 'Leave & Benefits',
  'employee-services': 'Employee Services',
  communication: 'Communication',
  growth: 'Growth & Development',
  support: 'Support',
};

/**
 * Clean White/Neon-Blue collapsible Employee Portal navigation sidebar.
 */
export const EmployeeSidebar: React.FC<EmployeeSidebarProps> = ({
  activeModule,
  collapsed,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onLogout,
}) => {
  const [navFilter, setNavFilter] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    workspace: true,
    'time-attendance': true,
    'leave-benefits': true,
    'employee-services': true,
    communication: true,
    growth: true,
    support: true,
  });

  return (
    <aside
      className={`bgg-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`}
      aria-label="Employee Portal Sidebar Navigation"
    >
      <div className="bgg-sidebar-brand">
        <div className="bgg-inline-icon-text">
          <BrandLogo size={34} />
          {!collapsed && (
            <div>
              <div className="bgg-sidebar-title">BRIGHT GRID GLOBAL</div>
              <div className="bgg-sidebar-sub">People &bull; Progress &bull; Performance</div>
            </div>
          )}
        </div>
        <button
          type="button"
          className="bgg-icon-btn bgg-mobile-close"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
        >
          <X size={18} />
        </button>
      </div>

      {!collapsed && (
        <div className="bgg-sidebar-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            placeholder="Filter menu..."
            aria-label="Search sidebar navigation"
            value={navFilter}
            onChange={(e) => setNavFilter(e.target.value)}
          />
        </div>
      )}

      <nav className="bgg-sidebar-nav">
        {SIDEBAR_GROUPS.map((group) => {
          const query = navFilter.trim().toLowerCase();
          const visibleItems = group.items.filter(
            (item) => !query || item.label.toLowerCase().includes(query),
          );
          if (visibleItems.length === 0) return null;
          const isExpanded = Boolean(query) || (expandedGroups[group.id] ?? true);
          const groupTitle = GROUP_DISPLAY_TITLES[group.id] ?? group.title;

          return (
            <div key={group.id} className="bgg-nav-group">
              {!collapsed && groupTitle && (
                <button
                  type="button"
                  className="bgg-nav-group-btn"
                  aria-label={group.title}
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [group.id]: !isExpanded }))
                  }
                >
                  <span>{groupTitle}</span>
                  {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
              )}

              {(isExpanded || collapsed) && (
                <div className="bgg-nav-items">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.id === activeModule;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        aria-current={isActive ? 'page' : undefined}
                        className={`bgg-nav-item ${isActive ? 'is-active' : ''}`}
                        onClick={() =>
                          item.id === 'logout' ? onLogout() : onNavigate(item.id)
                        }
                      >
                        <Icon size={17} aria-hidden="true" />
                        {!collapsed && <span>{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};
