import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FilePlus2,
  Flag,
  FolderKanban,
  Target,
} from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';

interface TlWorkManagementModuleProps {
  subView: 'task-assignment' | 'task-monitoring' | 'task-reviews' | 'projects' | 'milestones' | 'goals';
  onChanged?: () => void;
}

export const TlWorkManagementModule: React.FC<TlWorkManagementModuleProps> = ({ subView, onChanged }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [teamInfo, setTeamInfo] = useState<{ teams: any[]; members: any[] }>({ teams: [], members: [] });
  const [tasksData, setTasksData] = useState<{ tasks: any[]; comments: any[]; reviewHistory: any[] }>({
    tasks: [],
    comments: [],
    reviewHistory: [],
  });
  const [projectsData, setProjectsData] = useState<{ projects: any[]; milestones: any[]; members: any[]; discussions: any[] }>({
    projects: [],
    milestones: [],
    members: [],
    discussions: [],
  });
  const [goals, setGoals] = useState<any[]>([]);
  const [projectViewMode, setProjectViewMode] = useState<'dashboard' | 'kanban' | 'timeline'>('dashboard');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Task creation form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskCode, setTaskCode] = useState('');
  const [assigneeId, setAssigneeId] = useState<number>(0);
  const [projectId, setProjectId] = useState<string>('');
  const [priority, setPriority] = useState('High');
  const [startDate, setStartDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [expectedHrs, setExpectedHrs] = useState('8');
  const [deliverables, setDeliverables] = useState('');
  const [attachment, setAttachment] = useState('');
  const [instructions, setInstructions] = useState('');

  // Task review comment per task
  const [reviewComments, setReviewComments] = useState<Record<number, string>>({});

  // Project creation form
  const [prjName, setPrjName] = useState('');
  const [prjDesc, setPrjDesc] = useState('');
  const [prjCode, setPrjCode] = useState('');
  const [prjObjectives, setPrjObjectives] = useState('');
  const [prjStart, setPrjStart] = useState(today);
  const [prjEnd, setPrjEnd] = useState(today);
  const [prjPriority, setPrjPriority] = useState('High');
  const [prjMilestone, setPrjMilestone] = useState('');
  const [prjDeliverables, setPrjDeliverables] = useState('');

  // Milestone add form
  const [msProjectId, setMsProjectId] = useState<number>(0);
  const [msTitle, setMsTitle] = useState('');
  const [msDue, setMsDue] = useState(today);
  const [msDeliv, setMsDeliv] = useState('');

  // Goal creation form
  const [goalCycle, setGoalCycle] = useState<'Quarterly' | 'Annual'>('Quarterly');
  const [goalObj, setGoalObj] = useState('');
  const [goalKr, setGoalKr] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalOwner, setGoalOwner] = useState<number>(0);
  const [goalDeadline, setGoalDeadline] = useState(today);

  const loadAll = async () => {
    try {
      const [tm, tsk, prj, gl] = await Promise.all([
        teamLeaderApi.getTeam(),
        teamLeaderApi.getTasks(),
        teamLeaderApi.getProjects(),
        teamLeaderApi.getGoals(),
      ]);
      setTeamInfo({ teams: tm.teams, members: tm.members });
      setTasksData(tsk);
      setProjectsData(prj);
      setGoals(gl.goals);
      if (tm.members.length > 0) {
        if (!assigneeId) setAssigneeId(tm.members[0].id);
        if (!goalOwner) setGoalOwner(tm.members[0].id);
      }
      if (prj.projects.length > 0 && !msProjectId) {
        setMsProjectId(prj.projects[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadAll();
  }, [subView]);

  if (subView === 'task-assignment') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Task Assignment & Instructions</h2>
            <p className="bgg-muted-text">Assign new deliverables directly to authorized members of your squad.</p>
          </div>
        </div>
        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              await teamLeaderApi.createTask({
                title: taskTitle,
                description: taskDesc,
                taskCode: taskCode || undefined,
                employeeId: assigneeId,
                teamId: teamInfo.teams[0]?.id,
                projectId: projectId ? Number(projectId) : null,
                priority,
                startDate,
                dueDate,
                expectedDurationHours: Number(expectedHrs),
                deliverables,
                attachmentName: attachment,
                instructions,
              });
              setTaskTitle('');
              setTaskDesc('');
              setTaskCode('');
              setDeliverables('');
              setInstructions('');
              setFeedback({ type: 'ok', text: 'Task assigned and employee notified in real time.' });
              await loadAll();
              onChanged?.();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text">
            <FilePlus2 size={18} className="bgg-text-primary" />
            <h3>Create & Assign New Task</h3>
          </div>

          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Task Title
              <input type="text" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Task ID (Optional Auto)
              <input type="text" placeholder="e.g. TASK-510" value={taskCode} onChange={(e) => setTaskCode(e.target.value)} />
            </label>
            <label className="bgg-label">
              Select Employee
              <select value={assigneeId} onChange={(e) => setAssigneeId(Number(e.target.value))}>
                {teamInfo.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.full_name} ({m.employee_code})</option>
                ))}
              </select>
            </label>
          </div>

          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Related Project
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">General Team Operations</option>
                {projectsData.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code}: {p.name}</option>
                ))}
              </select>
            </label>
            <label className="bgg-label">
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </label>
            <label className="bgg-label">
              Expected Duration (Hours)
              <input type="number" min="0.5" step="0.5" value={expectedHrs} onChange={(e) => setExpectedHrs(e.target.value)} required />
            </label>
          </div>

          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Start Date
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Due Date
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Attachment Reference
              <input type="text" placeholder="e.g. spec_v1.pdf" value={attachment} onChange={(e) => setAttachment(e.target.value)} />
            </label>
          </div>

          <label className="bgg-label">
            Task Description
            <textarea rows={2} value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} required />
          </label>
          <div className="bgg-form-grid-2">
            <label className="bgg-label">
              Expected Deliverables
              <input type="text" value={deliverables} onChange={(e) => setDeliverables(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Additional Instructions
              <input type="text" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            </label>
          </div>

          <button type="submit" className="bgg-btn-primary">Assign Task</button>
        </form>
      </div>
    );
  }

  if (subView === 'task-reviews') {
    const reviewQueue = tasksData.tasks.filter((t) =>
      ['Submitted', 'Under Review', 'Rework Required', 'Completed'].includes(t.status),
    );
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Task Submission & Work Review Queue</h2>
            <p className="bgg-muted-text">
              Tasks cannot be marked Completed automatically without explicit Team Leader review of submitted work.
            </p>
          </div>
        </div>
        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="bgg-list-stack">
          {reviewQueue.map((t) => {
            const history = tasksData.reviewHistory.filter((h) => h.task_id === t.id);
            return (
              <section key={t.id} className="bgg-card bgg-form-stack">
                <div className="bgg-card-header">
                  <div className="bgg-inline-icon-text">
                    <ClipboardCheck size={18} className="bgg-text-primary" />
                    <div>
                      <h3>{t.task_code}: {t.title}</h3>
                      <p className="bgg-muted-text">
                        Assigned to {t.employee_name} &bull; Deliverables: {t.expected_deliverables}
                        {t.attachment_name && ` • File: ${t.attachment_name}`}
                      </p>
                    </div>
                  </div>
                  <span className={`bgg-badge ${t.status === 'Completed' ? 'bgg-badge-ok' : 'bgg-badge-high'}`}>
                    {t.status}
                  </span>
                </div>

                {t.status !== 'Completed' && (
                  <>
                    <input
                      type="text"
                      placeholder="Enter review comments, approval notes, or correction instructions..."
                      value={reviewComments[t.id] ?? ''}
                      onChange={(e) => setReviewComments((p) => ({ ...p, [t.id]: e.target.value }))}
                    />
                    <div className="bgg-inline-actions">
                      <button
                        type="button"
                        className="bgg-btn-primary"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            await teamLeaderApi.reviewTask(t.id, 'Approved', reviewComments[t.id] ?? 'Approved');
                            setFeedback({ type: 'ok', text: `${t.task_code} approved and marked Completed.` });
                            await loadAll();
                            onChanged?.();
                          } catch (err) {
                            setFeedback({ type: 'err', text: (err as Error).message });
                          }
                        }}
                      >
                        <CheckCircle2 size={15} /> Approve Work
                      </button>
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            await teamLeaderApi.reviewTask(t.id, 'Under Review', reviewComments[t.id] ?? 'Review started');
                            setFeedback({ type: 'ok', text: `${t.task_code} moved to Under Review.` });
                            await loadAll();
                          } catch (err) {
                            setFeedback({ type: 'err', text: (err as Error).message });
                          }
                        }}
                      >
                        Mark Under Review
                      </button>
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            await teamLeaderApi.reviewTask(t.id, 'Corrections Requested', reviewComments[t.id] ?? '');
                            setFeedback({ type: 'ok', text: `${t.task_code} returned for corrections.` });
                            await loadAll();
                            onChanged?.();
                          } catch (err) {
                            setFeedback({ type: 'err', text: (err as Error).message });
                          }
                        }}
                      >
                        Request Corrections
                      </button>
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            await teamLeaderApi.reviewTask(t.id, 'Rejected', reviewComments[t.id] ?? '');
                            setFeedback({ type: 'ok', text: `${t.task_code} rejected with feedback.` });
                            await loadAll();
                            onChanged?.();
                          } catch (err) {
                            setFeedback({ type: 'err', text: (err as Error).message });
                          }
                        }}
                      >
                        Reject with Reason
                      </button>
                    </div>
                  </>
                )}

                {history.length > 0 && (
                  <div className="bgg-list-stack">
                    <h4>Review & Submission History</h4>
                    {history.map((h) => (
                      <div key={h.id} className="bgg-note-bubble">
                        <strong>{h.decision} by {h.reviewer_name}</strong>
                        <p>{h.comments}</p>
                        <span className="bgg-table-sub">{h.created_at.slice(0, 16).replace('T', ' ')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  if (subView === 'projects' || subView === 'milestones') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>{subView === 'milestones' ? 'Project Milestones & Deliverables' : 'Team Project Management'}</h2>
            <p className="bgg-muted-text">Scoped strictly to your assigned team and department.</p>
          </div>
          <div className="bgg-filter-bar">
            {(['dashboard', 'kanban', 'timeline'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`bgg-filter-pill ${projectViewMode === mode ? 'is-active' : ''}`}
                onClick={() => setProjectViewMode(mode)}
              >
                {mode.toUpperCase()} VIEW
              </button>
            ))}
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        {subView === 'projects' ? (
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await teamLeaderApi.createProject({
                  name: prjName,
                  description: prjDesc,
                  code: prjCode || undefined,
                  objectives: prjObjectives,
                  startDate: prjStart,
                  endDate: prjEnd,
                  priority: prjPriority,
                  memberIds: teamInfo.members.map((m) => m.id),
                  milestoneTitle: prjMilestone,
                  deliverables: prjDeliverables,
                });
                setPrjName('');
                setPrjDesc('');
                setPrjObjectives('');
                setFeedback({ type: 'ok', text: 'Team project created and assigned to squad members.' });
                await loadAll();
                onChanged?.();
              } catch (err) {
                setFeedback({ type: 'err', text: (err as Error).message });
              }
            }}
          >
            <div className="bgg-inline-icon-text">
              <FolderKanban size={18} className="bgg-text-primary" />
              <h3>Create Team Project</h3>
            </div>
            <div className="bgg-form-grid-3">
              <input type="text" placeholder="Project Name" value={prjName} onChange={(e) => setPrjName(e.target.value)} required />
              <input type="text" placeholder="Project Code (Optional)" value={prjCode} onChange={(e) => setPrjCode(e.target.value)} />
              <select value={prjPriority} onChange={(e) => setPrjPriority(e.target.value)}>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div className="bgg-form-grid-3">
              <input type="date" value={prjStart} onChange={(e) => setPrjStart(e.target.value)} required />
              <input type="date" value={prjEnd} onChange={(e) => setPrjEnd(e.target.value)} required />
              <input type="text" placeholder="Initial Milestone Title" value={prjMilestone} onChange={(e) => setPrjMilestone(e.target.value)} />
            </div>
            <input type="text" placeholder="Project Objectives & Deliverables" value={prjObjectives} onChange={(e) => setPrjObjectives(e.target.value)} />
            <textarea rows={2} placeholder="Project Description" value={prjDesc} onChange={(e) => setPrjDesc(e.target.value)} required />
            <input type="text" placeholder="Key Deliverables" value={prjDeliverables} onChange={(e) => setPrjDeliverables(e.target.value)} />
            <button type="submit" className="bgg-btn-primary">Create Project</button>
          </form>
        ) : (
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.addMilestone(msProjectId, {
                title: msTitle,
                dueDate: msDue,
                deliverables: msDeliv,
              });
              setMsTitle('');
              setMsDeliv('');
              setFeedback({ type: 'ok', text: 'Project milestone added.' });
              await loadAll();
            }}
          >
            <div className="bgg-inline-icon-text">
              <Flag size={18} className="bgg-text-primary" />
              <h3>Add Project Milestone</h3>
            </div>
            <div className="bgg-form-grid-3">
              <select value={msProjectId} onChange={(e) => setMsProjectId(Number(e.target.value))}>
                {projectsData.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code}: {p.name}</option>
                ))}
              </select>
              <input type="text" placeholder="Milestone Title" value={msTitle} onChange={(e) => setMsTitle(e.target.value)} required />
              <input type="date" value={msDue} onChange={(e) => setMsDue(e.target.value)} required />
            </div>
            <input type="text" placeholder="Deliverables" value={msDeliv} onChange={(e) => setMsDeliv(e.target.value)} />
            <button type="submit" className="bgg-btn-primary">Add Milestone</button>
          </form>
        )}

        {projectViewMode === 'kanban' ? (
          <section className="bgg-tl-kanban">
            {(['New', 'In Progress', 'Submitted', 'Completed'] as const).map((col) => (
              <div key={col} className="bgg-card bgg-form-stack">
                <h3>{col}</h3>
                {tasksData.tasks
                  .filter((t) => (col === 'New' ? ['New', 'Accepted'].includes(t.status) : t.status === col))
                  .map((t) => (
                    <div key={t.id} className="bgg-note-bubble">
                      <strong>{t.task_code}: {t.title}</strong>
                      <span className="bgg-muted-text">{t.employee_name} &bull; Due {t.due_date}</span>
                    </div>
                  ))}
              </div>
            ))}
          </section>
        ) : (
          <div className="bgg-list-stack">
            {projectsData.projects.map((p) => {
              const pMilestones = projectsData.milestones.filter((m) => m.project_id === p.id);
              return (
                <section key={p.id} className="bgg-card bgg-form-stack">
                  <div className="bgg-card-header">
                    <div>
                      <h3>{p.code}: {p.name}</h3>
                      <p className="bgg-muted-text">{p.description}</p>
                    </div>
                    <span className="bgg-badge bgg-badge-ok">{p.status} ({p.progress_percent}%)</span>
                  </div>
                  <div className="bgg-meta-strip">
                    <span><strong>Timeline:</strong> {p.start_date} &rarr; {p.end_date}</span>
                    <span><strong>Priority:</strong> {p.tl_priority}</span>
                    <span><strong>Objectives:</strong> {p.objectives}</span>
                  </div>
                  <div className="bgg-list-stack">
                    {pMilestones.map((m) => (
                      <div key={m.id} className="bgg-list-row">
                        <span><strong>{m.title}</strong> — {m.deliverables}</span>
                        <span className="bgg-badge">{m.status} (Due {m.due_date})</span>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (subView === 'goals') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Goals & OKR Management</h2>
            <p className="bgg-muted-text">Create Quarterly and Annual objectives, assign owners, and track Key Results.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await teamLeaderApi.createGoal({
              cycle: goalCycle,
              objective: goalObj,
              ownerEmployeeId: goalOwner,
              keyResults: goalKr ? [goalKr] : [],
              targetValue: goalTarget,
              deadline: goalDeadline,
            });
            setGoalObj('');
            setGoalKr('');
            setGoalTarget('');
            setFeedback({ type: 'ok', text: 'Team OKR created.' });
            await loadAll();
          }}
        >
          <div className="bgg-inline-icon-text">
            <Target size={18} className="bgg-text-primary" />
            <h3>Create Team Objective & Key Result</h3>
          </div>
          <div className="bgg-form-grid-3">
            <select value={goalCycle} onChange={(e) => setGoalCycle(e.target.value as any)}>
              <option value="Quarterly">Quarterly</option>
              <option value="Annual">Annual</option>
            </select>
            <select value={goalOwner} onChange={(e) => setGoalOwner(Number(e.target.value))}>
              {teamInfo.members.map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
            <input type="date" value={goalDeadline} onChange={(e) => setGoalDeadline(e.target.value)} required />
          </div>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Objective" value={goalObj} onChange={(e) => setGoalObj(e.target.value)} required />
            <input type="text" placeholder="Key Result" value={goalKr} onChange={(e) => setGoalKr(e.target.value)} required />
            <input type="text" placeholder="Target Metric" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} required />
          </div>
          <button type="submit" className="bgg-btn-primary">Create Team Goal</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Active Team Objectives & OKRs</h3>
          {goals.map((g) => (
            <div key={g.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>[{g.cycle}] {g.objective}</strong>
                <span className="bgg-badge bgg-badge-ok">{g.status} ({g.current_progress}%)</span>
              </div>
              <p className="bgg-muted-text">
                Owner: {g.owner_name ?? 'Team'} &bull; Target: {g.target_value || 'Key Result Milestones'} &bull; Deadline: {g.deadline}
              </p>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={g.current_progress}
                onChange={async (e) => {
                  await teamLeaderApi.updateGoal(g.id, { currentProgress: Number(e.target.value) });
                  await loadAll();
                }}
              />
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
          <h2>Task Monitoring & Progress Control</h2>
          <p className="bgg-muted-text">Monitor real-time employee progress, update priorities, extend deadlines, or cancel eligible tasks.</p>
        </div>
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <Eye size={18} className="bgg-text-primary" />
            <h3>Team Tasks ({tasksData.tasks.length})</h3>
          </div>
        </div>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Assignee</th>
                <th>Priority & Due</th>
                <th>Progress</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasksData.tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.task_code}: {t.title}</strong>
                    <div className="bgg-table-sub">{t.project_name ?? 'General'} &bull; Est: {t.expected_duration_hours ?? 8}h</div>
                  </td>
                  <td>{t.employee_name}</td>
                  <td>
                    <span className={`bgg-badge bgg-badge-${t.priority.toLowerCase()}`}>{t.priority}</span>
                    <div className="bgg-table-sub">Due: {t.due_date}</div>
                  </td>
                  <td>{t.progress_percent}%</td>
                  <td>
                    <span className="bgg-badge">{t.tl_status === 'Cancelled' ? 'Cancelled' : t.status}</span>
                  </td>
                  <td>
                    <div className="bgg-inline-actions">
                      {t.status !== 'Completed' && t.tl_status !== 'Cancelled' && (
                        <>
                          <button
                            type="button"
                            className="bgg-btn-outline"
                            onClick={async () => {
                              const nextDue = new Date(t.due_date);
                              nextDue.setDate(nextDue.getDate() + 3);
                              await teamLeaderApi.updateTask(t.id, {
                                action: 'update',
                                dueDate: nextDue.toISOString().slice(0, 10),
                              });
                              setFeedback({ type: 'ok', text: `${t.task_code} deadline extended by 3 days.` });
                              await loadAll();
                            }}
                          >
                            +3d Deadline
                          </button>
                          <button
                            type="button"
                            className="bgg-btn-outline"
                            onClick={async () => {
                              await teamLeaderApi.updateTask(t.id, { action: 'cancel' });
                              setFeedback({ type: 'ok', text: `${t.task_code} marked Cancelled.` });
                              await loadAll();
                              onChanged?.();
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
