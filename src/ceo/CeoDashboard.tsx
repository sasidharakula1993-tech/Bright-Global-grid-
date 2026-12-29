import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { CEO_NAV_ITEMS, CEO_TOP_TABS, getCeoModuleMeta, type CeoModuleId } from './constants/navigation';
import { ceoApi } from './services/ceoApi';
import { CeoOverviewStrategyModule } from './modules/CeoOverviewStrategyModule';
import { CeoGovernanceModule } from './modules/CeoGovernanceModule';
import './styles/ceo-theme.css';

export const CeoDashboard: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<CeoModuleId>('overview');
  const [range, setRange] = useState('all');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [overview, setOverview] = useState<Record<string, any> | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ kind: string; title: string; subtitle: string; module: string }>>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadOverview = async (r = range) => {
    try {
      setOverview(await ceoApi.getOverview(r));
      setOverviewError(null);
    } catch (err) {
      setOverviewError((err as Error).message || 'Unable to load CEO workspace data.');
    }
  };

  useEffect(() => {
    loadOverview(range);
  }, [range]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await ceoApi.search(q);
        setSearchResults(res.results ?? []);
      } catch {
        setSearchResults([]);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const navigateTo = (id: CeoModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  };

  const handleLogout = async () => {
    try {
      await ceoApi.logout();
    } finally {
      onLogout();
    }
  };

  const meta = getCeoModuleMeta(activeModule);
  const notifications: any[] = overview?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const renderWorkspace = () => {
    if (
      activeModule === 'overview' ||
      activeModule === 'analytics' ||
      activeModule === 'departments' ||
      activeModule === 'workforce' ||
      activeModule === 'attendance' ||
      activeModule === 'projects' ||
      activeModule === 'financials' ||
      activeModule === 'goals'
    ) {
      return (
        <CeoOverviewStrategyModule
          subView={activeModule}
          overviewData={overview}
          range={range}
          onRangeChange={(next) => setRange(next)}
          onNavigate={navigateTo}
          onChanged={() => loadOverview(range)}
        />
      );
    }
    return (
      <CeoGovernanceModule
        subView={activeModule}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onChanged={() => loadOverview(range)}
      />
    );
  };

  return (
    <div className={`bgg-ceo-portal ${collapsed ? 'is-rail-expanded' : ''} ${darkMode ? 'is-dark' : ''}`}>
      {mobileOpen && <div className="bgg-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <aside className={`bgg-ceo-rail ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="CEO Sidebar Navigation">
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="bgg-ceo-rail-brand">
            <BrandLogo size={30} />
            {(collapsed || mobileOpen) && (
              <div className="bgg-ceo-rail-brand-text">
                <strong>BRIGHT GRID</strong>
                <span>CEO Workspace</span>
              </div>
            )}
            <button type="button" className="bgg-icon-btn bgg-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>

          <nav className="bgg-ceo-rail-nav">
            {CEO_NAV_ITEMS.filter((item) => item.id !== 'logout').map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  className={`bgg-ceo-rail-btn ${activeModule === item.id ? 'is-active' : ''}`}
                  onClick={() => navigateTo(item.id as CeoModuleId)}
                >
                  <Icon size={18} />
                  {(collapsed || mobileOpen) && <span>{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="bgg-ceo-rail-footer">
          <button
            type="button"
            className="bgg-ceo-rail-btn"
            title={collapsed ? 'Collapse Menu' : 'Expand Menu'}
            aria-label={collapsed ? 'Collapse Menu' : 'Expand Menu'}
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
            {(collapsed || mobileOpen) && <span>Collapse</span>}
          </button>
          <button
            type="button"
            className="bgg-ceo-rail-btn"
            title="Sign Out"
            aria-label="Sign Out"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            {(collapsed || mobileOpen) && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      <div className="bgg-ceo-main">
        <header className="bgg-ceo-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
            <button type="button" className="bgg-icon-btn bgg-mobile-trigger" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <nav className="bgg-ceo-tabs" aria-label="Executive Top Navigation Tabs">
              {CEO_TOP_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`bgg-ceo-tab ${activeModule === tab.module ? 'is-active' : ''}`}
                  onClick={() => navigateTo(tab.module)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="bgg-ceo-topbar-right">
            <div className="bgg-topbar-search-wrap">
              <div className="bgg-ceo-search-pill">
                <Search size={15} />
                <input
                  type="search"
                  aria-label="Global enterprise search"
                  placeholder="Search employees..."
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                />
              </div>
              {searchOpen && searchQuery.trim() && (
                <div className="bgg-search-dropdown">
                  {searchResults.length === 0 ? (
                    <div className="bgg-search-empty">No matching enterprise records found.</div>
                  ) : (
                    searchResults.map((res, idx) => (
                      <button
                        key={`${res.kind}-${idx}`}
                        type="button"
                        className="bgg-search-item"
                        onClick={() => {
                          setSearchQuery('');
                          navigateTo(res.module as CeoModuleId);
                        }}
                      >
                        <strong>{res.title}</strong>
                        <span>
                          {res.kind} &bull; {res.subtitle}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="bgg-icon-btn"
              title="Toggle Executive Theme"
              aria-label="Toggle Theme"
              onClick={() => setDarkMode((d) => !d)}
            >
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <div className="bgg-profile-menu-wrap">
              <button
                type="button"
                className="bgg-icon-btn bgg-notif-btn"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 && <span className="bgg-notif-badge">{unreadCount}</span>}
              </button>
              {notifOpen && (
                <div className="bgg-dropdown-menu bgg-notif-menu">
                  <div className="bgg-card-header" style={{ marginBottom: 4 }}>
                    <strong>Executive Alerts</strong>
                    <button
                      type="button"
                      className="bgg-link-btn"
                      onClick={async () => {
                        await ceoApi.markNotificationRead('all');
                        await loadOverview(range);
                      }}
                    >
                      Mark all read
                    </button>
                  </div>
                  {notifications.slice(0, 4).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="bgg-notif-item"
                      onClick={() => navigateTo((n.link_module as CeoModuleId) || 'notifications')}
                    >
                      <strong>{n.title}</strong>
                      <span>{n.message}</span>
                    </button>
                  ))}
                  <button type="button" onClick={() => navigateTo('notifications')}>
                    View All Notifications
                  </button>
                </div>
              )}
            </div>

            <div className="bgg-profile-menu-wrap">
              <button
                type="button"
                className="bgg-profile-trigger"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
              >
                <div className="bgg-avatar-sm">{(overview?.profile?.full_name ?? 'CB').slice(0, 2).toUpperCase()}</div>
                <div className="bgg-profile-trigger-text">
                  <strong>{overview?.profile?.full_name ?? 'Chief Executive Officer'}</strong>
                  <span>{overview?.profile?.designation ?? 'CEO'}</span>
                </div>
                <ChevronDown size={15} />
              </button>
              {profileOpen && (
                <div className="bgg-profile-dropdown">
                  <button type="button" onClick={() => navigateTo('profile')}>
                    <User size={15} /> My Profile
                  </button>
                  <button type="button" onClick={() => navigateTo('settings')}>
                    <Settings size={15} /> Security &amp; Settings
                  </button>
                  <button type="button" className="is-danger" onClick={handleLogout}>
                    <LogOut size={15} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="bgg-ceo-workspace">
          {overviewError && (
            <div className="bgg-banner is-error" role="alert" style={{ marginBottom: 4 }}>
              <span>{overviewError}</span>
              <button type="button" className="bgg-btn-outline" onClick={() => loadOverview(range)}>
                Retry
              </button>
            </div>
          )}
          <ErrorBoundary key={activeModule} sectionName={meta.label} onReturnHome={() => navigateTo('overview')}>
            {renderWorkspace()}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};
