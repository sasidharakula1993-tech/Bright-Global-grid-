import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { MANAGER_NAV_ITEMS, getManagerModuleMeta } from './constants/navigation';
import { managerApi } from './services/managerApi';
import type { ManagerModuleId, ManagerOverviewData, ManagerSearchResult } from './types/manager';
import { MgrOverviewModule } from './modules/MgrOverviewModule';
import { MgrDepartmentTeamModule } from './modules/MgrDepartmentTeamModule';
import { MgrProjectsTasksModule } from './modules/MgrProjectsTasksModule';
import { MgrAttendanceLeaveModule } from './modules/MgrAttendanceLeaveModule';
import { MgrPerformanceWorkloadModule } from './modules/MgrPerformanceWorkloadModule';
import { MgrCommsReportsModule } from './modules/MgrCommsReportsModule';
import { MgrIssuesBudgetModule } from './modules/MgrIssuesBudgetModule';
import { MgrProfileSecurityModule } from './modules/MgrProfileSecurityModule';

interface ManagerDashboardProps {
  onLogout: () => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<ManagerModuleId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');

  const [range, setRange] = useState('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [overview, setOverview] = useState<ManagerOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ManagerSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadOverview = async (r = range, s = customStart, e = customEnd) => {
    try {
      const data = await managerApi.getOverview(r, s, e);
      setOverview(data);
      setThemeMode(data.themeMode ?? 'light');
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        const res = await managerApi.search(q);
        setSearchResults(res.results);
      } catch {
        setSearchResults([]);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const navigateTo = (id: ManagerModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  };

  const handleLogout = async () => {
    try {
      await managerApi.logout();
    } finally {
      onLogout();
    }
  };

  const activeMeta = getManagerModuleMeta(activeModule);
  const unreadNotifs = (overview?.notifications ?? []).filter((n) => !n.is_read).length;

  const renderWorkspace = () => {
    if (loading && !overview) return <div className="bgg-card">Loading Bright Grid Global Manager Workspace...</div>;
    if (error && !overview) return <div className="bgg-banner is-error"><span>{error}</span></div>;

    switch (activeModule) {
      case 'overview':
        return overview ? (
          <MgrOverviewModule
            data={overview}
            range={range}
            customStart={customStart}
            customEnd={customEnd}
            onRangeChange={(nextRange, s, e) => {
              setRange(nextRange);
              if (s !== undefined) setCustomStart(s);
              if (e !== undefined) setCustomEnd(e);
              loadOverview(nextRange, s ?? customStart, e ?? customEnd);
            }}
            onNavigate={navigateTo}
          />
        ) : null;
      case 'department':
      case 'team-leaders':
      case 'employees':
        return <MgrDepartmentTeamModule subView={activeModule} onChanged={() => loadOverview()} />;
      case 'projects':
      case 'tasks':
        return <MgrProjectsTasksModule subView={activeModule} onChanged={() => loadOverview()} />;
      case 'attendance':
      case 'leaves':
        return <MgrAttendanceLeaveModule subView={activeModule} onChanged={() => loadOverview()} />;
      case 'performance':
      case 'workload':
        return <MgrPerformanceWorkloadModule subView={activeModule} onChanged={() => loadOverview()} />;
      case 'meetings':
      case 'reports':
        return <MgrCommsReportsModule subView={activeModule} />;
      case 'issues':
      case 'budget':
        return <MgrIssuesBudgetModule subView={activeModule} />;
      case 'notifications':
      case 'profile':
      case 'settings':
        return (
          <MgrProfileSecurityModule
            subView={activeModule}
            themeMode={themeMode}
            onThemeChange={setThemeMode}
            onChanged={() => loadOverview()}
          />
        );
    }
  };

  return (
    <div
      className={`bgg-portal-shell ${sidebarCollapsed ? 'is-collapsed' : ''} ${
        themeMode === 'dark' ? 'bgg-mgr-dark' : ''
      }`}
    >
      {mobileOpen && (
        <div className="bgg-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}

      <aside className={`bgg-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="Manager Sidebar Navigation">
        <div className="bgg-sidebar-brand">
          <div className="bgg-inline-icon-text">
            <BrandLogo size={34} />
            {!sidebarCollapsed && (
              <div>
                <div className="bgg-sidebar-title">BRIGHT GRID GLOBAL</div>
                <div className="bgg-sidebar-sub">Manager Portal</div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="bgg-icon-btn bgg-mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="bgg-sidebar-nav">
          {MANAGER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                className={`bgg-nav-item ${item.id === activeModule ? 'is-active' : ''}`}
                onClick={() => (item.id === 'logout' ? handleLogout() : navigateTo(item.id))}
              >
                <Icon size={17} aria-hidden="true" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="bgg-portal-main">
        <header className="bgg-topbar">
          <div className="bgg-topbar-left">
            <button
              type="button"
              className="bgg-icon-btn bgg-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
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
              <ChevronRight size={14} />
              <span>Manager</span>
              <ChevronRight size={14} />
              <strong>{activeMeta.label}</strong>
            </nav>
          </div>

          <div className="bgg-topbar-search-wrap">
            <div className="bgg-global-search">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search department employees, projects, tasks, issues..."
                aria-label="Manager global search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
              />
            </div>

            {searchOpen && searchQuery.trim() && (
              <div className="bgg-search-popover">
                <div className="bgg-card-header">
                  <strong>Results ({searchResults.length})</strong>
                  <button type="button" className="bgg-link-btn" onClick={() => setSearchOpen(false)}>Close</button>
                </div>
                {searchResults.length === 0 ? (
                  <p className="bgg-empty-inline">No authorized department records matched "{searchQuery}".</p>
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
              </div>
            )}
          </div>

          <div className="bgg-topbar-actions">
            <button type="button" className="bgg-icon-btn" aria-label="Messages" onClick={() => navigateTo('meetings')}>
              <MessageSquare size={18} />
            </button>
            <button type="button" className="bgg-icon-btn" aria-label="Settings" onClick={() => navigateTo('settings')}>
              <Settings size={18} />
            </button>

            <div className="bgg-dropdown-anchor">
              <button
                type="button"
                className="bgg-icon-btn bgg-notif-btn"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
              >
                <Bell size={18} />
                {unreadNotifs > 0 && <span className="bgg-notif-count">{unreadNotifs}</span>}
              </button>
              {notifOpen && (
                <div className="bgg-dropdown-menu bgg-notif-menu">
                  <div className="bgg-card-header">
                    <strong>Department Alerts</strong>
                    <button type="button" className="bgg-link-btn" onClick={() => navigateTo('notifications')}>
                      View All
                    </button>
                  </div>
                  {(overview?.notifications ?? []).slice(0, 4).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="bgg-notif-item"
                      onClick={() => navigateTo((n.link_module || 'notifications') as ManagerModuleId)}
                    >
                      <strong>{n.title}</strong>
                      <span>{n.message}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bgg-dropdown-anchor">
              <button type="button" className="bgg-profile-pill" onClick={() => setProfileOpen((o) => !o)}>
                <span className="bgg-avatar-circle"><User size={16} /></span>
                <span className="bgg-profile-pill-text">
                  <strong>{overview?.manager.full_name ?? 'Manager'}</strong>
                  <span>{overview?.departments[0]?.code ?? 'Department Manager'}</span>
                </span>
                <ChevronDown size={14} />
              </button>
              {profileOpen && (
                <div className="bgg-dropdown-menu">
                  <button type="button" onClick={() => navigateTo('profile')}>My Profile</button>
                  <button type="button" onClick={() => navigateTo('settings')}>Settings</button>
                  <button type="button" onClick={handleLogout}><LogOut size={15} /> Logout</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="bgg-portal-content">{renderWorkspace()}</main>
      </div>
    </div>
  );
};
