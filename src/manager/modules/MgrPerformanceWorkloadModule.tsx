import React, { useEffect, useState } from 'react';
import { Gauge, TrendingUp } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrPerformanceWorkloadModuleProps {
  subView: 'performance' | 'workload';
  onChanged?: () => void;
}

export const MgrPerformanceWorkloadModule: React.FC<MgrPerformanceWorkloadModuleProps> = ({
  subView,
  onChanged,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [perfData, setPerfData] = useState<{ kpis: any; goals: any[] }>({ kpis: {}, goals: [] });
  const [workloadData, setWorkloadData] = useState<{ capacity: any[]; assignableTasks: any[] }>({
    capacity: [],
    assignableTasks: [],
  });
  const [goalTitle, setGoalTitle] = useState('');
  const [goalMetric, setGoalMetric] = useState('Completion %');
  const [goalTarget, setGoalTarget] = useState('95');
  const [goalDeadline, setGoalDeadline] = useState(today);
  const [distTaskId, setDistTaskId] = useState<number>(0);
  const [distEmpId, setDistEmpId] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      if (subView === 'performance') {
        setPerfData(await managerApi.getPerformance());
      } else {
        const res = await managerApi.getWorkload();
        setWorkloadData(res);
        if (res.assignableTasks.length > 0 && !distTaskId) setDistTaskId(res.assignableTasks[0].id);
        if (res.capacity.length > 0 && !distEmpId) setDistEmpId(res.capacity[0].employeeId);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'workload') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Department Workload & Capacity Management</h2>
            <p className="bgg-muted-text">Identify overloaded or underutilized capacity across employees and team leaders.</p>
          </div>
        </div>
        {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

        <div className="bgg-two-col">
          <section className="bgg-card bgg-form-stack">
            <div className="bgg-inline-icon-text">
              <Gauge size={18} className="bgg-text-primary" />
              <h3>Department Capacity Breakdown</h3>
            </div>
            {workloadData.capacity.map((c) => (
              <div key={c.employeeId} className="bgg-note-bubble">
                <div className="bgg-card-header">
                  <strong>{c.fullName} ({c.designation})</strong>
                  <span className={`bgg-badge ${c.utilizationPct > 95 ? 'bgg-badge-high' : 'bgg-badge-ok'}`}>
                    {c.utilizationPct}% Utilization
                  </span>
                </div>
                <p className="bgg-muted-text">
                  Allocated Effort: {c.allocatedHours}h / {c.capacityHours}h &bull; Pending Tasks: {c.pendingTasks}
                </p>
              </div>
            ))}
          </section>

          <form
            className="bgg-card bgg-form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              await managerApi.updateTask(distTaskId, { action: 'reassign', employeeId: distEmpId });
              setFeedback({ type: 'ok', text: 'Work redistributed and logged in task activity history.' });
              await loadData();
              onChanged?.();
            }}
          >
            <h3>Distribute / Reassign Department Task</h3>
            <label className="bgg-label">
              Task
              <select value={distTaskId} onChange={(e) => setDistTaskId(Number(e.target.value))}>
                {workloadData.assignableTasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.task_code}: {t.title}</option>
                ))}
              </select>
            </label>
            <label className="bgg-label">
              Assign To
              <select value={distEmpId} onChange={(e) => setDistEmpId(Number(e.target.value))}>
                {workloadData.capacity.map((c) => (
                  <option key={c.employeeId} value={c.employeeId}>{c.fullName} ({c.utilizationPct}% utilized)</option>
                ))}
              </select>
            </label>
            <button type="submit" className="bgg-btn-primary">Redistribute Task</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Department Performance Management</h2>
          <p className="bgg-muted-text">Measurable KPIs calculated strictly from department tasks, deadlines, and goals (no arbitrary scores).</p>
        </div>
      </div>
      {feedback && <div className="bgg-banner is-success"><span>{feedback.text}</span></div>}

      <section className="bgg-kpi-grid">
        <div className="bgg-kpi-card is-accent">
          <div className="bgg-kpi-label">Task Completion Rate</div>
          <div className="bgg-kpi-value">{perfData.kpis.taskCompletionRate ?? 0}%</div>
          <div className="bgg-kpi-sub">{perfData.kpis.completedTasks ?? 0} of {perfData.kpis.totalTasks ?? 0} tasks</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">Deadline Compliance</div>
          <div className="bgg-kpi-value">{perfData.kpis.deadlineCompliance ?? 100}%</div>
          <div className="bgg-kpi-sub">{perfData.kpis.overdueTasks ?? 0} overdue items</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">Project Delivery Progress</div>
          <div className="bgg-kpi-value">{perfData.kpis.projectDelivery ?? 0}%</div>
          <div className="bgg-kpi-sub">Average department project progress</div>
        </div>
      </section>

      <div className="bgg-two-col">
        <form
          className="bgg-card bgg-form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await managerApi.createGoal({
              title: goalTitle,
              metricLabel: goalMetric,
              targetValue: Number(goalTarget),
              deadline: goalDeadline,
            });
            setGoalTitle('');
            setFeedback({ type: 'ok', text: 'Department target created.' });
            await loadData();
          }}
        >
          <div className="bgg-inline-icon-text">
            <TrendingUp size={18} className="bgg-text-primary" />
            <h3>Set Departmental Target</h3>
          </div>
          <input type="text" placeholder="Target Title" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} required />
          <div className="bgg-form-grid-3">
            <input type="text" placeholder="Metric Label" value={goalMetric} onChange={(e) => setGoalMetric(e.target.value)} required />
            <input type="number" placeholder="Target Value" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} required />
            <input type="date" value={goalDeadline} onChange={(e) => setGoalDeadline(e.target.value)} required />
          </div>
          <button type="submit" className="bgg-btn-primary">Save Department Target</button>
        </form>

        <section className="bgg-card bgg-form-stack">
          <h3>Planned vs Actual Department Targets</h3>
          {perfData.goals.map((g) => (
            <div key={g.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>{g.title}</strong>
                <span className="bgg-badge bgg-badge-ok">{g.status}</span>
              </div>
              <p className="bgg-muted-text">
                Actual: {g.current_value} / Planned: {g.target_value} {g.metric_label} &bull; Due {g.deadline}
              </p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
