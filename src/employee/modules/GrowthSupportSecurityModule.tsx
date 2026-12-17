import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Compass,
  HeartHandshake,
  HelpCircle,
  MessageSquareHeart,
  NotebookPen,
  Settings,
  ShieldCheck,
  Target,
  Trash2,
} from 'lucide-react';
import { employeeApi } from '../services/employeeApi';

interface GrowthSupportSecurityModuleProps {
  subView:
    | 'performance'
    | 'learning'
    | 'career'
    | 'recognition'
    | 'onboarding'
    | 'feedback'
    | 'notifications'
    | 'support'
    | 'planner'
    | 'settings';
  onChanged?: () => void;
}

export const GrowthSupportSecurityModule: React.FC<GrowthSupportSecurityModuleProps> = ({
  subView,
  onChanged,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [perf, setPerf] = useState<{ goals: any[]; reviews: any[] }>({ goals: [], reviews: [] });
  const [learning, setLearning] = useState<{ courses: any[]; skills: any[]; mentorshipRequests?: any[] }>({
    courses: [],
    skills: [],
    mentorshipRequests: [],
  });
  const [mentorFocus, setMentorFocus] = useState('');
  const [mentorPreferred, setMentorPreferred] = useState('');
  const [mentorGoals, setMentorGoals] = useState('');
  const [awards, setAwards] = useState<any[]>([]);
  const [lifecycle, setLifecycle] = useState<{ onboarding: any[]; offboarding: any[] }>({
    onboarding: [],
    offboarding: [],
  });
  const [surveysData, setSurveysData] = useState<{ surveys: any[]; myResponses: any[]; wellbeing: any[] }>({
    surveys: [],
    myResponses: [],
    wellbeing: [],
  });
  const [notifData, setNotifData] = useState<{ notifications: any[]; preferences: any | null }>({
    notifications: [],
    preferences: null,
  });
  const [supportData, setSupportData] = useState<{ tickets: any[]; replies: any[] }>({
    tickets: [],
    replies: [],
  });
  const [notes, setNotes] = useState<any[]>([]);
  const [securityData, setSecurityData] = useState<Record<string, any> | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Form states
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDeadline, setGoalDeadline] = useState(today);
  const [goalKr, setGoalKr] = useState('');
  const [selfAssessMap, setSelfAssessMap] = useState<Record<number, string>>({});

  const [skillName, setSkillName] = useState('');
  const [skillType, setSkillType] = useState('Technical');
  const [skillProf, setSkillProf] = useState('Advanced');

  const [resignDate, setResignDate] = useState(today);
  const [lwd, setLwd] = useState(today);
  const [resignReason, setResignReason] = useState('');

  const [surveyRating, setSurveyRating] = useState<Record<number, number>>({});
  const [surveyText, setSurveyText] = useState<Record<number, string>>({});

  const [supCategory, setSupCategory] = useState('HR Support');
  const [supPriority, setSupPriority] = useState('Medium');
  const [supSubject, setSupSubject] = useState('');
  const [supDesc, setSupDesc] = useState('');
  const [supReply, setSupReply] = useState<Record<number, string>>({});

  const [noteTitle, setNoteTitle] = useState('');
  const [noteType, setNoteType] = useState('Planner');
  const [noteContent, setNoteContent] = useState('');
  const [noteDue, setNoteDue] = useState(today);

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const loadData = async () => {
    try {
      if (subView === 'performance') setPerf(await employeeApi.getPerformance());
      else if (subView === 'learning' || subView === 'career') setLearning(await employeeApi.getLearning());
      else if (subView === 'recognition') setAwards((await employeeApi.getRecognition()).awards ?? []);
      else if (subView === 'onboarding') setLifecycle(await employeeApi.getLifecycle());
      else if (subView === 'feedback') setSurveysData(await employeeApi.getSurveys());
      else if (subView === 'notifications') setNotifData(await employeeApi.getNotifications());
      else if (subView === 'support') setSupportData(await employeeApi.getSupport());
      else if (subView === 'planner') setNotes((await employeeApi.getPlanner()).notes ?? []);
      else if (subView === 'settings') setSecurityData(await employeeApi.getSessions());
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
        <div className="bgg-module-header">
          <div>
            <h2>Performance, Goals & OKR Management</h2>
            <p className="bgg-muted-text">Create goal drafts, update OKR progress, and submit self-assessments for manager review.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await employeeApi.createGoal({
              objectiveTitle: goalTitle,
              deadline: goalDeadline,
              keyResults: goalKr ? [goalKr] : [],
              isDraft: true,
            });
            setGoalTitle('');
            setGoalKr('');
            setFeedback({ type: 'ok', text: 'Goal draft saved.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <Target size={18} className="bgg-text-primary" />
            <h3>Create Goal / OKR Draft</h3>
          </div>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Objective Title" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} required />
            <input type="text" placeholder="Primary Key Result" value={goalKr} onChange={(e) => setGoalKr(e.target.value)} />
            <input type="date" value={goalDeadline} onChange={(e) => setGoalDeadline(e.target.value)} required />
          </div>
          <button type="submit" className="bgg-btn-primary">Save Goal Draft</button>
        </form>

        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <h3>Active Goals & OKRs</h3>
            {perf.goals.map((g) => (
              <div key={g.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{g.objective_title}</strong>
                  <span className="bgg-badge">{g.status} ({g.progress_percent}%)</span>
                </div>
                <p className="bgg-muted-text">{g.cycle} &bull; Due {g.deadline}</p>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={g.progress_percent}
                  onChange={async (e) => {
                    await employeeApi.updateGoal(g.id, { progressPercent: Number(e.target.value) });
                    await loadData();
                    onChanged?.();
                  }}
                />
                {Boolean(g.is_draft) && (
                  <button
                    type="button"
                    className="bgg-btn-outline"
                    onClick={async () => {
                      await employeeApi.updateGoal(g.id, {
                        progressPercent: g.progress_percent,
                        submitFinal: true,
                      });
                      setFeedback({ type: 'ok', text: 'Goal submitted for manager alignment.' });
                      await loadData();
                    }}
                  >
                    Submit Draft Goal
                  </button>
                )}
              </div>
            ))}
          </section>

          <section className="bgg-card bgg-form-stack">
            <h3>Performance Reviews & Self-Assessment</h3>
            {perf.reviews.map((rev) => (
              <div key={rev.id} className="bgg-note-bubble">
                <strong>{rev.review_period} — Reviewer: {rev.reviewer_name}</strong>
                <p className="bgg-muted-text"><strong>Manager Feedback:</strong> {rev.manager_feedback}</p>
                <p className="bgg-muted-text"><strong>Recommendations:</strong> {rev.development_recommendations}</p>
                <textarea
                  rows={2}
                  value={selfAssessMap[rev.id] ?? rev.self_assessment}
                  onChange={(e) => setSelfAssessMap((p) => ({ ...p, [rev.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await employeeApi.submitSelfAssessment(
                      rev.id,
                      selfAssessMap[rev.id] ?? rev.self_assessment,
                      true,
                    );
                    setFeedback({ type: 'ok', text: 'Self-assessment saved and discussion requested.' });
                    await loadData();
                  }}
                >
                  Save Self-Assessment & Request Review Discussion
                </button>
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  if (subView === 'learning' || subView === 'career') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>{subView === 'career' ? 'Career Development & Skill Profile' : 'Training & Learning Hub'}</h2>
            <p className="bgg-muted-text">Authorized courses, completion certificates, and verified skills.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <BookOpen size={18} className="bgg-text-primary" />
              <h3>Assigned & Available Courses</h3>
            </div>
            {learning.courses.map((c) => (
              <div key={c.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{c.title}</strong>
                  <span className="bgg-badge">{c.enrollment_status ?? (c.is_assigned ? 'Assigned' : 'Available')}</span>
                </div>
                <p className="bgg-muted-text">{c.training_type} &bull; {c.duration_hours}h &bull; {c.provider}</p>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={c.progress_percent ?? 0}
                  onChange={async (e) => {
                    await employeeApi.updateCourseProgress(c.id, Number(e.target.value));
                    await loadData();
                  }}
                />
                <div className="bgg-muted-text">
                  Progress: {c.progress_percent ?? 0}% {c.certificate_code && `• Certificate: ${c.certificate_code}`}
                </div>
              </div>
            ))}
          </section>

          <section className="bgg-card bgg-form-stack">
            <h3>Skills & Certifications Profile</h3>
            <form
              className="bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                await employeeApi.addSkill({ skillName, skillType, proficiency: skillProf });
                setSkillName('');
                setFeedback({ type: 'ok', text: 'Skill added to profile.' });
                await loadData();
              }}
            >
              <div className="bgg-form-grid-3">
                <input type="text" placeholder="Skill / Certification" value={skillName} onChange={(e) => setSkillName(e.target.value)} required />
                <select value={skillType} onChange={(e) => setSkillType(e.target.value)}>
                  <option value="Technical">Technical</option>
                  <option value="Professional">Professional</option>
                  <option value="Certification">Certification</option>
                </select>
                <select value={skillProf} onChange={(e) => setSkillProf(e.target.value)}>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Expert">Expert</option>
                </select>
              </div>
              <button type="submit" className="bgg-btn-primary">Add Skill</button>
            </form>

            <div className="bgg-list-stack">
              {learning.skills.map((s) => (
                <div key={s.id} className="bgg-list-row">
                  <div>
                    <strong>{s.skill_name}</strong>
                    <p className="bgg-muted-text">{s.skill_type} &bull; {s.proficiency}</p>
                  </div>
                  <span className="bgg-badge">{s.verified ? 'Verified' : 'Self-Reported'}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {subView === 'career' && (
          <section className="bgg-card bgg-form-stack">
            <h3>Mentorship & Career Development Requests</h3>
            <form
              className="bgg-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                await employeeApi.requestMentorship({
                  focusArea: mentorFocus,
                  preferredMentor: mentorPreferred,
                  goals: mentorGoals,
                });
                setMentorFocus('');
                setMentorPreferred('');
                setMentorGoals('');
                setFeedback({ type: 'ok', text: 'Mentorship request submitted to Learning & Development.' });
                await loadData();
              }}
            >
              <div className="bgg-form-grid-2">
                <input
                  type="text"
                  placeholder="Focus Area (e.g. Distributed Systems Architecture)"
                  value={mentorFocus}
                  onChange={(e) => setMentorFocus(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Preferred Mentor (Optional)"
                  value={mentorPreferred}
                  onChange={(e) => setMentorPreferred(e.target.value)}
                />
              </div>
              <textarea
                rows={2}
                placeholder="Describe your career development goals..."
                value={mentorGoals}
                onChange={(e) => setMentorGoals(e.target.value)}
                required
              />
              <button type="submit" className="bgg-btn-primary">Request Mentorship</button>
            </form>
            {(learning.mentorshipRequests ?? []).map((mr) => (
              <div key={mr.id} className="bgg-list-row">
                <div>
                  <strong>{mr.focus_area}</strong>
                  <p className="bgg-muted-text">{mr.goals}</p>
                </div>
                <span className="bgg-badge">{mr.status}</span>
              </div>
            ))}
          </section>
        )}
      </div>
    );
  }

  if (subView === 'recognition') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Recognition & Rewards</h2>
            <p className="bgg-muted-text">Verified awards, appreciation messages, and service milestones.</p>
          </div>
        </div>
        <div className="bgg-two-col">
          {awards.map((a) => (
            <section key={a.id} className="bgg-card bgg-form-stack">
              <div className="bgg-card-header">
                <div className="bgg-inline-icon-text">
                  <Award size={20} className="bgg-text-primary" />
                  <h3>{a.award_title}</h3>
                </div>
                <span className="bgg-badge bgg-badge-ok">{a.milestone_label || a.category}</span>
              </div>
              <p>{a.message}</p>
              <p className="bgg-muted-text">Awarded by {a.awarded_by} &bull; {a.awarded_date}</p>
            </section>
          ))}
        </div>
      </div>
    );
  }

  if (subView === 'onboarding') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Onboarding & Offboarding Self-Service</h2>
            <p className="bgg-muted-text">Track onboarding milestones or submit controlled HR offboarding requests.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <Compass size={18} className="bgg-text-primary" />
              <h3>Onboarding Checklist</h3>
            </div>
            {lifecycle.onboarding.map((item) => (
              <label key={item.id} className="bgg-list-row" style={{ cursor: 'pointer' }}>
                <div className="bgg-checkbox-inline">
                  <input
                    type="checkbox"
                    checked={Boolean(item.is_completed)}
                    onChange={async (e) => {
                      await employeeApi.toggleOnboardingItem(item.id, e.target.checked);
                      await loadData();
                    }}
                  />
                  <span><strong>{item.title}</strong> ({item.category})</span>
                </div>
                <span className="bgg-badge">{item.is_completed ? 'Done' : 'Pending'}</span>
              </label>
            ))}
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await employeeApi.submitOffboarding({
                resignationDate: resignDate,
                lastWorkingDay: lwd,
                reason: resignReason,
              });
              setResignReason('');
              setFeedback({ type: 'ok', text: 'Offboarding request submitted to HR.' });
              await loadData();
            }}
          >
            <h3>Offboarding / Resignation Self-Service</h3>
            <div className="bgg-form-grid-2">
              <label className="bgg-label">
                Submission Date
                <input type="date" value={resignDate} onChange={(e) => setResignDate(e.target.value)} required />
              </label>
              <label className="bgg-label">
                Requested Last Day
                <input type="date" value={lwd} onChange={(e) => setLwd(e.target.value)} required />
              </label>
            </div>
            <label className="bgg-label">
              Reason & Handover Plan
              <textarea rows={2} value={resignReason} onChange={(e) => setResignReason(e.target.value)} required />
            </label>
            <button type="submit" className="bgg-btn-outline">Submit Offboarding Request</button>

            {lifecycle.offboarding.map((o) => (
              <div key={o.id} className="bgg-note-bubble">
                <strong>Status: {o.status}</strong>
                <p className="bgg-muted-text">Last Day: {o.last_working_day} &bull; Assets: {o.asset_return_status} &bull; Settlement: {o.settlement_status}</p>
              </div>
            ))}
          </form>
        </div>
      </div>
    );
  }

  if (subView === 'feedback') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Surveys, Feedback & Wellbeing Support</h2>
            <p className="bgg-muted-text">Each survey clearly discloses whether responses are anonymous or identifiable.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <MessageSquareHeart size={18} className="bgg-text-primary" />
              <h3>Active Company Surveys</h3>
            </div>
            {surveysData.surveys.map((s) => (
              <div key={s.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{s.title}</strong>
                  <span className={`bgg-badge ${s.is_anonymous ? 'bgg-badge-ok' : ''}`}>
                    {s.is_anonymous ? 'Anonymous Submission' : 'Identifiable Submission'}
                  </span>
                </div>
                <p className="bgg-muted-text">{s.description}</p>
                <div className="bgg-inline-form">
                  <select
                    value={surveyRating[s.id] ?? 5}
                    onChange={(e) => setSurveyRating((p) => ({ ...p, [s.id]: Number(e.target.value) }))}
                  >
                    <option value={5}>5 — Excellent</option>
                    <option value={4}>4 — Good</option>
                    <option value={3}>3 — Neutral</option>
                    <option value={2}>2 — Needs Work</option>
                    <option value={1}>1 — Poor</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Your candid feedback..."
                    value={surveyText[s.id] ?? ''}
                    onChange={(e) => setSurveyText((p) => ({ ...p, [s.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="bgg-btn-primary"
                    onClick={async () => {
                      const res = await employeeApi.submitSurveyResponse(
                        s.id,
                        surveyRating[s.id] ?? 5,
                        surveyText[s.id] ?? '',
                      );
                      setSurveyText((p) => ({ ...p, [s.id]: '' }));
                      setFeedback({ type: 'ok', text: res.anonymityNote });
                      await loadData();
                    }}
                  >
                    Submit
                  </button>
                </div>
              </div>
            ))}
          </section>

          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <HeartHandshake size={18} className="bgg-text-primary" />
              <h3>Employee Wellbeing & Work-Life Support</h3>
            </div>
            {surveysData.wellbeing.map((w) => (
              <div key={w.id} className="bgg-note-bubble">
                <strong>{w.title}</strong>
                <p className="bgg-muted-text">{w.summary}</p>
                <p className="bgg-table-sub">Contact: {w.contact_info} {w.schedule_date && `• Date: ${w.schedule_date}`}</p>
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  if (subView === 'notifications') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Notifications & Preferences Center</h2>
            <p className="bgg-muted-text">Real event alerts for tasks, attendance, leaves, payroll, and meetings.</p>
          </div>
          <button
            type="button"
            className="bgg-btn-primary"
            onClick={async () => {
              await employeeApi.markAllNotificationsRead();
              await loadData();
              onChanged?.();
            }}
          >
            Mark All as Read
          </button>
        </div>

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text">
            <Bell size={18} className="bgg-text-primary" />
            <h3>Notification History</h3>
          </div>
          {notifData.notifications.map((n) => (
            <div key={n.id} className="bgg-list-row">
              <div>
                <strong>[{n.type}] {n.title}</strong>
                <p className="bgg-muted-text">{n.message}</p>
              </div>
              {n.is_read ? (
                <span className="bgg-badge">Read</span>
              ) : (
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    await employeeApi.markNotificationRead(n.id);
                    await loadData();
                    onChanged?.();
                  }}
                >
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </section>

        {notifData.preferences && (
          <section className="bgg-card bgg-form-stack">
            <h3>Notification Preferences</h3>
            <div className="bgg-toggle-chips">
              {(
                [
                  ['in_app_enabled', 'inAppEnabled', 'In-App Notifications'],
                  ['email_enabled', 'emailEnabled', 'Email Notifications'],
                  ['attendance_reminders', 'attendanceReminders', 'Attendance Reminders'],
                  ['task_alerts', 'taskAlerts', 'Task & Deadline Alerts'],
                  ['payroll_alerts', 'payrollAlerts', 'Payroll & Payslip Alerts'],
                ] as const
              ).map(([dbKey, apiKey, label]) => (
                <label key={dbKey} className="bgg-chip-toggle is-on">
                  <input
                    type="checkbox"
                    checked={Boolean(notifData.preferences[dbKey])}
                    onChange={async (e) => {
                      const next = {
                        emailEnabled: Boolean(notifData.preferences.email_enabled),
                        inAppEnabled: Boolean(notifData.preferences.in_app_enabled),
                        attendanceReminders: Boolean(notifData.preferences.attendance_reminders),
                        taskAlerts: Boolean(notifData.preferences.task_alerts),
                        payrollAlerts: Boolean(notifData.preferences.payroll_alerts),
                        [apiKey]: e.target.checked,
                      };
                      await employeeApi.saveNotificationPreferences(next);
                      await loadData();
                    }}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (subView === 'support') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Help & Service Center</h2>
            <p className="bgg-muted-text">Raise HR, Payroll, Attendance, IT, Finance, or Facilities support tickets.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await employeeApi.createSupportTicket({
              category: supCategory,
              priority: supPriority,
              subject: supSubject,
              description: supDesc,
            });
            setSupSubject('');
            setSupDesc('');
            setFeedback({ type: 'ok', text: 'Support ticket created.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <HelpCircle size={18} className="bgg-text-primary" />
            <h3>Create Support Ticket</h3>
          </div>
          <div className="bgg-form-grid-3">
            <select value={supCategory} onChange={(e) => setSupCategory(e.target.value)}>
              <option value="HR Support">HR Support</option>
              <option value="Payroll Support">Payroll Support</option>
              <option value="Attendance Support">Attendance Support</option>
              <option value="IT Support">IT Support</option>
              <option value="Finance Support">Finance Support</option>
              <option value="Facilities Support">Facilities Support</option>
              <option value="General Company Support">General Company Support</option>
            </select>
            <select value={supPriority} onChange={(e) => setSupPriority(e.target.value)}>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
            <input type="text" placeholder="Subject" value={supSubject} onChange={(e) => setSupSubject(e.target.value)} required />
          </div>
          <textarea rows={2} placeholder="Describe your request..." value={supDesc} onChange={(e) => setSupDesc(e.target.value)} required />
          <button type="submit" className="bgg-btn-primary">Submit Support Ticket</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>My Support Tickets</h3>
          {supportData.tickets.map((t) => {
            const replies = supportData.replies.filter((r) => r.ticket_id === t.id);
            return (
              <div key={t.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{t.ticket_number}: {t.subject}</strong>
                  <span className="bgg-badge">{t.status}</span>
                </div>
                <p className="bgg-muted-text">{t.category} &bull; {t.description}</p>
                {t.resolution_notes && <p><strong>Resolution:</strong> {t.resolution_notes}</p>}
                {replies.map((r) => (
                  <div key={r.id} className="bgg-table-sub">
                    <strong>{r.sender_name}:</strong> {r.message}
                  </div>
                ))}
                <div className="bgg-inline-form">
                  <input
                    type="text"
                    placeholder="Reply to support..."
                    value={supReply[t.id] ?? ''}
                    onChange={(e) => setSupReply((p) => ({ ...p, [t.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="bgg-btn-outline"
                    onClick={async () => {
                      if (!(supReply[t.id] ?? '').trim()) return;
                      await employeeApi.replySupportTicket(t.id, supReply[t.id]);
                      setSupReply((p) => ({ ...p, [t.id]: '' }));
                      await loadData();
                    }}
                  >
                    Reply
                  </button>
                  {t.status === 'Resolved' && (
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={async () => {
                        await employeeApi.reopenSupportTicket(t.id);
                        await loadData();
                      }}
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  if (subView === 'planner') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Personal Productivity Center & Daily Planner</h2>
            <p className="bgg-muted-text">Private notes, daily planner items, reminders, and to-dos visible strictly to you.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await employeeApi.createNote({
              title: noteTitle,
              noteType,
              content: noteContent,
              dueDate: noteDue,
            });
            setNoteTitle('');
            setNoteContent('');
            setFeedback({ type: 'ok', text: 'Private item added to your planner.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <NotebookPen size={18} className="bgg-text-primary" />
            <h3>Add Private Note / To-Do / Reminder</h3>
          </div>
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Title" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} required />
            <select value={noteType} onChange={(e) => setNoteType(e.target.value)}>
              <option value="Planner">Daily Planner</option>
              <option value="Todo">To-Do</option>
              <option value="Reminder">Reminder</option>
              <option value="Note">Personal Note</option>
              <option value="Link">Important Link</option>
            </select>
            <input type="date" value={noteDue} onChange={(e) => setNoteDue(e.target.value)} />
          </div>
          <textarea rows={2} placeholder="Details or URL..." value={noteContent} onChange={(e) => setNoteContent(e.target.value)} />
          <button type="submit" className="bgg-btn-primary">Save Private Item</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>My Private Workspace Items</h3>
          {notes.map((n) => (
            <div key={n.id} className="bgg-list-row">
              <label className="bgg-checkbox-inline">
                <input
                  type="checkbox"
                  checked={Boolean(n.is_completed)}
                  onChange={async (e) => {
                    await employeeApi.updateNote(n.id, { isCompleted: e.target.checked });
                    await loadData();
                  }}
                />
                <div>
                  <strong style={{ textDecoration: n.is_completed ? 'line-through' : 'none' }}>
                    [{n.note_type}] {n.title}
                  </strong>
                  <p className="bgg-muted-text">{n.content} {n.due_date && `• Due ${n.due_date}`}</p>
                </div>
              </label>
              <button
                type="button"
                className="bgg-btn-outline"
                aria-label="Delete item"
                onClick={async () => {
                  await employeeApi.deleteNote(n.id);
                  await loadData();
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Account, Security & Privacy Settings</h2>
          <p className="bgg-muted-text">Manage your password, active authenticated sessions, and review login audit history.</p>
        </div>
        <span className="bgg-badge bgg-badge-ok">
          <ShieldCheck size={14} /> MFA {securityData?.mfaEnabled ? 'Enabled' : 'Standard'}
        </span>
      </div>

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setFeedback(null);
            try {
              const res = await employeeApi.changePassword(currPass, newPass);
              setCurrPass('');
              setNewPass('');
              setFeedback({ type: 'ok', text: res.message });
            } catch (err) {
              setFeedback({ type: 'err', text: (err as Error).message });
            }
          }}
        >
          <div className="bgg-inline-icon-text">
            <Settings size={18} className="bgg-text-primary" />
            <h3>Change Account Password</h3>
          </div>
          <label className="bgg-label">
            Current Password
            <input type="password" value={currPass} onChange={(e) => setCurrPass(e.target.value)} required />
          </label>
          <label className="bgg-label">
            New Password (min 8 chars)
            <input type="password" minLength={8} value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
          </label>
          <button type="submit" className="bgg-btn-primary">Update Password</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Active & Recent Sessions</h3>
          {(securityData?.sessions ?? []).slice(0, 6).map((s: any) => (
            <div key={s.id} className="bgg-list-row">
              <div>
                <strong>{s.isCurrent ? 'Current Session' : 'Session'} ({s.ip_address})</strong>
                <p className="bgg-muted-text">{String(s.user_agent).slice(0, 60)}</p>
              </div>
              {s.revoked_at ? (
                <span className="bgg-badge">Revoked</span>
              ) : (
                <button
                  type="button"
                  className="bgg-btn-outline"
                  disabled={s.isCurrent}
                  onClick={async () => {
                    await employeeApi.revokeSession(s.id);
                    await loadData();
                  }}
                >
                  {s.isCurrent ? 'Active' : 'Revoke'}
                </button>
              )}
            </div>
          ))}
        </section>
      </div>

      <section className="bgg-card">
        <h3>Account Login History & Audit Log</h3>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr><th>Timestamp</th><th>Status</th><th>IP Address</th><th>Device / Browser</th></tr>
            </thead>
            <tbody>
              {(securityData?.loginHistory ?? []).map((h: any) => (
                <tr key={h.id}>
                  <td className="bgg-mono-small">{String(h.created_at).slice(0, 19).replace('T', ' ')} UTC</td>
                  <td><span className={`bgg-badge ${h.status === 'SUCCESS' ? 'bgg-badge-ok' : 'bgg-badge-high'}`}>{h.status}</span></td>
                  <td>{h.ip_address}</td>
                  <td>{String(h.user_agent).slice(0, 65)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
