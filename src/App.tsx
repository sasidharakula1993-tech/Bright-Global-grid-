import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './pages/LoginPage';
import { SESSION_EXPIRED_EVENT } from './utils/apiClient';
import { EmployeeDashboard } from './employee/EmployeeDashboard';
import { TeamLeaderDashboard } from './teamLeader/TeamLeaderDashboard';
import { ManagerDashboard } from './manager/ManagerDashboard';
import { HrDashboard } from './hr/HrDashboard';
import { FinanceDashboard } from './finance/FinanceDashboard';
import { PdoDashboard } from './pdo/PdoDashboard';
import { CeoDashboard } from './ceo/CeoDashboard';
import { isValidRoleId, ROLE_MAP, ROLES } from './constants/roles';
import type { AuthSuccessResult, RoleId } from './types/auth';

function resolveRouteTarget(pathname: string): RoleId | null {
  const clean = pathname.replace(/\/+$/, '');
  const matched = ROLES.find((r) => r.dashboardPath === clean);
  return matched ? matched.id : null;
}

export function App() {
  const [activeRole, setActiveRole] = useState<RoleId | null>(null);
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onSessionExpired = () => {
      setActiveRole(null);
      if ((window.location.pathname || '/').startsWith('/dashboard')) {
        window.history.replaceState(null, '', '/');
        setPathname('/');
      }
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer =
      typeof setTimeout === 'function' ? setTimeout(() => controller.abort(), 15_000) : undefined;

    fetch('/api/auth/me', { credentials: 'include', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const role = data?.user?.assignedRole;
        if (isValidRoleId(role)) {
          setActiveRole(role);
          const curPath = window.location.pathname || '/';
          if (curPath === '/' || curPath === '/login') {
            const target = ROLE_MAP[role].dashboardPath;
            window.history.replaceState(null, '', target);
            setPathname(target);
          }
        } else {
          setActiveRole(null);
          if ((window.location.pathname || '/').startsWith('/dashboard')) {
            window.history.replaceState(null, '', '/');
            setPathname('/');
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setActiveRole(null);
      })
      .finally(() => {
        if (timer) clearTimeout(timer);
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const navigateUrl = (nextPath: string, replace = false) => {
    if (replace) {
      window.history.replaceState(null, '', nextPath);
    } else {
      window.history.pushState(null, '', nextPath);
    }
    setPathname(nextPath);
  };

  const handleAuthenticated = (result: AuthSuccessResult) => {
    const role = result.user.assignedRole;
    if (isValidRoleId(role)) {
      setActiveRole(role);
      navigateUrl(ROLE_MAP[role].dashboardPath);
    }
  };

  const handleLogout = () => {
    setActiveRole(null);
    navigateUrl('/', true);
  };

  if (checkingSession) {
    return null;
  }

  if (!activeRole) {
    return <LoginPage onAuthenticated={handleAuthenticated} />;
  }

  // Enforce backend-assigned role protection on explicit /dashboard/<role> URLs
  const requestedUrlRole = resolveRouteTarget(pathname);
  if (requestedUrlRole && requestedUrlRole !== activeRole) {
    const authorized = ROLE_MAP[activeRole];
    const requested = ROLE_MAP[requestedUrlRole];
    return (
      <main className="bgg-workspace" style={{ maxWidth: 640, margin: '4rem auto' }}>
        <section className="bgg-card">
          <div className="bgg-card-header">
            <h2>403 — Access Denied</h2>
            <span className="bgg-badge is-amber">Role Protected Route</span>
          </div>
          <p>
            Your authenticated session is assigned the <strong>{authorized.label}</strong> role and cannot open the{' '}
            <strong>{requested.dashboardTitle}</strong> (<code>{requested.dashboardPath}</code>).
          </p>
          <div className="bgg-inline-actions" style={{ marginTop: '1rem' }}>
            <button
              type="button"
              className="bgg-btn-primary"
              onClick={() => navigateUrl(authorized.dashboardPath, true)}
            >
              Return to {authorized.dashboardTitle}
            </button>
            <button type="button" className="bgg-btn-outline" onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        </section>
      </main>
    );
  }

  const renderRoleDashboard = () => {
    if (activeRole === 'employee') return <EmployeeDashboard onLogout={handleLogout} />;
    if (activeRole === 'team_leader') return <TeamLeaderDashboard onLogout={handleLogout} />;
    if (activeRole === 'hr') return <HrDashboard onLogout={handleLogout} />;
    if (activeRole === 'manager') return <ManagerDashboard onLogout={handleLogout} />;
    if (activeRole === 'finance') return <FinanceDashboard onLogout={handleLogout} />;
    if (activeRole === 'pdo') return <PdoDashboard onLogout={handleLogout} />;
    if (activeRole === 'ceo') return <CeoDashboard onLogout={handleLogout} />;
    return <LoginPage onAuthenticated={handleAuthenticated} />;
  };

  return (
    <ErrorBoundary
      sectionName={ROLE_MAP[activeRole]?.dashboardTitle ?? 'Dashboard'}
      onReturnHome={handleLogout}
      returnHomeLabel="Return to Sign In"
    >
      {renderRoleDashboard()}
    </ErrorBoundary>
  );
}

export default App;
