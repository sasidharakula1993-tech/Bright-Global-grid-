import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Megaphone, MessageSquare, Send, Video } from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';

interface TlCommunicationDocsModuleProps {
  subView: 'messages' | 'announcements' | 'meetings' | 'documents';
}

export const TlCommunicationDocsModule: React.FC<TlCommunicationDocsModuleProps> = ({ subView }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [comms, setComms] = useState<{ messages: any[]; announcements: any[]; recipients: any[] }>({
    messages: [],
    announcements: [],
    recipients: [],
  });
  const [meetingsData, setMeetingsData] = useState<{ meetings: any[]; actionItems: any[] }>({
    meetings: [],
    actionItems: [],
  });
  const [docs, setDocs] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Message
  const [recipientId, setRecipientId] = useState<string>('');
  const [channel, setChannel] = useState('Direct');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgSearch, setMsgSearch] = useState('');

  // Announcement
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPin, setAnnPin] = useState(false);

  // Meeting
  const [mtgTitle, setMtgTitle] = useState('');
  const [mtgAgenda, setMtgAgenda] = useState('');
  const [mtgStart, setMtgStart] = useState(`${today}T10:00`);
  const [mtgEnd, setMtgEnd] = useState(`${today}T11:00`);
  const [mtgLoc, setMtgLoc] = useState('Hybrid Conference Room / Teams');
  const [mtgLink, setMtgLink] = useState('https://meet.brightgridglobal.internal/team-sync');

  // Action Item
  const [actMeetingId, setActMeetingId] = useState<number>(0);
  const [actTitle, setActTitle] = useState('');
  const [actOwner, setActOwner] = useState('Alex Morgan');
  const [actDue, setActDue] = useState(today);
  const [actDecision, setActDecision] = useState('');

  // Document
  const [docTitle, setDocTitle] = useState('');
  const [docFolder, setDocFolder] = useState('Team Guidelines');
  const [docType, setDocType] = useState('Work Instructions');
  const [docFile, setDocFile] = useState('');
  const [docSearch, setDocSearch] = useState('');

  const loadData = async () => {
    try {
      const [cm, mt, dc] = await Promise.all([
        teamLeaderApi.getCommunications(),
        teamLeaderApi.getMeetings(),
        teamLeaderApi.getDocuments(),
      ]);
      setComms(cm);
      setMeetingsData(mt);
      setDocs(dc.documents);
      if (cm.recipients.length > 0 && !recipientId) {
        setRecipientId(String(cm.recipients[0].id));
      }
      if (mt.meetings.length > 0 && !actMeetingId) {
        setActMeetingId(mt.meetings[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'announcements') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Announcements & Important Notices</h2>
            <p className="bgg-muted-text">Publish department and squad updates to your team.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await teamLeaderApi.createAnnouncement({ title: annTitle, body: annBody, isPinned: annPin });
            setAnnTitle('');
            setAnnBody('');
            setFeedback({ type: 'ok', text: 'Team announcement published.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <Megaphone size={18} className="bgg-text-primary" />
            <h3>Create Team Announcement</h3>
          </div>
          <input type="text" placeholder="Announcement Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required />
          <textarea rows={2} placeholder="Announcement details..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} required />
          <label className="bgg-checkbox-inline">
            <input type="checkbox" checked={annPin} onChange={(e) => setAnnPin(e.target.checked)} />
            <span>Pin announcement</span>
          </label>
          <button type="submit" className="bgg-btn-primary">Publish Announcement</button>
        </form>

        <div className="bgg-list-stack">
          {comms.announcements.map((a) => (
            <section key={a.id} className="bgg-card">
              <div className="bgg-card-header">
                <h3>{a.title}</h3>
                <span className="bgg-badge">{a.scope}</span>
              </div>
              <p>{a.body}</p>
              <span className="bgg-muted-text">By {a.author_name} &bull; {a.published_at.slice(0, 10)}</span>
            </section>
          ))}
        </div>
      </div>
    );
  }

  if (subView === 'meetings') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Meetings & Scheduling</h2>
            <p className="bgg-muted-text">Schedule team meetings using configured external meeting links and track decisions & action items.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.createMeeting({
                title: mtgTitle,
                agenda: mtgAgenda,
                startDatetime: mtgStart,
                endDatetime: mtgEnd,
                location: mtgLoc,
                meetingLink: mtgLink,
                participantIds: comms.recipients.map((r) => r.id),
              });
              setMtgTitle('');
              setMtgAgenda('');
              setFeedback({ type: 'ok', text: 'Team meeting scheduled and invitations dispatched.' });
              await loadData();
            }}
          >
            <div className="bgg-inline-icon-text">
              <Video size={18} className="bgg-text-primary" />
              <h3>Schedule Team Meeting</h3>
            </div>
            <input type="text" placeholder="Meeting Title" value={mtgTitle} onChange={(e) => setMtgTitle(e.target.value)} required />
            <div className="bgg-form-grid-2">
              <label className="bgg-label">Start <input type="datetime-local" value={mtgStart} onChange={(e) => setMtgStart(e.target.value)} required /></label>
              <label className="bgg-label">End <input type="datetime-local" value={mtgEnd} onChange={(e) => setMtgEnd(e.target.value)} required /></label>
            </div>
            <input type="text" placeholder="Location" value={mtgLoc} onChange={(e) => setMtgLoc(e.target.value)} />
            <input type="url" placeholder="External Meeting Link" value={mtgLink} onChange={(e) => setMtgLink(e.target.value)} />
            <textarea rows={2} placeholder="Meeting Agenda" value={mtgAgenda} onChange={(e) => setMtgAgenda(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Schedule Team Meeting</button>
          </form>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.addMeetingActionItem(actMeetingId, {
                title: actTitle,
                ownerName: actOwner,
                dueDate: actDue,
                decisionsSummary: actDecision,
              });
              setActTitle('');
              setActDecision('');
              setFeedback({ type: 'ok', text: 'Meeting decision & action item recorded.' });
              await loadData();
            }}
          >
            <h3>Record Meeting Action Item & Decisions</h3>
            <select value={actMeetingId} onChange={(e) => setActMeetingId(Number(e.target.value))}>
              {meetingsData.meetings.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
            <div className="bgg-form-grid-2">
              <input type="text" placeholder="Action Item" value={actTitle} onChange={(e) => setActTitle(e.target.value)} required />
              <input type="text" placeholder="Owner" value={actOwner} onChange={(e) => setActOwner(e.target.value)} required />
            </div>
            <input type="date" value={actDue} onChange={(e) => setActDue(e.target.value)} required />
            <input type="text" placeholder="Meeting Decisions Summary" value={actDecision} onChange={(e) => setActDecision(e.target.value)} />
            <button type="submit" className="bgg-btn-outline">Save Action Item</button>
          </form>
        </div>

        <section className="bgg-card bgg-form-stack">
          <h3>Scheduled Meetings & Action Items</h3>
          {meetingsData.meetings.map((m) => (
            <div key={m.id} className="bgg-list-row">
              <div>
                <strong>{m.title}</strong>
                <p className="bgg-muted-text">{String(m.start_datetime).slice(0, 16).replace('T', ' ')} &bull; {m.location}</p>
              </div>
              {m.meeting_link && (
                <a href={m.meeting_link} target="_blank" rel="noreferrer" className="bgg-btn-outline">
                  <ExternalLink size={14} /> Join Link
                </a>
              )}
            </div>
          ))}
          {meetingsData.actionItems.map((ai) => (
            <div key={ai.id} className="bgg-note-bubble">
              <strong>Action: {ai.title} (Owner: {ai.owner_name}, Due: {ai.due_date})</strong>
              {ai.decisions_summary && <p className="bgg-muted-text">Decision: {ai.decisions_summary}</p>}
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (subView === 'documents') {
    const filtered = docs.filter(
      (d) =>
        !docSearch.trim() ||
        String(d.title).toLowerCase().includes(docSearch.trim().toLowerCase()) ||
        String(d.folder).toLowerCase().includes(docSearch.trim().toLowerCase()),
    );
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Document & Knowledge Management</h2>
            <p className="bgg-muted-text">Shared SOPs, team guidelines, project documents, and work instructions.</p>
          </div>
          <input
            type="search"
            placeholder="Search team documents..."
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            className="bgg-search-input"
          />
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await teamLeaderApi.uploadDocument({
                title: docTitle,
                folder: docFolder,
                docType,
                fileName: docFile,
              });
              setDocTitle('');
              setDocFile('');
              setFeedback({ type: 'ok', text: 'Shared team document uploaded.' });
              await loadData();
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text">
            <FileText size={18} className="bgg-text-primary" />
            <h3>Upload & Share Team Document</h3>
          </div>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Document Title" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} required />
            <select value={docFolder} onChange={(e) => setDocFolder(e.target.value)}>
              <option value="Team Guidelines">Team Guidelines</option>
              <option value="Project Documents">Project Documents</option>
              <option value="Shared Resources">Shared Resources</option>
              <option value="Meeting Documents">Meeting Documents</option>
            </select>
            <input type="text" placeholder="Filename (e.g. sop_v2.pdf)" value={docFile} onChange={(e) => setDocFile(e.target.value)} required />
          </div>
          <select value={docType} onChange={(e) => setDocType(e.target.value)}>
            <option value="Work Instructions">Work Instructions</option>
            <option value="Standard Operating Procedure">Standard Operating Procedure</option>
            <option value="Team Guidelines">Team Guidelines</option>
          </select>
          <button type="submit" className="bgg-btn-primary">Upload & Share</button>
        </form>

        <section className="bgg-card">
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead><tr><th>Title</th><th>Folder & Type</th><th>Uploaded By</th><th>Action</th></tr></thead>
              <tbody>
                {filtered.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.title}</strong><div className="bgg-table-sub">{d.file_name} (v{d.version})</div></td>
                    <td>{d.folder} &bull; {d.doc_type}</td>
                    <td>{d.uploaded_by_name}</td>
                    <td>
                      <a href={`/api/team-leader/documents/${d.id}/download`} className="bgg-btn-outline" download>
                        Download
                      </a>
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

  const filteredMsgs = comms.messages.filter(
    (m) =>
      !msgSearch.trim() ||
      String(m.subject).toLowerCase().includes(msgSearch.trim().toLowerCase()) ||
      String(m.body).toLowerCase().includes(msgSearch.trim().toLowerCase()),
  );

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Team Communication Center</h2>
          <p className="bgg-muted-text">Direct and group messaging with authorized team members.</p>
        </div>
        <input
          type="search"
          placeholder="Search conversations..."
          value={msgSearch}
          onChange={(e) => setMsgSearch(e.target.value)}
          className="bgg-search-input"
        />
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await teamLeaderApi.sendMessage({
              recipientEmployeeId: channel === 'Direct' ? Number(recipientId) : null,
              channelName: channel,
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
            <h3>Send Message</h3>
          </div>
          <div className="bgg-form-grid-2">
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="Direct">Direct Message</option>
              <option value="Team">Team Group Discussion</option>
            </select>
            {channel === 'Direct' && (
              <select value={recipientId} onChange={(e) => setRecipientId(e.target.value)}>
                {comms.recipients.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
              </select>
            )}
          </div>
          <input type="text" placeholder="Subject" value={msgSubject} onChange={(e) => setMsgSubject(e.target.value)} required />
          <textarea rows={3} placeholder="Message..." value={msgBody} onChange={(e) => setMsgBody(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary"><Send size={15} /> Send</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Message History ({filteredMsgs.length})</h3>
          {filteredMsgs.map((m) => (
            <div key={m.id} className="bgg-note-bubble">
              <strong>{m.subject} ({m.channel_name})</strong>
              <p className="bgg-muted-text">From {m.sender_name} &rarr; {m.recipient_name ?? 'Team Channel'}</p>
              <p>{m.body}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
