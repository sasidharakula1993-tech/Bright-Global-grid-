import React, { useEffect, useState } from 'react';
import { CalendarOff, Clock, Compass, UserCheck, UserMinus, Users, Wallet } from 'lucide-react';
import { hrApi } from '../services/hrApi';

interface HrWorkforceOpsModuleProps {
  subView:
    | 'directory'
    | 'records'
    | 'onboarding'
    | 'offboarding'
    | 'attendance'
    | 'leaves'
    | 'payroll-coordination';
  onChanged?: () => void;
}

export const HrWorkforceOpsModule: React.FC<HrWorkforceOpsModuleProps> = ({ subView, onChanged }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [empData, setEmpData] = useState<{ employees: any[]; departments: any[] }>({ employees: [], departments: [] });
  const [empQuery, setEmpQuery] = useState('');
  const [empDept, setEmpDept] = useState('All');
  const [selectedEmpId, setSelectedEmpId] = useState<number>(0);
  const [empDetail, setEmpDetail] = useState<Record<string, any> | null>(null);
  const [editDesig, setEditDesig] = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editStatus, setEditStatus] = useState('Active');
  const [editProbation, setEditProbation] = useState(false);

  const [lifecycle, setLifecycle] = useState<{ onboarding: any[]; offboarding: any[] }>({
    onboarding: [],
    offboarding: [],
  });
  const [onbEmpId, setOnbEmpId] = useState<number>(0);
  const [onbTitle, setOnbTitle] = useState('');
  const [onbCat, setOnbCat] = useState('Documents');

  const [attData, setAttData] = useState<{ records: any[]; corrections: any[]; auditLogs: any[] }>({
    records: [],
    corrections: [],
    auditLogs: [],
  });
  const [leaveData, setLeaveData] = useState<{ requests: any[]; policies: any[] }>({ requests: [], policies: [] });
  const [polCat, setPolCat] = useState('');
  const [polQuota, setPolQuota] = useState('10');
  const [polDesc, setPolDesc] = useState('');
  const [remarksMap, setRemarksMap] = useState<Record<number, string>>({});

  const [payCoord, setPayCoord] = useState<{ coordinationRequests: any[]; payslipStatus: any[]; payrollQueries: any[] }>({
    coordinationRequests: [],
    payslipStatus: [],
    payrollQueries: [],
  });
  const [coordEmpId, setCoordEmpId] = useState<number>(0);
  const [coordType, setCoordType] = useState('Annual Appraisal Revision');
  const [coordAmount, setCoordAmount] = useState('500');
  const [coordDate, setCoordDate] = useState(today);
  const [coordJust, setCoordJust] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      const em = await hrApi.getEmployees(empQuery, empDept);
      setEmpData({ employees: em.employees ?? [], departments: em.departments ?? [] });
      if ((em.employees ?? []).length > 0) {
        if (!selectedEmpId) setSelectedEmpId(em.employees[0].id);
        if (!onbEmpId) setOnbEmpId(em.employees[0].id);
        if (!coordEmpId) setCoordEmpId(em.employees[0].id);
      }

      if (subView === 'onboarding' || subView === 'offboarding') setLifecycle(await hrApi.getLifecycle());
      if (subView === 'attendance') setAttData(await hrApi.getAttendance());
      if (subView === 'leaves') setLeaveData(await hrApi.getLeaves());
      if (subView === 'payroll-coordination') setPayCoord(await hrApi.getPayrollCoordination());
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView, empQuery, empDept]);

  useEffect(() => {
    if (!selectedEmpId || (subView !== 'records' && subView !== 'directory')) return;
    hrApi.getEmployeeDetail(selectedEmpId).then((res) => {
      setEmpDetail(res);
      setEditDesig(res.employee?.designation ?? '');
      setEditGrade(res.employee?.grade ?? '');
      setEditStatus(res.employee?.employment_status ?? 'Active');
      setEditProbation(Boolean(res.employee?.is_under_probation));
    });
  }, [selectedEmpId, subView]);

  if (subView === 'directory' || subView === 'records') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>{subView === 'directory' ? 'HR Employee Directory' : 'Employee Records & Lifecycle Management'}</h2>
            <p className="bgg-muted-text">Manage designation, grade, probation, emergency contacts, and official HR history.</p>
          </div>
          <div className="bgg-filter-bar">
            <select value={empDept} onChange={(e) => setEmpDept(e.target.value)} className="bgg-compact-select">
              <option value="All">All Departments</option>
              {empData.departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
            </select>
            <input type="search" placeholder="Search employee..." value={empQuery} onChange={(e) => setEmpQuery(e.target.value)} className="bgg-search-input" />
          </div>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <section className="bgg-card">
          <div className="bgg-inline-icon-text" style={{ marginBottom: 10 }}>
            {subView === 'directory' ? <Users size={18} className="bgg-text-primary" /> : <UserCheck size={18} className="bgg-text-primary" />}
            <h3>Company Workforce ({empData.employees.length})</h3>
          </div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Employee</th><th>Department & Designation</th><th>Manager & Team Lead</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {empData.employees.map((e) => (
                  <tr key={e.id}>
                    <td><strong>{e.full_name}</strong><div className="bgg-table-sub">{e.employee_code} &bull; {e.work_email}</div></td>
                    <td>{e.department_name}<div className="bgg-table-sub">{e.designation} ({e.grade})</div></td>
                    <td>{e.reporting_manager_name}<div className="bgg-table-sub">TL: {e.team_leader_name ?? 'N/A'}</div></td>
                    <td>
                      <span className="bgg-badge bgg-badge-ok">{e.employment_status}</span>
                      {Boolean(e.is_under_probation) && <span className="bgg-badge bgg-badge-high">Probation</span>}
                    </td>
                    <td><button type="button" className="bgg-btn-outline" onClick={() => setSelectedEmpId(e.id)}>Manage Record</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {empDetail?.employee && (
          <div className="bgg-two-col">
            <form
              className="bgg-card bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                await hrApi.updateEmployee(empDetail.employee.id, {
                  designation: editDesig,
                  grade: editGrade,
                  employmentStatus: editStatus,
                  isUnderProbation: editProbation,
                });
                setFeedback({ type: 'ok', text: `Updated HR record for ${empDetail.employee.full_name}.` });
                await loadData();
                onChanged?.();
              }}
            >
              <h3>Update Official HR Details: {empDetail.employee.full_name}</h3>
              <label className="bgg-label">Designation <input type="text" value={editDesig} onChange={(e) => setEditDesig(e.target.value)} required /></label>
              <div className="bgg-form-grid-2">
                <label className="bgg-label">Grade <input type="text" value={editGrade} onChange={(e) => setEditGrade(e.target.value)} required /></label>
                <label className="bgg-label">
                  Employment Status
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                    <option value="Active">Active</option>
                    <option value="Notice Period">Notice Period</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </label>
              </div>
              <label className="bgg-checkbox-inline">
                <input type="checkbox" checked={editProbation} onChange={(e) => setEditProbation(e.target.checked)} />
                <span>Under Probation</span>
              </label>
              <button type="submit" className="bgg-btn-primary">Save Official HR Record</button>
            </form>

            <section className="bgg-card bgg-form-stack">
              <h3>Emergency Contact & Designation History</h3>
              <p className="bgg-muted-text">
                <strong>Emergency Contact:</strong> {empDetail.employee.emergency_contact_name || 'N/A'} ({empDetail.employee.emergency_contact_phone || 'N/A'})
              </p>
              {empDetail.history.map((h: any) => (
                <div key={h.id} className="bgg-note-bubble">
                  <strong>{h.previous_designation} &rarr; {h.new_designation}</strong>
                  <span className="bgg-muted-text">Effective {h.effective_date} &bull; Approved by {h.approved_by}</span>
                </div>
              ))}
            </section>
          </div>
        )}
      </div>
    );
  }

  if (subView === 'onboarding' || subView === 'offboarding') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>{subView === 'onboarding' ? 'Employee Onboarding Administration' : 'Employee Offboarding & Exit Management'}</h2>
            <p className="bgg-muted-text">Track formal onboarding checklists, asset returns, exit interviews, and IT access revocation coordination.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        {subView === 'onboarding' ? (
          <>
            <form
              className="bgg-card bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                await hrApi.addOnboardingTask({ employeeId: onbEmpId, title: onbTitle, category: onbCat });
                setOnbTitle('');
                setFeedback({ type: 'ok', text: 'Onboarding task assigned.' });
                await loadData();
              }}
            >
              <div className="bgg-inline-icon-text"><Compass size={18} className="bgg-text-primary" /><h3>Assign Onboarding Task</h3></div>
              <div className="bgg-form-grid-3">
                <select value={onbEmpId} onChange={(e) => setOnbEmpId(Number(e.target.value))}>
                  {empData.employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>)}
                </select>
                <select value={onbCat} onChange={(e) => setOnbCat(e.target.value)}>
                  <option value="Documents">Documents</option>
                  <option value="IT Setup">IT Setup</option>
                  <option value="Policies">Policies</option>
                  <option value="Orientation">Orientation</option>
                </select>
                <input type="text" placeholder="Task Title" value={onbTitle} onChange={(e) => setOnbTitle(e.target.value)} required />
              </div>
              <button type="submit" className="bgg-btn-primary">Assign Onboarding Task</button>
            </form>
            <section className="bgg-card bgg-form-stack">
              <h3>Company Onboarding Checklist Progress</h3>
              {lifecycle.onboarding.map((item) => (
                <div key={item.id} className="bgg-list-row">
                  <span><strong>{item.employee_name}:</strong> {item.title} ({item.category})</span>
                  <span className={`bgg-badge ${item.is_completed ? 'bgg-badge-ok' : ''}`}>{item.is_completed ? 'Completed' : 'Pending'}</span>
                </div>
              ))}
            </section>
          </>
        ) : (
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text"><UserMinus size={18} className="bgg-text-primary" /><h3>Offboarding Requests & Exit Coordination</h3></div>
            {lifecycle.offboarding.length === 0 ? (
              <p className="bgg-empty-inline">No active resignation or offboarding requests.</p>
            ) : (
              lifecycle.offboarding.map((o) => (
                <div key={o.id} className="bgg-note-bubble">
                  <div className="bgg-card-header">
                    <strong>{o.employee_name} ({o.employee_code}) — Last Working Day: {o.last_working_day}</strong>
                    <span className="bgg-badge">{o.status}</span>
                  </div>
                  <p className="bgg-muted-text">Reason: {o.reason} &bull; Assets: {o.asset_return_status} &bull; Settlement: {o.settlement_status}</p>
                  <div className="bgg-inline-actions">
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={async () => {
                        await hrApi.updateOffboarding(o.id, { status: 'Exit Interview Scheduled', exitInterviewDate: today, assetReturnStatus: 'Verified Returned' });
                        setFeedback({ type: 'ok', text: 'Offboarding status updated.' });
                        await loadData();
                      }}
                    >
                      Verify Assets & Schedule Exit Interview
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </div>
    );
  }

  if (subView === 'attendance') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>HR Attendance Administration</h2>
            <p className="bgg-muted-text">Review company-wide attendance and correction requests while preserving original employee-reported entries.</p>
          </div>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text"><Clock size={18} className="bgg-text-primary" /><h3>Attendance Correction Queue</h3></div>
          {attData.corrections.map((c) => (
            <div key={c.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>{c.employee_name} ({c.employee_code}) — {c.attendance_date}</strong>
                <span className="bgg-badge">{c.status}</span>
              </div>
              <p className="bgg-muted-text">
                Original: {c.original_login_time ?? 'N/A'}–{c.original_logout_time ?? 'N/A'} &rarr; Requested: {c.requested_login_time ?? '—'}–{c.requested_logout_time ?? '—'} ({c.reason})
              </p>
              {c.status === 'Pending' && (
                <div className="bgg-inline-form">
                  <input type="text" placeholder="HR remarks..." value={remarksMap[c.id] ?? ''} onChange={(e) => setRemarksMap((p) => ({ ...p, [c.id]: e.target.value }))} />
                  <button
                    type="button"
                    className="bgg-btn-primary"
                    onClick={async () => {
                      await hrApi.reviewCorrection(c.id, 'Approved', remarksMap[c.id] ?? 'Approved by HR');
                      setFeedback({ type: 'ok', text: 'Correction approved & audited.' });
                      await loadData();
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="bgg-btn-outline"
                    onClick={async () => {
                      await hrApi.reviewCorrection(c.id, 'Rejected', remarksMap[c.id] ?? 'Rejected by HR');
                      setFeedback({ type: 'ok', text: 'Correction rejected.' });
                      await loadData();
                    }}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>

        <section className="bgg-card">
          <h3>Company Attendance Log ({attData.records.length})</h3>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Employee</th><th>Dept</th><th>Date</th><th>Reported Login/Out</th><th>Status</th></tr></thead>
              <tbody>
                {attData.records.slice(0, 20).map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.employee_name}</strong></td>
                    <td>{r.department_name}</td>
                    <td>{r.attendance_date}</td>
                    <td>{r.reported_login_time} &rarr; {r.reported_logout_time ?? (r.missing_checkout ? 'Missing Checkout' : 'Active')}</td>
                    <td>
                      <span className="bgg-badge">{r.status}</span>
                      {Boolean(r.missing_checkout) && <span className="bgg-badge bgg-badge-high">Missing Checkout</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'leaves') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>HR Leave Management & Policy Configuration</h2>
            <p className="bgg-muted-text">Configure company leave policies, review requests, and forward to managers when needed.</p>
          </div>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await hrApi.saveLeavePolicy({ category: polCat, annualQuota: Number(polQuota), description: polDesc });
            setPolCat('');
            setPolDesc('');
            setFeedback({ type: 'ok', text: 'Leave policy updated.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><CalendarOff size={18} className="bgg-text-primary" /><h3>Configure Leave Policy</h3></div>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Leave Type Name" value={polCat} onChange={(e) => setPolCat(e.target.value)} required />
            <input type="number" min="1" placeholder="Annual Quota (Days)" value={polQuota} onChange={(e) => setPolQuota(e.target.value)} required />
            <input type="text" placeholder="Policy Description" value={polDesc} onChange={(e) => setPolDesc(e.target.value)} />
          </div>
          <button type="submit" className="bgg-btn-primary">Save Leave Policy</button>
        </form>

        <section className="bgg-card">
          <h3>Company Leave Applications ({leaveData.requests.length})</h3>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Employee</th><th>Category & Dates</th><th>Reason</th><th>Status</th><th>HR Action</th></tr></thead>
              <tbody>
                {leaveData.requests.map((lr) => (
                  <tr key={lr.id}>
                    <td><strong>{lr.employee_name}</strong><div className="bgg-table-sub">{lr.department_name}</div></td>
                    <td>{lr.category} ({lr.total_days}d)<div className="bgg-table-sub">{lr.start_date} &rarr; {lr.end_date}</div></td>
                    <td>{lr.reason}</td>
                    <td><span className="bgg-badge">{lr.status}</span></td>
                    <td>
                      {lr.status === 'Pending' && (
                        <div className="bgg-inline-actions">
                          <button
                            type="button"
                            className="bgg-btn-primary"
                            onClick={async () => {
                              await hrApi.reviewLeave(lr.id, 'Approved', 'Approved by HR');
                              await loadData();
                              onChanged?.();
                            }}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="bgg-btn-outline"
                            onClick={async () => {
                              await hrApi.reviewLeave(lr.id, 'Rejected', 'Rejected by HR');
                              await loadData();
                              onChanged?.();
                            }}
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            className="bgg-btn-outline"
                            onClick={async () => {
                              await hrApi.reviewLeave(lr.id, 'Forward to Manager', 'Manager sign-off needed');
                              await loadData();
                            }}
                          >
                            Forward Manager
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>HR Payroll Coordination</h2>
          <p className="bgg-muted-text">Coordinate salary revisions with Finance and monitor payslip readiness. Finance retains sole control over payroll calculations and payments.</p>
        </div>
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await hrApi.submitPayrollCoordination({
              employeeId: coordEmpId,
              changeType: coordType,
              proposedAmount: Number(coordAmount),
              effectiveDate: coordDate,
              justification: coordJust,
            });
            setCoordJust('');
            setFeedback({ type: 'ok', text: 'Salary coordination request sent to Finance.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><Wallet size={18} className="bgg-text-primary" /><h3>Coordinate Salary Change with Finance</h3></div>
          <select value={coordEmpId} onChange={(e) => setCoordEmpId(Number(e.target.value))}>
            {empData.employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>)}
          </select>
          <div className="bgg-form-grid-3">
            <input type="text" value={coordType} onChange={(e) => setCoordType(e.target.value)} required />
            <input type="number" min="1" value={coordAmount} onChange={(e) => setCoordAmount(e.target.value)} required />
            <input type="date" value={coordDate} onChange={(e) => setCoordDate(e.target.value)} required />
          </div>
          <textarea rows={2} placeholder="Justification for Finance review..." value={coordJust} onChange={(e) => setCoordJust(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Submit to Finance</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Payslip Availability & Coordination Queue</h3>
          {payCoord.coordinationRequests.map((cr) => (
            <div key={cr.id} className="bgg-note-bubble">
              <strong>{cr.employee_name}: {cr.change_type} (+${cr.proposed_amount})</strong>
              <span className="bgg-muted-text">Effective {cr.effective_date} &bull; {cr.finance_status}</span>
            </div>
          ))}
          {payCoord.payslipStatus.slice(0, 6).map((ps) => (
            <div key={ps.id} className="bgg-list-row">
              <span><strong>{ps.employee_name}:</strong> {ps.payslip_number}</span>
              <span className="bgg-badge bgg-badge-ok">{ps.payment_status}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
