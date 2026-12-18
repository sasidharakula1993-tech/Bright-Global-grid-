import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, User, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { HR_NAV_ITEMS, getHrModuleMeta, type HrModuleId } from './constants/navigation';
import { hrApi } from './services/hrApi';
import { HrOverviewRecruitmentModule } from './modules/HrOverviewRecruitmentModule';
import { HrWorkforceOpsModule } from './modules/HrWorkforceOpsModule';
import { HrGrowthDocsModule } from './modules/HrGrowthDocsModule';

export const HrDashboard: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<HrModuleId>('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [overview, setOverview] = useState<Record<string, any> | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadOverview = async () => {
    try {
      setOverview(await hrApi.getOverview());
      setOverviewError(null);
    } catch (err) {
      setOverviewError((err as Error).message || 'Unable to load HR workspace data.');
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        setSearchResults((await hrApi.search(searchQuery.trim())).results);
      } catch {
        setSearchResults([]);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const navigateTo = (id: HrModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
    setSearchOpen(false);
    setProfileOpen(false);
  };

  const handleLogout = async () => {
    try {
      await hrApi.logout();
    } finally {
      onLogout();
    }
  };

  const meta = getHrModuleMeta(activeModule);
  const unreadCount = (overview?.notifications ?? []).filter((n: any) => !n.is_read).length;

  const renderWorkspace = () => {
    if (activeModule === 'overview' || activeModule === 'recruitment' || activeModule === 'job-openings' || activeModule === 'candidates') {
      return <HrOverviewRecruitmentModule subView={activeModule} overviewData={overview} onNavigate={navigateTo} onChanged={loadOverview} />;
    }
    if (activeModule === 'directory' || activeModule === 'records' || activeModule === 'onboarding' || activeModule === 'offboarding' || activeModule === 'attendance' || activeModule === 'leaves' || activeModule === 'payroll-coordination') {
      return <HrWorkforceOpsModule subView={activeModule} onChanged={loadOverview} />;
    }
    return <HrGrowthDocsModule subView={activeModule} />;
  };

  return (
    <div className={`bgg-portal-shell ${collapsed ? 'is-collapsed' : ''}`}>
      {mobileOpen && <div className="bgg-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <aside className={`bgg-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="HR Sidebar Navigation">
        <div className="bgg-sidebar-brand">
          <div className="bgg-inline-icon-text">
            <BrandLogo size={34} />
            {!collapsed && (
              <div>
                <div className="bgg-sidebar-title">BRIGHT GRID GLOBAL</div>
                <div className="bgg-sidebar-sub">HR Portal</div>
              </div>
            )}
          </div>
          <button type="button" className="bgg-icon-btn bgg-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>

        <nav className="bgg-sidebar-nav">
          {HR_NAV_ITEMS.map((item) => {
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
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="bgg-portal-main">
        <header className="bgg-topbar">
          <div className="bgg-topbar-left">
            <button type="button" className="bgg-icon-btn bgg-mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
            <button type="button" className="bgg-icon-btn bgg-desktop-collapse-btn" onClick={() => setCollapsed((c) => !c)} aria-label="Toggle sidebar">
              {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </button>
            <nav className="bgg-breadcrumbs" aria-label="Breadcrumb">
              <span>Bright Grid Global</span><ChevronRight size={14} /><span>HR</span><ChevronRight size={14} /><strong>{meta.label}</strong>
            </nav>
          </div>

          <div className="bgg-topbar-search-wrap">
            <div className="bgg-global-search">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search employees, job openings, candidates..."
                aria-label="HR global search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
              />
            </div>
            {searchOpen && searchQuery.trim() && (
              <div className="bgg-search-popover">
                <div className="bgg-card-header"><strong>Results ({searchResults.length})</strong><button type="button" className="bgg-link-btn" onClick={() => setSearchOpen(false)}>Close</button></div>
                {searchResults.map((res) => (
                  <button key={res.id} type="button" className="bgg-selectable-row" onClick={() => navigateTo(res.module)}>
                    <div><strong>{res.title}</strong><p className="bgg-muted-text">{res.category} &bull; {res.subtitle}</p></div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bgg-topbar-actions">
            <button type="button" className="bgg-icon-btn bgg-notif-btn" aria-label="Notifications" onClick={() => navigateTo('notifications')}>
              <Bell size={18} />
              {unreadCount > 0 && <span className="bgg-notif-count">{unreadCount}</span>}
            </button>
            <div className="bgg-dropdown-anchor">
              <button type="button" className="bgg-profile-pill" onClick={() => setProfileOpen((o) => !o)}>
                <span className="bgg-avatar-circle"><User size={16} /></span>
                <span className="bgg-profile-pill-text">
                  <strong>{overview?.hrProfile?.full_name ?? 'HR Director'}</strong>
                  <span>Human Resources</span>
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

        <main className="bgg-portal-content">
          {overviewError && (
            <div className="bgg-banner is-error" role="alert" style={{ marginBottom: 14 }}>
              <span>{overviewError}</span>
              <button type="button" className="bgg-btn-outline" onClick={() => loadOverview()}>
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
