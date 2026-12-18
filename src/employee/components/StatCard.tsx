import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type StatWatermarkKind = 'calendar' | 'checklist' | 'laptop' | 'palm';

interface StatCardProps {
  label: string;
  value: string | number;
  sub: string;
  icon: LucideIcon | React.ComponentType<{ size?: number }>;
  onClick?: () => void;
  softIcon?: boolean;
  pillTone?: 'blue' | 'green' | 'neutral';
  watermark?: StatWatermarkKind;
  compact?: boolean;
}

const WatermarkGraphic: React.FC<{ kind: StatWatermarkKind }> = ({ kind }) => {
  switch (kind) {
    case 'calendar':
      return (
        <svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="14" width="44" height="40" rx="6" stroke="currentColor" strokeWidth="3" />
          <path d="M10 26H54" stroke="currentColor" strokeWidth="3" />
          <path d="M22 10V18M42 10V18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <rect x="20" y="33" width="8" height="8" rx="2" fill="currentColor" />
          <rect x="34" y="33" width="8" height="8" rx="2" fill="currentColor" />
        </svg>
      );
    case 'checklist':
      return (
        <svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="14" y="10" width="36" height="44" rx="6" stroke="currentColor" strokeWidth="3" />
          <path d="M23 24H41M23 34H41M23 44H34" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'laptop':
      return (
        <svg width="60" height="54" viewBox="0 0 64 56" fill="none" aria-hidden="true">
          <rect x="12" y="10" width="40" height="28" rx="4" stroke="currentColor" strokeWidth="3" />
          <path d="M6 44H58" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M20 28L28 21L35 25L44 17" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'palm':
      return (
        <svg width="58" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M20 50C24 38 28 30 34 22" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M34 22C24 18 16 20 12 26C19 25 26 25 34 22Z" fill="currentColor" />
          <path d="M34 22C38 14 48 14 52 20C46 21 40 22 34 22Z" fill="currentColor" />
          <path d="M10 52H54" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
  }
};

/**
 * Reusable Employee Portal KPI card supporting hero circular-icon cards and compact strips.
 */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  sub,
  icon: Icon,
  onClick,
  softIcon = false,
  pillTone = 'blue',
  watermark,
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
      className={`bgg-emp-stat-card ${softIcon ? 'is-soft' : ''}`}
      onClick={onClick}
    >
      <span className="bgg-emp-stat-circle" aria-hidden="true">
        <Icon size={20} />
      </span>
      <div className="bgg-emp-stat-body">
        <div className="bgg-emp-stat-label">{label}</div>
        <div className="bgg-emp-stat-value">{value}</div>
        <span
          className={`bgg-emp-stat-pill ${
            pillTone === 'green'
              ? 'is-green'
              : pillTone === 'neutral'
                ? 'is-neutral'
                : ''
          }`}
        >
          {sub}
        </span>
      </div>
      {watermark && (
        <span className="bgg-emp-stat-watermark">
          <WatermarkGraphic kind={watermark} />
        </span>
      )}
    </button>
  );
};
