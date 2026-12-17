import React, { useEffect, useState } from 'react';
import { Briefcase, Calendar, Cake, Clock, FolderKanban, UserCheck, UserPlus, Users } from 'lucide-react';
import { hrApi } from '../services/hrApi';
import type { HrModuleId } from '../constants/navigation';

interface HrOverviewRecruitmentModuleProps {
  subView: 'overview' | 'recruitment' | 'job-openings' | 'candidates';
  overviewData: Record<string, any> | null;
  onNavigate: (id: HrModuleId) => void;
  onChanged: () => void;
}

const CANDIDATE_STATUSES = [
  'Applied',
  'Shortlisted',
  'Interview Scheduled',
  'Selected',
  'Rejected',
  'Offer Sent',
  'Offer Accepted',
];

export const HrOverviewRecruitmentModule: React.FC<HrOverviewRecruitmentModuleProps> = ({
  subView,
  overviewData,
  onNavigate,
  onChanged,
}) => {
  const [recData, setRecData] = useState<{ jobs: any[]; candidates: any[]; departments: any[] }>({
    jobs: [],
    candidates: [],
    departments: [],
  });
  const [jobTitle, setJobTitle] = useState('');
  const [jobDeptId, setJobDeptId] = useState<number>(1);
  const [jobDesc, setJobDesc] = useState('');
  const [jobReq, setJobReq] = useState('');
  const [candJobId, setCandJobId] = useState<number>(0);
  const [candName, setCandName] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candExp, setCandExp] = useState('3');
  const [candResume, setCandResume] = useState('');
  const [feedbackMap, setFeedbackMap] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadRec = async () => {
    try {
      const res = await hrApi.getRecruitment();
      setRecData(res);
      if (res.departments.length > 0 && !jobDeptId) setJobDeptId(res.departments[0].id);
      if (res.jobs.length > 0 && !candJobId) setCandJobId(res.jobs[0].id);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    if (subView !== 'overview') loadRec();
  }, [subView]);

  if (subView === 'overview' && overviewData) {
    const { hrProfile, summaryCards, charts } = overviewData;
    const cards: Array<{ label: string; value: number; icon: React.ComponentType<{ size?: number }>; target: HrModuleId; accent?: boolean }> = [
      { label: 'Total Employees', value: summaryCards.totalEmployees, icon: Users, target: 'directory', accent: true },
      { label: 'Active Employees', value: summaryCards.activeEmployees, icon: UserCheck, target: 'records' },
      { label: 'New Joiners (90d)', value: summaryCards.newJoiners, icon: UserPlus, target: 'onboarding' },
      { label: 'Employees on Leave', value: summaryCards.employeesOnLeave, icon: Calendar, target: 'leaves' },
      { label: 'Pending Leave Requests', value: summaryCards.pendingLeaveRequests, icon: Clock, target: 'leaves' },
      { label: 'Open Job Positions', value: summaryCards.openJobPositions, icon: Briefcase, target: 'job-openings' },
      { label: 'Total Applicants', value: summaryCards.totalApplicants, icon: FolderKanban, target: 'candidates' },
      { label: 'Candidates in Interview', value: summaryCards.candidatesInInterview, icon: UserPlus, target: 'candidates' },
      { label: 'Under Probation', value: summaryCards.employeesUnderProbation, icon: Clock, target: 'records' },
      { label: 'Upcoming Birthdays', value: summaryCards.upcomingBirthdays, icon: Cake, target: 'directory' },
      { label: 'Pending HR Tasks', value: summaryCards.pendingHrTasks, icon: FolderKanban, target: 'onboarding' },
      { label: 'Upcoming Events', value: summaryCards.upcomingEvents, icon: Calendar, target: 'engagement' },
    ];

    return (
      <div className="bgg-module-stack">
        <section className="bgg-welcome-banner">
          <div className="bgg-welcome-main">
            <div className="bgg-welcome-badge"><span>BRIGHT GRID GLOBAL &bull; HUMAN RESOURCES COMMAND CENTER</span></div>
            <h2>Welcome, {hrProfile?.full_name}</h2>
            <p className="bgg-welcome-meta">
              <span><strong>HR ID:</strong> {hrProfile?.employee_code}</span>
              <span>&bull;</span>
              <span><strong>Designation:</strong> {hrProfile?.designation}</span>
              <span>&bull;</span>
              <span><strong>Date:</strong> {hrProfile?.currentDate}</span>
            </p>
          </div>
          <div className="bgg-inline-actions">
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('job-openings')}>New Job Opening</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('onboarding')}>Manage Onboarding</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('reports')}>HR Reports</button>
          </div>
        </section>

        <section className="bgg-kpi-grid" aria-label="HR Summary Metrics">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button key={c.label} type="button" className={`bgg-kpi-card ${c.accent ? 'is-accent' : ''}`} onClick={() => onNavigate(c.target)}>
                <div className="bgg-kpi-top"><span className="bgg-kpi-label">{c.label}</span><span className="bgg-kpi-icon"><Icon size={17} /></span></div>
                <div className="bgg-kpi-value">{c.value}</div>
              </button>
            );
          })}
        </section>

        <section className="bgg-two-col">
          <div className="bgg-card bgg-form-stack">
            <h3>Department Headcount Distribution</h3>
            {(charts.deptHeadcount ?? []).map((d: any) => (
              <div key={d.name} className="bgg-list-row">
                <strong>{d.name}</strong>
                <span className="bgg-badge bgg-badge-ok">{d.count} Employee(s)</span>
              </div>
            ))}
          </div>
          <div className="bgg-card bgg-form-stack">
            <h3>Recruitment Pipeline</h3>
            <div className="bgg-filter-bar">
              {(charts.pipeline ?? []).map((p: any) => (
                <span key={p.status} className="bgg-badge">{p.status}: {p.count}</span>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>{subView === 'job-openings' ? 'Job Openings Management' : subView === 'candidates' ? 'Candidate Pipeline & Offer Workflow' : 'Recruitment Management'}</h2>
          <p className="bgg-muted-text">Manage openings, applications, interviews, selection, and offer letter templates.</p>
        </div>
      </div>
      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

      <div className="bgg-two-col">
        {subView !== 'candidates' && (
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await hrApi.createJob({
                title: jobTitle,
                departmentId: jobDeptId,
                description: jobDesc,
                requirements: jobReq,
              });
              setJobTitle('');
              setJobDesc('');
              setJobReq('');
              setFeedback({ type: 'ok', text: 'Job opening published.' });
              await loadRec();
              onChanged();
            }}
          >
            <h3>Create Job Opening</h3>
            <div className="bgg-form-grid-2">
              <input type="text" placeholder="Role Title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} required />
              <select value={jobDeptId} onChange={(e) => setJobDeptId(Number(e.target.value))}>
                {recData.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <input type="text" placeholder="Requirements" value={jobReq} onChange={(e) => setJobReq(e.target.value)} required />
            <textarea rows={2} placeholder="Job Description" value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Create Job Opening</button>
          </form>
        )}

        {subView !== 'job-openings' && (
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await hrApi.addCandidate({
                jobId: candJobId,
                fullName: candName,
                email: candEmail,
                experienceYears: Number(candExp),
                resumeRef: candResume,
              });
              setCandName('');
              setCandEmail('');
              setCandResume('');
              setFeedback({ type: 'ok', text: 'Candidate added to recruitment pipeline.' });
              await loadRec();
              onChanged();
            }}
          >
            <h3>Add Candidate Application</h3>
            <select value={candJobId} onChange={(e) => setCandJobId(Number(e.target.value))}>
              {recData.jobs.map((j) => <option key={j.id} value={j.id}>{j.job_code}: {j.title}</option>)}
            </select>
            <div className="bgg-form-grid-2">
              <input type="text" placeholder="Candidate Full Name" value={candName} onChange={(e) => setCandName(e.target.value)} required />
              <input type="email" placeholder="Candidate Email" value={candEmail} onChange={(e) => setCandEmail(e.target.value)} required />
            </div>
            <div className="bgg-form-grid-2">
              <input type="number" step="0.5" placeholder="Experience (Years)" value={candExp} onChange={(e) => setCandExp(e.target.value)} />
              <input type="text" placeholder="Resume Reference (e.g. cv.pdf)" value={candResume} onChange={(e) => setCandResume(e.target.value)} />
            </div>
            <button type="submit" className="bgg-btn-primary">Add Candidate</button>
          </form>
        )}
      </div>

      {subView !== 'candidates' && (
        <section className="bgg-card">
          <h3>Open Positions ({recData.jobs.length})</h3>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Code</th><th>Position</th><th>Department</th><th>Applicants</th><th>Status</th></tr></thead>
              <tbody>
                {recData.jobs.map((j) => (
                  <tr key={j.id}>
                    <td><strong>{j.job_code}</strong></td>
                    <td>{j.title}<div className="bgg-table-sub">{j.location}</div></td>
                    <td>{j.department_name}</td>
                    <td>{j.applicant_count}</td>
                    <td><span className="bgg-badge bgg-badge-ok">{j.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subView !== 'job-openings' && (
        <section className="bgg-card bgg-form-stack">
          <h3>Candidate Pipeline ({recData.candidates.length})</h3>
          {recData.candidates.map((c) => (
            <div key={c.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>{c.full_name} — {c.job_title} ({c.experience_years} yrs)</strong>
                <span className="bgg-badge bgg-badge-ok">{c.status}</span>
              </div>
              <p className="bgg-muted-text">{c.email} &bull; Resume: {c.resume_ref || 'On file'} {c.offer_letter_ref && `• Offer: ${c.offer_letter_ref}`}</p>
              <div className="bgg-inline-form">
                <input
                  type="text"
                  placeholder="Interview feedback / notes..."
                  value={feedbackMap[c.id] ?? c.interview_feedback ?? ''}
                  onChange={(e) => setFeedbackMap((p) => ({ ...p, [c.id]: e.target.value }))}
                />
                <select
                  value={c.status}
                  onChange={async (e) => {
                    await hrApi.updateCandidate(c.id, {
                      status: e.target.value,
                      interviewFeedback: feedbackMap[c.id] ?? c.interview_feedback,
                    });
                    setFeedback({ type: 'ok', text: `${c.full_name} updated to ${e.target.value}.` });
                    await loadRec();
                    onChanged();
                  }}
                >
                  {CANDIDATE_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await hrApi.updateCandidate(c.id, { generateOffer: true });
                    setFeedback({ type: 'ok', text: `Offer letter generated & sent for ${c.full_name}.` });
                    await loadRec();
                  }}
                >
                  Generate Offer Letter
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
