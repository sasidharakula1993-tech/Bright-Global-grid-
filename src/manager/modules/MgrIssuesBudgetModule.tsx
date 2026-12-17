import React, { useEffect, useState } from 'react';
import { AlertTriangle, Lock, Wallet } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrIssuesBudgetModuleProps {
  subView: 'issues' | 'budget';
}

export const MgrIssuesBudgetModule: React.FC<MgrIssuesBudgetModuleProps> = ({ subView }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [issuesData, setIssuesData] = useState<{ issues: any[]; escalations: any[] }>({ issues: [], escalations: [] });
  const [budgetData, setBudgetData] = useState<{ budgetDetails: any[]; expenses: any[]; requests: any[] }>({
    budgetDetails: [],
    expenses: [],
    requests: [],
  });
  const [confirmEscIssue, setConfirmEscIssue] = useState<any | null>(null);
  const [escDetails, setEscDetails] = useState('');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [issuePrio, setIssuePrio] = useState('High');
  const [issueDue, setIssueDue] = useState(today);
  const [reqType, setReqType] = useState('Budget Allocation');
  const [reqTitle, setReqTitle] = useState('');
  const [reqAmt, setReqAmt] = useState('');
  const [reqJust, setReqJust] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'issues') setIssuesData(await managerApi.getIssues());
      else setBudgetData(await managerApi.getBudget());
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'budget') {
    const b = budgetData.budgetDetails[0];
    const annual = Number(b?.annual_budget_usd ?? 0);
    const utilized = Number(b?.utilized_budget_usd ?? 0);
    const pct = annual > 0 ? Math.round((utilized / annual) * 100) : 0;

    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Department Budget & Expense Overview</h2>
            <p className="bgg-muted-text">Limited departmental budget visibility; payroll and financial accounts remain restricted to Finance.</p>
          </div>
          <span className="bgg-badge"><Lock size={13} /> Payroll Restricted</span>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <section className="bgg-kpi-grid">
          <div className="bgg-kpi-card is-accent">
            <div className="bgg-kpi-label">Approved Department Budget</div>
            <div className="bgg-kpi-value">${annual.toLocaleString()}</div>
          </div>
          <div className="bgg-kpi-card">
            <div className="bgg-kpi-label">Utilized Budget</div>
            <div className="bgg-kpi-value">${utilized.toLocaleString()} ({pct}%)</div>
          </div>
          <div className="bgg-kpi-card">
            <div className="bgg-kpi-label">Remaining Allocation</div>
            <div className="bgg-kpi-value">${Math.max(0, annual - utilized).toLocaleString()}</div>
          </div>
        </section>

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await managerApi.submitBudgetRequest({
                requestType: reqType,
                title: reqTitle,
                amountUsd: Number(reqAmt),
                justification: reqJust,
              });
              setReqTitle('');
              setReqAmt('');
              setReqJust('');
              setFeedback({ type: 'ok', text: 'Budget / resource purchase request submitted for Finance approval.' });
              await loadData();
            }}
          >
            <div className="bgg-inline-icon-text"><Wallet size={18} className="bgg-text-primary" /><h3>Submit Budget / Purchase Request</h3></div>
            <div className="bgg-form-grid-2">
              <select value={reqType} onChange={(e) => setReqType(e.target.value)}>
                <option value="Budget Allocation">Budget Allocation</option>
                <option value="Resource Purchase">Resource Purchase</option>
              </select>
              <input type="number" min="1" placeholder="Amount (USD)" value={reqAmt} onChange={(e) => setReqAmt(e.target.value)} required />
            </div>
            <input type="text" placeholder="Request Title" value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} required />
            <textarea rows={2} placeholder="Justification..." value={reqJust} onChange={(e) => setReqJust(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Submit Budget Request</button>
          </form>

          <section className="bgg-card bgg-form-stack">
            <h3>Approved Department Expenses & Budget Requests</h3>
            {budgetData.expenses.map((ex) => (
              <div key={ex.id} className="bgg-list-row">
                <span><strong>{ex.employee_name}:</strong> {ex.category} (${Number(ex.amount).toFixed(2)})</span>
                <span className="bgg-badge bgg-badge-ok">{ex.status}</span>
              </div>
            ))}
            {budgetData.requests.map((r) => (
              <div key={r.id} className="bgg-note-bubble">
                <strong>[{r.request_type}] {r.title} — ${Number(r.amount_usd).toLocaleString()}</strong>
                <span className="bgg-muted-text">{r.status}</span>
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
          <h2>Department Issues, Risks & CEO Escalations</h2>
          <p className="bgg-muted-text">Track department operational issues and escalate critical risks to the CEO.</p>
        </div>
      </div>
      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

      {confirmEscIssue && (
        <div className="bgg-card bgg-highlight-box" role="dialog" aria-label="Confirm CEO Escalation">
          <h4>Confirm Escalation to CEO: {confirmEscIssue.title}</h4>
          <input
            type="text"
            placeholder="Executive escalation context..."
            value={escDetails}
            onChange={(e) => setEscDetails(e.target.value)}
            style={{ marginBottom: 10 }}
          />
          <div className="bgg-inline-actions">
            <button
              type="button"
              className="bgg-btn-primary"
              onClick={async () => {
                await managerApi.escalateIssue(confirmEscIssue.id, escDetails);
                setConfirmEscIssue(null);
                setEscDetails('');
                setFeedback({ type: 'ok', text: 'Critical issue escalated to CEO.' });
                await loadData();
              }}
            >
              Confirm Escalate to CEO
            </button>
            <button type="button" className="bgg-btn-outline" onClick={() => setConfirmEscIssue(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <form
        className="bgg-card bgg-form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await managerApi.createIssue({
            title: issueTitle,
            description: issueDesc,
            priority: issuePrio,
            targetResolutionDate: issueDue,
          });
          setIssueTitle('');
          setIssueDesc('');
          setFeedback({ type: 'ok', text: 'Department operational issue logged.' });
          await loadData();
        }}
      >
        <div className="bgg-inline-icon-text"><AlertTriangle size={18} className="bgg-text-primary" /><h3>Create Operational Issue</h3></div>
        <div className="bgg-form-grid-3">
          <input type="text" placeholder="Issue Title" value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} required />
          <select value={issuePrio} onChange={(e) => setIssuePrio(e.target.value)}>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>
          <input type="date" value={issueDue} onChange={(e) => setIssueDue(e.target.value)} required />
        </div>
        <textarea rows={2} placeholder="Issue details & risk assessment" value={issueDesc} onChange={(e) => setIssueDesc(e.target.value)} required />
        <button type="submit" className="bgg-btn-primary">Create Issue</button>
      </form>

      <div className="bgg-two-col">
        <section className="bgg-card bgg-form-stack">
          <h3>Department Issues</h3>
          {issuesData.issues.map((iss) => (
            <div key={iss.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>[{iss.issue_type}] {iss.title}</strong>
                <span className="bgg-badge">{iss.status}</span>
              </div>
              <p className="bgg-muted-text">{iss.description}</p>
              <button type="button" className="bgg-btn-outline" onClick={() => setConfirmEscIssue(iss)}>
                Escalate to CEO
              </button>
            </div>
          ))}
        </section>

        <section className="bgg-card bgg-form-stack">
          <h3>CEO Escalation History</h3>
          {issuesData.escalations.map((e) => (
            <div key={e.id} className="bgg-note-bubble">
              <strong>{e.subject}</strong>
              <p className="bgg-muted-text">{e.details}</p>
              <span className="bgg-badge bgg-badge-high">{e.status}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
