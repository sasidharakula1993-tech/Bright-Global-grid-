import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  sub: string;
  icon: LucideIcon | React.ComponentType<{ size?: number }>;
  onClick?: () => void;
  primary?: boolean;
  compact?: boolean;
}

/**
 * Reusable Employee Portal KPI card supporting primary hero cards and compact metric strips.
 */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  sub,
  icon: Icon,
  onClick,
  primary = false,
  compact = false,
}) => {
  if (compact) {
    return (
      <button
        type="button"
        className="bgg-emp-mini-card"
        onClick={onClick}
        title={`${label}: ${value}`}
      >
        <div>
          <span className="bgg-emp-mini-label">{label}</span>
          <span className="bgg-emp-mini-value">{value}</span>
        </div>
        <span className="bgg-emp-mini-icon" aria-hidden="true">
          <Icon size={16} />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`bgg-emp-stat-card ${primary ? 'is-primary' : ''}`}
      onClick={onClick}
    >
      <div className="bgg-emp-stat-head">
        <span className="bgg-emp-stat-label">{label}</span>
        <span className="bgg-emp-stat-icon" aria-hidden="true">
          <Icon size={17} />
        </span>
      </div>
      <div className="bgg-emp-stat-value">{value}</div>
      <div className="bgg-emp-stat-sub">{sub}</div>
    </button>
  );
};
