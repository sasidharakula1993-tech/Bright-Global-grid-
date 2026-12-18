import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import './styles/employee-theme.css';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PageHeader } from './components/PageHeader';
import { getModuleMeta } from './constants/navigation';
import { EmployeeLayout } from './layout/EmployeeLayout';
import { AttendanceWorkspaceModule } from './modules/AttendanceWorkspaceModule';
import { EmployeeAttendanceDashboard } from './modules/EmployeeAttendanceDashboard';
import { GrowthSupportSecurityModule } from './modules/GrowthSupportSecurityModule';
import { HomeOverviewModule } from './modules/HomeOverviewModule';
import { LeavesCalendarMeetingsModule } from './modules/LeavesCalendarMeetingsModule';
import { PayrollExpensesTravelModule } from './modules/PayrollExpensesTravelModule';
import { PeopleDocsAssetsModule } from './modules/PeopleDocsAssetsModule';
import { TasksProjectsModule } from './modules/TasksProjectsModule';
import { employeeApi } from './services/employeeApi';
import type { DashboardOverviewData, EmployeeModuleId } from './types/employee';

interface EmployeeDashboardProps {
  onLogout: () => void;
}

const EmployeeWorkspaceSkeleton: React.FC = () => (
  <div className="bgg-emp-skeleton-wrap" aria-busy="true" aria-label="Loading Employee Workspace">
    <div className="bgg-emp-skeleton-block" style={{ height: 150 }} />
    <div className="bgg-emp-hero-grid">
      <div className="bgg-emp-skeleton-block" style={{ height: 112 }} />
      <div className="bgg-emp-skeleton-block" style={{ height: 112 }} />
      <div className="bgg-emp-skeleton-block" style={{ height: 112 }} />
      <div className="bgg-emp-skeleton-block" style={{ height: 112 }} />
    </div>
    <div className="bgg-emp-work-split">
      <div className="bgg-emp-skeleton-block" style={{ height: 240 }} />
      <div className="bgg-emp-skeleton-block" style={{ height: 240 }} />
    </div>
  </div>
);

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<EmployeeModuleId>('dashboard');
  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const loadOverview = async (notifyOnSuccess = false) => {
    setLoadingOverview(true);
    try {
      const data = await employeeApi.getOverview();
      setOverview(data);
      setLoadError(null);
      if (notifyOnSuccess) {
        showToast('Workspace data refreshed.');
      }
    } catch (err) {
      const message = (err as Error).message;
      setLoadError(message);
      if (overview) {
        showToast(`Refresh failed: ${message}`);
      }
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleModuleChanged = () => {
    loadOverview();
    showToast('Employee record synced with workspace.');
  };

  const handleLogoutClick = async () => {
    try {
      await employeeApi.logout();
    } finally {
      onLogout();
    }
  };

  const activeMeta = getModuleMeta(activeModule);

  const renderModuleBody = () => {
    switch (activeModule) {
      case 'dashboard':
        return overview ? (
          <HomeOverviewModule
            data={overview}
            onNavigate={setActiveModule}
            onRefresh={() => loadOverview()}
          />
        ) : null;
      case 'attendance':
        return (
          <EmployeeAttendanceDashboard
            joiningDate={overview?.employee.joining_date}
            onBackToDashboard={() => setActiveModule('dashboard')}
            onChanged={handleModuleChanged}
          />
        );
      case 'working-hours':
      case 'shifts':
        return <AttendanceWorkspaceModule subView={activeModule} onChanged={handleModuleChanged} />;
      case 'tasks':
      case 'projects':
      case 'work-reports':
        return <TasksProjectsModule subView={activeModule} onChanged={handleModuleChanged} />;
      case 'leaves':
      case 'calendar':
      case 'meetings':
        return <LeavesCalendarMeetingsModule subView={activeModule} onChanged={handleModuleChanged} />;
      case 'payroll':
      case 'expenses':
      case 'travel':
        return <PayrollExpensesTravelModule subView={activeModule} onChanged={handleModuleChanged} />;
      case 'profile':
      case 'documents':
      case 'assets':
      case 'it-requests':
      case 'directory':
      case 'announcements':
      case 'messages':
        return <PeopleDocsAssetsModule subView={activeModule} onChanged={handleModuleChanged} />;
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
        return <GrowthSupportSecurityModule subView={activeModule} onChanged={handleModuleChanged} />;
    }
  };

  const renderActiveWorkspace = () => {
    if (loadingOverview && !overview) {
      return <EmployeeWorkspaceSkeleton />;
    }

    if (loadError && !overview) {
      return (
        <div className="bgg-emp-inner">
          <div className="bgg-card">
            <div className="bgg-banner is-error">
              <span>{loadError}</span>
              <button type="button" className="bgg-btn-outline" onClick={() => loadOverview(true)}>
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activeModule === 'dashboard') {
      return (
        <ErrorBoundary key="dashboard" sectionName="Employee Overview" onReturnHome={() => loadOverview(true)} returnHomeLabel="Reload Overview">
          {renderModuleBody()}
        </ErrorBoundary>
      );
    }

    if (activeModule === 'attendance') {
      return (
        <div className="bgg-emp-inner">
          <ErrorBoundary key="attendance" sectionName="Attendance Dashboard" onReturnHome={() => setActiveModule('dashboard')}>
            {renderModuleBody()}
          </ErrorBoundary>
        </div>
      );
    }

    return (
      <div className="bgg-emp-inner">
        <PageHeader
          kicker={`BRIGHT GRID · ${activeMeta.group.toUpperCase()}`}
          title={activeMeta.label}
          subtitle={activeMeta.subtitle}
          onBackToOverview={() => setActiveModule('dashboard')}
        />
        <ErrorBoundary key={activeModule} sectionName={activeMeta.label} onReturnHome={() => setActiveModule('dashboard')}>
          {renderModuleBody()}
        </ErrorBoundary>
      </div>
    );
  };

  return (
    <EmployeeLayout
      activeModule={activeModule}
      overview={overview}
      toastMessage={toastMessage}
      onDismissToast={() => setToastMessage(null)}
      onNavigate={setActiveModule}
      onLogout={handleLogoutClick}
    >
      {renderActiveWorkspace()}
    </EmployeeLayout>
  );
};
