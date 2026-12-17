import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom hexagonal 3D isometric "BG" monogram matching the Bright Grid Global emblem.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 48, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bg-left-grad" x1="8" y1="8" x2="32" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#55B5FF" />
          <stop offset="55%" stopColor="#1264D8" />
          <stop offset="100%" stopColor="#0C459B" />
        </linearGradient>
        <linearGradient id="bg-right-grad" x1="32" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A466B" />
          <stop offset="100%" stopColor="#14243A" />
        </linearGradient>
      </defs>

      {/* Left isometric "B" half */}
      <path
        d="M30 6L9 18V46L30 58V48.5L17.5 41.3V35.2L27.5 40.8V33.3L17.5 27.7V22.5L30 15.3V6Z"
        fill="url(#bg-left-grad)"
      />
      <path
        d="M20.5 22.8L29.5 17.6V26.2L20.5 22.8Z"
        fill="#55B5FF"
        fillOpacity="0.45"
      />
      <path
        d="M20.5 34.4L29.5 39.4V46.5L20.5 41.3V34.4Z"
        fill="#55B5FF"
        fillOpacity="0.35"
      />

      {/* Right isometric "G" half */}
      <path
        d="M34 6L55 18V25.5L46.5 30.3V22.5L34 15.3V6Z"
        fill="url(#bg-right-grad)"
      />
      <path
        d="M55 31.5V46L34 58V48.5L46.5 41.3V36.8L38.5 41.4V33.6L55 24.2V31.5Z"
        fill="url(#bg-right-grad)"
      />
      {/* Subtle accent facet */}
      <path
        d="M34 15.3L46.5 22.5V27.2L34 20V15.3Z"
        fill="#55B5FF"
        fillOpacity="0.22"
      />
    </svg>
  );
};

interface BrandWordmarkProps {
  className?: string;
}

export const BrandWordmark: React.FC<BrandWordmarkProps> = ({ className = '' }) => {
  return (
    <span className={`bgg-wordmark ${className}`}>
      <span className="bgg-wordmark-navy">Bright Grid</span>{' '}
      <span className="bgg-wordmark-blue">Global</span>
    </span>
  );
};
