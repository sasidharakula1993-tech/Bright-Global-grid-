import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, PanelLeftClose, PanelLeftOpen, User, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PDO_NAV_ITEMS, getPdoModuleMeta, type PdoModuleId } from './constants/navigation';
import { pdoApi } from './services/pdoApi';
import { PdoOverviewProjectsModule } from './modules/PdoOverviewProjectsModule';
import { PdoQualityDeliveryModule } from './modules/PdoQualityDeliveryModule';

export const PdoDashboard: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<PdoModuleId>('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [overview, setOverview] = useState<Record<string, any> | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadOverview = async () => {
    try {
      setOverview(await pdoApi.getOverview());
      setOverviewError(null);
    } catch (err) {
      setOverviewError((err as Error).message || 'Unable to load PDO workspace data.');
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const navigateTo = (id: PdoModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
    setProfileOpen(false);
  };

  const handleLogout = async () => {
    try {
      await pdoApi.logout();
    } finally {
      onLogout();
    }
  };

  const meta = getPdoModuleMeta(activeModule);
  const unreadCount = (overview?.notifications ?? []).filter((n: any) => !n.is_read).length;

  const renderWorkspace = () => {
    if (
      activeModule === 'overview' ||
      activeModule === 'proposals' ||
      activeModule === 'planning' ||
      activeModule === 'projects' ||
      activeModule === 'milestones' ||
      activeModule === 'dev-tracking' ||
      activeModule === 'team-coordination'
    ) {
      return <PdoOverviewProjectsModule subView={activeModule} overviewData={overview} onNavigate={navigateTo} onChanged={loadOverview} />;
    }
    return <PdoQualityDeliveryModule subView={activeModule} onChanged={loadOverview} />;
  };

  return (
    <div className={`bgg-portal-shell ${collapsed ? 'is-collapsed' : ''}`}>
      {mobileOpen && <div className="bgg-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <aside className={`bgg-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="PDO Sidebar Navigation">
        <div className="bgg-sidebar-brand">
          <div className="bgg-inline-icon-text">
            <BrandLogo size={34} />
            {!collapsed && (
              <div>
                <div className="bgg-sidebar-title">BRIGHT GRID GLOBAL</div>
                <div className="bgg-sidebar-sub">PDO Portal</div>
              </div>
            )}
          </div>
          <button type="button" className="bgg-icon-btn bgg-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>

        <nav className="bgg-sidebar-nav">
          {PDO_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                className={`bgg-nav-item ${activeModule === item.id ? 'is-active' : ''}`}
                onClick={() => (item.id === 'logout' ? handleLogout() : navigateTo(item.id))}
              >
                <Icon size={18} />
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="bgg-sidebar-footer">
          <button type="button" className="bgg-collapse-btn" onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            {!collapsed && <span>Collapse Menu</span>}
          </button>
        </div>
      </aside>

      <div className="bgg-portal-main">
        <header className="bgg-topbar">
          <div className="bgg-topbar-left">
            <button type="button" className="bgg-icon-btn bgg-mobile-trigger" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
            <nav className="bgg-breadcrumb" aria-label="Breadcrumb">
              <span>Bright Grid Global</span>
              <ChevronRight size={14} />
              <span>{meta.group}</span>
              <ChevronRight size={14} />
              <strong>{meta.label}</strong>
            </nav>
          </div>

          <div className="bgg-topbar-right">
            <button type="button" className="bgg-icon-btn bgg-notif-btn" onClick={() => navigateTo('notifications')} aria-label="Notifications">
              <Bell size={18} />
              {unreadCount > 0 && <span className="bgg-notif-badge">{unreadCount}</span>}
            </button>

            <div className="bgg-profile-menu-wrap">
              <button type="button" className="bgg-profile-trigger" onClick={() => setProfileOpen((v) => !v)}>
                <div className="bgg-avatar-sm">{(overview?.profile?.full_name ?? 'PD').slice(0, 2).toUpperCase()}</div>
                <div className="bgg-profile-trigger-text">
                  <strong>{overview?.profile?.full_name ?? 'PDO Officer'}</strong>
                  <span>{overview?.profile?.designation ?? 'Project Development'}</span>
                </div>
                <ChevronDown size={15} />
              </button>
              {profileOpen && (
                <div className="bgg-profile-dropdown">
                  <button type="button" onClick={() => navigateTo('profile')}><User size={15} /> My Profile</button>
                  <button type="button" className="is-danger" onClick={handleLogout}><LogOut size={15} /> Sign Out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="bgg-workspace">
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
