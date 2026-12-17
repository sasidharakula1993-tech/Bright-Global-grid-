import React, { useEffect, useState } from 'react';
import { Gauge, Network, Send, UserCheck, Users } from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';
import type { TeamLeaderModuleId } from '../types/teamLeader';

interface TlTeamManagementModuleProps {
  subView: 'my-team' | 'team-directory' | 'team-structure' | 'team-availability' | 'workload';
  onNavigate: (moduleId: TeamLeaderModuleId) => void;
  onChanged?: () => void;
}

export const TlTeamManagementModule: React.FC<TlTeamManagementModuleProps> = ({
  subView,
  onNavigate,
  onChanged,
}) => {
  const [teamData, setTeamData] = useState<{ teams: any[]; members: any[]; teamProjects: any[] }>({
    teams: [],
    members: [],
    teamProjects: [],
  });
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [memberDetail, setMemberDetail] = useState<Record<string, any> | null>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [reassignTaskId, setReassignTaskId] = useState<number>(0);
  const [reassignEmpId, setReassignEmpId] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadTeam = async () => {
    try {
      const [res, tRes] = await Promise.all([teamLeaderApi.getTeam(), teamLeaderApi.getTasks()]);
      setTeamData(res);
      setTasks(tRes.tasks ?? []);
      if (res.members.length > 0) {
        if (!selectedMemberId) setSelectedMemberId(res.members[0].id);
        if (!reassignEmpId) setReassignEmpId(res.members[0].id);
      }
      if (tRes.tasks.length > 0 && !reassignTaskId) {
        setReassignTaskId(tRes.tasks[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadTeam();
  }, [subView]);

  useEffect(() => {
    if (!selectedMemberId) return;
    teamLeaderApi
      .getMemberDetail(selectedMemberId)
      .then(setMemberDetail)
      .catch(() => setMemberDetail(null));
  }, [selectedMemberId]);

  const primaryTeam = teamData.teams[0];

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>
            {subView === 'team-directory'
              ? 'Authorized Team Member Directory'
              : subView === 'team-structure'
                ? 'Team Organization, Skills & Reporting Structure'
                : subView === 'team-availability'
                  ? 'Team Availability & Attendance Status'
                  : subView === 'workload'
                    ? 'Team Workload & Effort Capacity Management'
                    : 'My Team Overview'}
          </h2>
          <p className="bgg-muted-text">
            Scoped strictly to your authorized team(s). Confidential HR & salary details are excluded.
          </p>
        </div>
      </div>

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Team Summary Header */}
      {primaryTeam && (
        <section className="bgg-card">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <Users size={19} className="bgg-text-primary" />
              <div>
                <h3>{primaryTeam.name} ({primaryTeam.team_code})</h3>
                <p className="bgg-muted-text">{primaryTeam.description}</p>
              </div>
            </div>
            <span className="bgg-badge bgg-badge-ok">{teamData.members.length} Active Member(s)</span>
          </div>
          <div className="bgg-meta-strip">
            <span><strong>Department:</strong> {primaryTeam.department_name}</span>
            <span><strong>Created:</strong> {primaryTeam.created_at}</span>
            <span><strong>Current Projects:</strong> {teamData.teamProjects.map((p) => p.name).join(', ') || 'None'}</span>
          </div>
        </section>
      )}

      {/* Workload Management View */}
      {subView === 'workload' && (
        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <Gauge size={18} className="bgg-text-primary" />
              <h3>Effort-Based Workload & Capacity Indicators</h3>
            </div>
            <p className="bgg-muted-text">
              Calculated from configured weekly capacity hours and task effort estimates (not task count alone).
            </p>
            {teamData.members.map((m) => (
              <div key={m.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{m.full_name} ({m.role_in_team})</strong>
                  <span
                    className={`bgg-badge ${
                      m.capacityPercent > 95 ? 'bgg-badge-high' : m.capacityPercent < 40 ? '' : 'bgg-badge-ok'
                    }`}
                  >
                    {m.capacityPercent > 95
                      ? `Overloaded (${m.capacityPercent}%)`
                      : m.capacityPercent < 40
                        ? `Available Capacity (${m.capacityPercent}%)`
                        : `Balanced (${m.capacityPercent}%)`}
                  </span>
                </div>
                <p className="bgg-muted-text">
                  Estimated Effort: {m.allocatedHours}h / {m.weekly_capacity_hours}h weekly &bull;{' '}
                  Pending Tasks: {m.pendingTasksCount} &bull; Overdue: {m.overdueTasksCount}
                </p>
              </div>
            ))}
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              try {
                await teamLeaderApi.updateTask(reassignTaskId, {
                  action: 'reassign',
                  employeeId: reassignEmpId,
                });
                setFeedback({ type: 'ok', text: 'Task reassigned within authorized team to balance workload.' });
                await loadTeam();
                onChanged?.();
              } catch (err) {
                setFeedback({ type: 'err', text: (err as Error).message });
              }
            }}
          >
            <h3>Rebalance & Reassign Eligible Task</h3>
            <label className="bgg-label">
              Select Task
              <select value={reassignTaskId} onChange={(e) => setReassignTaskId(Number(e.target.value))}>
                {tasks
                  .filter((t) => t.status !== 'Completed')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.task_code}: {t.title} ({t.employee_name})
                    </option>
                  ))}
              </select>
            </label>
            <label className="bgg-label">
              Reassign to Team Member
              <select value={reassignEmpId} onChange={(e) => setReassignEmpId(Number(e.target.value))}>
                {teamData.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.allocatedHours}h / {m.weekly_capacity_hours}h)
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="bgg-btn-primary">Reassign Task</button>
          </form>
        </div>
      )}

      {/* Team Structure & Skills View */}
      {subView === 'team-structure' && (
        <section className="bgg-two-col">
          <div className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <Network size={18} className="bgg-text-primary" />
              <h3>Reporting Relationships & Responsibilities</h3>
            </div>
            {teamData.members.map((m) => (
              <div key={m.id} className="bgg-note-bubble">
                <strong>{m.full_name} — {m.role_in_team}</strong>
                <p className="bgg-muted-text">Reports To: {m.reporting_manager_name} &bull; Dept: {m.department_name}</p>
                <p className="bgg-muted-text">Responsibilities: {m.responsibilities}</p>
              </div>
            ))}
          </div>
          <div className="bgg-card bgg-form-stack">
            <h3>Verified Team Skill Matrix</h3>
            {teamData.members.map((m) => (
              <div key={m.id} className="bgg-note-bubble">
                <strong>{m.full_name}</strong>
                <div className="bgg-chip-row">
                  {(m.skills ?? []).length === 0 ? (
                    <span className="bgg-muted-text">No skills logged yet</span>
                  ) : (
                    m.skills.map((s: any, idx: number) => (
                      <span key={idx} className="bgg-badge bgg-badge-ok">
                        {s.skill_name} ({s.proficiency})
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Team Directory & Availability Table */}
      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <UserCheck size={18} className="bgg-text-primary" />
            <h3>Team Member Directory & Live Status</h3>
          </div>
          <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('task-assignment')}>
            Assign Task
          </button>
        </div>

        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role & Dept</th>
                <th>Authorized Contact</th>
                <th>Current Task</th>
                <th>Availability & Attendance</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {teamData.members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.full_name}</strong>
                    <div className="bgg-table-sub">{m.employee_code}</div>
                  </td>
                  <td>
                    {m.designation}
                    <div className="bgg-table-sub">{m.department_name}</div>
                  </td>
                  <td>
                    {m.work_email}
                    <div className="bgg-table-sub">Phone: {m.authorizedPhone}</div>
                  </td>
                  <td>
                    {m.currentTaskTitle}
                    <div className="bgg-table-sub">Status: {m.currentTaskStatus}</div>
                  </td>
                  <td>
                    <span className="bgg-badge">{m.availability}</span>
                    <div className="bgg-table-sub">{m.attendanceStatus}</div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={() => setSelectedMemberId(m.id)}
                    >
                      Inspect Profile
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Member Drill-Down & Direct Message */}
      {memberDetail?.member && (
        <section className="bgg-two-col">
          <div className="bgg-card bgg-form-stack">
            <h3>Member Detail: {memberDetail.member.full_name}</h3>
            <p className="bgg-muted-text">
              {memberDetail.member.designation} &bull; {memberDetail.member.work_location} &bull; Joined{' '}
              {memberDetail.member.joining_date}
            </p>
            <h4>Assigned Tasks ({memberDetail.tasks.length})</h4>
            {memberDetail.tasks.slice(0, 5).map((t: any) => (
              <div key={t.id} className="bgg-list-row">
                <span>{t.task_code}: {t.title}</span>
                <span className="bgg-badge">{t.status} ({t.progress_percent}%)</span>
              </div>
            ))}
            <h4>Recent Attendance & Leave Status</h4>
            {memberDetail.attendance.slice(0, 3).map((a: any, i: number) => (
              <div key={i} className="bgg-list-row">
                <span>{a.attendance_date} (Reported: {a.reported_login_time}–{a.reported_logout_time ?? '...'})</span>
                <span className="bgg-badge">{a.status}</span>
              </div>
            ))}
          </div>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.sendMessage({
                recipientEmployeeId: memberDetail.member.id,
                channelName: 'Direct',
                subject: msgSubject,
                body: msgBody,
              });
              setMsgSubject('');
              setMsgBody('');
              setFeedback({ type: 'ok', text: `Message sent to ${memberDetail.member.full_name}.` });
            }}
          >
            <h3>Send Direct Team Message to {memberDetail.member.full_name}</h3>
            <input
              type="text"
              placeholder="Subject"
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              required
            />
            <textarea
              rows={3}
              placeholder="Write your team message..."
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              required
            />
            <button type="submit" className="bgg-btn-primary">
              <Send size={15} /> Send Message
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
