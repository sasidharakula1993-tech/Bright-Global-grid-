import React, { useEffect, useState } from 'react';
import { Download, Lock, Plane, Receipt, Wallet } from 'lucide-react';
import { employeeApi } from '../services/employeeApi';

interface PayrollExpensesTravelModuleProps {
  subView: 'payroll' | 'expenses' | 'travel';
  onChanged?: () => void;
}

const EXPENSE_CATEGORIES = [
  'Travel Expenses',
  'Food Expenses',
  'Accommodation',
  'Transportation',
  'Office Purchases',
  'Internet / Phone Expenses',
  'Client Meeting Expenses',
  'Other Approved Expenses',
];

export const PayrollExpensesTravelModule: React.FC<PayrollExpensesTravelModuleProps> = ({
  subView,
  onChanged,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [payrollData, setPayrollData] = useState<Record<string, any> | null>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [travelRequests, setTravelRequests] = useState<any[]>([]);
  const [selectedPayslip, setSelectedPayslip] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Tax declaration form
  const [finYear, setFinYear] = useState(`${new Date().getFullYear()}-${new Date().getFullYear() + 1}`);
  const [regime, setRegime] = useState('Standard Itemized');
  const [sec80c, setSec80c] = useState('1500');
  const [sec80d, setSec80d] = useState('400');
  const [hraClaimed, setHraClaimed] = useState('2400');
  const [proofFileName, setProofFileName] = useState('');

  // Payroll query
  const [queryMonth, setQueryMonth] = useState(today.slice(0, 7));
  const [querySubject, setQuerySubject] = useState('');
  const [queryDesc, setQueryDesc] = useState('');

  // Expense form
  const [expDate, setExpDate] = useState(today);
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expReceipt, setExpReceipt] = useState('');
  const [expPayMethod, setExpPayMethod] = useState('Personal Card Reimbursement');
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null);
  const [draftAmount, setDraftAmount] = useState('');
  const [draftDesc, setDraftDesc] = useState('');

  // Travel form
  const [purpose, setPurpose] = useState('');
  const [destination, setDestination] = useState('');
  const [depDate, setDepDate] = useState(today);
  const [retDate, setRetDate] = useState(today);
  const [budget, setBudget] = useState('');
  const [travelPref, setTravelPref] = useState('Morning Economy Flight');
  const [accommReq, setAccommReq] = useState('Standard Partner Hotel');
  const [travelDoc, setTravelDoc] = useState('');

  const loadData = async () => {
    try {
      if (subView === 'payroll') {
        const res = await employeeApi.getPayroll();
        setPayrollData(res);
        if (!selectedPayslip && res.payslips?.length > 0) {
          setSelectedPayslip(res.payslips[0]);
        }
      } else if (subView === 'expenses') {
        const res = await employeeApi.getExpenses();
        setExpenses(res.expenses ?? []);
      } else {
        const res = await employeeApi.getTravel();
        setTravelRequests(res.requests ?? []);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'expenses') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Expense & Reimbursement Management</h2>
            <p className="bgg-muted-text">Save drafts, submit claims with receipts, track approvals, and download reports.</p>
          </div>
          <a href="/api/employee/expenses/export" className="bgg-btn-outline" download="bright-grid-expenses.csv">
            <Download size={16} />
            <span>Download Expense Report</span>
          </a>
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
              await employeeApi.submitExpense({
                expenseDate: expDate,
                category: expCategory,
                amount: Number(expAmount),
                description: expDesc,
                receiptName: expReceipt,
                paymentMethod: expPayMethod,
                asDraft: false,
              });
              setExpAmount('');
              setExpDesc('');
              setExpReceipt('');
              setFeedback({ type: 'ok', text: 'Expense claim submitted for Finance review.' });
              await loadData();
              onChanged?.();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <Receipt size={18} className="bgg-text-primary" />
              <h3>Submit Expense Claim</h3>
            </div>
          </div>

          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Expense Date
              <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Category
              <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="bgg-label">
              Amount (USD)
              <input type="number" step="0.01" min="0.01" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} required />
            </label>
          </div>

          <div className="bgg-form-grid-2">
            <label className="bgg-label">
              Receipt Filename / Reference
              <input type="text" placeholder="e.g. flight_receipt.pdf" value={expReceipt} onChange={(e) => setExpReceipt(e.target.value)} />
            </label>
            <label className="bgg-label">
              Reimbursement Method
              <select value={expPayMethod} onChange={(e) => setExpPayMethod(e.target.value)}>
                <option value="Personal Card Reimbursement">Personal Card Reimbursement</option>
                <option value="Corporate Direct Deposit">Corporate Direct Deposit</option>
              </select>
            </label>
          </div>

          <label className="bgg-label">
            Business Description
            <input type="text" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} required />
          </label>

          <div className="bgg-inline-actions">
            <button type="submit" className="bgg-btn-primary">Submit Expense Claim</button>
            <button
              type="button"
              className="bgg-btn-outline"
              onClick={async () => {
                try {
                  await employeeApi.submitExpense({
                    expenseDate: expDate,
                    category: expCategory,
                    amount: Number(expAmount),
                    description: expDesc,
                    receiptName: expReceipt,
                    paymentMethod: expPayMethod,
                    asDraft: true,
                  });
                  setExpAmount('');
                  setExpDesc('');
                  setFeedback({ type: 'ok', text: 'Expense claim saved as Draft.' });
                  await loadData();
                } catch (err) {
                  setFeedback({ type: 'err', text: (err as Error).message });
                }
              }}
            >
              Save as Draft
            </button>
          </div>
        </form>

        <section className="bgg-card">
          <h3>Expense Claims History</h3>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td>{ex.expense_date}</td>
                    <td>{ex.category}</td>
                    <td><strong>${Number(ex.amount).toFixed(2)}</strong></td>
                    <td>{ex.description}</td>
                    <td>
                      <span className="bgg-badge">{ex.status}</span>
                      {ex.rejection_reason && <div className="bgg-table-sub">{ex.rejection_reason}</div>}
                    </td>
                    <td>
                      {ex.status === 'Draft' ? (
                        editingDraftId === ex.id ? (
                          <div className="bgg-inline-actions">
                            <input
                              type="number"
                              step="0.01"
                              value={draftAmount}
                              onChange={(e) => setDraftAmount(e.target.value)}
                              style={{ width: 90 }}
                            />
                            <input
                              type="text"
                              value={draftDesc}
                              onChange={(e) => setDraftDesc(e.target.value)}
                              style={{ width: 150 }}
                            />
                            <button
                              type="button"
                              className="bgg-btn-primary"
                              onClick={async () => {
                                await employeeApi.updateDraftExpense(ex.id, {
                                  category: ex.category,
                                  amount: Number(draftAmount),
                                  description: draftDesc,
                                  submitNow: false,
                                });
                                setEditingDraftId(null);
                                setFeedback({ type: 'ok', text: 'Draft expense updated.' });
                                await loadData();
                              }}
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="bgg-inline-actions">
                            <button
                              type="button"
                              className="bgg-btn-outline"
                              onClick={() => {
                                setEditingDraftId(ex.id);
                                setDraftAmount(String(ex.amount));
                                setDraftDesc(ex.description);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="bgg-btn-primary"
                              onClick={async () => {
                                await employeeApi.updateDraftExpense(ex.id, {
                                  category: ex.category,
                                  amount: ex.amount,
                                  description: ex.description,
                                  submitNow: true,
                                });
                                setFeedback({ type: 'ok', text: 'Draft expense submitted for approval.' });
                                await loadData();
                              }}
                            >
                              Submit
                            </button>
                          </div>
                        )
                      ) : (
                        <span className="bgg-muted-text">{ex.reimbursement_date ?? ex.payment_method}</span>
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

  if (subView === 'travel') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Business Travel Management</h2>
            <p className="bgg-muted-text">
              Bookings remain marked <strong>Unconfirmed</strong> until finalized by the authorized corporate travel desk.
            </p>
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
              await employeeApi.submitTravel({
                purpose,
                destination,
                departureDate: depDate,
                returnDate: retDate,
                estimatedBudget: Number(budget),
                travelPreference: travelPref,
                accommodationRequest: accommReq,
                supportingDocName: travelDoc,
              });
              setPurpose('');
              setDestination('');
              setBudget('');
              setFeedback({ type: 'ok', text: 'Travel request submitted for approval.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <Plane size={18} className="bgg-text-primary" />
              <h3>Submit Corporate Travel Request</h3>
            </div>
          </div>

          <div className="bgg-form-grid-2">
            <label className="bgg-label">
              Travel Purpose
              <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Destination
              <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} required />
            </label>
          </div>

          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Departure Date
              <input type="date" value={depDate} onChange={(e) => setDepDate(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Return Date
              <input type="date" value={retDate} onChange={(e) => setRetDate(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Estimated Budget (USD)
              <input type="number" min="1" value={budget} onChange={(e) => setBudget(e.target.value)} required />
            </label>
          </div>

          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Travel Preferences
              <input type="text" value={travelPref} onChange={(e) => setTravelPref(e.target.value)} />
            </label>
            <label className="bgg-label">
              Accommodation Request
              <input type="text" value={accommReq} onChange={(e) => setAccommReq(e.target.value)} />
            </label>
            <label className="bgg-label">
              Supporting Document Ref
              <input type="text" value={travelDoc} onChange={(e) => setTravelDoc(e.target.value)} />
            </label>
          </div>

          <button type="submit" className="bgg-btn-primary">Submit Travel Request</button>
        </form>

        <section className="bgg-card">
          <h3>Travel Request Tracking</h3>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Purpose & Destination</th>
                  <th>Dates</th>
                  <th>Budget</th>
                  <th>Approval Status</th>
                  <th>Booking Status</th>
                </tr>
              </thead>
              <tbody>
                {travelRequests.map((tr) => (
                  <tr key={tr.id}>
                    <td>
                      <strong>{tr.purpose}</strong>
                      <div className="bgg-table-sub">{tr.destination}</div>
                    </td>
                    <td>{tr.departure_date} &rarr; {tr.return_date}</td>
                    <td>${Number(tr.estimated_budget).toFixed(2)}</td>
                    <td><span className="bgg-badge">{tr.approval_status}</span></td>
                    <td>
                      <span className={`bgg-badge ${tr.booking_confirmed ? 'bgg-badge-ok' : ''}`}>
                        {tr.booking_confirmed ? 'Confirmed by Travel Desk' : 'Pending Booking Authorization'}
                      </span>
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

  const payslips: any[] = payrollData?.payslips ?? [];
  const ytdGross = payslips.reduce(
    (s, p) => s + Number(p.basic_salary) + Number(p.hra) + Number(p.other_allowances) + Number(p.incentives),
    0,
  );
  const ytdTax = payslips.reduce((s, p) => s + Number(p.tax_deducted), 0);
  const ytdNet = payslips.reduce((s, p) => s + Number(p.net_salary), 0);
  const ytdIncentives = payslips.reduce((s, p) => s + Number(p.incentives), 0);

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Payroll, Salary & Tax Documents</h2>
          <p className="bgg-muted-text">Confidential compensation records accessible strictly to the authenticated employee and authorized Finance personnel.</p>
        </div>
        <span className="bgg-badge"><Lock size={13} /> Read-Only Protected</span>
      </div>

      {/* Annual Salary Statement & Tax Summary */}
      <section className="bgg-kpi-grid" aria-label="Annual Salary Statement Summary">
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">YTD Gross Compensation</div>
          <div className="bgg-kpi-value">${ytdGross.toFixed(2)}</div>
          <div className="bgg-kpi-sub">Across {payslips.length} statement(s)</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">YTD Bonus & Incentives</div>
          <div className="bgg-kpi-value">${ytdIncentives.toFixed(2)}</div>
          <div className="bgg-kpi-sub">Verified performance payouts</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">YTD Tax Deducted (Form 16 / W-2 Basis)</div>
          <div className="bgg-kpi-value">${ytdTax.toFixed(2)}</div>
          <div className="bgg-kpi-sub">Withheld at source</div>
        </div>
        <div className="bgg-kpi-card is-accent">
          <div className="bgg-kpi-label">YTD Net Salary Paid</div>
          <div className="bgg-kpi-value">${ytdNet.toFixed(2)}</div>
          <div className="bgg-kpi-sub">Direct deposit verified</div>
        </div>
      </section>

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bgg-two-col">
        <section className="bgg-card">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <Wallet size={18} className="bgg-text-primary" />
              <h3>Monthly Payslips & Salary Statements</h3>
            </div>
          </div>

          <div className="bgg-list-stack">
            {payslips.map((p) => (
              <div key={p.id} className="bgg-list-row">
                <div>
                  <strong>{p.payslip_number} ({p.pay_month}/{p.pay_year})</strong>
                  <p className="bgg-muted-text">
                    Net Pay: <strong>${Number(p.net_salary).toFixed(2)}</strong> &bull; {p.payment_status} ({p.payment_date})
                  </p>
                </div>
                <div className="bgg-inline-actions">
                  <button
                    type="button"
                    className="bgg-btn-outline"
                    onClick={() => setSelectedPayslip(p)}
                  >
                    View Breakdown
                  </button>
                  <a
                    href={`/api/employee/payroll/${p.id}/payslip-document`}
                    className="bgg-btn-primary"
                    download={`${p.payslip_number}.html`}
                  >
                    <Download size={14} />
                    <span>Download</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        {selectedPayslip && (
          <section className="bgg-card">
            <h3>Salary Breakdown — {selectedPayslip.payslip_number}</h3>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <tbody>
                  <tr><td>Basic Salary</td><td><strong>${Number(selectedPayslip.basic_salary).toFixed(2)}</strong></td></tr>
                  <tr><td>House Rent Allowance (HRA)</td><td>${Number(selectedPayslip.hra).toFixed(2)}</td></tr>
                  <tr><td>Other Allowances</td><td>${Number(selectedPayslip.other_allowances).toFixed(2)}</td></tr>
                  <tr><td>Incentives / Bonus</td><td>${Number(selectedPayslip.incentives).toFixed(2)}</td></tr>
                  <tr><td>Deductions</td><td>-${Number(selectedPayslip.deductions).toFixed(2)}</td></tr>
                  <tr><td>Tax Withheld</td><td>-${Number(selectedPayslip.tax_deducted).toFixed(2)}</td></tr>
                  <tr><td><strong>Net Salary</strong></td><td><strong>${Number(selectedPayslip.net_salary).toFixed(2)}</strong></td></tr>
                </tbody>
              </table>
            </div>
            {selectedPayslip.revision_note && (
              <p className="bgg-muted-text" style={{ marginTop: 10 }}>
                <strong>Note:</strong> {selectedPayslip.revision_note}
              </p>
            )}
          </section>
        )}
      </div>

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await employeeApi.submitTaxDeclaration({
                financialYear: finYear,
                regime,
                section80cAmount: Number(sec80c),
                section80dAmount: Number(sec80d),
                hraClaimed: Number(hraClaimed),
                proofFileName,
              });
              setProofFileName('');
              setFeedback({ type: 'ok', text: 'Tax declaration submitted for Finance review.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <h3>Investment Declaration & Tax Proofs</h3>
          <div className="bgg-form-grid-2">
            <label className="bgg-label">
              Financial Year
              <input type="text" value={finYear} onChange={(e) => setFinYear(e.target.value)} required />
            </label>
            <label className="bgg-label">
              Tax Regime
              <select value={regime} onChange={(e) => setRegime(e.target.value)}>
                <option value="Standard Itemized">Standard Itemized</option>
                <option value="Flat Simplified Regime">Flat Simplified Regime</option>
              </select>
            </label>
          </div>
          <div className="bgg-form-grid-3">
            <label className="bgg-label">
              Retirement / 80C ($)
              <input type="number" value={sec80c} onChange={(e) => setSec80c(e.target.value)} />
            </label>
            <label className="bgg-label">
              Medical / 80D ($)
              <input type="number" value={sec80d} onChange={(e) => setSec80d(e.target.value)} />
            </label>
            <label className="bgg-label">
              HRA Claimed ($)
              <input type="number" value={hraClaimed} onChange={(e) => setHraClaimed(e.target.value)} />
            </label>
          </div>
          <label className="bgg-label">
            Tax Proof Reference
            <input type="text" placeholder="e.g. tax_proofs_2026.pdf" value={proofFileName} onChange={(e) => setProofFileName(e.target.value)} />
          </label>
          <button type="submit" className="bgg-btn-primary">Submit Tax Declaration</button>
        </form>

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await employeeApi.submitPayrollQuery({
                payMonth: queryMonth,
                subject: querySubject,
                description: queryDesc,
              });
              setQuerySubject('');
              setQueryDesc('');
              setFeedback({ type: 'ok', text: 'Payroll query raised with Finance team.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <h3>Raise Payroll Query</h3>
          <label className="bgg-label">
            Pay Period
            <input type="month" value={queryMonth} onChange={(e) => setQueryMonth(e.target.value)} required />
          </label>
          <label className="bgg-label">
            Subject
            <input type="text" value={querySubject} onChange={(e) => setQuerySubject(e.target.value)} required />
          </label>
          <label className="bgg-label">
            Query Details
            <textarea rows={2} value={queryDesc} onChange={(e) => setQueryDesc(e.target.value)} required />
          </label>
          <button type="submit" className="bgg-btn-outline">Submit Payroll Query</button>
        </form>
      </div>
    </div>
  );
};
