import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FileBarChart,
  FolderKanban,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { employeeApi } from '../services/employeeApi';

interface TasksProjectsModuleProps {
  subView: 'tasks' | 'projects' | 'work-reports';
  onChanged?: () => void;
}

const TASK_STATUSES = [
  'All',
  'New',
  'Accepted',
  'In Progress',
  'On Hold',
  'Submitted',
  'Under Review',
  'Completed',
  'Rework Required',
  'Overdue',
];

export const TasksProjectsModule: React.FC<TasksProjectsModuleProps> = ({ subView, onChanged }) => {
  const [statusFilter, setStatusFilter] = useState('All');
  const [tasksData, setTasksData] = useState<{ tasks: any[]; comments: any[] }>({
    tasks: [],
    comments: [],
  });
  const [projectsData, setProjectsData] = useState<{
    projects: any[];
    milestones: any[];
    members: any[];
    discussions: any[];
  }>({ projects: [], milestones: [], members: [], discussions: [] });
  const [reports, setReports] = useState<any[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [progressDraft, setProgressDraft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [deliverableName, setDeliverableName] = useState('');
  const [extDate, setExtDate] = useState('');
  const [extReason, setExtReason] = useState('');
  const [discussionMsg, setDiscussionMsg] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Work report form
  const today = new Date().toISOString().slice(0, 10);
  const [reportType, setReportType] = useState<'Daily' | 'Weekly' | 'Monthly'>('Daily');
  const [periodStart, setPeriodStart] = useState(today);
  const [periodEnd, setPeriodEnd] = useState(today);
  const [summary, setSummary] = useState('');
  const [accomplishments, setAccomplishments] = useState('');
  const [blockers, setBlockers] = useState('');

  const loadData = async () => {
    try {
      if (subView === 'tasks') {
        const res = await employeeApi.getTasks(statusFilter);
        setTasksData({ tasks: res.tasks ?? [], comments: res.comments ?? [] });
        if (!selectedTaskId && res.tasks?.length > 0) {
          setSelectedTaskId(res.tasks[0].id);
        }
      } else if (subView === 'projects') {
        const res = await employeeApi.getProjects();
        setProjectsData({
          projects: res.projects ?? [],
          milestones: res.milestones ?? [],
          members: res.members ?? [],
          discussions: res.discussions ?? [],
        });
      } else {
        const res = await employeeApi.getWorkReports();
        setReports(res.reports ?? []);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView, statusFilter]);

  const performTaskAction = async (taskId: number, payload: Record<string, unknown>, successMsg: string) => {
    setFeedback(null);
    setSubmitting(true);
    try {
      await employeeApi.updateTask(taskId, payload);
      setFeedback({ type: 'ok', text: successMsg });
      setProgressDraft(null);
      await loadData();
      onChanged?.();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedTask = tasksData.tasks.find((t) => t.id === selectedTaskId) ?? tasksData.tasks[0];
  const selectedComments = tasksData.comments.filter((c) => c.task_id === selectedTask?.id);

  useEffect(() => {
    setProgressDraft(null);
  }, [selectedTask?.id, selectedTask?.progress_percent]);

  if (subView === 'projects') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Authorized Project & Collaboration Workspace</h2>
            <p className="bgg-muted-text">
              Projects shown here are filtered strictly to active assignments for your employee ID.
            </p>
          </div>
        </div>

        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        {projectsData.projects.map((prj) => {
          const milestones = projectsData.milestones.filter((m) => m.project_id === prj.id);
          const members = projectsData.members.filter((m) => m.project_id === prj.id);
          const discussions = projectsData.discussions.filter((d) => d.project_id === prj.id);
          return (
            <section key={prj.id} className="bgg-card bgg-form-stack">
              <div className="bgg-card-header">
                <div>
                  <div className="bgg-inline-icon-text">
                    <FolderKanban size={18} className="bgg-text-primary" />
                    <h3>{prj.code} — {prj.name}</h3>
                  </div>
                  <p className="bgg-muted-text">{prj.description}</p>
                </div>
                <span className="bgg-badge bgg-badge-ok">{prj.status} ({prj.progress_percent}%)</span>
              </div>

              <div className="bgg-meta-strip">
                <span><strong>Manager:</strong> {prj.manager_name}</span>
                <span><strong>Department:</strong> {prj.department_name}</span>
                <span><strong>Your Role:</strong> {prj.role_in_project}</span>
                <span><strong>Timeline:</strong> {prj.start_date} &rarr; {prj.end_date}</span>
              </div>
              <p><strong>Assigned Responsibilities:</strong> {prj.responsibilities}</p>

              <div className="bgg-two-col">
                <div>
                  <h4>Milestones & Deliverables</h4>
                  <div className="bgg-list-stack">
                    {milestones.map((m) => (
                      <div key={m.id} className="bgg-list-row">
                        <div>
                          <strong>{m.title}</strong>
                          <p className="bgg-muted-text">{m.deliverables} (Due {m.due_date})</p>
                        </div>
                        <span className="bgg-badge">{m.status}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4>Team Members & Project Discussions</h4>
                  <div className="bgg-chip-row">
                    {members.map((mb, i) => (
                      <span key={i} className="bgg-badge">
                        {mb.full_name} ({mb.role_in_project})
                      </span>
                    ))}
                  </div>
                  <div className="bgg-list-stack" style={{ marginTop: 10 }}>
                    {discussions.map((d) => (
                      <div key={d.id} className="bgg-note-bubble">
                        <strong>{d.author_name}</strong>
                        <p>{d.message}</p>
                        <span className="bgg-table-sub">{d.created_at.slice(0, 16).replace('T', ' ')}</span>
                      </div>
                    ))}
                  </div>
                  <form
                    className="bgg-inline-form"
                    style={{ marginTop: 10 }}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const msg = discussionMsg[prj.id] ?? '';
                      if (!msg.trim()) return;
                      await employeeApi.postProjectDiscussion(prj.id, msg);
                      setDiscussionMsg((prev) => ({ ...prev, [prj.id]: '' }));
                      await loadData();
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Post project update or discussion note..."
                      value={discussionMsg[prj.id] ?? ''}
                      onChange={(e) =>
                        setDiscussionMsg((prev) => ({ ...prev, [prj.id]: e.target.value }))
                      }
                    />
                    <button type="submit" className="bgg-btn-primary">
                      <Send size={15} />
                      <span>Post</span>
                    </button>
                  </form>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  if (subView === 'work-reports') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Productivity & Work Reports</h2>
            <p className="bgg-muted-text">Submit Daily, Weekly, and Monthly work summaries.</p>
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
            try {
              await employeeApi.submitWorkReport({
                reportType,
                periodStart,
                periodEnd,
                summary,
                accomplishments,
                blockers,
              });
              setSummary('');
              setAccomplishments('');
              setBlockers('');
              setFeedback({ type: 'ok', text: `${reportType} work report submitted.` });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <FileBarChart size={18} className="bgg-text-primary" />
              <h3>Submit Work Report</h3>
            </div>
          </div>
          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Report Period
              <select value={reportType} onChange={(e) => setReportType(e.target.value as any)}>
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </label>
            <label className="bgg-label">
              Start Date
              <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
            </label>
            <label className="bgg-label">
              End Date
              <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
            </label>
          </div>
          <label className="bgg-label">
            Executive Summary
            <input type="text" value={summary} onChange={(e) => setSummary(e.target.value)} required />
          </label>
          <label className="bgg-label">
            Key Accomplishments
            <textarea rows={2} value={accomplishments} onChange={(e) => setAccomplishments(e.target.value)} required />
          </label>
          <label className="bgg-label">
            Blockers / Dependencies (Optional)
            <input type="text" value={blockers} onChange={(e) => setBlockers(e.target.value)} />
          </label>
          <button type="submit" className="bgg-btn-primary">Submit Work Report</button>
        </form>

        <section className="bgg-card">
          <h3>Submitted Work Reports History</h3>
          {reports.length === 0 ? (
            <p className="bgg-empty-inline">No work reports submitted yet.</p>
          ) : (
            <div className="bgg-list-stack">
              {reports.map((r) => (
                <div key={r.id} className="bgg-list-row">
                  <div>
                    <strong>[{r.report_type}] {r.summary}</strong>
                    <p className="bgg-muted-text">{r.accomplishments}</p>
                  </div>
                  <span className="bgg-badge">{r.period_start} &rarr; {r.period_end}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Employee Task & Work Management</h2>
          <p className="bgg-muted-text">Track assigned deliverables, update progress, upload deliverables, and request extensions.</p>
        </div>
        <div className="bgg-filter-bar">
          {TASK_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              className={`bgg-filter-pill ${statusFilter === st ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
          {feedback.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bgg-two-col">
        <section className="bgg-card">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <ClipboardList size={18} className="bgg-text-primary" />
              <h3>Assigned Tasks ({tasksData.tasks.length})</h3>
            </div>
          </div>

          <div className="bgg-list-stack">
            {tasksData.tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                className={`bgg-selectable-row ${selectedTask?.id === task.id ? 'is-selected' : ''}`}
                onClick={() => setSelectedTaskId(task.id)}
              >
                <div>
                  <strong>{task.task_code}: {task.title}</strong>
                  <p className="bgg-muted-text">
                    {task.project_name ?? 'General'} &bull; Due {task.due_date} &bull; {task.priority}
                  </p>
                </div>
                <span className="bgg-badge">{task.status} ({task.progress_percent}%)</span>
              </button>
            ))}
          </div>
        </section>

        {selectedTask && (
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-card-header">
              <div>
                <h3>{selectedTask.task_code}: {selectedTask.title}</h3>
                <p className="bgg-muted-text">
                  Assigned by {selectedTask.assigned_by} &bull; {selectedTask.department_name}
                </p>
              </div>
              <span className="bgg-badge bgg-badge-high">{selectedTask.status}</span>
            </div>

            <p>{selectedTask.description}</p>
            <div className="bgg-meta-strip">
              <span><strong>Start:</strong> {selectedTask.start_date}</span>
              <span><strong>Due:</strong> {selectedTask.due_date}</span>
              <span><strong>Deliverables:</strong> {selectedTask.expected_deliverables}</span>
            </div>

            {selectedTask.manager_feedback && (
              <div className="bgg-highlight-box">
                <strong>Manager Feedback:</strong> {selectedTask.manager_feedback}
              </div>
            )}

            <div className="bgg-inline-actions">
              <button
                type="button"
                className="bgg-btn-outline"
                disabled={submitting}
                onClick={() => performTaskAction(selectedTask.id, { action: 'accept' }, 'Task accepted.')}
              >
                Accept Task
              </button>
              <button
                type="button"
                className="bgg-btn-outline"
                disabled={submitting}
                onClick={() => performTaskAction(selectedTask.id, { action: 'start' }, 'Task marked In Progress.')}
              >
                Start Task
              </button>
              <button
                type="button"
                className="bgg-btn-primary"
                disabled={submitting}
                onClick={() =>
                  performTaskAction(selectedTask.id, { action: 'submit_review' }, 'Submitted for manager review.')
                }
              >
                Submit for Review
              </button>
            </div>

            <label className="bgg-label">
              Progress ({progressDraft ?? selectedTask.progress_percent}%)
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={submitting}
                value={progressDraft ?? selectedTask.progress_percent}
                onChange={(e) => setProgressDraft(Number(e.target.value))}
                onMouseUp={() => {
                  if (progressDraft !== null && progressDraft !== selectedTask.progress_percent) {
                    void performTaskAction(
                      selectedTask.id,
                      { action: 'update_progress', progressPercent: progressDraft },
                      'Task progress updated.',
                    );
                  }
                }}
                onTouchEnd={() => {
                  if (progressDraft !== null && progressDraft !== selectedTask.progress_percent) {
                    void performTaskAction(
                      selectedTask.id,
                      { action: 'update_progress', progressPercent: progressDraft },
                      'Task progress updated.',
                    );
                  }
                }}
                onKeyUp={(e) => {
                  if (
                    (e.key === 'ArrowLeft' ||
                      e.key === 'ArrowRight' ||
                      e.key === 'ArrowUp' ||
                      e.key === 'ArrowDown' ||
                      e.key === 'Home' ||
                      e.key === 'End') &&
                    progressDraft !== null &&
                    progressDraft !== selectedTask.progress_percent
                  ) {
                    void performTaskAction(
                      selectedTask.id,
                      { action: 'update_progress', progressPercent: progressDraft },
                      'Task progress updated.',
                    );
                  }
                }}
              />
            </label>

            <form
              className="bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                await performTaskAction(
                  selectedTask.id,
                  { action: 'add_note', note: noteText, attachmentName: deliverableName },
                  'Work note / deliverable added.',
                );
                setNoteText('');
                setDeliverableName('');
              }}
            >
              <h4>Add Work Note & Deliverable</h4>
              <input
                type="text"
                placeholder="Work note or status comment"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
              />
              <input
                type="text"
                placeholder="Deliverable filename (e.g. architecture_report.pdf)"
                value={deliverableName}
                onChange={(e) => setDeliverableName(e.target.value)}
              />
              <button type="submit" className="bgg-btn-outline">
                <MessageSquarePlus size={15} />
                <span>Add Note / Deliverable</span>
              </button>
            </form>

            <form
              className="bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                await performTaskAction(
                  selectedTask.id,
                  {
                    action: 'request_extension',
                    extensionRequestedDate: extDate,
                    extensionReason: extReason,
                  },
                  'Extension request submitted for approval.',
                );
                setExtDate('');
                setExtReason('');
              }}
            >
              <h4>Request Deadline Extension</h4>
              <div className="bgg-form-grid-2">
                <input
                  type="date"
                  value={extDate}
                  onChange={(e) => setExtDate(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Justification for extension"
                  value={extReason}
                  onChange={(e) => setExtReason(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="bgg-btn-outline">Request Extension</button>
            </form>

            <div className="bgg-list-stack">
              <h4>Task Activity & Comments</h4>
              {selectedComments.map((c) => (
                <div key={c.id} className="bgg-note-bubble">
                  <strong>{c.author_name} ({c.comment_type})</strong>
                  <p>{c.content}</p>
                  {c.attachment_name && <span className="bgg-badge">Attachment: {c.attachment_name}</span>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
