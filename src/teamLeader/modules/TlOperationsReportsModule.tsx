import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Download, PackagePlus, Send } from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';

interface TlOperationsReportsModuleProps {
  subView: 'issues' | 'resources' | 'escalations' | 'reports';
}

const REPORT_TYPES = [
  'Daily Team Report',
  'Weekly Team Report',
  'Monthly Team Report',
  'Attendance Report',
  'Task Completion Report',
  'Project Progress Report',
  'Workload Report',
  'Team Performance Report',
  'Overdue Tasks Report',
  'Team Availability Report',
];

export const TlOperationsReportsModule: React.FC<TlOperationsReportsModuleProps> = ({ subView }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [members, setMembers] = useState<any[]>([]);
  const [issuesData, setIssuesData] = useState<{ issues: any[]; comments: any[] }>({ issues: [], comments: [] });
  const [resourcesData, setResourcesData] = useState<{ assignedAssets: any[]; requests: any[] }>({
    assignedAssets: [],
    requests: [],
  });
  const [escalations, setEscalations] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Issue form
  const [issueType, setIssueType] = useState('Project Blocker');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [issuePriority, setIssuePriority] = useState('High');
  const [issueTargetDate, setIssueTargetDate] = useState(today);
  const [issueOwner, setIssueOwner] = useState<number>(0);

  // Resource form
  const [resType, setResType] = useState('Software Access');
  const [resItem, setResItem] = useState('');
  const [resQty, setResQty] = useState('1');
  const [resDept, setResDept] = useState('IT & Operations');
  const [resJust, setResJust] = useState('');

  // Escalation form
  const [escCat, setEscCat] = useState('Project Blocker');
  const [escSubj, setEscSubj] = useState('');
  const [escDetails, setEscDetails] = useState('');
  const [escPriority, setEscPriority] = useState('High');

  // Report form & export
  const [repType, setRepType] = useState(REPORT_TYPES[1]);
  const [repStart, setRepStart] = useState(today);
  const [repEnd, setRepEnd] = useState(today);
  const [repSummary, setRepSummary] = useState('');
  const [repAch, setRepAch] = useState('');
  const [repRisks, setRepRisks] = useState('');
  const [repReq, setRepReq] = useState('');

  const loadData = async () => {
    try {
      const [tm, is, rs, es, rp] = await Promise.all([
        teamLeaderApi.getTeam(),
        teamLeaderApi.getIssues(),
        teamLeaderApi.getResources(),
        teamLeaderApi.getEscalations(),
        teamLeaderApi.getReports(),
      ]);
      setMembers(tm.members);
      setIssuesData(is);
      setResourcesData(rs);
      setEscalations(es.escalations);
      setReports(rp.reports);
      if (tm.members.length > 0 && !issueOwner) {
        setIssueOwner(tm.members[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'issues') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Issue & Risk Management</h2>
            <p className="bgg-muted-text">Log delivery risks, blockers, and technical problems, and escalate to Managers when needed.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await teamLeaderApi.createIssue({
              issueType,
              title: issueTitle,
              description: issueDesc,
              priority: issuePriority,
              targetResolutionDate: issueTargetDate,
              ownerEmployeeId: issueOwner,
            });
            setIssueTitle('');
            setIssueDesc('');
            setFeedback({ type: 'ok', text: 'Team issue / risk logged.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <AlertTriangle size={18} className="bgg-text-primary" />
            <h3>Create Team Issue or Risk</h3>
          </div>
          <div className="bgg-form-grid-3">
            <select value={issueType} onChange={(e) => setIssueType(e.target.value)}>
              <option value="Project Blocker">Project Blocker</option>
              <option value="Technical Problem">Technical Problem</option>
              <option value="Delivery Risk">Delivery Risk</option>
              <option value="Resource Risk">Resource Risk</option>
              <option value="Dependency">Dependency Issue</option>
            </select>
            <select value={issueOwner} onChange={(e) => setIssueOwner(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <input type="date" value={issueTargetDate} onChange={(e) => setIssueTargetDate(e.target.value)} required />
          </div>
          <div className="bgg-form-grid-2">
            <input type="text" placeholder="Issue Title" value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} required />
            <select value={issuePriority} onChange={(e) => setIssuePriority(e.target.value)}>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </select>
          </div>
          <textarea rows={2} placeholder="Impact & details..." value={issueDesc} onChange={(e) => setIssueDesc(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Log Issue / Risk</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Active Issues & Risk Register</h3>
          {issuesData.issues.map((iss) => (
            <div key={iss.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>[{iss.issue_type}] {iss.title}</strong>
                <div className="bgg-inline-actions">
                  <span className="bgg-badge">{iss.status}</span>
                  {Boolean(iss.escalated_to_manager) && <span className="bgg-badge bgg-badge-high">Escalated</span>}
                </div>
              </div>
              <p className="bgg-muted-text">{iss.description}</p>
              <div className="bgg-inline-actions">
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await teamLeaderApi.updateIssue(iss.id, { status: 'In Progress' });
                    await loadData();
                  }}
                >
                  Mark In Progress
                </button>
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await teamLeaderApi.updateIssue(iss.id, { status: 'Resolved' });
                    await loadData();
                  }}
                >
                  Resolve
                </button>
                <button
                  type="button"
                  className="bgg-btn-primary"
                  onClick={async () => {
                    await teamLeaderApi.updateIssue(iss.id, { status: 'Blocked', escalateToManager: true });
                    setFeedback({ type: 'ok', text: 'Issue flagged and escalated to Reporting Manager.' });
                    await loadData();
                  }}
                >
                  Escalate to Manager
                </button>
              </div>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (subView === 'resources') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Resource Management</h2>
            <p className="bgg-muted-text">View team equipment and submit resource requests to authorized departments (official ownership cannot be altered here).</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.requestResource({
                resourceType: resType,
                itemName: resItem,
                quantity: Number(resQty),
                targetDepartment: resDept,
                justification: resJust,
              });
              setResItem('');
              setResJust('');
              setFeedback({ type: 'ok', text: 'Resource request submitted to authorized department.' });
              await loadData();
            }}
          >
            <div className="bgg-inline-icon-text">
              <PackagePlus size={18} className="bgg-text-primary" />
              <h3>Submit Resource Request</h3>
            </div>
            <div className="bgg-form-grid-3">
              <select value={resType} onChange={(e) => setResType(e.target.value)}>
                <option value="Software Access">Software Access</option>
                <option value="Equipment">Equipment</option>
                <option value="Shared Tool">Shared Tool</option>
                <option value="Project Resource">Project Resource</option>
              </select>
              <input type="text" placeholder="Item / Tool Name" value={resItem} onChange={(e) => setResItem(e.target.value)} required />
              <input type="number" min="1" value={resQty} onChange={(e) => setResQty(e.target.value)} required />
            </div>
            <input type="text" placeholder="Target Department (e.g. IT & Operations)" value={resDept} onChange={(e) => setResDept(e.target.value)} />
            <textarea rows={2} placeholder="Business justification..." value={resJust} onChange={(e) => setResJust(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Submit Request</button>
          </form>

          <section className="bgg-card bgg-form-stack">
            <h3>Assigned Team Equipment & Requests</h3>
            {resourcesData.assignedAssets.map((a, idx) => (
              <div key={idx} className="bgg-list-row">
                <span><strong>{a.employee_name}:</strong> {a.model_name} ({a.asset_code})</span>
                <span className="bgg-badge">{a.condition_status}</span>
              </div>
            ))}
            {resourcesData.requests.map((r) => (
              <div key={r.id} className="bgg-note-bubble">
                <strong>{r.resource_type}: {r.item_name} (Qty {r.quantity})</strong>
                <span className="bgg-muted-text">{r.target_department} &bull; {r.status}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  if (subView === 'escalations') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Escalation & Manager Reporting Center</h2>
            <p className="bgg-muted-text">Escalate blockers, capacity issues, and delivery risks directly to your Reporting Manager.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.submitEscalation({
                category: escCat,
                subject: escSubj,
                details: escDetails,
                priority: escPriority,
              });
              setEscSubj('');
              setEscDetails('');
              setFeedback({ type: 'ok', text: 'Escalation submitted to Reporting Manager.' });
              await loadData();
            }}
          >
            <div className="bgg-inline-icon-text">
              <Send size={18} className="bgg-text-primary" />
              <h3>Submit Manager Escalation</h3>
            </div>
            <div className="bgg-form-grid-2">
              <select value={escCat} onChange={(e) => setEscCat(e.target.value)}>
                <option value="Project Blocker">Project Blocker</option>
                <option value="Resource Problem">Resource Problem</option>
                <option value="Delivery Risk">Delivery Risk</option>
                <option value="Team Capacity Issue">Team Capacity Issue</option>
              </select>
              <select value={escPriority} onChange={(e) => setEscPriority(e.target.value)}>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <input type="text" placeholder="Subject" value={escSubj} onChange={(e) => setEscSubj(e.target.value)} required />
            <textarea rows={3} placeholder="Escalation details & requested action..." value={escDetails} onChange={(e) => setEscDetails(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Submit Escalation</button>
          </form>

          <section className="bgg-card bgg-form-stack">
            <h3>Submitted Escalations & Manager Responses</h3>
            {escalations.map((e) => (
              <div key={e.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>[{e.category}] {e.subject}</strong>
                  <span className="bgg-badge">{e.status}</span>
                </div>
                <p className="bgg-muted-text">{e.details}</p>
                {e.manager_response && <p><strong>Manager Response ({e.manager_name}):</strong> {e.manager_response}</p>}
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Team Reporting & Analytics Center</h2>
          <p className="bgg-muted-text">Generate authorized team reports from live backend records and export to Excel (CSV) or Printable PDF/HTML.</p>
        </div>
        <div className="bgg-inline-actions">
          <a
            href={`/api/team-leader/reports/export?kind=${encodeURIComponent(repType)}&format=csv`}
            className="bgg-btn-outline"
            download
          >
            <Download size={15} /> Export Excel (CSV)
          </a>
          <a
            href={`/api/team-leader/reports/export?kind=${encodeURIComponent(repType)}&format=html`}
            className="bgg-btn-primary"
            download
          >
            <Download size={15} /> Export PDF-Ready Report
          </a>
        </div>
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <form
        className="bgg-card bgg-form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await teamLeaderApi.submitReport({
            reportType: repType,
            periodStart: repStart,
            periodEnd: repEnd,
            summary: repSummary,
            achievements: repAch,
            risks: repRisks,
            resourceRequirements: repReq,
          });
          setRepSummary('');
          setRepAch('');
          setRepRisks('');
          setRepReq('');
          setFeedback({ type: 'ok', text: `${repType} submitted to Reporting Manager.` });
          await loadData();
        }}
      >
        <div className="bgg-inline-icon-text">
          <BarChart3 size={18} className="bgg-text-primary" />
          <h3>Generate & Submit Team Report</h3>
        </div>
        <div className="bgg-form-grid-3">
          <select value={repType} onChange={(e) => setRepType(e.target.value)}>
            {REPORT_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
          </select>
          <input type="date" value={repStart} onChange={(e) => setRepStart(e.target.value)} required />
          <input type="date" value={repEnd} onChange={(e) => setRepEnd(e.target.value)} required />
        </div>
        <input type="text" placeholder="Executive Summary" value={repSummary} onChange={(e) => setRepSummary(e.target.value)} required />
        <div className="bgg-form-grid-3">
          <input type="text" placeholder="Key Achievements" value={repAch} onChange={(e) => setRepAch(e.target.value)} />
          <input type="text" placeholder="Important Risks" value={repRisks} onChange={(e) => setRepRisks(e.target.value)} />
          <input type="text" placeholder="Resource Requirements" value={repReq} onChange={(e) => setRepReq(e.target.value)} />
        </div>
        <button type="submit" className="bgg-btn-primary">Submit Report</button>
      </form>

      <section className="bgg-card bgg-form-stack">
        <h3>Submitted Team Reports History</h3>
        {reports.map((r) => (
          <div key={r.id} className="bgg-note-bubble">
            <div className="bgg-card-header">
              <strong>{r.report_type} ({r.period_start} &rarr; {r.period_end})</strong>
              <span className="bgg-badge">{r.created_at.slice(0, 10)}</span>
            </div>
            <p>{r.summary}</p>
            {r.manager_feedback && <p className="bgg-muted-text"><strong>Manager Feedback:</strong> {r.manager_feedback}</p>}
          </div>
        ))}
      </section>
    </div>
  );
};
