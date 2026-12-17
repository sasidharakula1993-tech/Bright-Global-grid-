import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { ceoApi } from '../services/ceoApi';
import type { CeoModuleId } from '../constants/navigation';
import { AccountSecurityPanel } from '../../components/AccountSecurityPanel';

interface Props {
  subView: Exclude<CeoModuleId, 'overview' | 'analytics' | 'departments' | 'workforce' | 'projects' | 'financials' | 'goals'>;
  darkMode: boolean;
  onToggleDark: () => void;
  onChanged: () => void;
}

export const CeoGovernanceModule: React.FC<Props> = ({ subView, darkMode, onToggleDark, onChanged }) => {
  const [approvals, setApprovals] = useState<{
    proposals: any[];
    pdoRequests: any[];
    deptBudgetRequests: any[];
    escalations: any[];
    decisions: any[];
  }>({ proposals: [], pdoRequests: [], deptBudgetRequests: [], escalations: [], decisions: [] });
  const [rationaleMap, setRationaleMap] = useState<Record<string, string>>({});

  const [risks, setRisks] = useState<{ issues: any[]; escalations: any[] }>({ issues: [], escalations: [] });
  const [comm, setComm] = useState<{ announcements: any[]; meetings: any[] }>({ announcements: [], meetings: [] });
  const [notifications, setNotifications] = useState<any[]>([]);
  const [profileData, setProfileData] = useState<{ profile: any; loginHistory: any[]; auditTrail: any[] }>({
    profile: null,
    loginHistory: [],
    auditTrail: [],
  });
  const [profEdit, setProfEdit] = useState({ workLocation: '', phone: '' });

  const [annForm, setAnnForm] = useState({ title: '', content: '', priority: 'High' as 'Normal' | 'High', scope: 'Company' as 'Company' | 'Notice' | 'News' });
  const [mtgForm, setMtgForm] = useState({
    title: '',
    meetingDate: '2027-01-18',
    startTime: '10:00',
    endTime: '11:00',
    location: 'Executive Boardroom / Hybrid',
    meetingLink: '',
    agenda: '',
  });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'approvals') setApprovals(await ceoApi.getApprovals());
      else if (subView === 'risks') setRisks(await ceoApi.getRisks());
      else if (subView === 'announcements' || subView === 'meetings') setComm(await ceoApi.getCommunication());
      else if (subView === 'notifications') setNotifications((await ceoApi.getNotifications()).notifications);
      else if (subView === 'profile' || subView === 'settings') {
        const res = await ceoApi.getProfile();
        setProfileData(res);
        setProfEdit({ workLocation: res.profile?.work_location ?? '', phone: res.profile?.phone ?? '' });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    setFeedback(null);
    loadData();
  }, [subView]);

  const decide = async (
    kind: 'proposal' | 'pdo-request' | 'dept-budget' | 'escalation',
    id: number,
    decision: 'Approved' | 'Rejected',
  ) => {
    setFeedback(null);
    const key = `${kind}-${id}`;
    try {
      await ceoApi.decideApproval(kind, id, decision, rationaleMap[key] || `${decision} via CEO Executive Approvals Queue`);
      setFeedback({ type: 'ok', text: `Executive decision recorded: ${decision}.` });
      await loadData();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {subView === 'approvals' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Project Proposals Awaiting Executive Sign-Off</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Code</th><th>Proposal</th><th>Submitted By</th><th>Budget</th><th>Status</th><th>Executive Rationale &amp; Decision</th></tr></thead>
                <tbody>
                  {approvals.proposals.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.proposal_code}</strong></td>
                      <td>{p.title}<div className="bgg-muted">{p.department_name}</div></td>
                      <td>{p.submitted_by_name}</td>
                      <td>${Number(p.estimated_budget_usd).toLocaleString()}</td>
                      <td><span className="bgg-badge is-blue">{p.status}</span></td>
                      <td>
                        {p.status === 'Submitted for Approval' ? (
                          <div className="bgg-inline-actions">
                            <input
                              className="bgg-input"
                              placeholder="Directive / rationale..."
                              value={rationaleMap[`proposal-${p.id}`] ?? ''}
                              onChange={(e) => setRationaleMap({ ...rationaleMap, [`proposal-${p.id}`]: e.target.value })}
                            />
                            <button type="button" className="bgg-btn-primary" onClick={() => decide('proposal', p.id, 'Approved')}>Approve &amp; Launch</button>
                            <button type="button" className="bgg-btn-outline" onClick={() => decide('proposal', p.id, 'Rejected')}>Reject</button>
                          </div>
                        ) : (
                          <span>{p.decision_notes || 'Decided'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {approvals.proposals.length === 0 && <tr><td colSpan={6}>No project proposals in queue.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Department Budgets, PDO Resource Requests &amp; Escalations</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Category</th><th>Title</th><th>Origin</th><th>Amount</th><th>Status</th><th>Decision</th></tr></thead>
                <tbody>
                  {approvals.deptBudgetRequests.map((b) => (
                    <tr key={`dept-${b.id}`}>
                      <td>Dept Budget Request</td>
                      <td><strong>{b.title}</strong><div className="bgg-muted">{b.department_name}</div></td>
                      <td>{b.manager_name}</td>
                      <td>${Number(b.amount_usd).toLocaleString()}</td>
                      <td><span className="bgg-badge is-blue">{b.status}</span></td>
                      <td>
                        {String(b.status).startsWith('Pending') ? (
                          <div className="bgg-inline-actions">
                            <button type="button" className="bgg-btn-primary" onClick={() => decide('dept-budget', b.id, 'Approved')}>Approve Budget</button>
                            <button type="button" className="bgg-btn-outline" onClick={() => decide('dept-budget', b.id, 'Rejected')}>Reject</button>
                          </div>
                        ) : 'Decided'}
                      </td>
                    </tr>
                  ))}
                  {approvals.pdoRequests.map((r) => (
                    <tr key={`pdo-${r.id}`}>
                      <td>{r.request_type}</td>
                      <td><strong>{r.title}</strong><div className="bgg-muted">{r.project_name}</div></td>
                      <td>{r.requester_name}</td>
                      <td>${Number(r.amount_usd).toLocaleString()}</td>
                      <td><span className="bgg-badge is-blue">{r.status}</span></td>
                      <td>
                        {r.status === 'Pending Approval' ? (
                          <div className="bgg-inline-actions">
                            <button type="button" className="bgg-btn-primary" onClick={() => decide('pdo-request', r.id, 'Approved')}>Approve</button>
                            <button type="button" className="bgg-btn-outline" onClick={() => decide('pdo-request', r.id, 'Rejected')}>Reject</button>
                          </div>
                        ) : 'Decided'}
                      </td>
                    </tr>
                  ))}
                  {approvals.escalations.map((e) => (
                    <tr key={`esc-${e.id}`}>
                      <td>Manager Escalation</td>
                      <td><strong>{e.subject}</strong><div className="bgg-muted">{e.department_name}</div></td>
                      <td>{e.manager_name}</td>
                      <td>—</td>
                      <td><span className="bgg-badge is-amber">{e.status}</span></td>
                      <td>
                        {e.status !== 'Resolved' && e.status !== 'Closed' ? (
                          <button type="button" className="bgg-btn-primary" onClick={() => decide('escalation', e.id, 'Approved')}>Resolve Escalation</button>
                        ) : 'Resolved'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Executive Audit Decision Log</h3></div>
            <div className="bgg-list-stack">
              {approvals.decisions.map((d) => (
                <div key={d.id} className="bgg-list-item">
                  <div><strong>{d.entity_type} #{d.entity_id} &rarr; {d.decision}</strong><p>{d.rationale}</p></div>
                  <span className="bgg-muted">{d.decided_by_name} &bull; {String(d.created_at).slice(0, 10)}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subView === 'risks' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Company-Wide Critical Operational Issues</h3></div>
            <div className="bgg-list-stack">
              {risks.issues.map((i) => (
                <div key={`iss-${i.id}`} className="bgg-list-item">
                  <div><strong>[{i.priority}] {i.title}</strong><p>{i.department_name} &bull; {i.description}</p></div>
                  <select
                    className="bgg-input bgg-compact-select"
                    value={i.status}
                    onChange={async (e) => {
                      await ceoApi.updateIssueStatus(i.id, e.target.value);
                      setFeedback({ type: 'ok', text: `Risk status updated to ${e.target.value}.` });
                      await loadData();
                      onChanged();
                    }}
                  >
                    <option>Open</option><option>Investigating</option><option>In Progress</option><option>Blocked</option><option>Resolved</option><option>Closed</option>
                  </select>
                </div>
              ))}
              {risks.issues.length === 0 && <p className="bgg-muted">No open operational risks.</p>}
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Department Escalations</h3></div>
            <div className="bgg-list-stack">
              {risks.escalations.map((e) => (
                <div key={`esc-${e.id}`} className="bgg-list-item">
                  <div><strong>{e.subject}</strong><p>{e.department_name} ({e.manager_name}) &bull; {e.details}</p></div>
                  <span className="bgg-badge is-blue">{e.status}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subView === 'announcements' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Publish Company-Wide CEO Announcement</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await ceoApi.postAnnouncement(annForm.title, annForm.content, annForm.priority, annForm.scope);
                setAnnForm({ title: '', content: '', priority: 'High', scope: 'Company' });
                setFeedback({ type: 'ok', text: 'Executive announcement broadcast.' });
                await loadData();
              }}
            >
              <div className="bgg-form-field"><label>Headline</label><input className="bgg-input" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field">
                <label>Audience Scope</label>
                <select className="bgg-input" value={annForm.scope} onChange={(e) => setAnnForm({ ...annForm, scope: e.target.value as 'Company' | 'Notice' | 'News' })}>
                  <option value="Company">Entire Company</option><option value="Notice">Executive Notice</option><option value="News">Corporate News</option>
                </select>
              </div>
              <div className="bgg-form-field">
                <label>Priority</label>
                <select className="bgg-input" value={annForm.priority} onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value as 'Normal' | 'High' })}>
                  <option value="High">High</option><option value="Normal">Normal</option>
                </select>
              </div>
              <div className="bgg-form-field bgg-col-span-2"><label>Executive Message</label><textarea rows={2} value={annForm.content} onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Broadcast Announcement</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Company Broadcast History</h3></div>
            <div className="bgg-list-stack">
              {comm.announcements.map((a) => (
                <div key={a.id} className="bgg-list-item">
                  <div><strong>[{a.scope}] {a.title}</strong><p>{a.body ?? a.content}</p></div>
                  <span className="bgg-badge is-blue">{a.author_name}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subView === 'meetings' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Schedule Executive &amp; Board Meeting</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await ceoApi.scheduleMeeting(mtgForm);
                setMtgForm({ ...mtgForm, title: '', agenda: '', meetingLink: '' });
                setFeedback({ type: 'ok', text: 'Leadership meeting scheduled.' });
                await loadData();
              }}
            >
              <div className="bgg-form-field"><label>Meeting Title</label><input className="bgg-input" value={mtgForm.title} onChange={(e) => setMtgForm({ ...mtgForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Date</label><input className="bgg-input" type="date" value={mtgForm.meetingDate} onChange={(e) => setMtgForm({ ...mtgForm, meetingDate: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Start Time</label><input className="bgg-input" type="time" value={mtgForm.startTime} onChange={(e) => setMtgForm({ ...mtgForm, startTime: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Location</label><input className="bgg-input" value={mtgForm.location} onChange={(e) => setMtgForm({ ...mtgForm, location: e.target.value })} /></div>
              <div className="bgg-form-field"><label>External Meeting Link (Optional)</label><input className="bgg-input" placeholder="https://meet.example.com/..." value={mtgForm.meetingLink} onChange={(e) => setMtgForm({ ...mtgForm, meetingLink: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Agenda</label><input className="bgg-input" value={mtgForm.agenda} onChange={(e) => setMtgForm({ ...mtgForm, agenda: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Schedule Meeting</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Leadership &amp; Board Calendar</h3></div>
            <div className="bgg-list-stack">
              {comm.meetings.map((m) => (
                <div key={m.id} className="bgg-list-item">
                  <div>
                    <strong>{m.title}</strong>
                    <p>{String(m.start_datetime ?? m.meeting_date ?? '').replace('T', ' ')} &bull; {m.organizer_name} &bull; {m.location}</p>
                    {m.agenda && <p>{m.agenda}</p>}
                  </div>
                  <div className="bgg-inline-actions">
                    {m.meeting_link && <a className="bgg-btn-outline" href={m.meeting_link} target="_blank" rel="noreferrer">Open Link</a>}
                    <span className="bgg-badge is-blue">{m.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subView === 'reports' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Executive &amp; Board Reports</h3></div>
          <div className="bgg-grid-3">
            {[
              'Executive Board Summary',
              'Department Comparison Report',
              'Financial Oversight Report',
              'Project Portfolio Report',
              'Strategic OKR Report',
              'Workforce & Attendance Summary',
            ].map((kind) => (
              <div key={kind} className="bgg-subcard">
                <h4>{kind}</h4>
                <div className="bgg-inline-actions">
                  <a className="bgg-btn-outline" href={ceoApi.exportUrl(kind, 'csv')} target="_blank" rel="noreferrer"><Download size={14} /> Excel (CSV)</a>
                  <a className="bgg-btn-outline" href={ceoApi.exportUrl(kind, 'html')} target="_blank" rel="noreferrer"><Download size={14} /> PDF Print</a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {subView === 'notifications' && (
        <section className="bgg-card">
          <div className="bgg-card-header">
            <h3>Executive Alerts</h3>
            <button
              type="button"
              className="bgg-btn-outline"
              onClick={async () => {
                await ceoApi.markNotificationRead('all');
                await loadData();
                onChanged();
              }}
            >
              Mark All as Read
            </button>
          </div>
          <div className="bgg-list-stack">
            {notifications.map((n) => (
              <div key={n.id} className="bgg-list-item">
                <div><strong>{n.title}</strong><p>{n.message}</p></div>
                <div className="bgg-inline-actions">
                  <span className={`bgg-badge ${n.is_read ? '' : 'is-blue'}`}>{n.is_read ? 'Read' : n.type}</span>
                  {!n.is_read && (
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={async () => {
                        await ceoApi.markNotificationRead(n.id);
                        await loadData();
                        onChanged();
                      }}
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
            {notifications.length === 0 && <p className="bgg-muted">No executive alerts.</p>}
          </div>
        </section>
      )}

      {subView === 'profile' && profileData.profile && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Chief Executive Officer Profile</h3></div>
            <div className="bgg-kv-grid">
              <div><span>Full Name</span><strong>{profileData.profile.full_name}</strong></div>
              <div><span>Executive ID</span><strong>{profileData.profile.employee_code}</strong></div>
              <div><span>Designation</span><strong>{profileData.profile.designation}</strong></div>
              <div><span>Work Email</span><strong>{profileData.profile.work_email}</strong></div>
              <div><span>Office Location</span><strong>{profileData.profile.work_location}</strong></div>
              <div><span>Authority</span><strong>Company-Wide Governance &amp; Executive Approvals</strong></div>
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Update Executive Contact &amp; Office Location</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await ceoApi.updateProfile(profEdit);
                setFeedback({ type: 'ok', text: 'Executive profile updated.' });
                await loadData();
                onChanged();
              }}
            >
              <div className="bgg-form-field"><label>Work Location</label><input className="bgg-input" value={profEdit.workLocation} onChange={(e) => setProfEdit({ ...profEdit, workLocation: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Direct Office Phone</label><input className="bgg-input" value={profEdit.phone} onChange={(e) => setProfEdit({ ...profEdit, phone: e.target.value })} /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Save Profile</button></div>
            </form>
          </section>
        </>
      )}

      {subView === 'settings' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header">
              <h3>Executive Theme &amp; Display Preferences</h3>
              <button type="button" className="bgg-btn-primary" onClick={onToggleDark}>
                Switch to {darkMode ? 'Light' : 'Dark'} Executive Theme
              </button>
            </div>
          </section>

          <section className="bgg-two-col">
            <div className="bgg-card">
              <div className="bgg-card-header"><h3>Executive Login History</h3></div>
              <div className="bgg-table-wrap">
                <table className="bgg-table">
                  <thead><tr><th>Email</th><th>IP</th><th>Status</th><th>Timestamp</th></tr></thead>
                  <tbody>
                    {profileData.loginHistory.map((h, idx) => (
                      <tr key={idx}>
                        <td>{h.email}</td><td>{h.ip_address}</td><td><span className="bgg-badge is-green">{h.status}</span></td><td className="bgg-mono-small">{String(h.created_at).slice(0, 16)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bgg-card">
              <div className="bgg-card-header"><h3>My Recent Audit Trail</h3></div>
              <div className="bgg-list-stack">
                {profileData.auditTrail.map((a, idx) => (
                  <div key={idx} className="bgg-list-item">
                    <div><strong>{a.action}</strong><p>{a.entity_type} #{a.entity_id}</p></div>
                    <span className="bgg-mono-small">{String(a.created_at).slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <AccountSecurityPanel />
        </>
      )}
    </div>
  );
};
