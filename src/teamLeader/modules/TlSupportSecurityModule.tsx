import React, { useEffect, useState } from 'react';
import { Bell, HelpCircle, Lock, Settings, ShieldCheck, User } from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';

interface TlSupportSecurityModuleProps {
  subView: 'notifications' | 'profile' | 'support' | 'settings';
  onChanged?: () => void;
}

export const TlSupportSecurityModule: React.FC<TlSupportSecurityModuleProps> = ({
  subView,
  onChanged,
}) => {
  const [profileData, setProfileData] = useState<{ profile: any; assignedTeams: any[] }>({
    profile: null,
    assignedTeams: [],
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
        const res = await teamLeaderApi.getProfile();
        setProfileData(res);
        setPhone(res.profile?.phone ?? '');
        setPersonalEmail(res.profile?.personal_email ?? '');
        setAddress(res.profile?.address ?? '');
      } else if (subView === 'notifications') {
        setNotifData(await teamLeaderApi.getNotifications());
      } else if (subView === 'settings') {
        setSecurityData(await teamLeaderApi.getSessions());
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
            <h2>Team Leader Personal Profile</h2>
            <p className="bgg-muted-text">Official designation, department, and team permissions remain controlled by administration.</p>
          </div>
          <span className="bgg-badge"><Lock size={13} /> Admin-Controlled Role</span>
        </div>
        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="bgg-two-col">
          <section className="bgg-card">
            <div className="bgg-inline-icon-text" style={{ marginBottom: 12 }}>
              <User size={18} className="bgg-text-primary" />
              <h3>Official Team Leader Profile</h3>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <tbody>
                  <tr><td>Team Leader ID</td><td><strong>{p.employee_code}</strong></td></tr>
                  <tr><td>Full Name</td><td>{p.full_name}</td></tr>
                  <tr><td>Department</td><td>{p.department_name}</td></tr>
                  <tr><td>Designation</td><td>{p.designation}</td></tr>
                  <tr><td>Work Email</td><td>{p.work_email}</td></tr>
                  <tr><td>Reporting Manager</td><td>{p.reporting_manager_name}</td></tr>
                  <tr><td>Joining Date</td><td>{p.joining_date}</td></tr>
                  <tr><td>Assigned Teams</td><td>{profileData.assignedTeams.map((t) => t.name).join(', ')}</td></tr>
                  <tr><td>Account Status</td><td><span className="bgg-badge bgg-badge-ok">{p.employment_status}</span></td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await teamLeaderApi.updateProfile({ phone, personalEmail, address });
                setFeedback({ type: 'ok', text: res.message });
                await loadData();
              } catch (err) {
                setFeedback({ type: 'err', text: (err as Error).message });
              }
            }}
          >
            <h3>Permitted Contact Updates</h3>
            <label className="bgg-label">Phone <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
            <label className="bgg-label">Personal Email <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} /></label>
            <label className="bgg-label">Address <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
            <button type="submit" className="bgg-btn-primary">Save Contact Details</button>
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
            <h2>Team Notifications & Alerts</h2>
            <p className="bgg-muted-text">Task submissions, review requirements, attendance exceptions, and manager updates.</p>
          </div>
          <button
            type="button"
            className="bgg-btn-primary"
            onClick={async () => {
              await teamLeaderApi.markAllNotificationsRead();
              await loadData();
              onChanged?.();
            }}
          >
            Mark All as Read
          </button>
        </div>

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text">
            <Bell size={18} className="bgg-text-primary" />
            <h3>Notification History</h3>
          </div>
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
                    await teamLeaderApi.markNotificationRead(n.id);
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

        {notifData.preferences && (
          <section className="bgg-card bgg-form-stack">
            <h3>Notification Preferences</h3>
            <div className="bgg-toggle-chips">
              {(
                [
                  ['in_app_enabled', 'inAppEnabled', 'In-App Alerts'],
                  ['email_enabled', 'emailEnabled', 'Email Notifications'],
                  ['attendance_reminders', 'attendanceReminders', 'Attendance Exceptions'],
                  ['task_alerts', 'taskAlerts', 'Task Submission & Review Alerts'],
                ] as const
              ).map(([dbKey, apiKey, label]) => (
                <label key={dbKey} className="bgg-chip-toggle is-on">
                  <input
                    type="checkbox"
                    checked={Boolean(notifData.preferences[dbKey])}
                    onChange={async (e) => {
                      await teamLeaderApi.saveNotificationPreferences({
                        emailEnabled: Boolean(notifData.preferences.email_enabled),
                        inAppEnabled: Boolean(notifData.preferences.in_app_enabled),
                        attendanceReminders: Boolean(notifData.preferences.attendance_reminders),
                        taskAlerts: Boolean(notifData.preferences.task_alerts),
                        [apiKey]: e.target.checked,
                      });
                      await loadData();
                    }}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (subView === 'support') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Leader Help & Operational Governance</h2>
            <p className="bgg-muted-text">Role-scoped policy reference and enterprise support contacts.</p>
          </div>
        </div>
        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text">
            <HelpCircle size={18} className="bgg-text-primary" />
            <h3>Bright Grid Global Operational Support</h3>
          </div>
          <p><strong>IT & Access Desk:</strong> it-ops@brightgridglobal.com &bull; Ext. 4100</p>
          <p><strong>HR & Leave Governance:</strong> hr@brightgridglobal.com &bull; Ext. 4200</p>
          <p><strong>Reporting Escalation Policy:</strong> Use the Escalations & Reports modules under Operations to escalate delivery blockers directly to your Reporting Manager.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Team Leader Settings & Security</h2>
          <p className="bgg-muted-text">Manage account password, active sessions, and login audit history.</p>
        </div>
        <span className="bgg-badge bgg-badge-ok"><ShieldCheck size={14} /> Server-Side RBAC Active</span>
      </div>
      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              const res = await teamLeaderApi.changePassword(currPass, newPass);
              setCurrPass('');
              setNewPass('');
              setFeedback({ type: 'ok', text: res.message });
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text">
            <Settings size={18} className="bgg-text-primary" />
            <h3>Change Password</h3>
          </div>
          <label className="bgg-label">Current Password <input type="password" value={currPass} onChange={(e) => setCurrPass(e.target.value)} required /></label>
          <label className="bgg-label">New Password <input type="password" minLength={8} value={newPass} onChange={(e) => setNewPass(e.target.value)} required /></label>
          <button type="submit" className="bgg-btn-primary">Update Password</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Active Sessions</h3>
          {(securityData?.sessions ?? []).slice(0, 6).map((s: any) => (
            <div key={s.id} className="bgg-list-row">
              <div>
                <strong>{s.isCurrent ? 'Current Session' : 'Session'} ({s.ip_address})</strong>
                <p className="bgg-muted-text">{String(s.user_agent).slice(0, 55)}</p>
              </div>
              {s.revoked_at ? (
                <span className="bgg-badge">Revoked</span>
              ) : (
                <button
                  type="button"
                  className="bgg-btn-outline"
                  disabled={s.isCurrent}
                  onClick={async () => {
                    await teamLeaderApi.revokeSession(s.id);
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
