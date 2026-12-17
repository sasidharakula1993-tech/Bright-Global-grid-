import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Megaphone, MessageSquare, Printer, Video } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrCommsReportsModuleProps {
  subView: 'meetings' | 'reports';
}

const REPORT_LIST = [
  'Department Overview Report',
  'Employee Activity Report',
  'Team Leader Performance Report',
  'Project Progress Report',
  'Task Completion Report',
  'Attendance Report',
  'Leave Report',
  'Workload Report',
  'Department KPI Report',
  'Monthly Performance Report',
  'Delayed Project Report',
];

export const MgrCommsReportsModule: React.FC<MgrCommsReportsModuleProps> = ({ subView }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [comms, setComms] = useState<{ meetings: any[]; actionItems: any[]; announcements: any[]; messages: any[] }>({
    meetings: [],
    actionItems: [],
    announcements: [],
    messages: [],
  });
  const [employees, setEmployees] = useState<any[]>([]);
  const [reportType, setReportType] = useState(REPORT_LIST[0]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [mtgTitle, setMtgTitle] = useState('');
  const [mtgAgenda, setMtgAgenda] = useState('');
  const [mtgStart, setMtgStart] = useState(`${today}T11:00`);
  const [mtgEnd, setMtgEnd] = useState(`${today}T12:00`);
  const [mtgLink, setMtgLink] = useState('https://meet.brightgridglobal.internal/dept-sync');
  const [msgRecipient, setMsgRecipient] = useState<number>(0);
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      const [cm, em] = await Promise.all([managerApi.getCommunications(), managerApi.getEmployees()]);
      setComms(cm);
      setEmployees(em.employees);
      if (em.employees.length > 0 && !msgRecipient) setMsgRecipient(em.employees[0].id);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'reports') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Department Reports & Analytics Center</h2>
            <p className="bgg-muted-text">Export authorized department datasets to Excel (CSV), PDF-ready HTML, or print directly.</p>
          </div>
          <div className="bgg-inline-actions">
            <button type="button" className="bgg-btn-outline" onClick={() => window.print()}>
              <Printer size={15} /> Print View
            </button>
          </div>
        </div>

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text">
            <BarChart3 size={18} className="bgg-text-primary" />
            <h3>Generate Department Report</h3>
          </div>
          <div className="bgg-form-grid-2">
            <select value={reportType} onChange={(e) => setReportType(e.target.value)}>
              {REPORT_LIST.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <div className="bgg-inline-actions">
              <a
                href={`/api/manager/reports/export?type=${encodeURIComponent(reportType)}&format=csv`}
                className="bgg-btn-outline"
                download
              >
                <Download size={15} /> Export Excel (CSV)
              </a>
              <a
                href={`/api/manager/reports/export?type=${encodeURIComponent(reportType)}&format=html`}
                className="bgg-btn-primary"
                download
              >
                <Download size={15} /> Export PDF-Ready Report
              </a>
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
          <h2>Meetings, Announcements & Department Communication</h2>
          <p className="bgg-muted-text">Schedule department/TL meetings, publish announcements, and message department members.</p>
        </div>
      </div>
      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await managerApi.createMeeting({
              title: mtgTitle,
              agenda: mtgAgenda,
              startDatetime: mtgStart,
              endDatetime: mtgEnd,
              meetingLink: mtgLink,
            });
            setMtgTitle('');
            setMtgAgenda('');
            setFeedback({ type: 'ok', text: 'Department meeting scheduled.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><Video size={18} className="bgg-text-primary" /><h3>Schedule Department Meeting</h3></div>
          <input type="text" placeholder="Meeting Title" value={mtgTitle} onChange={(e) => setMtgTitle(e.target.value)} required />
          <div className="bgg-form-grid-2">
            <input type="datetime-local" value={mtgStart} onChange={(e) => setMtgStart(e.target.value)} required />
            <input type="datetime-local" value={mtgEnd} onChange={(e) => setMtgEnd(e.target.value)} required />
          </div>
          <input type="url" value={mtgLink} onChange={(e) => setMtgLink(e.target.value)} />
          <textarea rows={2} placeholder="Meeting Agenda" value={mtgAgenda} onChange={(e) => setMtgAgenda(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Schedule Meeting</button>
        </form>

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await managerApi.createAnnouncement({ title: annTitle, body: annBody });
            setAnnTitle('');
            setAnnBody('');
            setFeedback({ type: 'ok', text: 'Department announcement published.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><Megaphone size={18} className="bgg-text-primary" /><h3>Send Department Announcement</h3></div>
          <input type="text" placeholder="Announcement Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required />
          <textarea rows={3} placeholder="Announcement Body" value={annBody} onChange={(e) => setAnnBody(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Publish Announcement</button>
        </form>
      </div>

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await managerApi.sendMessage({
              recipientEmployeeId: msgRecipient,
              subject: msgSubject,
              body: msgBody,
            });
            setMsgSubject('');
            setMsgBody('');
            setFeedback({ type: 'ok', text: 'Message sent to department member.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text"><MessageSquare size={18} className="bgg-text-primary" /><h3>Message Team Leader / Employee</h3></div>
          <select value={msgRecipient} onChange={(e) => setMsgRecipient(Number(e.target.value))}>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.system_role})</option>)}
          </select>
          <input type="text" placeholder="Subject" value={msgSubject} onChange={(e) => setMsgSubject(e.target.value)} required />
          <textarea rows={2} placeholder="Message..." value={msgBody} onChange={(e) => setMsgBody(e.target.value)} required />
          <button type="submit" className="bgg-btn-outline">Send Message</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Follow-up Action Items & Recent Meetings</h3>
          {comms.actionItems.map((ai) => (
            <div key={ai.id} className="bgg-list-row">
              <span><strong>{ai.title}</strong> ({ai.owner_name})</span>
              <span className="bgg-badge">{ai.status} (Due {ai.due_date})</span>
            </div>
          ))}
          {comms.meetings.slice(0, 4).map((m) => (
            <div key={m.id} className="bgg-note-bubble">
              <strong>{m.title}</strong>
              <span className="bgg-muted-text">{String(m.start_datetime).slice(0, 16).replace('T', ' ')} &bull; {m.location}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
