import React, { useState } from 'react';
import { AiGlobeVisual } from '../components/AiGlobeVisual';
import { FooterBar } from '../components/FooterBar';
import { HeaderBanner } from '../components/HeaderBanner';
import { LoginCard } from '../components/LoginCard';
import { RoleSelectionPanel } from '../components/RoleSelectionPanel';
import type { AuthSuccessResult, RoleId } from '../types/auth';

interface LoginPageProps {
  onAuthenticated?: (result: AuthSuccessResult) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  const [selectedRole, setSelectedRole] = useState<RoleId>('employee');

  return (
    <div className="bgg-page-shell">
      {/* Layered enterprise SaaS wave background (no building backdrop) */}
      <div className="bgg-bg-canvas" aria-hidden="true">
        <div className="bgg-bg-center-glow" />
        <svg
          className="bgg-bg-waves"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="wave-top-left" x1="0%" y1="0%" x2="80%" y2="80%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="70%" stopColor="#F1F4F8" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#E6EEF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="wave-top-right-blue" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1264D8" />
              <stop offset="55%" stopColor="#1D7AF0" />
              <stop offset="100%" stopColor="#55B5FF" />
            </linearGradient>
            <linearGradient id="wave-top-right-light" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="100%" stopColor="#E8F1FC" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="wave-bottom-right" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#14243A" />
              <stop offset="50%" stopColor="#1264D8" />
              <stop offset="100%" stopColor="#55B5FF" />
            </linearGradient>
          </defs>

          {/* Upper-left light sculpted curve */}
          <path
            d="M0 0H1080C920 120 680 185 450 220C240 252 105 325 0 430V0Z"
            fill="url(#wave-top-left)"
          />

          {/* Sweeping royal blue ribbon from middle-top to top-right */}
          <path
            d="M720 175C940 125 1135 58 1245 0H1385C1220 95 995 162 720 175Z"
            fill="url(#wave-top-right-blue)"
            opacity="0.95"
          />

          {/* Top-right light glass ribbon holding the workplace statement */}
          <path
            d="M1110 0H1440V220C1320 205 1185 160 1050 180C1150 105 1180 55 1110 0Z"
            fill="url(#wave-top-right-light)"
          />

          {/* Bottom-left curved white footer apron */}
          <path
            d="M0 785C160 805 305 835 510 835H1060L975 900H0V785Z"
            fill="#FFFFFF"
            fillOpacity="0.94"
          />

          {/* Bottom-right royal blue ribbon */}
          <path
            d="M1120 900L1440 700V900H1120Z"
            fill="url(#wave-bottom-right)"
            opacity="0.9"
          />
        </svg>
      </div>

      <div className="bgg-page-container">
        <HeaderBanner />

        <main className="bgg-main-grid">
          <div className="bgg-col-left">
            <RoleSelectionPanel
              selectedRole={selectedRole}
              onSelectRole={setSelectedRole}
            />
          </div>

          <div className="bgg-col-center">
            <AiGlobeVisual />
          </div>

          <div className="bgg-col-right">
            <LoginCard
              selectedRole={selectedRole}
              onAuthSuccess={onAuthenticated}
            />
          </div>
        </main>

        <FooterBar />
      </div>
    </div>
  );
};
