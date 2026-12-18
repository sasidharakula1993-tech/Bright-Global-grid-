import React from 'react';

interface AttendanceStatusBadgeProps {
  status: string;
  isLate?: boolean;
  missingCheckout?: boolean;
}

function getToneClass(status: string, isLate?: boolean, missingCheckout?: boolean): string {
  const normalized = status.toLowerCase();
  if (missingCheckout || normalized.includes('absent') || normalized.includes('rejected') || normalized.includes('missing')) {
    return 'is-red';
  }
  if (isLate || normalized.includes('late') || normalized.includes('pending') || normalized.includes('half')) {
    return 'is-orange';
  }
  if (normalized.includes('leave') || normalized.includes('progress') || normalized.includes('active')) {
    return 'is-blue';
  }
  if (normalized.includes('holiday')) {
    return 'is-grey';
  }
  if (normalized.includes('weekly') || normalized.includes('not marked') || normalized.includes('upcoming')) {
    return 'is-neutral';
  }
  return 'is-green';
}

export const AttendanceStatusBadge: React.FC<AttendanceStatusBadgeProps> = ({
  status,
  isLate,
  missingCheckout,
}) => {
  const tone = getToneClass(status, isLate, missingCheckout);
  return <span className={`bgg-att-badge ${tone}`}>{status}</span>;
};
