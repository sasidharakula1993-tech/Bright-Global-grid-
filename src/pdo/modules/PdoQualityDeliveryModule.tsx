import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { pdoApi } from '../services/pdoApi';
import type { PdoModuleId } from '../constants/navigation';
import { AccountSecurityPanel } from '../../components/AccountSecurityPanel';

interface Props {
  subView: Exclude<PdoModuleId, 'overview' | 'proposals' | 'planning' | 'projects' | 'milestones' | 'dev-tracking' | 'team-coordination'>;
  onChanged: () => void;
}

export const PdoQualityDeliveryModule: React.FC<Props> = ({ subView, onChanged }) => {
  const [projData, setProjData] = useState<{ projects: any[]; tasks: any[]; discussions: any[] }>({ projects: [], tasks: [], discussions: [] });
  const [quality, setQuality] = useState<{ projects: any[]; qaReviews: any[]; techDocs: any[]; defects: any[]; risks: any[] }>({
    projects: [],
    qaReviews: [],
    techDocs: [],
    defects: [],
    risks: [],
  });
  const [resources, setResources] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);

  const [qaForm, setQaForm] = useState({ projectId: '', deliverableTitle: '', stage: 'Integration QA', checklistSummary: '' });
  const [docForm, setDocForm] = useState({ projectId: '', docType: 'Architecture', title: '', version: 'v1.0', summary: '' });
  const [bugForm, setBugForm] = useState({ projectId: '', title: '', severity: 'Medium', assignedToName: 'Alex Morgan' });
  const [resForm, setResForm] = useState({ projectId: '', requestType: 'Resource Request' as 'Resource Request' | 'Budget Adjustment', title: '', amountUsd: '2500', justification: '' });
  const [msgForm, setMsgForm] = useState({ projectId: '', message: '' });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'deliverables' || subView === 'communication') {
        const res = await pdoApi.getProjects();
        setProjData(res);
        if (res.projects.length > 0 && !msgForm.projectId) {
          setMsgForm((f) => ({ ...f, projectId: String(res.projects[0].id) }));
        }
      } else if (subView === 'tech-docs' || subView === 'qa-testing' || subView === 'bugs' || subView === 'risks') {
        const q = await pdoApi.getQuality();
        setQuality(q);
        const firstId = q.projects[0]?.id ? String(q.projects[0].id) : '';
        if (firstId) {
          setQaForm((f) => ({ ...f, projectId: f.projectId || firstId }));
          setDocForm((f) => ({ ...f, projectId: f.projectId || firstId }));
          setBugForm((f) => ({ ...f, projectId: f.projectId || firstId }));
        }
      } else if (subView === 'resources') {
        const [q, r] = await Promise.all([pdoApi.getQuality(), pdoApi.getResources()]);
        setQuality(q);
        setResources(r.requests);
        if (q.projects[0]?.id && !resForm.projectId) {
          setResForm((f) => ({ ...f, projectId: String(q.projects[0].id) }));
        }
      } else if (subView === 'notifications') {
        setNotifications((await pdoApi.getNotifications()).notifications);
      } else if (subView === 'profile' || subView === 'settings') {
        setProfile((await pdoApi.getProfile()).profile);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    setFeedback(null);
    loadData();
  }, [subView]);

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {subView === 'deliverables' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Deliverables &amp; Task Reviews</h3></div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Code</th><th>Deliverable</th><th>Project</th><th>Assignee</th><th>Status</th><th>Decision</th></tr></thead>
              <tbody>
                {projData.tasks.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.task_code}</strong></td>
                    <td>{t.title}</td>
                    <td>{t.project_name}</td>
                    <td>{t.employee_name}</td>
                    <td><span className="bgg-badge is-blue">{t.status}</span></td>
                    <td>
                      <div className="bgg-inline-actions">
                        <button type="button" className="bgg-btn-primary" onClick={async () => { await pdoApi.reviewTask(t.id, 'Completed', 'Deliverable accepted by PDO'); await loadData(); onChanged(); }}>Approve</button>
                        <button type="button" className="bgg-btn-outline" onClick={async () => { await pdoApi.reviewTask(t.id, 'Rework Required', 'Please address QA edge cases'); await loadData(); onChanged(); }}>Request Correction</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subView === 'qa-testing' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Create Quality &amp; Testing Checklist</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await pdoApi.createQaReview({
                  projectId: Number(qaForm.projectId),
                  deliverableTitle: qaForm.deliverableTitle,
                  stage: qaForm.stage,
                  checklistSummary: qaForm.checklistSummary,
                });
                setQaForm({ ...qaForm, deliverableTitle: '', checklistSummary: '' });
                setFeedback({ type: 'ok', text: 'QA checklist created.' });
                await loadData();
                onChanged();
              }}
            >
              <div className="bgg-form-field">
                <label>Project</label>
                <select className="bgg-input" value={qaForm.projectId} onChange={(e) => setQaForm({ ...qaForm, projectId: e.target.value })}>
                  {quality.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field"><label>Deliverable</label><input className="bgg-input" value={qaForm.deliverableTitle} onChange={(e) => setQaForm({ ...qaForm, deliverableTitle: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>QA Checklist Summary</label><input className="bgg-input" value={qaForm.checklistSummary} onChange={(e) => setQaForm({ ...qaForm, checklistSummary: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Create QA Gate</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Quality &amp; Release Approvals</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Deliverable</th><th>Project</th><th>Stage</th><th>Checklist</th><th>QA Status</th><th>Action</th></tr></thead>
                <tbody>
                  {quality.qaReviews.map((q) => (
                    <tr key={q.id}>
                      <td><strong>{q.deliverable_title}</strong></td>
                      <td>{q.project_name}</td>
                      <td>{q.stage}</td>
                      <td>{q.checklist_summary}</td>
                      <td><span className="bgg-badge is-blue">{q.qa_status}</span></td>
                      <td>
                        <div className="bgg-inline-actions">
                          <button type="button" className="bgg-btn-primary" onClick={async () => { await pdoApi.decideQaReview(q.id, 'QA Approved'); await loadData(); onChanged(); }}>QA Approve</button>
                          <button type="button" className="bgg-btn-outline" onClick={async () => { await pdoApi.decideQaReview(q.id, 'Changes Required'); await loadData(); onChanged(); }}>Require Fixes</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'tech-docs' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Publish Technical Documentation</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await pdoApi.createTechDoc({ ...docForm, projectId: Number(docForm.projectId) });
                setDocForm({ ...docForm, title: '', summary: '' });
                setFeedback({ type: 'ok', text: 'Technical document published.' });
                await loadData();
              }}
            >
              <div className="bgg-form-field">
                <label>Project</label>
                <select className="bgg-input" value={docForm.projectId} onChange={(e) => setDocForm({ ...docForm, projectId: e.target.value })}>
                  {quality.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field">
                <label>Document Type</label>
                <select className="bgg-input" value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}>
                  <option>Architecture</option><option>SRS</option><option>API Spec</option><option>Design Doc</option><option>Release Notes</option>
                </select>
              </div>
              <div className="bgg-form-field"><label>Title</label><input className="bgg-input" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Version</label><input className="bgg-input" value={docForm.version} onChange={(e) => setDocForm({ ...docForm, version: e.target.value })} /></div>
              <div className="bgg-form-field bgg-col-span-2"><label>Summary</label><input className="bgg-input" value={docForm.summary} onChange={(e) => setDocForm({ ...docForm, summary: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Publish Document</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Technical Documentation Repository</h3></div>
            <div className="bgg-list-stack">
              {quality.techDocs.map((d) => (
                <div key={d.id} className="bgg-list-item">
                  <div><strong>[{d.doc_type}] {d.title} ({d.version})</strong><p>{d.project_name} &bull; {d.summary}</p></div>
                  <span className="bgg-badge is-blue">{d.author_name}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subView === 'bugs' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Log Technical Defect / Bug</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await pdoApi.createDefect({ ...bugForm, projectId: Number(bugForm.projectId) });
                setBugForm({ ...bugForm, title: '' });
                setFeedback({ type: 'ok', text: 'Defect logged.' });
                await loadData();
                onChanged();
              }}
            >
              <div className="bgg-form-field">
                <label>Project</label>
                <select className="bgg-input" value={bugForm.projectId} onChange={(e) => setBugForm({ ...bugForm, projectId: e.target.value })}>
                  {quality.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field"><label>Defect Title</label><input className="bgg-input" value={bugForm.title} onChange={(e) => setBugForm({ ...bugForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field">
                <label>Severity</label>
                <select className="bgg-input" value={bugForm.severity} onChange={(e) => setBugForm({ ...bugForm, severity: e.target.value })}>
                  <option>Low</option><option>Medium</option><option>High</option><option>Critical</option>
                </select>
              </div>
              <div className="bgg-form-field"><label>Assigned To</label><input className="bgg-input" value={bugForm.assignedToName} onChange={(e) => setBugForm({ ...bugForm, assignedToName: e.target.value })} /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Log Defect</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Bug &amp; Issue Tracker</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Code</th><th>Issue</th><th>Project</th><th>Severity</th><th>Status</th><th>Update</th></tr></thead>
                <tbody>
                  {quality.defects.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.defect_code}</strong></td>
                      <td>{b.title}</td>
                      <td>{b.project_name}</td>
                      <td><span className="bgg-badge is-amber">{b.severity}</span></td>
                      <td><span className="bgg-badge is-blue">{b.status}</span></td>
                      <td>
                        <select className="bgg-input" value={b.status} onChange={async (e) => { await pdoApi.updateDefect(b.id, e.target.value); await loadData(); onChanged(); }}>
                          <option>Open</option><option>In Progress</option><option>Fixed</option><option>Verified</option><option>Closed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'risks' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Project Risks &amp; Delivery Blockers</h3></div>
          <div className="bgg-list-stack">
            {quality.risks.map((r) => (
              <div key={r.id} className="bgg-list-item">
                <div><strong>[{r.priority}] {r.title}</strong><p>{r.project_name || 'Cross-Project'} &bull; {r.description}</p></div>
                <span className="bgg-badge is-amber">{r.status}</span>
              </div>
            ))}
            {quality.risks.length === 0 && <p className="bgg-muted">No open project risks or blockers.</p>}
          </div>
        </section>
      )}

      {subView === 'resources' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Submit Resource or Budget Request (Routed to Finance/CEO Approval)</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await pdoApi.createBudgetRequest({ ...resForm, projectId: Number(resForm.projectId), amountUsd: Number(resForm.amountUsd) });
                setResForm({ ...resForm, title: '', justification: '' });
                setFeedback({ type: 'ok', text: 'Resource request submitted for authorized approval.' });
                await loadData();
                onChanged();
              }}
            >
              <div className="bgg-form-field">
                <label>Project</label>
                <select className="bgg-input" value={resForm.projectId} onChange={(e) => setResForm({ ...resForm, projectId: e.target.value })}>
                  {quality.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field">
                <label>Request Type</label>
                <select className="bgg-input" value={resForm.requestType} onChange={(e) => setResForm({ ...resForm, requestType: e.target.value as 'Resource Request' | 'Budget Adjustment' })}>
                  <option>Resource Request</option><option>Budget Adjustment</option>
                </select>
              </div>
              <div className="bgg-form-field"><label>Title</label><input className="bgg-input" value={resForm.title} onChange={(e) => setResForm({ ...resForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Amount ($)</label><input className="bgg-input" type="number" value={resForm.amountUsd} onChange={(e) => setResForm({ ...resForm, amountUsd: e.target.value })} /></div>
              <div className="bgg-form-field bgg-col-span-2"><label>Justification</label><input className="bgg-input" value={resForm.justification} onChange={(e) => setResForm({ ...resForm, justification: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Submit Request</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>My Project Resource Requests</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Project</th><th>Type</th><th>Title</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {resources.map((r) => (
                    <tr key={r.id}>
                      <td>{r.project_name}</td><td>{r.request_type}</td><td>{r.title}</td><td>${Number(r.amount_usd).toLocaleString()}</td><td><span className="bgg-badge is-blue">{r.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'communication' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Post Project Technical Update</h3></div>
            <form
              className="bgg-inline-form"
              onSubmit={async (e) => {
                e.preventDefault();
                await pdoApi.postDiscussion(Number(msgForm.projectId), msgForm.message);
                setMsgForm({ ...msgForm, message: '' });
                setFeedback({ type: 'ok', text: 'Project update posted.' });
                await loadData();
              }}
            >
              <select className="bgg-input" value={msgForm.projectId} onChange={(e) => setMsgForm({ ...msgForm, projectId: e.target.value })}>
                {projData.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="bgg-input" placeholder="Share development status or blocker..." value={msgForm.message} onChange={(e) => setMsgForm({ ...msgForm, message: e.target.value })} required />
              <button type="submit" className="bgg-btn-primary">Post Update</button>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Project Discussion Log</h3></div>
            <div className="bgg-list-stack">
              {projData.discussions.map((d) => (
                <div key={d.id} className="bgg-list-item">
                  <div><strong>{d.author_name} ({d.project_name})</strong><p>{d.message}</p></div>
                  <span className="bgg-muted">{d.created_at.slice(0, 10)}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {subView === 'reports' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Project Delivery &amp; QA Reports</h3></div>
          <div className="bgg-grid-3">
            {['Project Progress Report', 'Milestone Completion Report', 'Defect & QA Summary Report', 'Resource Request Summary'].map((kind) => (
              <div key={kind} className="bgg-subcard">
                <h4>{kind}</h4>
                <div className="bgg-inline-actions">
                  <a className="bgg-btn-outline" href={pdoApi.exportUrl(kind, 'csv')} target="_blank" rel="noreferrer"><Download size={14} /> Excel (CSV)</a>
                  <a className="bgg-btn-outline" href={pdoApi.exportUrl(kind, 'html')} target="_blank" rel="noreferrer"><Download size={14} /> PDF Print</a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {subView === 'notifications' && (
        <section className="bgg-card">
          <div className="bgg-card-header">
            <h3>PDO Notifications</h3>
            <button
              type="button"
              className="bgg-btn-outline"
              onClick={async () => {
                await pdoApi.markNotificationRead('all');
                await loadData();
                onChanged();
              }}
            >
              Mark All Read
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
                        await pdoApi.markNotificationRead(n.id);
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
            {notifications.length === 0 && <p className="bgg-muted">No PDO notifications.</p>}
          </div>
        </section>
      )}

      {(subView === 'profile' || subView === 'settings') && profile && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>{subView === 'profile' ? 'PDO Profile' : 'PDO Portal Security Settings'}</h3></div>
            <div className="bgg-kv-grid">
              <div><span>Full Name</span><strong>{profile.full_name}</strong></div>
              <div><span>PDO ID</span><strong>{profile.employee_code}</strong></div>
              <div><span>Designation</span><strong>{profile.designation}</strong></div>
              <div><span>Department</span><strong>{profile.department_name}</strong></div>
              <div><span>Work Email</span><strong>{profile.work_email}</strong></div>
              <div><span>Access Scope</span><strong>Assigned Development Projects Only</strong></div>
            </div>
          </section>
          {subView === 'settings' && <AccountSecurityPanel />}
        </>
      )}
    </div>
  );
};
