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
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SIDEBAR_GROUPS, getModuleMeta } from './constants/navigation';
import { employeeApi } from './services/employeeApi';
import type { DashboardOverviewData, EmployeeModuleId, GlobalSearchResult } from './types/employee';
import { HomeOverviewModule } from './modules/HomeOverviewModule';
import { AttendanceWorkspaceModule } from './modules/AttendanceWorkspaceModule';
import { TasksProjectsModule } from './modules/TasksProjectsModule';
import { LeavesCalendarMeetingsModule } from './modules/LeavesCalendarMeetingsModule';
import { PayrollExpensesTravelModule } from './modules/PayrollExpensesTravelModule';
import { PeopleDocsAssetsModule } from './modules/PeopleDocsAssetsModule';
import { GrowthSupportSecurityModule } from './modules/GrowthSupportSecurityModule';

interface EmployeeDashboardProps {
  onLogout: () => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<EmployeeModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navFilter, setNavFilter] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    workspace: true,
    'time-attendance': true,
    'employee-services': true,
    communication: true,
    growth: true,
    support: true,
  });

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Global search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('all');
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Quick menus
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const loadOverview = async () => {
    try {
      const data = await employeeApi.getOverview();
      setOverview(data);
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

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

  const handleLogoutClick = async () => {
    try {
      await employeeApi.logout();
    } finally {
      onLogout();
    }
  };

  const navigateTo = (moduleId: EmployeeModuleId) => {
    setActiveModule(moduleId);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setQuickActionsOpen(false);
    setProfileMenuOpen(false);
    setNotifDrawerOpen(false);
  };

  const activeMeta = getModuleMeta(activeModule);
  const unreadNotifs = (overview?.widgets.notifications ?? []).filter((n) => !n.is_read).length;

  const renderActiveWorkspace = () => {
    if (loadingOverview && !overview) {
      return <div className="bgg-card">Loading verified Bright Grid Global Employee Workspace...</div>;
    }
    if (loadError && !overview) {
      return (
        <div className="bgg-banner is-error">
          <span>{loadError}</span>
        </div>
      );
    }

    switch (activeModule) {
      case 'dashboard':
        return overview ? (
          <HomeOverviewModule data={overview} onNavigate={navigateTo} onRefresh={loadOverview} />
        ) : null;
      case 'attendance':
      case 'working-hours':
      case 'shifts':
        return <AttendanceWorkspaceModule subView={activeModule} onChanged={loadOverview} />;
      case 'tasks':
      case 'projects':
      case 'work-reports':
        return <TasksProjectsModule subView={activeModule} onChanged={loadOverview} />;
      case 'leaves':
      case 'calendar':
      case 'meetings':
        return <LeavesCalendarMeetingsModule subView={activeModule} onChanged={loadOverview} />;
      case 'payroll':
      case 'expenses':
      case 'travel':
        return <PayrollExpensesTravelModule subView={activeModule} onChanged={loadOverview} />;
      case 'profile':
      case 'documents':
      case 'assets':
      case 'it-requests':
      case 'directory':
      case 'announcements':
      case 'messages':
        return <PeopleDocsAssetsModule subView={activeModule} onChanged={loadOverview} />;
      case 'performance':
      case 'learning':
      case 'career':
      case 'recognition':
      case 'onboarding':
      case 'feedback':
      case 'notifications':
      case 'support':
      case 'planner':
      case 'settings':
        return <GrowthSupportSecurityModule subView={activeModule} onChanged={loadOverview} />;
    }
  };

  return (
    <div className={`bgg-portal-shell ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="bgg-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Enterprise Sidebar */}
      <aside
        className={`bgg-sidebar ${mobileMenuOpen ? 'is-mobile-open' : ''}`}
        aria-label="Employee Portal Sidebar Navigation"
      >
        <div className="bgg-sidebar-brand">
          <div className="bgg-inline-icon-text">
            <BrandLogo size={34} />
            {!sidebarCollapsed && (
              <div>
                <div className="bgg-sidebar-title">BRIGHT GRID GLOBAL</div>
                <div className="bgg-sidebar-sub">Employee Portal</div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="bgg-icon-btn bgg-mobile-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        {!sidebarCollapsed && (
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
            const visibleItems = group.items.filter(
              (item) =>
                !navFilter.trim() ||
                item.label.toLowerCase().includes(navFilter.trim().toLowerCase()),
            );
            if (visibleItems.length === 0) return null;
            const isExpanded = expandedGroups[group.id] ?? true;

            return (
              <div key={group.id} className="bgg-nav-group">
                {!sidebarCollapsed && (
                  <button
                    type="button"
                    className="bgg-nav-group-btn"
                    onClick={() =>
                      setExpandedGroups((prev) => ({ ...prev, [group.id]: !isExpanded }))
                    }
                  >
                    <span>{group.title}</span>
                    {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                )}

                {(isExpanded || sidebarCollapsed) && (
                  <div className="bgg-nav-items">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = item.id === activeModule;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label}
                          className={`bgg-nav-item ${isActive ? 'is-active' : ''}`}
                          onClick={() =>
                            item.id === 'logout'
                              ? handleLogoutClick()
                              : navigateTo(item.id)
                          }
                        >
                          <Icon size={17} aria-hidden="true" />
                          {!sidebarCollapsed && <span>{item.label}</span>}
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

      {/* Main Column */}
      <div className="bgg-portal-main">
        {/* Enterprise Top Header */}
        <header className="bgg-topbar">
          <div className="bgg-topbar-left">
            <button
              type="button"
              className="bgg-icon-btn bgg-mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <button
              type="button"
              className="bgg-icon-btn bgg-desktop-collapse-btn"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </button>

            <nav className="bgg-breadcrumbs" aria-label="Breadcrumb">
              <span>Bright Grid Global</span>
              <ChevronRight size={14} aria-hidden="true" />
              <span>{activeMeta.group}</span>
              <ChevronRight size={14} aria-hidden="true" />
              <strong>{activeMeta.label}</strong>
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
                onFocus={() => setSearchOpen(true)}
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
                      <button type="button" className="bgg-link-btn" onClick={() => setSearchOpen(false)}>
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
                      <button type="button" className="bgg-link-btn" onClick={() => setSearchOpen(false)}>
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
                            onClick={() => navigateTo(res.module)}
                          >
                            <div>
                              <strong>{res.title}</strong>
                              <p className="bgg-muted-text">{res.category} &bull; {res.subtitle}</p>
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
                onClick={() => setQuickActionsOpen((o) => !o)}
              >
                <Plus size={15} />
                <span>Quick Actions</span>
              </button>
              {quickActionsOpen && (
                <div className="bgg-dropdown-menu">
                  <button type="button" onClick={() => navigateTo('attendance')}>
                    <Clock size={15} /> Log Attendance
                  </button>
                  <button type="button" onClick={() => navigateTo('leaves')}>
                    Apply for Leave
                  </button>
                  <button type="button" onClick={() => navigateTo('expenses')}>
                    Submit Expense Claim
                  </button>
                  <button type="button" onClick={() => navigateTo('it-requests')}>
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
                onClick={() => setNotifDrawerOpen((o) => !o)}
              >
                <Bell size={19} />
                {unreadNotifs > 0 && <span className="bgg-notif-count">{unreadNotifs}</span>}
              </button>
              {notifDrawerOpen && (
                <div className="bgg-dropdown-menu bgg-notif-menu">
                  <div className="bgg-card-header">
                    <strong>Notifications</strong>
                    <button type="button" className="bgg-link-btn" onClick={() => navigateTo('notifications')}>
                      Open Center
                    </button>
                  </div>
                  {(overview?.widgets.notifications ?? []).slice(0, 4).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="bgg-notif-item"
                      onClick={() => navigateTo(n.link_module as EmployeeModuleId)}
                    >
                      <strong>{n.title}</strong>
                      <span>{n.message}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bgg-dropdown-anchor">
              <button
                type="button"
                className="bgg-profile-pill"
                onClick={() => setProfileMenuOpen((o) => !o)}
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
                  <button type="button" onClick={() => navigateTo('profile')}>My Profile</button>
                  <button type="button" onClick={() => navigateTo('settings')}>Account & Security</button>
                  <button type="button" onClick={handleLogoutClick}>
                    <LogOut size={15} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="bgg-portal-content">{renderActiveWorkspace()}</main>
      </div>
    </div>
  );
};
