import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { TL_SIDEBAR_GROUPS, getTlModuleMeta } from './constants/navigation';
import { teamLeaderApi } from './services/teamLeaderApi';
import type { TeamLeaderModuleId, TlOverviewData, TlSearchResult } from './types/teamLeader';
import { TlOverviewModule } from './modules/TlOverviewModule';
import { TlTeamManagementModule } from './modules/TlTeamManagementModule';
import { TlWorkManagementModule } from './modules/TlWorkManagementModule';
import { TlAttendanceLeaveModule } from './modules/TlAttendanceLeaveModule';
import { TlPerformanceGrowthModule } from './modules/TlPerformanceGrowthModule';
import { TlCommunicationDocsModule } from './modules/TlCommunicationDocsModule';
import { TlOperationsReportsModule } from './modules/TlOperationsReportsModule';
import { TlSupportSecurityModule } from './modules/TlSupportSecurityModule';

interface TeamLeaderDashboardProps {
  onLogout: () => void;
}

export const TeamLeaderDashboard: React.FC<TeamLeaderDashboardProps> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<TeamLeaderModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navFilter, setNavFilter] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    overview: true,
    'team-management': true,
    'work-management': true,
    'attendance-leave': true,
    performance: true,
    communication: true,
    operations: true,
    support: true,
  });

  const [overview, setOverview] = useState<TlOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TlSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadOverview = async () => {
    try {
      const data = await teamLeaderApi.getOverview();
      setOverview(data);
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
        const res = await teamLeaderApi.search(q);
        setSearchResults(res.results);
      } catch {
        setSearchResults([]);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const navigateTo = (id: TeamLeaderModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
    setSearchOpen(false);
    setQuickOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  };

  const handleLogout = async () => {
    try {
      await teamLeaderApi.logout();
    } finally {
      onLogout();
    }
  };

  const activeMeta = getTlModuleMeta(activeModule);
  const unreadCount = (overview?.notifications ?? []).filter((n) => !n.is_read).length;

  const renderWorkspace = () => {
    if (loading && !overview) {
      return <div className="bgg-card">Loading Bright Grid Global Team Leader Workspace...</div>;
    }
    if (error && !overview) {
      return <div className="bgg-banner is-error"><span>{error}</span></div>;
    }

    switch (activeModule) {
      case 'dashboard':
        return overview ? <TlOverviewModule data={overview} onNavigate={navigateTo} /> : null;
      case 'my-team':
      case 'team-directory':
      case 'team-structure':
      case 'team-availability':
      case 'workload':
        return (
          <TlTeamManagementModule
            subView={activeModule}
            onNavigate={navigateTo}
            onChanged={loadOverview}
          />
        );
      case 'task-assignment':
      case 'task-monitoring':
      case 'task-reviews':
      case 'projects':
      case 'milestones':
      case 'goals':
        return <TlWorkManagementModule subView={activeModule} onChanged={loadOverview} />;
      case 'team-attendance':
      case 'attendance-corrections':
      case 'team-leave-calendar':
      case 'leave-requests':
        return <TlAttendanceLeaveModule subView={activeModule} onChanged={loadOverview} />;
      case 'team-performance':
      case 'individual-progress':
      case 'feedback-reviews':
      case 'training':
      case 'recognition':
        return <TlPerformanceGrowthModule subView={activeModule} />;
      case 'messages':
      case 'announcements':
      case 'meetings':
      case 'documents':
        return <TlCommunicationDocsModule subView={activeModule} />;
      case 'issues':
      case 'resources':
      case 'escalations':
      case 'reports':
        return <TlOperationsReportsModule subView={activeModule} />;
      case 'notifications':
      case 'profile':
      case 'support':
      case 'settings':
        return <TlSupportSecurityModule subView={activeModule} onChanged={loadOverview} />;
    }
  };

  return (
    <div className={`bgg-portal-shell ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {mobileOpen && (
        <div className="bgg-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}

      <aside
        className={`bgg-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`}
        aria-label="Team Leader Sidebar Navigation"
      >
        <div className="bgg-sidebar-brand">
          <div className="bgg-inline-icon-text">
            <BrandLogo size={34} />
            {!sidebarCollapsed && (
              <div>
                <div className="bgg-sidebar-title">BRIGHT GRID GLOBAL</div>
                <div className="bgg-sidebar-sub">Team Leader Portal</div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="bgg-icon-btn bgg-mobile-close"
            onClick={() => setMobileOpen(false)}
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
              placeholder="Filter team leader menu..."
              aria-label="Filter team leader navigation"
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
            />
          </div>
        )}

        <nav className="bgg-sidebar-nav">
          {TL_SIDEBAR_GROUPS.map((group) => {
            const items = group.items.filter(
              (item) =>
                !navFilter.trim() ||
                item.label.toLowerCase().includes(navFilter.trim().toLowerCase()),
            );
            if (items.length === 0) return null;
            const isExpanded = expandedGroups[group.id] ?? true;

            return (
              <div key={group.id} className="bgg-nav-group">
                {!sidebarCollapsed && (
                  <button
                    type="button"
                    className="bgg-nav-group-btn"
                    onClick={() => setExpandedGroups((p) => ({ ...p, [group.id]: !isExpanded }))}
                  >
                    <span>{group.title}</span>
                    {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                )}
                {(isExpanded || sidebarCollapsed) && (
                  <div className="bgg-nav-items">
                    {items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label}
                          className={`bgg-nav-item ${item.id === activeModule ? 'is-active' : ''}`}
                          onClick={() =>
                            item.id === 'logout' ? handleLogout() : navigateTo(item.id)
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

      <div className="bgg-portal-main">
        <header className="bgg-topbar">
          <div className="bgg-topbar-left">
            <button
              type="button"
              className="bgg-icon-btn bgg-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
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
              <ChevronRight size={14} />
              <span>Team Leader</span>
              <ChevronRight size={14} />
              <strong>{activeMeta.label}</strong>
            </nav>
          </div>

          <div className="bgg-topbar-search-wrap">
            <div className="bgg-global-search">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search team members, tasks, projects, issues, docs..."
                aria-label="Team Leader global search"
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
                  <p className="bgg-empty-inline">No authorized team records matched "{searchQuery}".</p>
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
            <div className="bgg-dropdown-anchor">
              <button
                type="button"
                className="bgg-btn-primary"
                onClick={() => setQuickOpen((o) => !o)}
              >
                <Plus size={15} />
                <span>Quick Actions</span>
              </button>
              {quickOpen && (
                <div className="bgg-dropdown-menu">
                  <button type="button" onClick={() => navigateTo('task-assignment')}>Assign New Task</button>
                  <button type="button" onClick={() => navigateTo('task-reviews')}>Review Submitted Work</button>
                  <button type="button" onClick={() => navigateTo('projects')}>Create Project</button>
                  <button type="button" onClick={() => navigateTo('meetings')}>Schedule Team Meeting</button>
                  <button type="button" onClick={() => navigateTo('reports')}>Submit Team Report</button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="bgg-icon-btn"
              aria-label="Team Messages"
              onClick={() => navigateTo('messages')}
            >
              <MessageSquare size={18} />
            </button>

            <button
              type="button"
              className="bgg-icon-btn"
              aria-label="Help and Support"
              onClick={() => navigateTo('support')}
            >
              <HelpCircle size={18} />
            </button>

            <div className="bgg-dropdown-anchor">
              <button
                type="button"
                className="bgg-icon-btn bgg-notif-btn"
                aria-label="Notification center"
                onClick={() => setNotifOpen((o) => !o)}
              >
                <Bell size={18} />
                {unreadCount > 0 && <span className="bgg-notif-count">{unreadCount}</span>}
              </button>
              {notifOpen && (
                <div className="bgg-dropdown-menu bgg-notif-menu">
                  <div className="bgg-card-header">
                    <strong>Team Notifications</strong>
                    <button type="button" className="bgg-link-btn" onClick={() => navigateTo('notifications')}>
                      View All
                    </button>
                  </div>
                  {(overview?.notifications ?? []).slice(0, 4).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="bgg-notif-item"
                      onClick={() => navigateTo((n.link_module || 'notifications') as TeamLeaderModuleId)}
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
                onClick={() => setProfileOpen((o) => !o)}
              >
                <span className="bgg-avatar-circle"><User size={16} /></span>
                <span className="bgg-profile-pill-text">
                  <strong>{overview?.leader.full_name ?? 'Team Leader'}</strong>
                  <span>{overview?.leader.designation ?? 'Team Leader'}</span>
                </span>
                <ChevronDown size={14} />
              </button>
              {profileOpen && (
                <div className="bgg-dropdown-menu">
                  <button type="button" onClick={() => navigateTo('profile')}>My Profile</button>
                  <button type="button" onClick={() => navigateTo('settings')}>Settings & Security</button>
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
