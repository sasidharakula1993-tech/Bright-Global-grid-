import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { financeApi } from '../services/financeApi';
import type { FinanceModuleId } from '../constants/navigation';
import { AccountSecurityPanel } from '../../components/AccountSecurityPanel';

interface Props {
  subView: Exclude<FinanceModuleId, 'overview' | 'payroll' | 'salaries'>;
  onChanged: () => void;
}

export const FinOpsReportsModule: React.FC<Props> = ({ subView, onChanged }) => {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<{ departments: any[]; requests: any[] }>({ departments: [], requests: [] });
  const [invVnd, setInvVnd] = useState<{ vendors: any[]; invoices: any[]; taxCompliance: any[] }>({
    vendors: [],
    invoices: [],
    taxCompliance: [],
  });
  const [notifications, setNotifications] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [budgetEdit, setBudgetEdit] = useState<Record<number, string>>({});
  const [payForm, setPayForm] = useState({ paymentType: 'Vendor Payment', payeeName: '', amountUsd: '', paymentRef: '', confirmNow: true });
  const [vndForm, setVndForm] = useState({ name: '', category: 'Operations', contactEmail: '', taxId: '' });
  const [invForm, setInvForm] = useState<{ invoiceType: 'Customer' | 'Vendor'; partyName: string; subtotalUsd: string; taxUsd: string; dueDate: string }>({
    invoiceType: 'Customer',
    partyName: '',
    subtotalUsd: '',
    taxUsd: '0',
    dueDate: '2027-01-31',
  });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'expenses') {
        setExpenses((await financeApi.getExpenses()).expenses);
      } else if (subView === 'payments' || subView === 'transactions') {
        setPayments((await financeApi.getPayments()).payments);
      } else if (subView === 'budgets' || subView === 'dept-budgets') {
        setBudgets(await financeApi.getBudgets());
      } else if (subView === 'invoices' || subView === 'vendors' || subView === 'tax-compliance') {
        setInvVnd(await financeApi.getInvoicesVendors());
      } else if (subView === 'notifications') {
        setNotifications((await financeApi.getNotifications()).notifications);
      } else if (subView === 'profile' || subView === 'settings') {
        setProfile((await financeApi.getProfile()).profile);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    setFeedback(null);
    loadData();
  }, [subView]);

  const handleExpenseDecision = async (id: number, decision: 'Approved' | 'Rejected' | 'Paid') => {
    setFeedback(null);
    try {
      const ref = decision === 'Paid' ? `EXP-REIMB-${id}-${Date.now().toString().slice(-4)}` : undefined;
      await financeApi.reviewExpense(id, decision, decision === 'Rejected' ? 'Insufficient receipt documentation' : undefined, ref);
      setFeedback({ type: 'ok', text: `Expense #${id} marked ${decision}.` });
      await loadData();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await financeApi.createPayment({
        paymentType: payForm.paymentType,
        payeeName: payForm.payeeName,
        amountUsd: Number(payForm.amountUsd),
        paymentRef: payForm.paymentRef,
        confirmNow: payForm.confirmNow,
      });
      setPayForm({ paymentType: 'Vendor Payment', payeeName: '', amountUsd: '', paymentRef: '', confirmNow: true });
      setFeedback({ type: 'ok', text: 'Payment transaction recorded.' });
      await loadData();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleSaveBudget = async (deptId: number) => {
    setFeedback(null);
    try {
      await financeApi.updateDeptBudget(deptId, Number(budgetEdit[deptId] ?? 0));
      setFeedback({ type: 'ok', text: 'Department annual budget updated.' });
      await loadData();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleBudgetReq = async (id: number, decision: 'Approved' | 'Rejected') => {
    setFeedback(null);
    try {
      await financeApi.reviewBudgetRequest(id, decision);
      setFeedback({ type: 'ok', text: `Budget request ${decision}.` });
      await loadData();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await financeApi.createVendor(vndForm);
      setVndForm({ name: '', category: 'Operations', contactEmail: '', taxId: '' });
      setFeedback({ type: 'ok', text: 'Vendor registered.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await financeApi.createInvoice({
        invoiceType: invForm.invoiceType,
        partyName: invForm.partyName,
        subtotalUsd: Number(invForm.subtotalUsd),
        taxUsd: Number(invForm.taxUsd),
        dueDate: invForm.dueDate,
      });
      setInvForm({ invoiceType: 'Customer', partyName: '', subtotalUsd: '', taxUsd: '0', dueDate: '2027-01-31' });
      setFeedback({ type: 'ok', text: 'Invoice generated.' });
      await loadData();
      onChanged();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  return (
    <div className="bgg-module-stack">
      {feedback && <div className={`bgg-feedback bgg-feedback-${feedback.type}`}>{feedback.text}</div>}

      {subView === 'expenses' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Employee Expense Claims &amp; Reimbursements</h3></div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Claim</th><th>Employee</th><th>Category</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td><strong>{ex.title}</strong><div className="bgg-muted">{ex.expense_date}</div></td>
                    <td>{ex.employee_name}</td>
                    <td>{ex.category}</td>
                    <td>${Number(ex.amount).toLocaleString()}</td>
                    <td><span className="bgg-badge is-blue">{ex.status}</span></td>
                    <td>
                      {ex.status !== 'Paid' ? (
                        <div className="bgg-inline-actions">
                          <button type="button" className="bgg-btn-outline" onClick={() => handleExpenseDecision(ex.id, 'Approved')}>Approve</button>
                          <button type="button" className="bgg-btn-primary" onClick={() => handleExpenseDecision(ex.id, 'Paid')}>Confirm &amp; Pay</button>
                          <button type="button" className="bgg-btn-outline" onClick={() => handleExpenseDecision(ex.id, 'Rejected')}>Reject</button>
                        </div>
                      ) : (
                        <span className="bgg-badge is-green">Settled</span>
                      )}
                    </td>
                  </tr>
                ))}
                {expenses.length === 0 && <tr><td colSpan={6}>No expense claims recorded.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(subView === 'payments' || subView === 'transactions') && (
        <>
          {subView === 'payments' && (
            <section className="bgg-card">
              <div className="bgg-card-header"><h3>Record Confirmed Payment</h3></div>
              <form className="bgg-form-grid" onSubmit={handleCreatePayment}>
                <div className="bgg-form-field">
                  <label>Type</label>
                  <select className="bgg-input" value={payForm.paymentType} onChange={(e) => setPayForm({ ...payForm, paymentType: e.target.value })}>
                    <option>Vendor Payment</option>
                    <option>Employee Reimbursement</option>
                    <option>Tax Settlement</option>
                  </select>
                </div>
                <div className="bgg-form-field">
                  <label>Payee Name</label>
                  <input className="bgg-input" value={payForm.payeeName} onChange={(e) => setPayForm({ ...payForm, payeeName: e.target.value })} required />
                </div>
                <div className="bgg-form-field">
                  <label>Amount (USD)</label>
                  <input className="bgg-input" type="number" min="1" value={payForm.amountUsd} onChange={(e) => setPayForm({ ...payForm, amountUsd: e.target.value })} required />
                </div>
                <div className="bgg-form-field">
                  <label>Payment Reference</label>
                  <input className="bgg-input" value={payForm.paymentRef} onChange={(e) => setPayForm({ ...payForm, paymentRef: e.target.value })} required />
                </div>
                <div className="bgg-form-actions">
                  <button type="submit" className="bgg-btn-primary">Execute &amp; Record Payment</button>
                </div>
              </form>
            </section>
          )}

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>{subView === 'payments' ? 'Payment Ledger' : 'Financial Transactions Audit Log'}</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Reference</th><th>Type</th><th>Payee</th><th>Amount</th><th>Confirmed By</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.payment_ref}</strong></td>
                      <td>{p.payment_type}</td>
                      <td>{p.payee_name}</td>
                      <td>${Number(p.amount_usd).toLocaleString()}</td>
                      <td>{p.confirmed_by || 'Pending'}</td>
                      <td><span className="bgg-badge is-green">{p.status}</span></td>
                      <td>{p.payment_date}</td>
                    </tr>
                  ))}
                  {payments.length === 0 && <tr><td colSpan={7}>No financial transactions yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {(subView === 'budgets' || subView === 'dept-budgets') && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Department Budget Allocations</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Department</th><th>Annual Budget ($)</th><th>Utilized ($)</th><th>Adjust Annual Budget</th></tr></thead>
                <tbody>
                  {budgets.departments.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.name}</strong> ({d.code})</td>
                      <td>${Number(d.annual_budget_usd).toLocaleString()}</td>
                      <td>${Number(d.utilized_budget_usd).toLocaleString()}</td>
                      <td>
                        <div className="bgg-inline-actions">
                          <input
                            className="bgg-input"
                            type="number"
                            placeholder={String(d.annual_budget_usd)}
                            value={budgetEdit[d.id] ?? ''}
                            onChange={(e) => setBudgetEdit({ ...budgetEdit, [d.id]: e.target.value })}
                          />
                          <button type="button" className="bgg-btn-primary" onClick={() => handleSaveBudget(d.id)}>Update</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Manager Budget Requests</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Department</th><th>Requested By</th><th>Title</th><th>Amount</th><th>Status</th><th>Decision</th></tr></thead>
                <tbody>
                  {budgets.requests.map((r) => (
                    <tr key={r.id}>
                      <td>{r.department_name}</td>
                      <td>{r.manager_name}</td>
                      <td>{r.title}</td>
                      <td>${Number(r.amount_usd).toLocaleString()}</td>
                      <td><span className="bgg-badge is-blue">{r.status}</span></td>
                      <td>
                        {r.status.startsWith('Pending') ? (
                          <div className="bgg-inline-actions">
                            <button type="button" className="bgg-btn-primary" onClick={() => handleBudgetReq(r.id, 'Approved')}>Approve</button>
                            <button type="button" className="bgg-btn-outline" onClick={() => handleBudgetReq(r.id, 'Rejected')}>Reject</button>
                          </div>
                        ) : 'Reviewed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'invoices' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Create Invoice</h3></div>
            <form className="bgg-form-grid" onSubmit={handleCreateInvoice}>
              <div className="bgg-form-field">
                <label>Invoice Type</label>
                <select className="bgg-input" value={invForm.invoiceType} onChange={(e) => setInvForm({ ...invForm, invoiceType: e.target.value as 'Customer' | 'Vendor' })}>
                  <option value="Customer">Customer</option>
                  <option value="Vendor">Vendor</option>
                </select>
              </div>
              <div className="bgg-form-field">
                <label>Party Name</label>
                <input className="bgg-input" value={invForm.partyName} onChange={(e) => setInvForm({ ...invForm, partyName: e.target.value })} required />
              </div>
              <div className="bgg-form-field">
                <label>Subtotal ($)</label>
                <input className="bgg-input" type="number" value={invForm.subtotalUsd} onChange={(e) => setInvForm({ ...invForm, subtotalUsd: e.target.value })} required />
              </div>
              <div className="bgg-form-field">
                <label>Tax ($)</label>
                <input className="bgg-input" type="number" value={invForm.taxUsd} onChange={(e) => setInvForm({ ...invForm, taxUsd: e.target.value })} />
              </div>
              <div className="bgg-form-field">
                <label>Due Date</label>
                <input className="bgg-input" type="date" value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} required />
              </div>
              <div className="bgg-form-actions">
                <button type="submit" className="bgg-btn-primary">Create Invoice</button>
              </div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Invoice Ledger</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Invoice #</th><th>Type</th><th>Party</th><th>Due Date</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  {invVnd.invoices.map((i) => (
                    <tr key={i.id}>
                      <td><strong>{i.invoice_number}</strong></td>
                      <td>{i.invoice_type}</td>
                      <td>{i.party_name}</td>
                      <td>{i.due_date}</td>
                      <td>${Number(i.total_usd).toLocaleString()}</td>
                      <td><span className="bgg-badge is-blue">{i.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'vendors' && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Add Approved Vendor</h3></div>
            <form className="bgg-form-grid" onSubmit={handleCreateVendor}>
              <div className="bgg-form-field">
                <label>Vendor Name</label>
                <input className="bgg-input" value={vndForm.name} onChange={(e) => setVndForm({ ...vndForm, name: e.target.value })} required />
              </div>
              <div className="bgg-form-field">
                <label>Category</label>
                <input className="bgg-input" value={vndForm.category} onChange={(e) => setVndForm({ ...vndForm, category: e.target.value })} />
              </div>
              <div className="bgg-form-field">
                <label>Contact Email</label>
                <input className="bgg-input" type="email" value={vndForm.contactEmail} onChange={(e) => setVndForm({ ...vndForm, contactEmail: e.target.value })} required />
              </div>
              <div className="bgg-form-field">
                <label>Tax ID</label>
                <input className="bgg-input" value={vndForm.taxId} onChange={(e) => setVndForm({ ...vndForm, taxId: e.target.value })} />
              </div>
              <div className="bgg-form-actions">
                <button type="submit" className="bgg-btn-primary">Register Vendor</button>
              </div>
            </form>
          </section>

          <section className="bgg-card">
            <div className="bgg-card-header"><h3>Vendor Directory</h3></div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <thead><tr><th>Code</th><th>Vendor</th><th>Category</th><th>Email</th><th>Tax ID</th><th>Status</th></tr></thead>
                <tbody>
                  {invVnd.vendors.map((v) => (
                    <tr key={v.id}>
                      <td>{v.vendor_code}</td>
                      <td><strong>{v.name}</strong></td>
                      <td>{v.category}</td>
                      <td>{v.contact_email}</td>
                      <td>{v.tax_id || '—'}</td>
                      <td><span className="bgg-badge is-green">{v.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {subView === 'tax-compliance' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Statutory Tax &amp; Compliance Records</h3></div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Filing Name</th><th>Period</th><th>Document Ref</th><th>Due Date</th><th>Estimated Amount</th><th>Status</th></tr></thead>
              <tbody>
                {invVnd.taxCompliance.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.filing_name}</strong></td>
                    <td>{t.tax_period}</td>
                    <td>{t.document_ref || '—'}</td>
                    <td>{t.due_date}</td>
                    <td>${Number(t.estimated_amount_usd).toLocaleString()}</td>
                    <td><span className="bgg-badge is-blue">{t.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subView === 'reports' && (
        <section className="bgg-card">
          <div className="bgg-card-header"><h3>Authorized Financial Reports Export</h3></div>
          <div className="bgg-grid-3">
            {['Monthly Financial Report', 'Payroll Report', 'Employee Salary Report', 'Expense Report', 'Department Budget Report', 'Outstanding Invoice Report'].map((kind) => (
              <div key={kind} className="bgg-subcard">
                <h4>{kind}</h4>
                <div className="bgg-inline-actions">
                  <a className="bgg-btn-outline" href={financeApi.exportUrl(kind, 'csv')} target="_blank" rel="noreferrer">
                    <Download size={14} /> Excel (CSV)
                  </a>
                  <a className="bgg-btn-outline" href={financeApi.exportUrl(kind, 'html')} target="_blank" rel="noreferrer">
                    <Download size={14} /> PDF Print
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {subView === 'notifications' && (
        <section className="bgg-card">
          <div className="bgg-card-header">
            <h3>Finance Alerts &amp; Notifications</h3>
            <button
              type="button"
              className="bgg-btn-outline"
              onClick={async () => {
                await financeApi.markNotificationRead('all');
                await loadData();
                onChanged();
              }}
            >
              Mark All Read
            </button>
          </div>
          <div className="bgg-list-stack">
            {notifications.map((n) => (
              <div key={n.id} className="bgg-list-item">
                <div>
                  <strong>{n.title}</strong>
                  <p>{n.message}</p>
                </div>
                <div className="bgg-inline-actions">
                  <span className={`bgg-badge ${n.is_read ? '' : 'is-blue'}`}>{n.is_read ? 'Read' : n.type}</span>
                  {!n.is_read && (
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={async () => {
                        await financeApi.markNotificationRead(n.id);
                        await loadData();
                        onChanged();
                      }}
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
            {notifications.length === 0 && <p className="bgg-muted">No Finance notifications.</p>}
          </div>
        </section>
      )}

      {(subView === 'profile' || subView === 'settings') && profile && (
        <>
          <section className="bgg-card">
            <div className="bgg-card-header"><h3>{subView === 'profile' ? 'Finance Officer Profile' : 'Finance Portal Security Settings'}</h3></div>
            <div className="bgg-kv-grid">
              <div><span>Full Name</span><strong>{profile.full_name}</strong></div>
              <div><span>Employee ID</span><strong>{profile.employee_code}</strong></div>
              <div><span>Designation</span><strong>{profile.designation}</strong></div>
              <div><span>Department</span><strong>{profile.department_name}</strong></div>
              <div><span>Work Email</span><strong>{profile.work_email}</strong></div>
              <div><span>Access Scope</span><strong>Treasury, Payroll &amp; Corporate Ledger</strong></div>
            </div>
          </section>
          {subView === 'settings' && <AccountSecurityPanel />}
        </>
      )}
    </div>
  );
};
