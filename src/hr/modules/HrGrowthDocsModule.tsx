import React, { useEffect, useState } from 'react';
import { BarChart3, Bell, BookOpen, Download, FileText, HeartHandshake, Settings, TrendingUp, User } from 'lucide-react';
import { hrApi } from '../services/hrApi';

interface HrGrowthDocsModuleProps {
  subView: 'performance' | 'training' | 'documents' | 'engagement' | 'reports' | 'notifications' | 'profile' | 'settings';
}

const HR_REPORT_TYPES = [
  'Employee Headcount Report',
  'Recruitment Report',
  'Employee Turnover Report',
  'Attendance Report',
  'Leave Report',
  'Onboarding Report',
  'Offboarding Report',
  'Training Report',
  'Workforce Diversity Metrics',
];

export const HrGrowthDocsModule: React.FC<HrGrowthDocsModuleProps> = ({ subView }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [perfData, setPerfData] = useState<{ cycles: any[]; reviews: any[]; history: any[] }>({
    cycles: [],
    reviews: [],
    history: [],
  });
  const [trainData, setTrainData] = useState<{ courses: any[]; enrollments: any[]; skills: any[] }>({
    courses: [],
    enrollments: [],
    skills: [],
  });
  const [docs, setDocs] = useState<any[]>([]);
  const [engagement, setEngagement] = useState<{ surveys: any[]; announcements: any[]; events: any[]; recognitions: any[] }>({
    surveys: [],
    announcements: [],
    events: [],
    recognitions: [],
  });
  const [notifs, setNotifs] = useState<any[]>([]);
  const [profile, setProfile] = useState<any | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [reportKind, setReportKind] = useState(HR_REPORT_TYPES[0]);

  const [cycleTitle, setCycleTitle] = useState('');
  const [cyclePeriod, setCyclePeriod] = useState('H2 2026');
  const [courseTitle, setCourseTitle] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState('');
  const [docCat, setDocCat] = useState('HR Policies');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'performance') setPerfData(await hrApi.getPerformance());
      else if (subView === 'training') setTrainData(await hrApi.getTraining());
      else if (subView === 'documents') setDocs((await hrApi.getDocuments()).documents);
      else if (subView === 'engagement') setEngagement(await hrApi.getEngagement());
      else if (subView === 'notifications') setNotifs((await hrApi.getNotifications()).notifications);
      else if (subView === 'profile') setProfile((await hrApi.getProfile()).profile);
      else if (subView === 'settings') setSessions((await hrApi.getSessions()).sessions ?? []);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'performance') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>Performance & Appraisal Cycles</h2></div></div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await hrApi.createCycle({ title: cycleTitle, cyclePeriod, startDate: today, endDate: today });
            setCycleTitle('');
            setFeedback({ type: 'ok', text: 'Appraisal cycle created.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><TrendingUp size={18} className="bgg-text-primary" /><h3>Create Appraisal Cycle</h3></div>
          <div className="bgg-form-grid-2">
            <input type="text" placeholder="Cycle Title" value={cycleTitle} onChange={(e) => setCycleTitle(e.target.value)} required />
            <input type="text" placeholder="Period" value={cyclePeriod} onChange={(e) => setCyclePeriod(e.target.value)} required />
          </div>
          <button type="submit" className="bgg-btn-primary">Launch Cycle</button>
        </form>
        <section className="bgg-card bgg-form-stack">
          <h3>Active Cycles & Promotion History</h3>
          {perfData.cycles.map((c) => <div key={c.id} className="bgg-list-row"><strong>{c.title} ({c.cycle_period})</strong><span className="bgg-badge">{c.status}</span></div>)}
          {perfData.history.map((h) => <div key={h.id} className="bgg-note-bubble"><strong>{h.employee_name}: {h.previous_designation} &rarr; {h.new_designation}</strong><span className="bgg-muted-text">Effective {h.effective_date}</span></div>)}
        </section>
      </div>
    );
  }

  if (subView === 'training') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>HR Training & Certifications Administration</h2></div></div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await hrApi.createCourse({ title: courseTitle });
            setCourseTitle('');
            setFeedback({ type: 'ok', text: 'Course added to corporate catalog.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><BookOpen size={18} className="bgg-text-primary" /><h3>Publish Training Course</h3></div>
          <div className="bgg-inline-form">
            <input type="text" placeholder="Course Title" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Add Course</button>
          </div>
        </form>
        <section className="bgg-card bgg-form-stack">
          <h3>Courses & Enrollments</h3>
          {trainData.courses.map((c) => <div key={c.id} className="bgg-list-row"><strong>{c.title}</strong><span className="bgg-badge">{c.category} ({c.duration_hours}h)</span></div>)}
          {trainData.enrollments.map((e) => <div key={e.id} className="bgg-list-row"><span>{e.employee_name}: {e.course_title}</span><span className="bgg-badge bgg-badge-ok">{e.progress_percent}%</span></div>)}
        </section>
      </div>
    );
  }

  if (subView === 'documents') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>HR Policies & Employment Documents</h2></div></div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              await hrApi.uploadDocument({ title: docTitle, category: docCat, fileName: docFile, requiresAck: true });
              setDocTitle('');
              setDocFile('');
              setFeedback({ type: 'ok', text: 'HR policy document uploaded.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text"><FileText size={18} className="bgg-text-primary" /><h3>Upload Policy / Handbook</h3></div>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Document Title" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} required />
            <select value={docCat} onChange={(e) => setDocCat(e.target.value)}>
              <option value="HR Policies">HR Policies</option>
              <option value="Employee Handbook">Employee Handbook</option>
              <option value="Code of Conduct">Code of Conduct</option>
            </select>
            <input type="text" placeholder="Filename (e.g. policy.pdf)" value={docFile} onChange={(e) => setDocFile(e.target.value)} required />
          </div>
          <button type="submit" className="bgg-btn-primary">Upload Document</button>
        </form>
        <section className="bgg-card">
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Title</th><th>Scope & Category</th><th>Employee</th><th>Acknowledgement</th></tr></thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.title}</strong><div className="bgg-table-sub">{d.file_name}</div></td>
                    <td>{d.scope} &bull; {d.category}</td>
                    <td>{d.employee_name ?? 'All Employees'}</td>
                    <td>{d.acknowledged_at ? 'Acknowledged' : d.requires_ack ? 'Pending Ack' : 'Published'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'engagement') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>Employee Engagement, Surveys & Announcements</h2></div></div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              await hrApi.createAnnouncement({ title: annTitle, body: annBody });
              setAnnTitle('');
              setAnnBody('');
              setFeedback({ type: 'ok', text: 'Company announcement published.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text"><HeartHandshake size={18} className="bgg-text-primary" /><h3>Publish Company Announcement</h3></div>
          <input type="text" placeholder="Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required />
          <textarea rows={2} placeholder="Message" value={annBody} onChange={(e) => setAnnBody(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Publish</button>
        </form>
        <section className="bgg-card bgg-form-stack">
          <h3>Active Surveys & Recognition Programs</h3>
          {engagement.surveys.map((s) => <div key={s.id} className="bgg-list-row"><strong>{s.title}</strong><span className="bgg-badge">{s.is_anonymous ? 'Anonymous' : 'Identifiable'}</span></div>)}
          {engagement.recognitions.map((r) => <div key={r.id} className="bgg-note-bubble"><strong>{r.employee_name}: {r.award_title}</strong><span className="bgg-muted-text">{r.message}</span></div>)}
        </section>
      </div>
    );
  }

  if (subView === 'reports') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>HR Reports & Analytics</h2></div></div>
        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text"><BarChart3 size={18} className="bgg-text-primary" /><h3>Export HR Report</h3></div>
          <div className="bgg-form-grid-2">
            <select value={reportKind} onChange={(e) => setReportKind(e.target.value)}>
              {HR_REPORT_TYPES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <div className="bgg-inline-actions">
              <a href={`/api/hr/reports/export?kind=${encodeURIComponent(reportKind)}&format=csv`} className="bgg-btn-outline" download><Download size={15} /> Export Excel (CSV)</a>
              <a href={`/api/hr/reports/export?kind=${encodeURIComponent(reportKind)}&format=html`} className="bgg-btn-primary" download><Download size={15} /> Export PDF-Ready Report</a>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'notifications') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>HR Notifications</h2></div></div>
        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text"><Bell size={18} className="bgg-text-primary" /><h3>Alerts</h3></div>
          {notifs.map((n) => (
            <div key={n.id} className="bgg-list-row">
              <div><strong>[{n.type}] {n.title}</strong><p className="bgg-muted-text">{n.message}</p></div>
              {!n.is_read && <button type="button" className="bgg-btn-outline" onClick={async () => { await hrApi.markNotificationRead(n.id); await loadData(); }}>Mark Read</button>}
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (subView === 'profile' && profile) {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header"><div><h2>HR Profile</h2></div></div>
        <section className="bgg-card">
          <div className="bgg-inline-icon-text" style={{ marginBottom: 12 }}><User size={18} className="bgg-text-primary" /><h3>{profile.full_name}</h3></div>
          <p><strong>Employee ID:</strong> {profile.employee_code} &bull; <strong>Department:</strong> {profile.department_name} &bull; <strong>Designation:</strong> {profile.designation}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header"><div><h2>HR Settings & Security</h2></div></div>
      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}
      <form
        className="bgg-card bgg-form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setFeedback(null);
          try {
            const res = await hrApi.changePassword(currPass, newPass);
            setCurrPass('');
            setNewPass('');
            setFeedback({ type: 'ok', text: res.message });
          } catch (err) {
            setFeedback({ type: 'err', text: (err as Error).message });
          }
        }}
      >
        <div className="bgg-inline-icon-text"><Settings size={18} className="bgg-text-primary" /><h3>Change Password</h3></div>
        <div className="bgg-form-grid-2">
          <input type="password" placeholder="Current Password" value={currPass} onChange={(e) => setCurrPass(e.target.value)} required />
          <input type="password" minLength={8} placeholder="New Password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
        </div>
        <button type="submit" className="bgg-btn-primary">Update Password</button>
      </form>
      <section className="bgg-card bgg-form-stack">
        <h3>Active Sessions ({sessions.length})</h3>
        {sessions.slice(0, 5).map((s) => <div key={s.id} className="bgg-list-row"><span>{s.ip_address}</span><span className="bgg-badge">{s.revoked_at ? 'Revoked' : 'Active'}</span></div>)}
      </section>
    </div>
  );
};
