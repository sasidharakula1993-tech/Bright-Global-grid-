import React, { useEffect, useState } from 'react';
import { Calendar, CalendarOff, ExternalLink, ShieldAlert, Video } from 'lucide-react';
import { employeeApi } from '../services/employeeApi';

interface LeavesCalendarMeetingsModuleProps {
  subView: 'leaves' | 'calendar' | 'meetings';
  onChanged?: () => void;
}

export const LeavesCalendarMeetingsModule: React.FC<LeavesCalendarMeetingsModuleProps> = ({
  subView,
  onChanged,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [leaveData, setLeaveData] = useState<Record<string, any> | null>(null);
  const [calendarData, setCalendarData] = useState<Record<string, any> | null>(null);
  const [meetingData, setMeetingData] = useState<Record<string, any> | null>(null);
  const [calendarView, setCalendarView] = useState<'Agenda' | 'Daily' | 'Weekly' | 'Monthly'>('Agenda');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Leave Application Form
  const [category, setCategory] = useState('Casual Leave');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [isExtension, setIsExtension] = useState(false);
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [rescheduleReasons, setRescheduleReasons] = useState<Record<number, string>>({});

  const loadData = async () => {
    try {
      if (subView === 'leaves') {
        setLeaveData(await employeeApi.getLeaves());
      } else if (subView === 'calendar') {
        setCalendarData(await employeeApi.getCalendar());
      } else {
        setMeetingData(await employeeApi.getMeetings());
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'calendar') {
    const events: any[] = calendarData?.events ?? [];
    const filteredEvents = events.filter((ev) => {
      const dateStr = String(ev.start_datetime).slice(0, 10);
      if (calendarView === 'Daily') return dateStr === today;
      if (calendarView === 'Weekly') {
        const diff = (new Date(dateStr).getTime() - new Date(today).getTime()) / (86400 * 1000);
        return diff >= -1 && diff <= 7;
      }
      if (calendarView === 'Monthly') return dateStr.slice(0, 7) === today.slice(0, 7);
      return true;
    });

    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Company Calendar & Scheduling</h2>
            <p className="bgg-muted-text">Company holidays, team events, training sessions, and project deadlines.</p>
          </div>
          <div className="bgg-filter-bar">
            {(['Agenda', 'Daily', 'Weekly', 'Monthly'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`bgg-filter-pill ${calendarView === v ? 'is-active' : ''}`}
                onClick={() => setCalendarView(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <section className="bgg-card">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <Calendar size={18} className="bgg-text-primary" />
              <h3>Scheduled Events ({filteredEvents.length})</h3>
            </div>
          </div>
          <div className="bgg-list-stack">
            {filteredEvents.map((ev) => (
              <div key={ev.id} className="bgg-list-row">
                <div>
                  <strong>{ev.title}</strong>
                  <p className="bgg-muted-text">
                    {ev.event_type} &bull; {String(ev.start_datetime).slice(0, 16).replace('T', ' ')} &bull; {ev.location}
                  </p>
                  <p className="bgg-muted-text">{ev.description}</p>
                </div>
                <div className="bgg-inline-actions">
                  <span className="bgg-badge">{ev.rsvp_status}</span>
                  {ev.event_type !== 'Company Holiday' && (
                    <>
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          await employeeApi.respondCalendar(ev.id, 'Accepted');
                          await loadData();
                        }}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          await employeeApi.respondCalendar(ev.id, 'Declined');
                          await loadData();
                        }}
                      >
                        Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'meetings') {
    const meetings: any[] = meetingData?.meetings ?? [];
    const participants: any[] = meetingData?.participants ?? [];

    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Enterprise Meetings & Invitations</h2>
            <p className="bgg-muted-text">
              Review meeting agendas, respond to invitations, and launch configured external meeting links.
            </p>
          </div>
        </div>

        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        {meetings.map((m) => {
          const mtgParticipants = participants.filter((p) => p.meeting_id === m.id);
          return (
            <section key={m.id} className="bgg-card bgg-form-stack">
              <div className="bgg-card-header">
                <div className="bgg-inline-icon-text">
                  <Video size={18} className="bgg-text-primary" />
                  <div>
                    <h3>{m.title}</h3>
                    <p className="bgg-muted-text">
                      Organizer: {m.organizer_name} ({m.organizer_email}) &bull; {m.location}
                    </p>
                  </div>
                </div>
                <span className="bgg-badge bgg-badge-ok">{m.rsvp_status}</span>
              </div>

              <div className="bgg-meta-strip">
                <span><strong>Start:</strong> {String(m.start_datetime).slice(0, 16).replace('T', ' ')}</span>
                <span><strong>End:</strong> {String(m.end_datetime).slice(0, 16).replace('T', ' ')}</span>
                <span><strong>Participants:</strong> {mtgParticipants.map((p) => p.participant_name).join(', ')}</span>
              </div>

              <pre className="bgg-agenda-box">{m.agenda}</pre>
              {m.notes && <p className="bgg-muted-text"><strong>Notes:</strong> {m.notes}</p>}

              <div className="bgg-inline-actions">
                {m.meeting_link && (
                  <a
                    href={m.meeting_link}
                    target="_blank"
                    rel="noreferrer"
                    className="bgg-btn-primary"
                  >
                    <ExternalLink size={15} />
                    <span>Open Configured Meeting Link</span>
                  </a>
                )}
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await employeeApi.respondMeeting(m.id, 'Accepted');
                    setFeedback({ type: 'ok', text: `Accepted invitation: ${m.title}` });
                    await loadData();
                  }}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await employeeApi.respondMeeting(m.id, 'Declined');
                    setFeedback({ type: 'ok', text: `Declined invitation: ${m.title}` });
                    await loadData();
                  }}
                >
                  Decline
                </button>
              </div>

              <div className="bgg-inline-form">
                <input
                  type="text"
                  placeholder="Propose reschedule reason / preferred slot..."
                  value={rescheduleReasons[m.id] ?? ''}
                  onChange={(e) =>
                    setRescheduleReasons((prev) => ({ ...prev, [m.id]: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    try {
                      await employeeApi.respondMeeting(
                        m.id,
                        'Reschedule Requested',
                        rescheduleReasons[m.id] ?? '',
                      );
                      setFeedback({ type: 'ok', text: 'Reschedule request sent to organizer.' });
                      await loadData();
                    } catch (err) {
                      setFeedback({ type: 'err', text: (err as Error).message });
                    }
                  }}
                >
                  Request Reschedule
                </button>
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Advanced Leave & Time-Off Management</h2>
          <p className="bgg-muted-text">
            Apply for half-day, full-day, comp-off, or leave extensions. Approval is enforced by your Reporting Manager / HR.
          </p>
        </div>
      </div>

      <div className="bgg-banner is-info">
        <ShieldAlert size={16} />
        <span>Governance Rule: Employees cannot approve or modify official approval status of their own leave requests.</span>
      </div>

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Leave Balances */}
      <section className="bgg-kpi-grid">
        {(leaveData?.balances ?? []).map((b: any) => {
          const remaining = Math.max(0, Number(b.allocated_days) - Number(b.used_days));
          return (
            <div key={b.id} className="bgg-kpi-card">
              <div className="bgg-kpi-label">{b.category}</div>
              <div className="bgg-kpi-value">{remaining} Days</div>
              <div className="bgg-kpi-sub">
                Allocated: {b.allocated_days} &bull; Used: {b.used_days} &bull; Pending: {b.pending_days}
              </div>
            </div>
          );
        })}
      </section>

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              await employeeApi.applyLeave({
                category,
                startDate,
                endDate: isHalfDay ? startDate : endDate,
                isHalfDay,
                isExtension,
                reason,
                remarks,
                attachmentName,
              });
              setReason('');
              setRemarks('');
              setAttachmentName('');
              setFeedback({ type: 'ok', text: 'Leave application submitted for manager/HR approval.' });
              await loadData();
              onChanged?.();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <CalendarOff size={18} className="bgg-text-primary" />
              <h3>Apply for Leave / Comp-Off</h3>
            </div>
          </div>

          <label className="bgg-label">
            Leave Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {(leaveData?.policies ?? []).map((p: any) => (
                <option key={p.id} value={p.category}>{p.category}</option>
              ))}
            </select>
          </label>

          <div className="bgg-form-grid-2">
            <label className="bgg-label">
              Start Date
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </label>
            <label className="bgg-label">
              End Date
              <input
                type="date"
                value={isHalfDay ? startDate : endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={isHalfDay}
                required
              />
            </label>
          </div>

          <div className="bgg-inline-actions">
            <label className="bgg-checkbox-inline">
              <input type="checkbox" checked={isHalfDay} onChange={(e) => setIsHalfDay(e.target.checked)} />
              <span>Half-Day Leave (0.5 Day)</span>
            </label>
            <label className="bgg-checkbox-inline">
              <input type="checkbox" checked={isExtension} onChange={(e) => setIsExtension(e.target.checked)} />
              <span>Leave Extension Request</span>
            </label>
          </div>

          <label className="bgg-label">
            Reason
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required />
          </label>

          <div className="bgg-form-grid-2">
            <label className="bgg-label">
              Handover Remarks
              <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </label>
            <label className="bgg-label">
              Supporting Document Ref
              <input
                type="text"
                placeholder="e.g. medical_note.pdf"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
              />
            </label>
          </div>

          <button type="submit" className="bgg-btn-primary">Submit Leave Request</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Leave Policies & Holidays</h3>
          <div className="bgg-list-stack">
            {(leaveData?.policies ?? []).map((p: any) => (
              <div key={p.id} className="bgg-list-row">
                <div>
                  <strong>{p.category} ({p.annual_quota} days/yr)</strong>
                  <p className="bgg-muted-text">{p.description}</p>
                </div>
                <span className="bgg-badge">Carry: {p.carry_forward_limit}d</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="bgg-card">
        <h3>Leave History & Approval Tracking</h3>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Dates</th>
                <th>Days</th>
                <th>Approver</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(leaveData?.applications ?? []).map((app: any) => (
                <tr key={app.id}>
                  <td><strong>{app.category}</strong></td>
                  <td>{app.start_date} &rarr; {app.end_date}</td>
                  <td>{app.total_days}</td>
                  <td>{app.approver_name} ({app.approver_role})</td>
                  <td><span className="bgg-badge">{app.status}</span></td>
                  <td>
                    {app.status === 'Pending' ? (
                      <button
                        type="button"
                        className="bgg-btn-outline"
                        onClick={async () => {
                          await employeeApi.cancelLeave(app.id);
                          setFeedback({ type: 'ok', text: 'Pending leave request cancelled.' });
                          await loadData();
                          onChanged?.();
                        }}
                      >
                        Cancel
                      </button>
                    ) : (
                      <span className="bgg-muted-text">{app.decision_notes || 'Finalized'}</span>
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
};
