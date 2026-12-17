import React, { useEffect, useState } from 'react';
import { CheckSquare, FolderKanban, History } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrProjectsTasksModuleProps {
  subView: 'projects' | 'tasks';
  onChanged?: () => void;
}

export const MgrProjectsTasksModule: React.FC<MgrProjectsTasksModuleProps> = ({ subView, onChanged }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [projectsData, setProjectsData] = useState<{
    projects: any[];
    milestones: any[];
    members: any[];
    risks: any[];
    canCreateProjects: boolean;
  }>({ projects: [], milestones: [], members: [], risks: [], canCreateProjects: true });
  const [tasksData, setTasksData] = useState<{ tasks: any[]; activity: any[] }>({ tasks: [], activity: [] });
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [confirmClosePrj, setConfirmClosePrj] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Project state
  const [prjName, setPrjName] = useState('');
  const [prjDesc, setPrjDesc] = useState('');
  const [prjObj, setPrjObj] = useState('');
  const [prjStart, setPrjStart] = useState(today);
  const [prjEnd, setPrjEnd] = useState(today);
  const [prjPrio, setPrjPrio] = useState('High');
  const [prjStatus, setPrjStatus] = useState('Planning');
  const [prjMilestone, setPrjMilestone] = useState('');

  // Create Task state
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tEmpId, setTEmpId] = useState<number>(0);
  const [tPrjId, setTPrjId] = useState<string>('');
  const [tPriority, setTPriority] = useState('High');
  const [tDue, setTDue] = useState(today);
  const [tDeliv, setTDeliv] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('All');

  const loadData = async () => {
    try {
      const [pr, tk, em] = await Promise.all([
        managerApi.getProjects(),
        managerApi.getTasks(),
        managerApi.getEmployees(),
      ]);
      setProjectsData(pr);
      setTasksData(tk);
      setEmployees(em.employees);
      if (em.employees.length > 0 && !tEmpId) {
        setTEmpId(em.employees[0].id);
      }
      if (tk.tasks.length > 0 && !selectedTaskId) {
        setSelectedTaskId(tk.tasks[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'projects') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Department Project Management</h2>
            <p className="bgg-muted-text">Manage assigned department projects, milestones, risks, and controlled project closure.</p>
          </div>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        {confirmClosePrj && (
          <div className="bgg-card bgg-highlight-box" role="dialog" aria-label="Confirm Project Closure">
            <h4>Confirm Project Closure: {confirmClosePrj.code} — {confirmClosePrj.name}</h4>
            <p className="bgg-muted-text">Closing this project marks progress 100% and records an executive closure audit entry.</p>
            <div className="bgg-inline-actions">
              <button
                type="button"
                className="bgg-btn-primary"
                onClick={async () => {
                  await managerApi.updateProject(confirmClosePrj.id, { status: 'Completed' });
                  setConfirmClosePrj(null);
                  setFeedback({ type: 'ok', text: `Project ${confirmClosePrj.code} closed cleanly.` });
                  await loadData();
                  onChanged?.();
                }}
              >
                Confirm Close Project
              </button>
              <button type="button" className="bgg-btn-outline" onClick={() => setConfirmClosePrj(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {projectsData.canCreateProjects && (
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await managerApi.createProject({
                name: prjName,
                description: prjDesc,
                objectives: prjObj,
                startDate: prjStart,
                endDate: prjEnd,
                priority: prjPrio,
                status: prjStatus,
                milestoneTitle: prjMilestone,
              });
              setPrjName('');
              setPrjDesc('');
              setPrjObj('');
              setPrjMilestone('');
              setFeedback({ type: 'ok', text: 'Department project created.' });
              await loadData();
              onChanged?.();
            }}
          >
            <div className="bgg-inline-icon-text">
              <FolderKanban size={18} className="bgg-text-primary" />
              <h3>Create Department Project</h3>
            </div>
            <div className="bgg-form-grid-3">
              <input type="text" placeholder="Project Name" value={prjName} onChange={(e) => setPrjName(e.target.value)} required />
              <select value={prjPrio} onChange={(e) => setPrjPrio(e.target.value)}>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
              <select value={prjStatus} onChange={(e) => setPrjStatus(e.target.value)}>
                <option value="Planning">Planning</option>
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="On Hold">On Hold</option>
                <option value="Under Review">Under Review</option>
              </select>
            </div>
            <div className="bgg-form-grid-3">
              <input type="date" value={prjStart} onChange={(e) => setPrjStart(e.target.value)} required />
              <input type="date" value={prjEnd} onChange={(e) => setPrjEnd(e.target.value)} required />
              <input type="text" placeholder="Initial Milestone" value={prjMilestone} onChange={(e) => setPrjMilestone(e.target.value)} />
            </div>
            <input type="text" placeholder="Project Objectives" value={prjObj} onChange={(e) => setPrjObj(e.target.value)} />
            <textarea rows={2} placeholder="Project Description" value={prjDesc} onChange={(e) => setPrjDesc(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Create Project</button>
          </form>
        )}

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
                  <div className="bgg-inline-actions">
                    <span className="bgg-badge bgg-badge-ok">{p.status} ({p.progress_percent}%)</span>
                    {p.status !== 'Completed' && (
                      <button type="button" className="bgg-btn-outline" onClick={() => setConfirmClosePrj(p)}>
                        Close Project
                      </button>
                    )}
                  </div>
                </div>
                <div className="bgg-meta-strip">
                  <span><strong>Team Lead:</strong> {p.team_leader_name ?? 'Unassigned'}</span>
                  <span><strong>Timeline:</strong> {p.start_date} &rarr; {p.end_date}</span>
                  <span><strong>Milestones:</strong> {pMilestones.length}</span>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  const filteredTasks = tasksData.tasks.filter(
    (t) => taskStatusFilter === 'All' || t.status === taskStatusFilter,
  );
  const selectedTask = filteredTasks.find((t) => t.id === selectedTaskId) ?? filteredTasks[0];
  const selectedActivity = tasksData.activity.filter((a) => a.task_id === selectedTask?.id);

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Department Task Management & Activity Audit</h2>
          <p className="bgg-muted-text">Assign tasks to authorized team leaders/employees, review deliverables, and trace task history.</p>
        </div>
        <div className="bgg-filter-bar">
          {['All', 'New', 'In Progress', 'Submitted', 'Under Review', 'Completed', 'Rework Required', 'Overdue'].map((st) => (
            <button
              key={st}
              type="button"
              className={`bgg-filter-pill ${taskStatusFilter === st ? 'is-active' : ''}`}
              onClick={() => setTaskStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>
      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

      <form
        className="bgg-card bgg-form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await managerApi.createTask({
            title: tTitle,
            description: tDesc,
            employeeId: tEmpId,
            projectId: tPrjId ? Number(tPrjId) : null,
            priority: tPriority,
            dueDate: tDue,
            deliverables: tDeliv,
          });
          setTTitle('');
          setTDesc('');
          setTDeliv('');
          setFeedback({ type: 'ok', text: 'Task created, assigned, and logged in activity history.' });
          await loadData();
          onChanged?.();
        }}
      >
        <div className="bgg-inline-icon-text">
          <CheckSquare size={18} className="bgg-text-primary" />
          <h3>Create & Assign Department Task</h3>
        </div>
        <div className="bgg-form-grid-3">
          <input type="text" placeholder="Task Title" value={tTitle} onChange={(e) => setTTitle(e.target.value)} required />
          <select value={tEmpId} onChange={(e) => setTEmpId(Number(e.target.value))}>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.system_role})</option>)}
          </select>
          <select value={tPrjId} onChange={(e) => setTPrjId(e.target.value)}>
            <option value="">General Department Work</option>
            {projectsData.projects.map((p) => <option key={p.id} value={p.id}>{p.code}: {p.name}</option>)}
          </select>
        </div>
        <div className="bgg-form-grid-3">
          <select value={tPriority} onChange={(e) => setTPriority(e.target.value)}>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>
          <input type="date" value={tDue} onChange={(e) => setTDue(e.target.value)} required />
          <input type="text" placeholder="Expected Deliverables" value={tDeliv} onChange={(e) => setTDeliv(e.target.value)} required />
        </div>
        <input type="text" placeholder="Task Description" value={tDesc} onChange={(e) => setTDesc(e.target.value)} required />
        <button type="submit" className="bgg-btn-primary">Create & Assign Task</button>
      </form>

      <div className="bgg-two-col">
        <section className="bgg-card bgg-form-stack">
          <h3>Department Tasks ({filteredTasks.length})</h3>
          {filteredTasks.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`bgg-selectable-row ${selectedTask?.id === t.id ? 'is-selected' : ''}`}
              onClick={() => setSelectedTaskId(t.id)}
            >
              <div>
                <strong>{t.task_code}: {t.title}</strong>
                <p className="bgg-muted-text">{t.employee_name} &bull; {t.priority} &bull; Due {t.due_date}</p>
              </div>
              <span className="bgg-badge">{t.status} ({t.progress_percent}%)</span>
            </button>
          ))}
        </section>

        {selectedTask && (
          <section className="bgg-card bgg-form-stack">
            <h3>{selectedTask.task_code}: {selectedTask.title}</h3>
            <p className="bgg-muted-text">{selectedTask.description}</p>
            <div className="bgg-inline-actions">
              <button
                type="button"
                className="bgg-btn-primary"
                onClick={async () => {
                  await managerApi.updateTask(selectedTask.id, { action: 'approve', comments: 'Approved by Manager' });
                  setFeedback({ type: 'ok', text: `${selectedTask.task_code} approved.` });
                  await loadData();
                  onChanged?.();
                }}
              >
                Approve Completed Work
              </button>
              <button
                type="button"
                className="bgg-btn-outline"
                onClick={async () => {
                  await managerApi.updateTask(selectedTask.id, {
                    action: 'request_corrections',
                    comments: 'Manager requested corrections',
                  });
                  setFeedback({ type: 'ok', text: `${selectedTask.task_code} returned for corrections.` });
                  await loadData();
                }}
              >
                Request Corrections
              </button>
            </div>
            <div className="bgg-inline-icon-text" style={{ marginTop: 8 }}>
              <History size={16} className="bgg-text-primary" />
              <h4>Task Activity History</h4>
            </div>
            {selectedActivity.map((act) => (
              <div key={act.id} className="bgg-note-bubble">
                <strong>{act.action} — {act.actor_name}</strong>
                <p className="bgg-muted-text">{act.details}</p>
                <span className="bgg-table-sub">{act.created_at.slice(0, 16).replace('T', ' ')}</span>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
};
