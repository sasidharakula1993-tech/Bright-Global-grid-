import React from 'react';
import { BrandLogo, BrandWordmark } from './BrandLogo';

export const HeaderBanner: React.FC = () => {
  return (
    <header className="bgg-header">
      <div className="bgg-brand-lockup">
        <div className="bgg-brand-top">
          <BrandLogo size={54} className="bgg-header-logo" />
          <div className="bgg-brand-divider" aria-hidden="true" />
          <div className="bgg-brand-titles">
            <h1 className="bgg-company-name">
              <BrandWordmark />
            </h1>
            <p className="bgg-company-subtitle">COMPANY MANAGEMENT SYSTEM</p>
          </div>
        </div>
        <div className="bgg-tagline-row">
          <span className="bgg-tagline-line" aria-hidden="true" />
          <p className="bgg-company-tagline">Work Smart &bull; Grow Together</p>
          <span className="bgg-tagline-line" aria-hidden="true" />
        </div>
      </div>

      <div className="bgg-header-statement">
        <p>Building a Smarter Workplace</p>
        <p>with AI-Powered Solutions</p>
      </div>
    </header>
  );
};
