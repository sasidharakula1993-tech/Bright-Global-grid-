import React, { useEffect, useState } from 'react';
import { getModuleMeta } from '../constants/navigation';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';
import { EmployeeHeader } from './EmployeeHeader';
import { EmployeeSidebar } from './EmployeeSidebar';

interface EmployeeLayoutProps {
  activeModule: EmployeeModuleId;
  overview: DashboardOverviewData | null;
  toastMessage: string | null;
  onDismissToast: () => void;
  onNavigate: (moduleId: EmployeeModuleId) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

/**
 * Root shell exclusively scoped via `.bgg-emp-portal` to the Employee Portal.
 */
export const EmployeeLayout: React.FC<EmployeeLayoutProps> = ({
  activeModule,
  overview,
  toastMessage,
  onDismissToast,
  onNavigate,
  onLogout,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const activeMeta = getModuleMeta(activeModule);

  const handleNavigate = (moduleId: EmployeeModuleId) => {
    setMobileMenuOpen(false);
    onNavigate(moduleId);
  };

  return (
    <div className={`bgg-portal-shell bgg-emp-portal ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {mobileMenuOpen && (
        <div
          className="bgg-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <EmployeeSidebar
        activeModule={activeModule}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        onLogout={onLogout}
      />

      <div className="bgg-portal-main">
        <EmployeeHeader
          activeGroup={activeMeta.group}
          activeLabel={activeMeta.label}
          sidebarCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          overview={overview}
          onNavigate={handleNavigate}
          onLogout={onLogout}
        />

        <main className="bgg-portal-content">{children}</main>
      </div>

      {toastMessage && (
        <div className="bgg-emp-toast" role="status" aria-live="polite">
          <span>{toastMessage}</span>
          <button type="button" className="bgg-link-btn" onClick={onDismissToast}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
