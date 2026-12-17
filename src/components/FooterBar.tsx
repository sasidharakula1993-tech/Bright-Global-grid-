import React from 'react';
import { Handshake, ShieldCheck, TrendingUp, Zap } from 'lucide-react';

const VALUE_PILLARS = [
  { icon: ShieldCheck, label: 'Secure & Reliable' },
  { icon: Zap, label: 'Boost Productivity' },
  { icon: Handshake, label: 'Enhance Collaboration' },
  { icon: TrendingUp, label: 'Achieve More' },
] as const;

export const FooterBar: React.FC = () => {
  return (
    <footer className="bgg-footer">
      <div className="bgg-footer-pillars" aria-label="Platform highlights">
        {VALUE_PILLARS.map(({ icon: Icon, label }) => (
          <div key={label} className="bgg-footer-pillar">
            <Icon size={17} strokeWidth={2.1} className="bgg-footer-pillar-icon" aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </div>

      <div className="bgg-footer-banner">
        <span>Bright Grid Global</span>
        <span className="bgg-footer-dot" aria-hidden="true">&bull;</span>
        <span>Empowering People. Driving Innovation.</span>
      </div>
    </footer>
  );
};
