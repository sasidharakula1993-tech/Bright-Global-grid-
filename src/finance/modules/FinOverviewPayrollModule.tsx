import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  PieChart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { financeApi } from '../services/financeApi';
import type { FinanceModuleId } from '../constants/navigation';

interface Props {
  subView: 'overview' | 'payroll' | 'salaries';
  overviewData: Record<string, any> | null;
  onNavigate: (id: FinanceModuleId) => void;
  onChanged: () => void;
}

const NEXT_STAGE: Record<string, string | null> = {
  Draft: 'Calculated',
  Calculated: 'Under Review',
  'Under Review': 'Approved',
  Approved: 'Payment Processing',
  'Payment Processing': 'Paid',
  Paid: null,
};

export const FinOverviewPayrollModule: React.FC<Props> = ({
  subView,
  overviewData,
  onNavigate,
  onChanged,
}) => {
  const [payroll, setPayroll] = useState<{
    cycles: any[];
    salaries: any[];
    records: any[];
    hrCoordRequests: any[];
    employees: any[];
  }>({ cycles: [], salaries: [], records: [], hrCoordRequests: [], employees: [] });
  const [payMonth, setPayMonth] = useState(String(new Date().getMonth() + 1));
  const [payYear, setPayYear] = useState(String(new Date().getFullYear()));
  const [batchRefMap, setBatchRefMap] = useState<Record<number, string>>({});
  const [salForm, setSalForm] = useState({
    employeeId: '',
    basicSalary: '6200',
    hra: '2480',
    otherAllowances: '920',
    standardDeductions: '420',
    taxRatePercent: '18',
    revisionNote: 'Annual Compensation Update',
  });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadPayroll = async () => {
    try {
      const data = await financeApi.getPayroll();
      setPayroll(data);
      if (!salForm.employeeId && data.employees.length > 0) {
        setSalForm((f) => ({ ...f, employeeId: String(data.employees[0].id) }));
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    if (subView !== 'overview') loadPayroll();
  }, [subView]);

  if (subView === 'overview' && overviewData) {
    const { profile, summaryCards, deptBudgets } = overviewData;
    const cards: Array<{
      label: string;
      value: string | number;
      icon: React.ComponentType<{ size?: number }>;
      target: FinanceModuleId;
      accent?: boolean;
    }> = [
      { label: 'Total Company Revenue', value: `$${Number(summaryCards.totalRevenue).toLocaleString()}`, icon: TrendingUp, target: 'invoices', accent: true },
      { label: 'Total Expenses', value: `$${Number(summaryCards.totalExpenses).toLocaleString()}`, icon: DollarSign, target: 'expenses' },
      { label: 'Available Budget', value: `$${Number(summaryCards.availableBudget).toLocaleString()}`, icon: PieChart, target: 'budgets' },
      { label: 'Monthly Expenses', value: `$${Number(summaryCards.monthlyExpenses).toLocaleString()}`, icon: CreditCard, target: 'expenses' },
      { label: 'Pending Payments', value: summaryCards.pendingPayments, icon: Clock, target: 'payments' },
      { label: 'Completed Payments', value: summaryCards.completedPayments, icon: CheckCircle2, target: 'payments' },
      { label: 'Pending Salary Processing', value: summaryCards.pendingSalaryProcessing, icon: Wallet, target: 'payroll' },
      { label: 'Payroll Completed', value: summaryCards.payrollCompleted, icon: CheckCircle2, target: 'payroll' },
      { label: 'Outstanding Invoices', value: summaryCards.outstandingInvoices, icon: FileSpreadsheet, target: 'invoices' },
      { label: 'Dept Budget Utilization', value: `${summaryCards.budgetUtilizationPct}%`, icon: Building2, target: 'dept-budgets' },
      { label: 'Financial Transactions', value: summaryCards.financialTransactions, icon: ArrowLeftRight, target: 'transactions' },
      { label: 'Upcoming Obligations', value: summaryCards.upcomingObligations, icon: AlertCircle, target: 'tax-compliance' },
    ];

    return (
      <div className="bgg-module-stack">
        <section className="bgg-welcome-banner">
          <div className="bgg-welcome-main">
            <div className="bgg-welcome-badge">
              <span>BRIGHT GRID GLOBAL &bull; CORPORATE FINANCE &amp; TREASURY</span>
            </div>
            <h2>Welcome, {profile?.full_name}</h2>
            <p className="bgg-welcome-meta">
              <span><strong>Finance ID:</strong> {profile?.employee_code}</span>
              <span>&bull;</span>
              <span><strong>Designation:</strong> {profile?.designation}</span>
              <span>&bull;</span>
              <span><strong>Date:</strong> {profile?.currentDate}</span>
            </p>
          </div>
          <div className="bgg-inline-actions">
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('payroll')}>Manage Payroll</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('expenses')}>Review Expenses</button>
            <button type="button" className="bgg-btn-outline" onClick={() => onNavigate('reports')}>Financial Reports</button>
          </div>
        </section>

        <section className="bgg-kpi-grid" aria-label="Finance Overview Metrics">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.label}
                type="button"
                className={`bgg-kpi-card ${c.accent ? 'is-accent' : ''}`}
                onClick={() => onNavigate(c.target)}
              >
                <div className="bgg-kpi-top">
                  <span className="bgg-kpi-label">{c.label}</span>
                  <span className="bgg-kpi-icon"><Icon size={18} /></span>
                </div>
                <strong className="bgg-kpi-value">{c.value}</strong>
              </button>
            );
          })}
        </section>

        <section className="bgg-card">
          <div className="bgg-card-header">
            <h3>Department Budget Utilization</h3>
            <button type="button" className="bgg-btn-secondary" onClick={() => onNavigate('dept-budgets')}>Manage Budgets</button>
          </div>
          <div className="bgg-progress-list">
            {(deptBudgets ?? []).map((b: any) => {
              const pct = b.annual_budget_usd > 0 ? Math.round((Number(b.utilized_budget_usd) / Number(b.annual_budget_usd)) * 100) : 0;
              return (
                <div key={b.department_id} className="bgg-progress-row">
                  <div className="bgg-progress-head">
                    <strong>{b.name}</strong>
                    <span>${Number(b.utilized_budget_usd).toLocaleString()} / ${Number(b.annual_budget_usd).toLocaleString()} ({pct}%)</span>
                  </div>
                  <div className="bgg-progress-track">
                    <div className="bgg-progress-fill" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  const createCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await financeApi.createPayrollCycle(Number(payMonth), Number(payYear));
      setFeedback({ type: 'ok', text: `Payroll cycle ${payMonth}/${payYear} calculated and created.` });
      await loadPayroll();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const advanceCycle = async (c: any) => {
    const next = NEXT_STAGE[c.status];
    if (!next) return;
    setFeedback(null);
    try {
      const ref = batchRefMap[c.id] || `ACH-${c.cycle_code}`;
      await financeApi.advancePayrollCycle(c.id, next, next === 'Paid' ? ref : undefined);
      setFeedback({ type: 'ok', text: `${c.cycle_code} transitioned to ${next}.` });
      await loadPayroll();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const saveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await financeApi.updateSalaryStructure(Number(salForm.employeeId), {
        basicSalary: Number(salForm.basicSalary),
        hra: Number(salForm.hra),
        otherAllowances: Number(salForm.otherAllowances),
        standardDeductions: Number(salForm.standardDeductions),
        taxRatePercent: Number(salForm.taxRatePercent),
        revisionNote: salForm.revisionNote,
      });
      setFeedback({ type: 'ok', text: 'Employee salary structure updated with audit trail.' });
      await loadPayroll();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {subView === 'payroll' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header">
              <div>
                <h3>Create &amp; Calculate Monthly Payroll Cycle</h3>
                <p>Workflow: Draft &rarr; Calculated &rarr; Under Review &rarr; Approved &rarr; Payment Processing &rarr; Paid</p>
              </div>
            </div>
            <form className="bgg-inline-form" onSubmit={createCycle}>
              <input className="bgg-input" type="number" min="1" max="12" value={payMonth} onChange={(e) => setPayMonth(e.target.value)} aria-label="Pay Month" />
              <input className="bgg-input" type="number" min="2024" max="2035" value={payYear} onChange={(e) => setPayYear(e.target.value)} aria-label="Pay Year" />
              <button type="submit" className="bgg-btn-primary">Calculate New Cycle</button>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Payroll Cycles &amp; Approval Pipeline</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead>
                  <tr><th>Cycle</th><th>Period</th><th>Gross</th><th>Net Payout</th><th>Status</th><th>Reference</th><th>Advance Stage</th></tr>
                </thead>
                <tbody>
                  {payroll.cycles.map((c) => {
                    const next = NEXT_STAGE[c.status];
                    return (
                      <tr key={c.id}>
                        <td><strong>{c.cycle_code}</strong></td>
                        <td>{c.pay_month}/{c.pay_year}</td>
                        <td>${Number(c.total_gross_usd).toLocaleString()}</td>
                        <td>${Number(c.total_net_usd).toLocaleString()}</td>
                        <td><span className="bgg-badge is-blue">{c.status}</span></td>
                        <td>{c.payment_reference || '—'}</td>
                        <td>
                          {next ? (
                            <div className="bgg-inline-actions">
                              {next === 'Paid' && (
                                <input
                                  className="bgg-input"
                                  placeholder="ACH Batch Ref"
                                  value={batchRefMap[c.id] ?? `ACH-${c.cycle_code}`}
                                  onChange={(e) => setBatchRefMap({ ...batchRefMap, [c.id]: e.target.value })}
                                />
                              )}
                              <button type="button" className="bgg-btn-primary" onClick={() => advanceCycle(c)}>
                                Move to {next}
                              </button>
                            </div>
                          ) : (
                            <span className="bgg-badge is-green">Settled</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>HR Salary Coordination Requests</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Employee</th><th>Type</th><th>Proposed Delta</th><th>Effective</th><th>Status</th></tr></thead>
                <tbody>
                  {payroll.hrCoordRequests.map((r) => (
                    <tr key={r.id}>
                      <td>{r.employee_name}</td>
                      <td>{r.change_type}</td>
                      <td>+${Number(r.proposed_amount).toLocaleString()}</td>
                      <td>{r.effective_date}</td>
                      <td><span className="bgg-badge is-amber">{r.finance_status}</span></td>
                    </tr>
                  ))}
                  {payroll.hrCoordRequests.length === 0 && <tr><td colSpan={5}>No pending HR coordination requests.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'salaries' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Update Employee Salary Structure</h3></div>
            <form className="bgg-form-grid" onSubmit={saveSalary}>
              <div className="bgg-form-field">
                <label>Employee</label>
                <select className="bgg-input" value={salForm.employeeId} onChange={(e) => setSalForm({ ...salForm, employeeId: e.target.value })}>
                  {payroll.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_code})</option>
                  ))}
                </select>
              </div>
              <div className="bgg-form-field">
                <label>Basic Salary ($)</label>
                <input className="bgg-input" type="number" value={salForm.basicSalary} onChange={(e) => setSalForm({ ...salForm, basicSalary: e.target.value })} required />
              </div>
              <div className="bgg-form-field">
                <label>HRA ($)</label>
                <input className="bgg-input" type="number" value={salForm.hra} onChange={(e) => setSalForm({ ...salForm, hra: e.target.value })} />
              </div>
              <div className="bgg-form-field">
                <label>Other Allowances ($)</label>
                <input className="bgg-input" type="number" value={salForm.otherAllowances} onChange={(e) => setSalForm({ ...salForm, otherAllowances: e.target.value })} />
              </div>
              <div className="bgg-form-field">
                <label>Deductions ($)</label>
                <input className="bgg-input" type="number" value={salForm.standardDeductions} onChange={(e) => setSalForm({ ...salForm, standardDeductions: e.target.value })} />
              </div>
              <div className="bgg-form-field">
                <label>Tax Rate (%)</label>
                <input className="bgg-input" type="number" value={salForm.taxRatePercent} onChange={(e) => setSalForm({ ...salForm, taxRatePercent: e.target.value })} />
              </div>
              <div className="bgg-form-field bgg-col-span-2">
                <label>Revision Note</label>
                <input className="bgg-input" value={salForm.revisionNote} onChange={(e) => setSalForm({ ...salForm, revisionNote: e.target.value })} />
              </div>
              <div className="bgg-form-actions">
                <button type="submit" className="bgg-btn-primary">Save Salary Record</button>
              </div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Employee Salary Records</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Employee</th><th>Dept</th><th>Basic</th><th>Allowances</th><th>Tax %</th><th>Est. Net</th><th>Effective</th></tr></thead>
                <tbody>
                  {payroll.salaries.map((s) => {
                    const gross = Number(s.basic_salary) + Number(s.hra) + Number(s.other_allowances);
                    const net = gross - Number(s.standard_deductions) - (gross * Number(s.tax_rate_percent)) / 100;
                    return (
                      <tr key={s.id}>
                        <td><strong>{s.full_name}</strong> ({s.employee_code})</td>
                        <td>{s.department_name}</td>
                        <td>${Number(s.basic_salary).toLocaleString()}</td>
                        <td>${(Number(s.hra) + Number(s.other_allowances)).toLocaleString()}</td>
                        <td>{s.tax_rate_percent}%</td>
                        <td><strong>${net.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></td>
                        <td>{s.effective_date}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
