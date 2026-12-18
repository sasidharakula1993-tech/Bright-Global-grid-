import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ size?: number }>;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Clean empty-state card placeholder used across Employee widgets and lists.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon = Inbox,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="bgg-emp-empty-state">
      <span className="bgg-emp-empty-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {actionLabel && onAction && (
        <button type="button" className="bgg-btn-outline" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
};
