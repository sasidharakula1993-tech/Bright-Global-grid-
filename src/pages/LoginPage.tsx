import React from 'react';
import { LoginCard } from '../components/LoginCard';
import { LoginShowcasePanel } from '../components/LoginShowcasePanel';
import type { AuthSuccessResult } from '../types/auth';

interface LoginPageProps {
  onAuthenticated?: (result: AuthSuccessResult) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  return (
    <div className="bgg-split-login-page">
      <main className="bgg-split-left">
        <div className="bgg-split-left-inner">
          <LoginCard onAuthSuccess={onAuthenticated} />
        </div>

        <footer className="bgg-split-left-footer">
          Bright Grid Global &bull; Company Management System
        </footer>
      </main>

      <LoginShowcasePanel />
    </div>
  );
};
