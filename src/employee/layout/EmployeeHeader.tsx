import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  User,
} from 'lucide-react';
import { employeeApi } from '../services/employeeApi';
import type { DashboardOverviewData, EmployeeModuleId, GlobalSearchResult } from '../types/employee';

interface EmployeeHeaderProps {
  activeGroup: string;
  activeLabel: string;
  sidebarCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobileMenu: () => void;
  overview: DashboardOverviewData | null;
  onNavigate: (moduleId: EmployeeModuleId) => void;
  onLogout: () => void;
}

/**
 * Top bar for the Employee Portal featuring breadcrumbs, global search,
 * Quick Actions, Notifications drawer, and Profile dropdown.
 */
export const EmployeeHeader: React.FC<EmployeeHeaderProps> = ({
  activeGroup,
  activeLabel,
  sidebarCollapsed,
  onToggleCollapse,
  onOpenMobileMenu,
  overview,
  onNavigate,
  onLogout,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('all');
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await employeeApi.globalSearch(trimmed, searchCategory);
        setSearchResults(res.results);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, searchCategory]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setQuickActionsOpen(false);
        setNotifDrawerOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const closeAllMenus = () => {
    setSearchOpen(false);
    setQuickActionsOpen(false);
    setNotifDrawerOpen(false);
    setProfileMenuOpen(false);
  };

  const handleSelectNav = (moduleId: EmployeeModuleId) => {
    closeAllMenus();
    onNavigate(moduleId);
  };

  const unreadNotifs = (overview?.widgets.notifications ?? []).filter((n) => !n.is_read).length;

  return (
    <header className="bgg-topbar">
      <div className="bgg-topbar-left">
        <button
          type="button"
          className="bgg-icon-btn bgg-mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
        <button
          type="button"
          className="bgg-icon-btn bgg-desktop-collapse-btn"
          onClick={onToggleCollapse}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>

        <nav className="bgg-breadcrumbs" aria-label="Breadcrumb">
          <span>Bright Grid Global</span>
          <ChevronRight size={14} aria-hidden="true" />
          <span>{activeGroup}</span>
          <ChevronRight size={14} aria-hidden="true" />
          <strong>{activeLabel}</strong>
        </nav>
      </div>

      <div className="bgg-topbar-search-wrap">
        <div className="bgg-global-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search tasks, projects, docs, policies, meetings..."
            aria-label="Global enterprise search"
            value={searchQuery}
            onFocus={() => {
              setQuickActionsOpen(false);
              setNotifDrawerOpen(false);
              setProfileMenuOpen(false);
              setSearchOpen(true);
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
          />
          <select
            aria-label="Search category filter"
            value={searchCategory}
            onChange={(e) => setSearchCategory(e.target.value)}
          >
            <option value="all">All</option>
            <option value="tasks">Tasks</option>
            <option value="projects">Projects</option>
            <option value="documents">Docs & Policies</option>
            <option value="meetings">Meetings</option>
            <option value="announcements">Announcements</option>
            <option value="tickets">Tickets</option>
            <option value="notes">Personal</option>
          </select>
        </div>

        {searchOpen && (
          <div className="bgg-search-popover">
            {!searchQuery.trim() ? (
              <div>
                <div className="bgg-card-header">
                  <strong>Quick Search Suggestions</strong>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={() => setSearchOpen(false)}
                  >
                    Close
                  </button>
                </div>
                <div className="bgg-filter-bar">
                  {['Audit', 'Handbook', 'Sprint', 'Telemetry', 'Payroll'].map((sugg) => (
                    <button
                      key={sugg}
                      type="button"
                      className="bgg-filter-pill"
                      onClick={() => setSearchQuery(sugg)}
                    >
                      {sugg}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="bgg-card-header">
                  <strong>{searching ? 'Searching...' : `Results (${searchResults.length})`}</strong>
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={() => setSearchOpen(false)}
                  >
                    Close
                  </button>
                </div>
                {searchResults.length === 0 && !searching ? (
                  <p className="bgg-empty-inline">No authorized records matched "{searchQuery}".</p>
                ) : (
                  <div className="bgg-list-stack">
                    {searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        className="bgg-selectable-row"
                        onClick={() => handleSelectNav(res.module)}
                      >
                        <div>
                          <strong>{res.title}</strong>
                          <p className="bgg-muted-text">
                            {res.category} &bull; {res.subtitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className="bgg-topbar-actions">
        <div className="bgg-dropdown-anchor">
          <button
            type="button"
            className="bgg-btn-primary"
            aria-expanded={quickActionsOpen}
            onClick={() => {
              setNotifDrawerOpen(false);
              setProfileMenuOpen(false);
              setSearchOpen(false);
              setQuickActionsOpen((o) => !o);
            }}
          >
            <Plus size={15} />
            <span>Quick Actions</span>
          </button>
          {quickActionsOpen && (
            <div className="bgg-dropdown-menu">
              <button type="button" onClick={() => handleSelectNav('attendance')}>
                <Clock size={15} /> Log Attendance
              </button>
              <button type="button" onClick={() => handleSelectNav('leaves')}>
                Apply for Leave
              </button>
              <button type="button" onClick={() => handleSelectNav('expenses')}>
                Submit Expense Claim
              </button>
              <button type="button" onClick={() => handleSelectNav('it-requests')}>
                New IT / Access Ticket
              </button>
            </div>
          )}
        </div>

        <div className="bgg-dropdown-anchor">
          <button
            type="button"
            className="bgg-icon-btn bgg-notif-btn"
            aria-label="Notification center"
            aria-expanded={notifDrawerOpen}
            onClick={() => {
              setQuickActionsOpen(false);
              setProfileMenuOpen(false);
              setSearchOpen(false);
              setNotifDrawerOpen((o) => !o);
            }}
          >
            <Bell size={19} />
            {unreadNotifs > 0 && <span className="bgg-notif-count">{unreadNotifs}</span>}
          </button>
          {notifDrawerOpen && (
            <div className="bgg-dropdown-menu bgg-notif-menu">
              <div className="bgg-card-header">
                <strong>Notifications</strong>
                <button
                  type="button"
                  className="bgg-link-btn"
                  onClick={() => handleSelectNav('notifications')}
                >
                  Open Center
                </button>
              </div>
              {(overview?.widgets.notifications ?? []).length === 0 ? (
                <p className="bgg-empty-inline">You are all caught up.</p>
              ) : (
                (overview?.widgets.notifications ?? []).slice(0, 4).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className="bgg-notif-item"
                    onClick={() => handleSelectNav(n.link_module as EmployeeModuleId)}
                  >
                    <strong>{n.title}</strong>
                    <span>{n.message}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="bgg-dropdown-anchor">
          <button
            type="button"
            className="bgg-profile-pill"
            aria-expanded={profileMenuOpen}
            onClick={() => {
              setQuickActionsOpen(false);
              setNotifDrawerOpen(false);
              setSearchOpen(false);
              setProfileMenuOpen((o) => !o);
            }}
          >
            <span className="bgg-avatar-circle">
              <User size={16} />
            </span>
            <span className="bgg-profile-pill-text">
              <strong>{overview?.employee.full_name ?? 'Employee'}</strong>
              <span>{overview?.employee.employee_code ?? 'BGG'}</span>
            </span>
            <ChevronDown size={14} />
          </button>
          {profileMenuOpen && (
            <div className="bgg-dropdown-menu">
              <button type="button" onClick={() => handleSelectNav('profile')}>
                My Profile
              </button>
              <button type="button" onClick={() => handleSelectNav('settings')}>
                Account & Security
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  onLogout();
                }}
              >
                <LogOut size={15} /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
