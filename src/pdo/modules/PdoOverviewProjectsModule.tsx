import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ClipboardList,
  Compass,
  Flag,
  FolderKanban,
  GitBranch,
  PackageSearch,
} from 'lucide-react';
import { pdoApi } from '../services/pdoApi';
import type { PdoModuleId } from '../constants/navigation';

interface Props {
  subView: 'overview' | 'proposals' | 'planning' | 'projects' | 'milestones' | 'dev-tracking' | 'team-coordination';
  overviewData: Record<string, any> | null;
  onNavigate: (id: PdoModuleId) => void;
  onChanged: () => void;
}

export const PdoOverviewProjectsModule: React.FC<Props> = ({
  subView,
  overviewData,
  onNavigate,
  onChanged,
}) => {
  const [propData, setPropData] = useState<{ proposals: any[]; departments: any[] }>({ proposals: [], departments: [] });
  const [projData, setProjData] = useState<{
    projects: any[];
    milestones: any[];
    members: any[];
    tasks: any[];
    discussions: any[];
  }>({ projects: [], milestones: [], members: [], tasks: [], discussions: [] });

  const [propForm, setPropForm] = useState({
    title: '',
    departmentId: '1',
    objectives: '',
    scope: '',
    deliverablesSummary: '',
    dependenciesNote: '',
    estimatedBudgetUsd: '25000',
    startDate: '2027-01-10',
    targetEndDate: '2027-03-31',
    submitNow: true,
  });

  const [msForm, setMsForm] = useState({ projectId: '', title: '', dueDate: '2027-02-15', deliverables: '' });
  const [taskForm, setTaskForm] = useState({ projectId: '', employeeId: '', title: '', description: '', dueDate: '2027-02-01', priority: 'High' });
  const [progMap, setProgMap] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'proposals' || subView === 'planning') {
        const res = await pdoApi.getProposals();
        setPropData(res);
        if (res.departments.length > 0 && propForm.departmentId === '1') {
          setPropForm((f) => ({ ...f, departmentId: String(res.departments[0].id) }));
        }
      }
      if (subView !== 'overview' && subView !== 'proposals') {
        const res = await pdoApi.getProjects();
        setProjData(res);
        if (res.projects.length > 0) {
          setMsForm((f) => ({ ...f, projectId: f.projectId || String(res.projects[0].id) }));
          setTaskForm((f) => ({ ...f, projectId: f.projectId || String(res.projects[0].id) }));
        }
        if (res.members.length > 0) {
          setTaskForm((f) => ({ ...f, employeeId: f.employeeId || String(res.members[0].employee_id) }));
        }
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    setFeedback(null);
    loadData();
  }, [subView]);

  if (subView === 'overview' && overviewData) {
    const { profile, summaryCards, projects, upcomingMilestones } = overviewData;
    const cards: Array<{ label: string; value: number; icon: React.ComponentType<{ size?: number }>; target: PdoModuleId; accent?: boolean }> = [
      { label: 'Total Assigned Projects', value: summaryCards.totalAssignedProjects, icon: FolderKanban, target: 'projects', accent: true },
      { label: 'Active Projects', value: summaryCards.activeProjects, icon: Compass, target: 'projects' },
      { label: 'Projects in Planning', value: summaryCards.inPlanning, icon: Compass, target: 'planning' },
      { label: 'Under Development', value: summaryCards.underDevelopment, icon: GitBranch, target: 'dev-tracking' },
      { label: 'Completed Projects', value: summaryCards.completedProjects, icon: CheckCircle2, target: 'projects' },
      { label: 'Delayed Projects', value: summaryCards.delayedProjects, icon: AlertTriangle, target: 'risks' },
      { label: 'Upcoming Milestones', value: summaryCards.upcomingMilestones, icon: Flag, target: 'milestones' },
      { label: 'Pending Deliverables', value: summaryCards.pendingDeliverables, icon: ClipboardList, target: 'deliverables' },
      { label: 'Open Technical Issues', value: summaryCards.openTechnicalIssues, icon: Bug, target: 'bugs' },
      { label: 'Project Review Requests', value: summaryCards.projectReviewRequests, icon: CheckCircle2, target: 'qa-testing' },
      { label: 'Resource Requests', value: summaryCards.resourceRequests, icon: PackageSearch, target: 'resources' },
      { label: 'QA Approved Deliverables', value: summaryCards.qaApprovedCount, icon: CheckCircle2, target: 'qa-testing' },
    ];

    return (
      <div className="bgg-module-stack">
        <section className="bgg-welcome-banner">
          <div className="bgg-welcome-main">
            <div className="bgg-welcome-badge"><span>BRIGHT GRID GLOBAL &bull; PROJECT DEVELOPMENT OFFICE (PDO)</span></div>
            <h2>Welcome, {profile?.full_name}</h2>
            <p className="bgg-welcome-meta">
              <span><strong>PDO ID:</strong> {profile?.employee_code}</span>
              <span>&bull;</span>
              <span><strong>Designation:</strong> {profile?.designation}</span>
              <span>&bull;</span>
              <span><strong>Date:</strong> {profile?.currentDate}</span>
            </p>
          </div>
          <div className="bgg-inline-actions">
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('proposals')}>New Proposal</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('milestones')}>Milestones</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('qa-testing')}>QA Gate</button>
          </div>
        </section>

        <section className="bgg-kpi-grid" aria-label="PDO Portfolio Metrics">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button key={c.label} type="button" className={`bgg-kpi-card ${c.accent ? 'is-accent' : ''}`} onClick={() => onNavigate(c.target)}>
                <div className="bgg-kpi-top">
                  <span className="bgg-kpi-label">{c.label}</span>
                  <span className="bgg-kpi-icon"><Icon size={18} /></span>
                </div>
                <strong className="bgg-kpi-value">{c.value}</strong>
              </button>
            );
          })}
        </section>

        <section className="bgg-two-col">
          <div className="bgg-card">
            <div className="bgg-card-header"><h3>Assigned Project Delivery Timeline</h3></div>
            <div className="bgg-progress-list">
              {(projects ?? []).map((p: any) => (
                <div key={p.id} className="bgg-progress-row">
                  <div className="bgg-progress-head">
                    <strong>{p.code}: {p.name}</strong>
                    <span>{p.progress_percent}% &bull; Due {p.end_date}</span>
                  </div>
                  <div className="bgg-progress-track">
                    <div className="bgg-progress-fill" style={{ width: `${p.progress_percent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bgg-card">
            <div className="bgg-card-header"><h3>Upcoming Assigned Milestones</h3></div>
            <div className="bgg-list-stack">
              {(upcomingMilestones ?? []).map((m: any) => (
                <div key={m.id} className="bgg-list-item">
                  <div><strong>{m.title}</strong><p>{m.project_name} &bull; Due {m.due_date}</p></div>
                  <span className="bgg-badge is-blue">{m.status}</span>
                </div>
              ))}
              {(!upcomingMilestones || upcomingMilestones.length === 0) && <p className="bgg-muted">No pending milestones.</p>}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {(subView === 'proposals' || subView === 'planning') && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>{subView === 'proposals' ? 'Create Project Proposal' : 'Project Planning & Schedule Blueprint'}</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                try {
                  await pdoApi.createProposal({
                    ...propForm,
                    departmentId: Number(propForm.departmentId),
                    estimatedBudgetUsd: Number(propForm.estimatedBudgetUsd),
                  });
                  setPropForm({ ...propForm, title: '', objectives: '', scope: '', deliverablesSummary: '', dependenciesNote: '' });
                  setFeedback({ type: 'ok', text: 'Project proposal saved.' });
                  await loadData();
                  onChanged();
                } catch (err) {
                  setFeedback({ type: 'err', text: (err as Error).message });
                }
              }}
            >
              <div className="bgg-form-field"><label>Proposal Title</label><input className="bgg-input" value={propForm.title} onChange={(e) => setPropForm({ ...propForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field">
                <label>Department</label>
                <select className="bgg-input" value={propForm.departmentId} onChange={(e) => setPropForm({ ...propForm, departmentId: e.target.value })}>
                  {propData.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field"><label>Objectives</label><input className="bgg-input" value={propForm.objectives} onChange={(e) => setPropForm({ ...propForm, objectives: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Scope &amp; Deliverables</label><input className="bgg-input" value={propForm.scope} onChange={(e) => setPropForm({ ...propForm, scope: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Dependencies</label><input className="bgg-input" value={propForm.dependenciesNote} onChange={(e) => setPropForm({ ...propForm, dependenciesNote: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Estimated Budget ($)</label><input className="bgg-input" type="number" value={propForm.estimatedBudgetUsd} onChange={(e) => setPropForm({ ...propForm, estimatedBudgetUsd: e.target.value })} /></div>
              <div className="bgg-form-field"><label>Start Date</label><input className="bgg-input" type="date" value={propForm.startDate} onChange={(e) => setPropForm({ ...propForm, startDate: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Target Completion</label><input className="bgg-input" type="date" value={propForm.targetEndDate} onChange={(e) => setPropForm({ ...propForm, targetEndDate: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Submit Proposal for Approval</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Project Proposals &amp; Approval Status</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Code</th><th>Title</th><th>Dept</th><th>Budget</th><th>Window</th><th>Status</th></tr></thead>
                <tbody>
                  {propData.proposals.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.proposal_code}</strong></td>
                      <td>{p.title}</td>
                      <td>{p.department_name}</td>
                      <td>${Number(p.estimated_budget_usd).toLocaleString()}</td>
                      <td>{p.start_date} &rarr; {p.target_end_date}</td>
                      <td><span className="bgg-badge is-blue">{p.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {(subView === 'projects' || subView === 'dev-tracking') && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>{subView === 'projects' ? 'Assigned Active Projects' : 'Development Progress & Phase Tracking'}</h3></div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Code</th><th>Project Name</th><th>Manager</th><th>Timeline</th><th>Progress</th><th>Status</th><th>Update Progress</th></tr></thead>
              <tbody>
                {projData.projects.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.code}</strong></td>
                    <td>{p.name}<div className="bgg-muted">{p.department_name}</div></td>
                    <td>{p.manager_name}</td>
                    <td>{p.start_date} &rarr; {p.end_date}</td>
                    <td><strong>{p.progress_percent}%</strong></td>
                    <td><span className="bgg-badge is-blue">{p.status}</span></td>
                    <td>
                      <div className="bgg-inline-actions">
                        <input
                          className="bgg-input"
                          type="number"
                          min="0"
                          max="100"
                          value={progMap[p.id] ?? String(p.progress_percent)}
                          onChange={(e) => setProgMap({ ...progMap, [p.id]: e.target.value })}
                        />
                        <button
                          type="button"
                          className="bgg-btn-primary"
                          onClick={async () => {
                            await pdoApi.updateProject(p.id, { progressPercent: Number(progMap[p.id] ?? p.progress_percent) });
                            setFeedback({ type: 'ok', text: `Updated ${p.code} progress.` });
                            await loadData();
                            onChanged();
                          }}
                        >
                          Save
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subView === 'milestones' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Define Assigned Project Milestone</h3></div>
            <form
              className="bgg-form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await pdoApi.createMilestone({
                    projectId: Number(msForm.projectId),
                    title: msForm.title,
                    dueDate: msForm.dueDate,
                    deliverables: msForm.deliverables,
                  });
                  setMsForm({ ...msForm, title: '', deliverables: '' });
                  setFeedback({ type: 'ok', text: 'Milestone added.' });
                  await loadData();
                  onChanged();
                } catch (err) {
                  setFeedback({ type: 'err', text: (err as Error).message });
                }
              }}
            >
              <div className="bgg-form-field">
                <label>Assigned Project</label>
                <select className="bgg-input" value={msForm.projectId} onChange={(e) => setMsForm({ ...msForm, projectId: e.target.value })}>
                  {projData.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="bgg-form-field"><label>Milestone Title</label><input className="bgg-input" value={msForm.title} onChange={(e) => setMsForm({ ...msForm, title: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Due Date</label><input className="bgg-input" type="date" value={msForm.dueDate} onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })} required /></div>
              <div className="bgg-form-field"><label>Deliverables</label><input className="bgg-input" value={msForm.deliverables} onChange={(e) => setMsForm({ ...msForm, deliverables: e.target.value })} required /></div>
              <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Create Milestone</button></div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Project Milestones</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Milestone</th><th>Project</th><th>Due Date</th><th>Deliverables</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {projData.milestones.map((m) => (
                    <tr key={m.id}>
                      <td><strong>{m.title}</strong></td>
                      <td>{m.project_name}</td>
                      <td>{m.due_date}</td>
                      <td>{m.deliverables}</td>
                      <td><span className="bgg-badge is-blue">{m.status}</span></td>
                      <td>
                        {m.status !== 'Completed' && (
                          <button type="button" className="bgg-btn-outline" onClick={async () => { await pdoApi.updateMilestone(m.id, 'Completed'); await loadData(); onChanged(); }}>
                            Mark Completed
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'dev-tracking' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Assign Development Task</h3></div>
          <form
            className="bgg-form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await pdoApi.createTask({
                  projectId: Number(taskForm.projectId),
                  employeeId: Number(taskForm.employeeId),
                  title: taskForm.title,
                  description: taskForm.description,
                  dueDate: taskForm.dueDate,
                  priority: taskForm.priority,
                });
                setTaskForm({ ...taskForm, title: '', description: '' });
                setFeedback({ type: 'ok', text: 'Development task assigned.' });
                await loadData();
              } catch (err) {
                setFeedback({ type: 'err', text: (err as Error).message });
              }
            }}
          >
            <div className="bgg-form-field">
              <label>Project</label>
              <select className="bgg-input" value={taskForm.projectId} onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}>
                {projData.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="bgg-form-field">
              <label>Project Team Assignee</label>
              <select className="bgg-input" value={taskForm.employeeId} onChange={(e) => setTaskForm({ ...taskForm, employeeId: e.target.value })}>
                {projData.members.map((m) => <option key={`${m.project_id}-${m.employee_id}`} value={m.employee_id}>{m.full_name} ({m.role_in_project})</option>)}
              </select>
            </div>
            <div className="bgg-form-field"><label>Task Title</label><input className="bgg-input" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} required /></div>
            <div className="bgg-form-field"><label>Due Date</label><input className="bgg-input" type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} required /></div>
            <div className="bgg-form-actions"><button type="submit" className="bgg-btn-primary">Assign Development Task</button></div>
          </form>
        </section>
      )}

      {subView === 'team-coordination' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Assigned Project Teams &amp; Responsibilities</h3></div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Project</th><th>Member</th><th>Role</th><th>Responsibilities</th><th>Joined</th></tr></thead>
              <tbody>
                {projData.members.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.project_name}</strong></td>
                    <td>{m.full_name} ({m.employee_code})</td>
                    <td>{m.role_in_project}</td>
                    <td>{m.responsibilities}</td>
                    <td>{m.joined_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
