import React, { useEffect, useState } from 'react';
import { Building2, Send, UserCheck, Users } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrDepartmentTeamModuleProps {
  subView: 'department' | 'team-leaders' | 'employees';
  onChanged?: () => void;
}

export const MgrDepartmentTeamModule: React.FC<MgrDepartmentTeamModuleProps> = ({
  subView,
  onChanged,
}) => {
  const [deptData, setDeptData] = useState<{
    departments: any[];
    details: any[];
    goals: any[];
    teams: any[];
    announcements: any[];
  }>({ departments: [], details: [], goals: [], teams: [], announcements: [] });
  const [tlData, setTlData] = useState<{ teamLeaders: any[]; teamReports: any[]; feedback: any[] }>({
    teamLeaders: [],
    teamReports: [],
    feedback: [],
  });
  const [employees, setEmployees] = useState<any[]>([]);
  const [empSearch, setEmpSearch] = useState('');
  const [empPage, setEmpPage] = useState(1);
  const [selectedEmpDetail, setSelectedEmpDetail] = useState<Record<string, any> | null>(null);
  const [mission, setMission] = useState('');
  const [deptStatus, setDeptStatus] = useState('Active');
  const [tlId, setTlId] = useState<number>(0);
  const [fbType, setFbType] = useState('Feedback');
  const [fbTitle, setFbTitle] = useState('');
  const [fbContent, setFbContent] = useState('');
  const [reportFb, setReportFb] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'department') {
        const res = await managerApi.getDepartment();
        setDeptData(res);
        setMission(res.details[0]?.mission ?? '');
        setDeptStatus(res.details[0]?.status ?? 'Active');
      } else if (subView === 'team-leaders') {
        const res = await managerApi.getTeamLeaders();
        setTlData(res);
        if (res.teamLeaders.length > 0 && !tlId) {
          setTlId(res.teamLeaders[0].tl_employee_id);
        }
      } else {
        const res = await managerApi.getEmployees(empSearch);
        setEmployees(res.employees);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView, empSearch]);

  if (subView === 'department') {
    const dept = deptData.departments[0];
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Department Management</h2>
            <p className="bgg-muted-text">Scoped strictly to your assigned department(s).</p>
          </div>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        {dept && (
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-card-header">
              <div className="bgg-inline-icon-text">
                <Building2 size={18} className="bgg-text-primary" />
                <h3>{dept.name} ({dept.code})</h3>
              </div>
              <span className="bgg-badge bgg-badge-ok">{deptStatus}</span>
            </div>
            <div className="bgg-meta-strip">
              <span><strong>Teams:</strong> {deptData.teams.map((t) => `${t.name} (Lead: ${t.leader_name})`).join(', ')}</span>
              <span><strong>Goals Tracked:</strong> {deptData.goals.length}</span>
            </div>

            <form
              className="bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await managerApi.updateDepartment({
                  departmentId: dept.id,
                  mission,
                  status: deptStatus,
                  targets: JSON.parse(deptData.details[0]?.targets_json ?? '[]'),
                });
                setFeedback({ type: 'ok', text: res.message });
                await loadData();
                onChanged?.();
              }}
            >
              <label className="bgg-label">
                Department Mission & Scope (Permitted Update)
                <textarea rows={2} value={mission} onChange={(e) => setMission(e.target.value)} />
              </label>
              <label className="bgg-label">
                Operational Status
                <select value={deptStatus} onChange={(e) => setDeptStatus(e.target.value)}>
                  <option value="Active">Active</option>
                  <option value="Scaling">Scaling</option>
                  <option value="Audit Mode">Audit Mode</option>
                </select>
              </label>
              <button type="submit" className="bgg-btn-primary">Save Department Information</button>
            </form>
          </section>
        )}

        <section className="bgg-card bgg-form-stack">
          <h3>Department Announcements</h3>
          {deptData.announcements.map((a) => (
            <div key={a.id} className="bgg-note-bubble">
              <strong>[{a.scope}] {a.title}</strong>
              <p className="bgg-muted-text">{a.body}</p>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (subView === 'team-leaders') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Leader Management & Performance</h2>
            <p className="bgg-muted-text">Monitor assigned team leaders, assign responsibilities/targets, review reports, and provide feedback.</p>
          </div>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <section className="bgg-card">
          <div className="bgg-inline-icon-text" style={{ marginBottom: 10 }}>
            <UserCheck size={18} className="bgg-text-primary" />
            <h3>Assigned Team Leaders</h3>
          </div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Team Leader</th>
                  <th>Assigned Team</th>
                  <th>Completed / Pending</th>
                  <th>Project Progress</th>
                  <th>Productivity & Goals</th>
                  <th>Open Issues</th>
                </tr>
              </thead>
              <tbody>
                {tlData.teamLeaders.map((tl) => (
                  <tr key={tl.id}>
                    <td><strong>{tl.tl_name}</strong><div className="bgg-table-sub">{tl.tl_code} &bull; {tl.tl_email}</div></td>
                    <td>{tl.name} ({tl.memberCount} members)</td>
                    <td>{tl.tasksCompleted} / {tl.tasksPending}</td>
                    <td>{tl.projectProgress}%</td>
                    <td>{tl.teamProductivity}% prod &bull; {tl.goalAchievement}% goals</td>
                    <td><span className="bgg-badge">{tl.openIssues}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await managerApi.sendTlFeedback(tlId, {
                feedbackType: fbType,
                title: fbTitle,
                content: fbContent,
              });
              setFbTitle('');
              setFbContent('');
              setFeedback({ type: 'ok', text: `${fbType} sent to Team Leader.` });
              await loadData();
            }}
          >
            <h3>Assign Target / Responsibility / Feedback</h3>
            <div className="bgg-form-grid-2">
              <select value={tlId} onChange={(e) => setTlId(Number(e.target.value))}>
                {tlData.teamLeaders.map((tl) => (
                  <option key={tl.tl_employee_id} value={tl.tl_employee_id}>{tl.tl_name} ({tl.name})</option>
                ))}
              </select>
              <select value={fbType} onChange={(e) => setFbType(e.target.value)}>
                <option value="Feedback">Feedback</option>
                <option value="Responsibility">Assign Responsibility</option>
                <option value="Target">Set Team Target</option>
                <option value="Escalation">Team Issue Escalation</option>
              </select>
            </div>
            <input type="text" placeholder="Title" value={fbTitle} onChange={(e) => setFbTitle(e.target.value)} required />
            <textarea rows={2} placeholder="Details..." value={fbContent} onChange={(e) => setFbContent(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary"><Send size={15} /> Submit to Team Leader</button>
          </form>

          <section className="bgg-card bgg-form-stack">
            <h3>Team Leader Submitted Reports</h3>
            {tlData.teamReports.map((rep) => (
              <div key={rep.id} className="bgg-note-bubble">
                <strong>[{rep.report_type}] {rep.team_name} ({rep.period_start} &rarr; {rep.period_end})</strong>
                <p>{rep.summary}</p>
                <div className="bgg-inline-form">
                  <input
                    type="text"
                    placeholder="Add manager feedback on report..."
                    value={reportFb[rep.id] ?? rep.manager_feedback ?? ''}
                    onChange={(e) => setReportFb((p) => ({ ...p, [rep.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="bgg-btn-outline"
                    onClick={async () => {
                      await managerApi.reviewTeamReport(rep.id, reportFb[rep.id] ?? '');
                      setFeedback({ type: 'ok', text: 'Feedback recorded on team report.' });
                      await loadData();
                    }}
                  >
                    Save Feedback
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(employees.length / pageSize));
  const pagedEmployees = employees.slice((empPage - 1) * pageSize, empPage * pageSize);

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Department Employee Monitoring</h2>
          <p className="bgg-muted-text">Confidential HR & salary records are strictly excluded from manager view.</p>
        </div>
        <input
          type="search"
          placeholder="Search department employees..."
          value={empSearch}
          onChange={(e) => {
            setEmpSearch(e.target.value);
            setEmpPage(1);
          }}
          className="bgg-search-input"
        />
      </div>

      <section className="bgg-card">
        <div className="bgg-inline-icon-text" style={{ marginBottom: 10 }}>
          <Users size={18} className="bgg-text-primary" />
          <h3>Assigned Department Directory ({employees.length})</h3>
        </div>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Designation & Dept</th>
                <th>Team & Team Leader</th>
                <th>Joining Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedEmployees.map((emp) => (
                <tr key={emp.id}>
                  <td><strong>{emp.full_name}</strong><div className="bgg-table-sub">{emp.employee_code} &bull; {emp.work_email}</div></td>
                  <td>{emp.designation}<div className="bgg-table-sub">{emp.department_name}</div></td>
                  <td>{emp.assigned_team_name ?? 'Department Direct'}<div className="bgg-table-sub">TL: {emp.assigned_team_leader ?? 'N/A'}</div></td>
                  <td>{emp.joining_date}</td>
                  <td><span className="bgg-badge bgg-badge-ok">{emp.employment_status}</span></td>
                  <td>
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={async () => setSelectedEmpDetail(await managerApi.getEmployeeDetail(emp.id))}
                    >
                      View Progress
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="bgg-pagination-bar">
            <button type="button" className="bgg-btn-outline" disabled={empPage <= 1} onClick={() => setEmpPage((p) => p - 1)}>Prev</button>
            <span className="bgg-muted-text">Page {empPage} of {totalPages}</span>
            <button type="button" className="bgg-btn-outline" disabled={empPage >= totalPages} onClick={() => setEmpPage((p) => p + 1)}>Next</button>
          </div>
        )}
      </section>

      {selectedEmpDetail?.employee && (
        <section className="bgg-card bgg-form-stack">
          <h3>Employee Operational Summary: {selectedEmpDetail.employee.full_name}</h3>
          <div className="bgg-two-col">
            <div>
              <h4>Assigned Tasks ({selectedEmpDetail.tasks.length})</h4>
              {selectedEmpDetail.tasks.map((t: any) => (
                <div key={t.id} className="bgg-list-row">
                  <span>{t.task_code}: {t.title}</span>
                  <span className="bgg-badge">{t.status} ({t.progress_percent}%)</span>
                </div>
              ))}
            </div>
            <div>
              <h4>Attendance & Approved Leave Summary</h4>
              {selectedEmpDetail.attendance.slice(0, 4).map((a: any, i: number) => (
                <div key={i} className="bgg-list-row">
                  <span>{a.attendance_date}: {a.reported_login_time}–{a.reported_logout_time ?? '...'}</span>
                  <span className="bgg-badge">{a.status}</span>
                </div>
              ))}
              {selectedEmpDetail.leaves.slice(0, 3).map((l: any, i: number) => (
                <div key={i} className="bgg-list-row">
                  <span>{l.category} ({l.start_date})</span>
                  <span className="bgg-badge">{l.status}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
