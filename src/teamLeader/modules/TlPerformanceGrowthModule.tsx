import React, { useEffect, useState } from 'react';
import { Award, GraduationCap, MessageSquarePlus, TrendingUp } from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';

interface TlPerformanceGrowthModuleProps {
  subView: 'team-performance' | 'individual-progress' | 'feedback-reviews' | 'training' | 'recognition';
}

export const TlPerformanceGrowthModule: React.FC<TlPerformanceGrowthModuleProps> = ({ subView }) => {
  const [members, setMembers] = useState<any[]>([]);
  const [perfData, setPerfData] = useState<{ memberProgress: any[]; goals: any[]; reviews: any[] }>({
    memberProgress: [],
    goals: [],
    reviews: [],
  });
  const [trainingData, setTrainingData] = useState<{ skills: any[]; progress: any[]; recommendations: any[] }>({
    skills: [],
    progress: [],
    recommendations: [],
  });
  const [recData, setRecData] = useState<{ verifiedAwards: any[]; recommendations: any[] }>({
    verifiedAwards: [],
    recommendations: [],
  });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Review form
  const [revEmpId, setRevEmpId] = useState<number>(0);
  const [revPeriod, setRevPeriod] = useState(`Q2 ${new Date().getFullYear()}`);
  const [revFeedback, setRevFeedback] = useState('');
  const [revDev, setRevDev] = useState('');

  // Training recommendation form
  const [trEmpId, setTrEmpId] = useState<number>(0);
  const [skillGap, setSkillGap] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [trNotes, setTrNotes] = useState('');

  // Recognition recommendation form
  const [recEmpId, setRecEmpId] = useState<number>(0);
  const [awardType, setAwardType] = useState('Spot Award Nomination');
  const [projContrib, setProjContrib] = useState('');
  const [appreciationMsg, setAppreciationMsg] = useState('');

  const loadData = async () => {
    try {
      const [tm, pf, tr, rc] = await Promise.all([
        teamLeaderApi.getTeam(),
        teamLeaderApi.getPerformance(),
        teamLeaderApi.getTraining(),
        teamLeaderApi.getRecognition(),
      ]);
      setMembers(tm.members);
      setPerfData(pf);
      setTrainingData(tr);
      setRecData(rc);
      if (tm.members.length > 0) {
        const firstId = tm.members[0].id;
        if (!revEmpId) setRevEmpId(firstId);
        if (!trEmpId) setTrEmpId(firstId);
        if (!recEmpId) setRecEmpId(firstId);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'training') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Team Training & Skill Development</h2>
            <p className="bgg-muted-text">Monitor team skills & certifications and recommend training without altering official L&D records.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.recommendTraining({
                employeeId: trEmpId,
                skillGap,
                courseTitle,
                notes: trNotes,
              });
              setSkillGap('');
              setCourseTitle('');
              setTrNotes('');
              setFeedback({ type: 'ok', text: 'Training recommendation submitted.' });
              await loadData();
            }}
          >
            <div className="bgg-inline-icon-text">
              <GraduationCap size={18} className="bgg-text-primary" />
              <h3>Recommend Training Activity</h3>
            </div>
            <select value={trEmpId} onChange={(e) => setTrEmpId(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <input type="text" placeholder="Identified Skill Gap" value={skillGap} onChange={(e) => setSkillGap(e.target.value)} required />
            <input type="text" placeholder="Recommended Course / Workshop" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} required />
            <input type="text" placeholder="Notes" value={trNotes} onChange={(e) => setTrNotes(e.target.value)} />
            <button type="submit" className="bgg-btn-primary">Submit Training Recommendation</button>
          </form>

          <section className="bgg-card bgg-form-stack">
            <h3>Team Skills & Course Progress</h3>
            {trainingData.skills.map((s) => (
              <div key={s.id} className="bgg-list-row">
                <span><strong>{s.employee_name}:</strong> {s.skill_name} ({s.proficiency})</span>
                <span className="bgg-badge">{s.skill_type}</span>
              </div>
            ))}
            {trainingData.progress.map((p) => (
              <div key={p.id} className="bgg-list-row">
                <span><strong>{p.employee_name}:</strong> {p.course_title}</span>
                <span className="bgg-badge bgg-badge-ok">{p.progress_percent}% ({p.status})</span>
              </div>
            ))}
            {trainingData.recommendations.map((r) => (
              <div key={r.id} className="bgg-note-bubble">
                <strong>Recommended for {r.employee_name}: {r.course_title}</strong>
                <span className="bgg-muted-text">Gap: {r.skill_gap} &bull; Status: {r.status}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  if (subView === 'recognition') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Employee Recognition & Appreciation</h2>
            <p className="bgg-muted-text">Formal company awards follow HR/Manager approval workflows; verified records appear below.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await teamLeaderApi.submitRecognition({
                employeeId: recEmpId,
                awardType,
                projectContribution: projContrib,
                appreciationMessage: appreciationMsg,
              });
              setProjContrib('');
              setAppreciationMsg('');
              setFeedback({ type: 'ok', text: 'Recognition recommendation submitted for Manager/HR approval.' });
              await loadData();
            }}
          >
            <div className="bgg-inline-icon-text">
              <Award size={18} className="bgg-text-primary" />
              <h3>Recommend Team Member Recognition</h3>
            </div>
            <select value={recEmpId} onChange={(e) => setRecEmpId(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <select value={awardType} onChange={(e) => setAwardType(e.target.value)}>
              <option value="Spot Award Nomination">Spot Award Nomination</option>
              <option value="Team Appreciation">Team Appreciation</option>
              <option value="Project Milestone Excellence">Project Milestone Excellence</option>
            </select>
            <input type="text" placeholder="Project Contribution" value={projContrib} onChange={(e) => setProjContrib(e.target.value)} required />
            <textarea rows={2} placeholder="Appreciation message" value={appreciationMsg} onChange={(e) => setAppreciationMsg(e.target.value)} required />
            <button type="submit" className="bgg-btn-primary">Submit Recognition Recommendation</button>
          </form>

          <section className="bgg-card bgg-form-stack">
            <h3>Verified Team Awards & Pending Nominations</h3>
            {recData.verifiedAwards.map((a) => (
              <div key={a.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{a.employee_name} — {a.award_title}</strong>
                  <span className="bgg-badge bgg-badge-ok">{a.milestone_label || a.category}</span>
                </div>
                <p className="bgg-muted-text">{a.message}</p>
              </div>
            ))}
            {recData.recommendations.map((r) => (
              <div key={r.id} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{r.employee_name} — {r.award_type}</strong>
                  <span className="bgg-badge">{r.approval_status}</span>
                </div>
                <p className="bgg-muted-text">{r.appreciation_message}</p>
              </div>
            ))}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>
            {subView === 'feedback-reviews'
              ? 'Performance Feedback & Review Preparation'
              : subView === 'individual-progress'
                ? 'Individual Employee Progress'
                : 'Team Performance & Productivity'}
          </h2>
          <p className="bgg-muted-text">
            Calculated strictly from verified task completions, due dates, and approved project contributions (no synthetic rankings).
          </p>
        </div>
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <TrendingUp size={18} className="bgg-text-primary" />
            <h3>Individual Completion & On-Time Delivery</h3>
          </div>
        </div>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Completed Tasks</th>
                <th>Pending Tasks</th>
                <th>Overdue Tasks</th>
                <th>On-Time Rate</th>
              </tr>
            </thead>
            <tbody>
              {perfData.memberProgress.map((mp) => (
                <tr key={mp.employeeId}>
                  <td><strong>{mp.fullName}</strong><div className="bgg-table-sub">{mp.designation}</div></td>
                  <td>{mp.completedTasks}</td>
                  <td>{mp.pendingTasks}</td>
                  <td>{mp.overdueTasks}</td>
                  <td><span className="bgg-badge bgg-badge-ok">{mp.onTimeCompletionRate}%</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await teamLeaderApi.submitReview({
              employeeId: revEmpId,
              reviewPeriod: revPeriod,
              feedback: revFeedback,
              developmentAreas: revDev,
            });
            setRevFeedback('');
            setRevDev('');
            setFeedback({ type: 'ok', text: 'Performance feedback recorded.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <MessageSquarePlus size={18} className="bgg-text-primary" />
            <h3>Submit Team Leader Performance Feedback</h3>
          </div>
          <div className="bgg-form-grid-2">
            <select value={revEmpId} onChange={(e) => setRevEmpId(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <input type="text" value={revPeriod} onChange={(e) => setRevPeriod(e.target.value)} required />
          </div>
          <textarea rows={2} placeholder="Feedback & recorded achievements" value={revFeedback} onChange={(e) => setRevFeedback(e.target.value)} required />
          <input type="text" placeholder="Development areas & goals" value={revDev} onChange={(e) => setRevDev(e.target.value)} />
          <button type="submit" className="bgg-btn-primary">Submit Performance Notes</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Performance Review History</h3>
          {perfData.reviews.map((r) => (
            <div key={r.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>{r.employee_name} — {r.review_period}</strong>
                <span className="bgg-badge">{r.status}</span>
              </div>
              <p className="bgg-muted-text"><strong>Feedback:</strong> {r.manager_feedback}</p>
              {r.development_recommendations && (
                <p className="bgg-muted-text"><strong>Development:</strong> {r.development_recommendations}</p>
              )}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
