import React, { useEffect, useState } from 'react';
import { Bell, Lock, Moon, Settings, ShieldCheck, Sun, User } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrProfileSecurityModuleProps {
  subView: 'notifications' | 'profile' | 'settings';
  themeMode: 'light' | 'dark';
  onThemeChange: (mode: 'light' | 'dark') => void;
  onChanged?: () => void;
}

export const MgrProfileSecurityModule: React.FC<MgrProfileSecurityModuleProps> = ({
  subView,
  themeMode,
  onThemeChange,
  onChanged,
}) => {
  const [profileData, setProfileData] = useState<{ profile: any; assignedDepartments: any[] }>({
    profile: null,
    assignedDepartments: [],
  });
  const [notifData, setNotifData] = useState<{ notifications: any[]; preferences: any }>({
    notifications: [],
    preferences: null,
  });
  const [securityData, setSecurityData] = useState<Record<string, any> | null>(null);
  const [phone, setPhone] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [address, setAddress] = useState('');
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'profile') {
        const res = await managerApi.getProfile();
        setProfileData(res);
        setPhone(res.profile?.phone ?? '');
        setPersonalEmail(res.profile?.personal_email ?? '');
        setAddress(res.profile?.address ?? '');
      } else if (subView === 'notifications') {
        setNotifData(await managerApi.getNotifications());
      } else {
        const [sec, ntf] = await Promise.all([managerApi.getSessions(), managerApi.getNotifications()]);
        setSecurityData(sec);
        setNotifData(ntf);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'profile' && profileData.profile) {
    const p = profileData.profile;
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Manager Profile</h2>
            <p className="bgg-muted-text">Role, department assignments, and reporting authority are locked by enterprise administration.</p>
          </div>
          <span className="bgg-badge"><Lock size={13} /> Role Immutable</span>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <section className="bgg-card">
            <div className="bgg-inline-icon-text" style={{ marginBottom: 12 }}>
              <User size={18} className="bgg-text-primary" />
              <h3>Official Manager Identity</h3>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <tbody>
                  <tr><td>Manager ID</td><td><strong>{p.employee_code}</strong></td></tr>
                  <tr><td>Full Name</td><td>{p.full_name}</td></tr>
                  <tr><td>Assigned Department(s)</td><td>{profileData.assignedDepartments.map((d) => d.name).join(', ')}</td></tr>
                  <tr><td>Designation</td><td>{p.designation}</td></tr>
                  <tr><td>Reporting Authority</td><td>{p.reporting_manager_name}</td></tr>
                  <tr><td>Work Email</td><td>{p.work_email}</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await managerApi.updateProfile({ phone, personalEmail, address });
              setFeedback({ type: 'ok', text: res.message });
              await loadData();
            }}
          >
            <h3>Permitted Personal Details</h3>
            <label className="bgg-label">Phone <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
            <label className="bgg-label">Personal Email <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} /></label>
            <label className="bgg-label">Address <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
            <button type="submit" className="bgg-btn-primary">Update Permitted Details</button>
          </form>
        </div>
      </div>
    );
  }

  if (subView === 'notifications') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Manager Notifications & Alerts</h2>
            <p className="bgg-muted-text">Department task alerts, pending approvals, TL updates, and escalated risks.</p>
          </div>
          <button
            type="button"
            className="bgg-btn-primary"
            onClick={async () => {
              await managerApi.markAllNotificationsRead();
              await loadData();
              onChanged?.();
            }}
          >
            Mark All Read
          </button>
        </div>

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text"><Bell size={18} className="bgg-text-primary" /><h3>Notification History</h3></div>
          {notifData.notifications.map((n) => (
            <div key={n.id} className="bgg-list-row">
              <div>
                <strong>[{n.type}] {n.title}</strong>
                <p className="bgg-muted-text">{n.message}</p>
              </div>
              {n.is_read ? (
                <span className="bgg-badge">Read</span>
              ) : (
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await managerApi.markNotificationRead(n.id);
                    await loadData();
                    onChanged?.();
                  }}
                >
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Manager Settings, Theme & Security</h2>
          <p className="bgg-muted-text">Switch Light/Dark theme, change password, inspect active sessions, and review login history.</p>
        </div>
        <span className="bgg-badge bgg-badge-ok"><ShieldCheck size={14} /> Server RBAC Enforced</span>
      </div>
      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

      <section className="bgg-card bgg-card-header">
        <div>
          <h3>Workspace Theme Mode</h3>
          <p className="bgg-muted-text">Persisted in backend preferences for your Manager account.</p>
        </div>
        <div className="bgg-inline-actions">
          <button
            type="button"
            className={`bgg-btn-outline ${themeMode === 'light' ? 'is-active-theme' : ''}`}
            onClick={async () => {
              await managerApi.saveTheme('light');
              onThemeChange('light');
            }}
          >
            <Sun size={15} /> Light Mode
          </button>
          <button
            type="button"
            className={`bgg-btn-outline ${themeMode === 'dark' ? 'is-active-theme' : ''}`}
            onClick={async () => {
              await managerApi.saveTheme('dark');
              onThemeChange('dark');
            }}
          >
            <Moon size={15} /> Dark Mode
          </button>
        </div>
      </section>

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              const res = await managerApi.changePassword(currPass, newPass);
              setCurrPass('');
              setNewPass('');
              setFeedback({ type: 'ok', text: res.message });
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text"><Settings size={18} className="bgg-text-primary" /><h3>Change Password</h3></div>
          <label className="bgg-label">Current Password <input type="password" value={currPass} onChange={(e) => setCurrPass(e.target.value)} required /></label>
          <label className="bgg-label">New Password <input type="password" minLength={8} value={newPass} onChange={(e) => setNewPass(e.target.value)} required /></label>
          <button type="submit" className="bgg-btn-primary">Update Password</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Active Sessions</h3>
          {(securityData?.sessions ?? []).slice(0, 5).map((s: any) => (
            <div key={s.id} className="bgg-list-row">
              <span>{s.isCurrent ? 'Current Session' : 'Session'} ({s.ip_address})</span>
              {s.revoked_at ? (
                <span className="bgg-badge">Revoked</span>
              ) : (
                <button
                  type="button"
                  className="bgg-btn-outline"
                  disabled={s.isCurrent}
                  onClick={async () => {
                    await managerApi.revokeSession(s.id);
                    await loadData();
                  }}
                >
                  {s.isCurrent ? 'Active' : 'Revoke'}
                </button>
              )}
            </div>
          ))}
        </section>
      </div>

      <section className="bgg-card">
        <h3>Login History</h3>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead><tr><th>Timestamp</th><th>Status</th><th>IP</th><th>Agent</th></tr></thead>
            <tbody>
              {(securityData?.loginHistory ?? []).map((h: any) => (
                <tr key={h.id}>
                  <td className="bgg-mono-small">{String(h.created_at).slice(0, 19).replace('T', ' ')} UTC</td>
                  <td><span className="bgg-badge">{h.status}</span></td>
                  <td>{h.ip_address}</td>
                  <td>{String(h.user_agent).slice(0, 60)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
