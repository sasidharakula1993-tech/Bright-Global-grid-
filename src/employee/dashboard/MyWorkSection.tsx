import React from 'react';
import { ArrowRight, Check, CheckCircle2, ChevronRight } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import type { DashboardOverviewData, EmployeeModuleId } from '../types/employee';

interface MyWorkSectionProps {
  priorityTasks: DashboardOverviewData['widgets']['priorityTasks'];
  onNavigate: (moduleId: EmployeeModuleId) => void;
}

/**
 * Today's Work / Priority Tasks card matching the clean pill-row design.
 */
export const MyWorkSection: React.FC<MyWorkSectionProps> = ({ priorityTasks, onNavigate }) => {
  return (
    <div className="bgg-card">
      <div className="bgg-card-header">
        <div className="bgg-emp-section-title">
          <span className="bgg-emp-accent-bar" aria-hidden="true" />
          <h3>Today&apos;s Work</h3>
        </div>
        <button
          type="button"
          className="bgg-link-btn"
          aria-label="View all tasks"
          onClick={() => onNavigate('tasks')}
        >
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
          description="Open My Tasks to review completed deliverables or new assignments."
          actionLabel="Open My Tasks"
          onAction={() => onNavigate('tasks')}
        />
      ) : (
        <div className="bgg-emp-task-list">
          {priorityTasks.slice(0, 4).map((task) => {
            const lower = task.status.toLowerCase();
            const isCompleted = lower === 'completed';
            const isProgress = lower.includes('progress') || lower.includes('review');
            return (
              <button
                key={task.id}
                type="button"
                className="bgg-emp-task-row"
                onClick={() => onNavigate('tasks')}
              >
                <div className="bgg-emp-task-left">
                  <span
                    className={`bgg-emp-task-check ${isCompleted ? 'is-done' : ''}`}
                    aria-hidden="true"
                  >
                    {isCompleted && <Check size={12} />}
                  </span>
                  <div>
                    <span className="bgg-emp-task-title">{task.title}</span>
                    <span className="bgg-emp-task-sub">
                      {task.task_code} &bull; {task.project_name ?? 'Workspace'} &bull; Due{' '}
                      {task.due_date}
                    </span>
                  </div>
                </div>
                <span className="bgg-emp-task-right">
                  <span
                    className={`bgg-emp-status-pill ${
                      isCompleted ? 'is-completed' : isProgress ? 'is-progress' : ''
                    }`}
                  >
                    {task.status}
                  </span>
                  <ChevronRight size={15} color="#9CA3AF" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
