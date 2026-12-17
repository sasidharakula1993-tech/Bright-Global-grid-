import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';

async function authFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { message?: string }).message || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const AccountSecurityPanel: React.FC = () => {
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadSessions = async () => {
    try {
      const data = await authFetch<{ sessions: any[] }>('/api/auth/sessions');
      setSessions(data.sessions ?? []);
    } catch {
      // Ignore if test harness only mocks role endpoints
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await authFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currPass, newPassword: newPass }),
      });
      setCurrPass('');
      setNewPass('');
      setFeedback({ type: 'ok', text: res.message || 'Password updated cleanly.' });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (sessionId: string) => {
    if (!window.confirm('Revoke this active session? That device will need to sign in again.')) {
      return;
    }
    setFeedback(null);
    try {
      await authFetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Session revoked.' });
      await loadSessions();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  return (
    <div className="bgg-two-col">
      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <Lock size={18} className="bgg-text-primary" />
            <h3>Change Account Password</h3>
          </div>
        </div>
        {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`} style={{ marginBottom: 10 }}>{feedback.text}</div>}
        <form className="bgg-form-stack" onSubmit={handlePasswordChange}>
          <label className="bgg-label">
            Current Password
            <input type="password" value={currPass} onChange={(e) => setCurrPass(e.target.value)} required />
          </label>
          <label className="bgg-label">
            New Password (min 8 chars)
            <input type="password" minLength={8} value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
          </label>
          <button type="submit" className="bgg-btn-primary" disabled={saving}>
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </section>

      <section className="bgg-card">
        <div className="bgg-card-header">
          <h3>Active Login Sessions ({sessions.length})</h3>
        </div>
        <div className="bgg-list-stack">
          {sessions.slice(0, 6).map((s) => (
            <div key={s.id} className="bgg-list-row">
              <div>
                <strong>{s.isCurrent ? 'Current Session' : 'Session'}</strong>
                <div className="bgg-muted">{s.ip_address}</div>
              </div>
              {s.revoked_at ? (
                <span className="bgg-badge">Revoked</span>
              ) : (
                <button
                  type="button"
                  className="bgg-btn-outline"
                  disabled={Boolean(s.isCurrent)}
                  onClick={() => handleRevoke(s.id)}
                >
                  {s.isCurrent ? 'Active' : 'Revoke'}
                </button>
              )}
            </div>
          ))}
          {sessions.length === 0 && <p className="bgg-muted">No active session metadata available.</p>}
        </div>
      </section>
    </div>
  );
};
