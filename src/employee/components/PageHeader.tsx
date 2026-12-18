import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface PageHeaderProps {
  kicker: string;
  title: string;
  subtitle?: string;
  onBackToOverview?: () => void;
  actions?: React.ReactNode;
}

/**
 * Unified top header for internal Employee Portal views.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  kicker,
  title,
  subtitle,
  onBackToOverview,
  actions,
}) => {
  return (
    <div className="bgg-emp-page-header">
      <div>
        <div className="bgg-emp-page-header-kicker">{kicker}</div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="bgg-inline-actions">
        {actions}
        {onBackToOverview && (
          <button type="button" className="bgg-btn-outline" onClick={onBackToOverview}>
            <ArrowLeft size={14} />
            <span>Back to Overview</span>
          </button>
        )}
      </div>
    </div>
  );
};
