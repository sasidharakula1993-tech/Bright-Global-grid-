import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface MyWorkSectionProps {
  priorityTasks: DashboardOverviewData['widgets']['priorityTasks'];
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

/**
 * Focused Today's Work / Priority Tasks widget linked directly to My Tasks.
 */
export const MyWorkSection: React.FC<MyWorkSectionProps> = ({ priorityTasks, onNavigate }) => {
  return (
    <div className="bgg-card">
      <div className="bgg-card-header">
        <div>
          <h3>Today&apos;s Work &middot; My Tasks</h3>
          <p className="bgg-muted-text">Priority deliverables and upcoming due dates</p>
        </div>
        <button type="button" className="bgg-link-btn" onClick={() => onNavigate('tasks')}>
          <span className="bgg-inline-icon-text">
            <span>View all</span>
            <ArrowRight size={14} aria-hidden="true" />
          </span>
        </button>
      </div>

      {priorityTasks.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="All assigned tasks are completed"
          description="Check My Tasks to review completed items or pick up newly assigned work."
          actionLabel="Open My Tasks"
          onAction={() => onNavigate('tasks')}
        />
      ) : (
        <div className="bgg-list-stack">
          {priorityTasks.map((task) => {
            const isCompleted = task.status.toLowerCase() === 'completed';
            return (
              <div key={task.id} className="bgg-list-row">
                <div>
                  <strong>
                    {task.task_code}: {task.title}
                  </strong>
                  <p className="bgg-muted-text">
                    {task.project_name ?? 'General Workspace'} &bull; Due {task.due_date}
                  </p>
                </div>
                <span
                  className={`bgg-badge ${
                    isCompleted
                      ? 'is-green'
                      : task.priority.toLowerCase() === 'high' ||
                          task.priority.toLowerCase() === 'critical'
                        ? 'bgg-badge-high'
                        : 'is-blue'
                  }`}
                >
                  {task.status} ({task.progress_percent}%)
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
