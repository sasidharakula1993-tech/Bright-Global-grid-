import React, { useState } from 'react';
import { LoginCard } from '../components/LoginCard';
import { LoginShowcasePanel } from '../components/LoginShowcasePanel';
import type { AuthSuccessResult, RoleId } from '../types/auth';

interface LoginPageProps {
  onAuthenticated?: (result: AuthSuccessResult) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  const [selectedRole, setSelectedRole] = useState<RoleId>('employee');

  return (
    <div className="bgg-split-login-page">
      <main className="bgg-split-left">
        <div className="bgg-split-left-inner">
          <LoginCard
            selectedRole={selectedRole}
            onSelectRole={setSelectedRole}
            onAuthSuccess={onAuthenticated}
          />
        </div>

        <footer className="bgg-split-left-footer">
          Bright Grid Global &bull; Company Management System
        </footer>
      </main>

      <LoginShowcasePanel />
    </div>
  );
};
