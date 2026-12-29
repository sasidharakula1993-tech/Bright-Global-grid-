import React, { useEffect, useState } from 'react';
import { Calendar, Info, Users } from 'lucide-react';

interface ShowcaseSlide {
  id: string;
  cardTitle: string;
  points: string;
  areaPoints: string;
  dotX: number;
  dotY: number;
  xLabels: string[];
  metricLeft: { value: string; label: string; tone: 'purple' | 'blue' };
  metricRight: { value: string; label: string; tone: 'purple' | 'blue' };
  headline: string;
  description: string;
}

const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'attendance',
    cardTitle: "This Month's Attendance",
    points: '20,104 66,86 112,92 158,64 204,76 250,52 296,68 340,44',
    areaPoints: '20,104 66,86 112,92 158,64 204,76 250,52 296,68 340,44 340,126 20,126',
    dotX: 250,
    dotY: 52,
    xLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    metricLeft: { value: '96%', label: 'Present today', tone: 'purple' },
    metricRight: { value: '12', label: 'On leave', tone: 'blue' },
    headline: 'Your workday, organized.',
    description: 'Attendance, your team, and your tasks — all from one place.',
  },
  {
    id: 'teams',
    cardTitle: 'Team Collaboration',
    points: '20,98 66,90 112,72 158,78 204,54 250,58 296,42 340,36',
    areaPoints: '20,98 66,90 112,72 158,78 204,54 250,58 296,42 340,36 340,126 20,126',
    dotX: 204,
    dotY: 54,
    xLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    metricLeft: { value: '94%', label: 'Sprint velocity', tone: 'purple' },
    metricRight: { value: '07', label: 'Active teams', tone: 'blue' },
    headline: 'Lead teams with clarity.',
    description: 'Track deliverables, team attendance, and feedback without switching tools.',
  },
  {
    id: 'projects',
    cardTitle: 'Project Delivery',
    points: '20,108 66,94 112,82 158,86 204,64 250,48 296,52 340,34',
    areaPoints: '20,108 66,94 112,82 158,86 204,64 250,48 296,52 340,34 340,126 20,126',
    dotX: 296,
    dotY: 52,
    xLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    metricLeft: { value: '98%', label: 'On-time rate', tone: 'purple' },
    metricRight: { value: '14', label: 'Active projects', tone: 'blue' },
    headline: 'Milestones on schedule.',
    description: 'Monitor timelines, executive approvals, and project health in real time.',
  },
  {
    id: 'security',
    cardTitle: 'Enterprise Governance',
    points: '20,96 66,84 112,78 158,68 204,62 250,50 296,46 340,40',
    areaPoints: '20,96 66,84 112,78 158,68 204,62 250,50 296,46 340,40 340,126 20,126',
    dotX: 250,
    dotY: 50,
    xLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    metricLeft: { value: '07', label: 'Role portals', tone: 'purple' },
    metricRight: { value: '100%', label: 'RBAC verified', tone: 'blue' },
    headline: 'Built for Bright Grid Global.',
    description: 'Role-isolated dashboards across Employee, Team Leader, HR, Manager, Finance, PDO, and CEO.',
  },
];

export const LoginShowcasePanel: React.FC = () => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [paused, setPaused] = useState(false);

  const selectSlide = (nextIdx: number) => {
    setDirection(nextIdx < slideIdx && !(slideIdx === SHOWCASE_SLIDES.length - 1 && nextIdx === 0) ? 'prev' : 'next');
    setSlideIdx(nextIdx);
  };

  useEffect(() => {
    if (paused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const timer = window.setInterval(() => {
      setDirection('next');
      setSlideIdx((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 3800);

    return () => window.clearInterval(timer);
  }, [paused]);

  const slide = SHOWCASE_SLIDES[slideIdx] ?? SHOWCASE_SLIDES[0];

  return (
    <aside
      className="bgg-split-showcase"
      aria-label="Workspace Highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Subtle decorative corner outlines */}
      <div className="bgg-showcase-watermark is-top-right" aria-hidden="true">
        <Users size={42} strokeWidth={1.6} />
      </div>
      <div className="bgg-showcase-watermark is-bottom-left" aria-hidden="true">
        <Calendar size={38} strokeWidth={1.6} />
      </div>

      <div className="bgg-showcase-content">
        <div key={slide.id} className={`bgg-showcase-slide is-${direction}`}>
          <div className="bgg-showcase-card">
            <div className="bgg-showcase-card-head">
              <h3>{slide.cardTitle}</h3>
              <span className="bgg-showcase-info" aria-hidden="true">
                <Info size={16} />
              </span>
            </div>

            <div className="bgg-showcase-chart-wrap">
              <svg
                viewBox="0 0 360 135"
                className="bgg-showcase-chart"
                role="img"
                aria-label={`${slide.cardTitle} trend chart`}
              >
                <defs>
                  <linearGradient id="bgg-login-area-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.28" />
                    <stop offset="60%" stopColor="#4F46E5" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="bgg-login-line-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#7C3AED" />
                    <stop offset="100%" stopColor="#2563FF" />
                  </linearGradient>
                </defs>

                {/* Gridlines */}
                <line x1="16" y1="28" x2="344" y2="28" stroke="#E5E7EB" strokeWidth="1" />
                <line x1="16" y1="58" x2="344" y2="58" stroke="#E5E7EB" strokeWidth="1" />
                <line x1="16" y1="88" x2="344" y2="88" stroke="#E5E7EB" strokeWidth="1" />
                <line x1="16" y1="118" x2="344" y2="118" stroke="#E5E7EB" strokeWidth="1" />

                {/* Area fill */}
                <polygon points={slide.areaPoints} fill="url(#bgg-login-area-grad)" />

                {/* Crisp polyline */}
                <polyline
                  fill="none"
                  stroke="url(#bgg-login-line-grad)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={slide.points}
                />

                {/* Highlighted point */}
                <circle
                  cx={slide.dotX}
                  cy={slide.dotY}
                  r="6.5"
                  fill="#FFFFFF"
                  stroke="#6C47FF"
                  strokeWidth="3"
                />
                <circle cx={slide.dotX} cy={slide.dotY} r="2.8" fill="#6C47FF" />
              </svg>

              <div className="bgg-showcase-xlabels" aria-hidden="true">
                {slide.xLabels.map((lbl) => (
                  <span key={lbl}>{lbl}</span>
                ))}
              </div>
            </div>

            <div className="bgg-showcase-metrics">
              <div className={`bgg-showcase-tile is-${slide.metricLeft.tone}`}>
                <strong>{slide.metricLeft.value}</strong>
                <span>{slide.metricLeft.label}</span>
              </div>
              <div className={`bgg-showcase-tile is-${slide.metricRight.tone}`}>
                <strong>{slide.metricRight.value}</strong>
                <span>{slide.metricRight.label}</span>
              </div>
            </div>
          </div>

          <div className="bgg-showcase-copy">
            <h2>{slide.headline}</h2>
            <p>{slide.description}</p>
          </div>
        </div>

        <div
          className="bgg-showcase-dots"
          role="tablist"
          aria-label="Workspace slides"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              selectSlide((slideIdx + 1) % SHOWCASE_SLIDES.length);
            } else if (e.key === 'ArrowLeft') {
              selectSlide((slideIdx - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
            }
          }}
        >
          {SHOWCASE_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === slideIdx}
              aria-label={`Show ${s.cardTitle}`}
              className={`bgg-showcase-dot ${idx === slideIdx ? 'is-active' : ''}`}
              onClick={() => selectSlide(idx)}
            />
          ))}
        </div>
      </div>
    </aside>
  );
};
