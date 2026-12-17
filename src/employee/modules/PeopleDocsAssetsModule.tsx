import React, { useEffect, useState } from 'react';
import {
  FileText,
  KeyRound,
  Laptop,
  Lock,
  Megaphone,
  MessageSquare,
  Send,
  User,
  Users,
} from 'lucide-react';
import { employeeApi } from '../services/employeeApi';

interface PeopleDocsAssetsModuleProps {
  subView:
    | 'profile'
    | 'documents'
    | 'assets'
    | 'it-requests'
    | 'directory'
    | 'announcements'
    | 'messages';
  onChanged?: () => void;
}

export const PeopleDocsAssetsModule: React.FC<PeopleDocsAssetsModuleProps> = ({
  subView,
  onChanged,
}) => {
  const [profile, setProfile] = useState<any | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [assetsData, setAssetsData] = useState<{ assets: any[]; requests: any[] }>({ assets: [], requests: [] });
  const [itTickets, setItTickets] = useState<any[]>([]);
  const [directory, setDirectory] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [messagesData, setMessagesData] = useState<{ messages: any[]; recipients: any[] }>({
    messages: [],
    recipients: [],
  });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile fields
  const [phone, setPhone] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [emergencyRel, setEmergencyRel] = useState('');
  const [showPhone, setShowPhone] = useState(false);

  // Document upload & search
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Certificates');
  const [docFile, setDocFile] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);

  // Asset request
  const [reqType, setReqType] = useState('New Asset');
  const [itemType, setItemType] = useState('External Monitor');
  const [assetReason, setAssetReason] = useState('');

  // IT Request
  const [itCategory, setItCategory] = useState('System Access Request');
  const [itPriority, setItPriority] = useState('Medium');
  const [itSubject, setItSubject] = useState('');
  const [itDesc, setItDesc] = useState('');

  // Directory & Announcements filters
  const [dirQuery, setDirQuery] = useState('');
  const [dirDept, setDirDept] = useState('All');
  const [dirView, setDirView] = useState<'directory' | 'orgchart'>('directory');
  const [annScope, setAnnScope] = useState('All');

  // Message compose
  const [msgRecipient, setMsgRecipient] = useState<string>('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const loadData = async () => {
    try {
      if (subView === 'profile') {
        const res = await employeeApi.getProfile();
        setProfile(res.profile);
        setPhone(res.profile?.phone ?? '');
        setPersonalEmail(res.profile?.personal_email ?? '');
        setAddress(res.profile?.address ?? '');
        setEmergencyName(res.profile?.emergency_contact_name ?? '');
        setEmergencyPhone(res.profile?.emergency_contact_phone ?? '');
        setEmergencyRel(res.profile?.emergency_contact_relation ?? '');
        setShowPhone(Boolean(res.profile?.privacy_show_phone));
      } else if (subView === 'documents') {
        setDocs((await employeeApi.getDocuments()).documents ?? []);
      } else if (subView === 'assets') {
        setAssetsData(await employeeApi.getAssets());
      } else if (subView === 'it-requests') {
        setItTickets((await employeeApi.getItRequests()).tickets ?? []);
      } else if (subView === 'directory') {
        setDirectory((await employeeApi.getDirectory(dirQuery, dirDept)).employees ?? []);
      } else if (subView === 'announcements') {
        setAnnouncements((await employeeApi.getAnnouncements(annScope)).announcements ?? []);
      } else if (subView === 'messages') {
        const res = await employeeApi.getMessages();
        setMessagesData({ messages: res.messages ?? [], recipients: res.recipients ?? [] });
        if (!msgRecipient && res.recipients?.length > 0) {
          setMsgRecipient(String(res.recipients[0].id));
        }
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView, dirQuery, dirDept, annScope]);

  if (subView === 'profile' && profile) {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Profile & Self-Service</h2>
            <p className="bgg-muted-text">Official employment fields remain locked and controlled exclusively by HR.</p>
          </div>
          <span className="bgg-badge"><Lock size={13} /> HR-Controlled Employment Fields</span>
        </div>

        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-card-header">
              <div className="bgg-inline-icon-text">
                <User size={18} className="bgg-text-primary" />
                <h3>Official Employment Details (Read-Only)</h3>
              </div>
            </div>
            <div className="bgg-table-wrap">
              <table className="bgg-table">
                <tbody>
                  <tr><td>Employee ID</td><td><strong>{profile.employee_code}</strong></td></tr>
                  <tr><td>Full Name</td><td>{profile.full_name}</td></tr>
                  <tr><td>Department</td><td>{profile.department_name}</td></tr>
                  <tr><td>Designation</td><td>{profile.designation}</td></tr>
                  <tr><td>Employment Type</td><td>{profile.employment_type}</td></tr>
                  <tr><td>Joining Date</td><td>{profile.joining_date}</td></tr>
                  <tr><td>Reporting Manager</td><td>{profile.reporting_manager_name}</td></tr>
                  <tr><td>Work Location</td><td>{profile.work_location}</td></tr>
                  <tr><td>Employee Grade</td><td>{profile.grade}</td></tr>
                  <tr><td>Status / Experience</td><td>{profile.employment_status} ({profile.work_experience_years} yrs)</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await employeeApi.updateProfile({
                  phone,
                  personalEmail,
                  address,
                  emergencyContactName: emergencyName,
                  emergencyContactPhone: emergencyPhone,
                  emergencyContactRelation: emergencyRel,
                  privacyShowPhone: showPhone,
                  privacyShowEmail: true,
                });
                setFeedback({ type: 'ok', text: res.message });
                await loadData();
                onChanged?.();
              } catch (err) {
                setFeedback({ type: 'err', text: (err as Error).message });
              }
            }}
          >
            <h3>Permitted Self-Service Updates</h3>
            <label className="bgg-label">
              Phone Number
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <label className="bgg-label">
              Personal Email
              <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} />
            </label>
            <label className="bgg-label">
              Residential Address
              <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>
            <div className="bgg-form-grid-3">
              <label className="bgg-label">
                Emergency Contact
                <input type="text" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} />
              </label>
              <label className="bgg-label">
                Emergency Phone
                <input type="text" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} />
              </label>
              <label className="bgg-label">
                Relationship
                <input type="text" value={emergencyRel} onChange={(e) => setEmergencyRel(e.target.value)} />
              </label>
            </div>
            <label className="bgg-checkbox-inline">
              <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} />
              <span>Display work phone in Company Employee Directory</span>
            </label>
            <button type="submit" className="bgg-btn-primary">Save Personal Details</button>
          </form>
        </div>
      </div>
    );
  }

  if (subView === 'documents') {
    const filteredDocs = docs.filter(
      (d) =>
        !docSearch.trim() ||
        String(d.title).toLowerCase().includes(docSearch.trim().toLowerCase()) ||
        String(d.category).toLowerCase().includes(docSearch.trim().toLowerCase()),
    );

    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Company Documents & Knowledge Center</h2>
            <p className="bgg-muted-text">Personal employment documents, company policies, version tracking, and policy acknowledgements.</p>
          </div>
          <input
            type="search"
            placeholder="Search documents or policies..."
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            className="bgg-search-input"
          />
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
            setFeedback(null);
            try {
              await employeeApi.uploadDocument({ title: docTitle, category: docCategory, fileName: docFile });
              setDocTitle('');
              setDocFile('');
              setFeedback({ type: 'ok', text: 'Personal document registered securely.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <h3>Upload Requested Personal Document</h3>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Document Title" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} required />
            <select value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
              <option value="Certificates">Certificates</option>
              <option value="Experience Documents">Experience Documents</option>
              <option value="Tax Documents">Tax Documents</option>
            </select>
            <input type="text" placeholder="File Name (e.g. cert.pdf)" value={docFile} onChange={(e) => setDocFile(e.target.value)} required />
          </div>
          <button type="submit" className="bgg-btn-primary">Upload Document</button>
        </form>

        {previewDoc && (
          <section className="bgg-card bgg-highlight-box">
            <div className="bgg-card-header">
              <h3>Document Preview: {previewDoc.title}</h3>
              <button type="button" className="bgg-link-btn" onClick={() => setPreviewDoc(null)}>Close Preview</button>
            </div>
            <p className="bgg-muted-text">
              <strong>File:</strong> {previewDoc.file_name} &bull; <strong>Category:</strong> {previewDoc.category} ({previewDoc.scope}) &bull;{' '}
              <strong>Version:</strong> v{previewDoc.version} &bull; <strong>Uploaded:</strong> {previewDoc.uploaded_at.slice(0, 10)}
            </p>
          </section>
        )}

        <section className="bgg-card">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <FileText size={18} className="bgg-text-primary" />
              <h3>Authorized Document Library ({filteredDocs.length})</h3>
            </div>
          </div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Scope & Category</th>
                  <th>Version</th>
                  <th>Expiry</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.title}</strong>
                      <div className="bgg-table-sub">{d.file_name}</div>
                    </td>
                    <td>{d.scope} &bull; {d.category}</td>
                    <td>v{d.version}</td>
                    <td>{d.expiry_date ?? 'N/A'}</td>
                    <td>
                      <div className="bgg-inline-actions">
                        <button type="button" className="bgg-btn-outline" onClick={() => setPreviewDoc(d)}>
                          View
                        </button>
                        <a
                          href={`/api/employee/documents/${d.id}/download`}
                          className="bgg-btn-outline"
                          download
                        >
                          Download
                        </a>
                        {Boolean(d.requires_ack) &&
                          (d.acknowledged_at ? (
                            <span className="bgg-badge bgg-badge-ok">Acknowledged</span>
                          ) : (
                            <button
                              type="button"
                              className="bgg-btn-primary"
                              onClick={async () => {
                                await employeeApi.acknowledgeDocument(d.id);
                                setFeedback({ type: 'ok', text: `Acknowledged ${d.title}` });
                                await loadData();
                              }}
                            >
                              Acknowledge
                            </button>
                          ))}
                      </div>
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

  if (subView === 'assets') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Company Asset Management</h2>
            <p className="bgg-muted-text">Official asset ownership is managed by IT/Operations; employees may submit asset requests or damage reports.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <section className="bgg-card">
            <div className="bgg-card-header">
              <div className="bgg-inline-icon-text">
                <Laptop size={18} className="bgg-text-primary" />
                <h3>Assigned Equipment & Licenses</h3>
              </div>
            </div>
            <div className="bgg-list-stack">
              {assetsData.assets.map((a) => (
                <div key={a.id} className="bgg-list-row">
                  <div>
                    <strong>{a.asset_code} — {a.model_name}</strong>
                    <p className="bgg-muted-text">
                      {a.asset_type} &bull; Serial: {a.serial_number} &bull; Issued: {a.issue_date}
                    </p>
                  </div>
                  <span className="bgg-badge bgg-badge-ok">{a.condition_status}</span>
                </div>
              ))}
            </div>
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await employeeApi.submitAssetRequest({
                requestType: reqType,
                itemType,
                reason: assetReason,
              });
              setAssetReason('');
              setFeedback({ type: 'ok', text: 'Asset request submitted for IT Operations approval.' });
              await loadData();
            }}
          >
            <h3>Request Asset / Report Damage / Return</h3>
            <div className="bgg-form-grid-2">
              <select value={reqType} onChange={(e) => setReqType(e.target.value)}>
                <option value="New Asset">New Asset</option>
                <option value="Replacement">Replacement</option>
                <option value="Damaged Report">Damaged Report</option>
                <option value="Return Request">Return Request</option>
              </select>
              <input type="text" value={itemType} onChange={(e) => setItemType(e.target.value)} required />
            </div>
            <textarea rows={2} placeholder="Reason or asset issue details" value={assetReason} onChange={(e) => setAssetReason(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Submit Asset Request</button>
            <div className="bgg-list-stack">
              {assetsData.requests.map((r) => (
                <div key={r.id} className="bgg-list-row">
                  <span>{r.request_type}: {r.item_type}</span>
                  <span className="bgg-badge">{r.status}</span>
                </div>
              ))}
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (subView === 'it-requests') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>IT & Access Request Center</h2>
            <p className="bgg-muted-text">System access changes strictly require authorized IT approval and backend enforcement.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await employeeApi.submitItRequest({
              category: itCategory,
              priority: itPriority,
              subject: itSubject,
              description: itDesc,
            });
            setItSubject('');
            setItDesc('');
            setFeedback({ type: 'ok', text: 'IT ticket submitted (Pending Approval).' });
            await loadData();
          }}
        >
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <KeyRound size={18} className="bgg-text-primary" />
              <h3>Create IT / Access Request</h3>
            </div>
          </div>
          <div className="bgg-form-grid-3">
            <select value={itCategory} onChange={(e) => setItCategory(e.target.value)}>
              <option value="System Access Request">System Access Request</option>
              <option value="Software Installation Request">Software Installation Request</option>
              <option value="VPN Access Request">VPN Access Request</option>
              <option value="Hardware Issue">Hardware Issue</option>
              <option value="Network Issue">Network Issue</option>
              <option value="Email Access Issue">Email Access Issue</option>
              <option value="Password Reset Request">Password Reset Request</option>
            </select>
            <select value={itPriority} onChange={(e) => setItPriority(e.target.value)}>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
            <input type="text" placeholder="Subject" value={itSubject} onChange={(e) => setItSubject(e.target.value)} required />
          </div>
          <textarea rows={2} placeholder="Describe access scope or technical issue..." value={itDesc} onChange={(e) => setItDesc(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Submit IT Request</button>
        </form>

        <section className="bgg-card">
          <h3>IT Ticket Tracking</h3>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr><th>Ticket #</th><th>Category</th><th>Subject</th><th>Assigned Team</th><th>Status</th></tr>
              </thead>
              <tbody>
                {itTickets.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.ticket_number}</strong></td>
                    <td>{t.category} ({t.priority})</td>
                    <td>{t.subject}<div className="bgg-table-sub">{t.resolution_notes}</div></td>
                    <td>{t.assigned_team}</td>
                    <td><span className="bgg-badge">{t.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'directory') {
    const groupedByManager = directory.reduce<Record<string, any[]>>((acc, emp) => {
      const mgr = emp.reportingManagerName || 'Executive Leadership';
      acc[mgr] = acc[mgr] ?? [];
      acc[mgr].push(emp);
      return acc;
    }, {});

    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Directory & Organization Chart</h2>
            <p className="bgg-muted-text">Privacy-aware directory displaying only authorized corporate contact details and reporting structure.</p>
          </div>
          <div className="bgg-filter-bar">
            <button
              type="button"
              className={`bgg-filter-pill ${dirView === 'directory' ? 'is-active' : ''}`}
              onClick={() => setDirView('directory')}
            >
              Directory Cards
            </button>
            <button
              type="button"
              className={`bgg-filter-pill ${dirView === 'orgchart' ? 'is-active' : ''}`}
              onClick={() => setDirView('orgchart')}
            >
              Organization Chart
            </button>
            <select
              aria-label="Filter directory by department"
              value={dirDept}
              onChange={(e) => setDirDept(e.target.value)}
              className="bgg-compact-select"
            >
              <option value="All">All Departments</option>
              <option value="Engineering & AI Platform">Engineering & AI Platform</option>
              <option value="Human Resources">Human Resources</option>
              <option value="Product & Delivery Operations">Product & Delivery Operations</option>
            </select>
            <input
              type="search"
              placeholder="Search name, role, department..."
              value={dirQuery}
              onChange={(e) => setDirQuery(e.target.value)}
              className="bgg-search-input"
            />
          </div>
        </div>

        {dirView === 'orgchart' ? (
          <div className="bgg-list-stack">
            {Object.entries(groupedByManager).map(([manager, reports]) => (
              <section key={manager} className="bgg-card bgg-form-stack">
                <div className="bgg-card-header">
                  <strong>Reporting Manager: {manager}</strong>
                  <span className="bgg-badge">{reports.length} Direct / Team Record(s)</span>
                </div>
                <div className="bgg-kpi-grid">
                  {reports.map((emp) => (
                    <div key={emp.id} className="bgg-note-bubble">
                      <strong>{emp.fullName}</strong>
                      <span className="bgg-muted-text">{emp.designation}</span>
                      <span className="bgg-table-sub">{emp.departmentName}</span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <section className="bgg-kpi-grid">
            {directory.map((emp) => (
              <div key={emp.id} className="bgg-card bgg-form-stack">
                <div className="bgg-inline-icon-text">
                  <Users size={18} className="bgg-text-primary" />
                  <div>
                    <strong>{emp.fullName}</strong>
                    <p className="bgg-muted-text">{emp.designation}</p>
                  </div>
                </div>
                <div className="bgg-muted-text">
                  <div><strong>Dept:</strong> {emp.departmentName}</div>
                  <div><strong>Reports To:</strong> {emp.reportingManagerName}</div>
                  <div><strong>Email:</strong> {emp.officialEmail}</div>
                  <div><strong>Phone:</strong> {emp.officialPhone}</div>
                  <div><strong>Location:</strong> {emp.workLocation}</div>
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    );
  }

  if (subView === 'announcements') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Company & Department Announcements</h2>
            <p className="bgg-muted-text">Official corporate updates, notices, and department communications.</p>
          </div>
          <div className="bgg-filter-bar">
            {['All', 'Company', 'Department', 'News', 'Notice'].map((sc) => (
              <button
                key={sc}
                type="button"
                className={`bgg-filter-pill ${annScope === sc ? 'is-active' : ''}`}
                onClick={() => setAnnScope(sc)}
              >
                {sc}
              </button>
            ))}
          </div>
        </div>
        <div className="bgg-list-stack">
          {announcements.map((a) => (
            <section key={a.id} className="bgg-card">
              <div className="bgg-card-header">
                <div className="bgg-inline-icon-text">
                  <Megaphone size={18} className="bgg-text-primary" />
                  <h3>{a.title}</h3>
                </div>
                <span className="bgg-badge">{a.scope}</span>
              </div>
              <p>{a.body}</p>
              <p className="bgg-muted-text">Published by {a.author_name} &bull; {a.published_at.slice(0, 10)}</p>
            </section>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Internal Employee Messages</h2>
          <p className="bgg-muted-text">Authorized direct and department messaging.</p>
        </div>
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await employeeApi.sendMessage({
              recipientEmployeeId: Number(msgRecipient),
              subject: msgSubject,
              body: msgBody,
            });
            setMsgSubject('');
            setMsgBody('');
            setFeedback({ type: 'ok', text: 'Message sent.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <MessageSquare size={18} className="bgg-text-primary" />
            <h3>Compose Authorized Message</h3>
          </div>
          <label className="bgg-label">
            Recipient
            <select value={msgRecipient} onChange={(e) => setMsgRecipient(e.target.value)}>
              {messagesData.recipients.map((r) => (
                <option key={r.id} value={r.id}>{r.full_name} ({r.designation})</option>
              ))}
            </select>
          </label>
          <label className="bgg-label">
            Subject
            <input type="text" value={msgSubject} onChange={(e) => setMsgSubject(e.target.value)} required />
          </label>
          <label className="bgg-label">
            Message
            <textarea rows={3} value={msgBody} onChange={(e) => setMsgBody(e.target.value)} required />
          </label>
          <button type="submit" className="bgg-btn-primary"><Send size={15} /><span>Send Message</span></button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Message Inbox & Sent History</h3>
          <div className="bgg-list-stack">
            {messagesData.messages.map((m) => (
              <div key={m.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{m.subject}</strong>
                  <span className="bgg-badge">{m.is_read ? 'Read' : 'New'}</span>
                </div>
                <p className="bgg-muted-text">From {m.sender_name} &rarr; {m.recipient_name ?? m.channel_name}</p>
                <p>{m.body}</p>
                {!m.is_read && (
                  <button
                    type="button"
                    className="bgg-link-btn"
                    onClick={async () => {
                      await employeeApi.markMessageRead(m.id);
                      await loadData();
                    }}
                  >
                    Mark as Read
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
