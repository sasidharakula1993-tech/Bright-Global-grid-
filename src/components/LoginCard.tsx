import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  TrendingUp,
  User,
  UserCog,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ROLE_MAP, ROLES } from '../constants/roles';
import type { AuthSuccessResult, RoleId } from '../types/auth';
import { validateEmail, validateLoginForm } from '../utils/validation';
import { authenticateUser, requestPasswordReset } from '../services/authService';
import { BrandLogo, BrandWordmark } from './BrandLogo';

interface LoginCardProps {
  selectedRole: RoleId;
  onSelectRole: (roleId: RoleId) => void;
  onAuthSuccess?: (result: AuthSuccessResult) => void;
}

type CardViewMode = 'login' | 'forgot-password';

const ROLE_ICONS: Record<RoleId, LucideIcon> = {
  employee: User,
  team_leader: Users,
  hr: UserCog,
  manager: Briefcase,
  finance: TrendingUp,
  pdo: ClipboardCheck,
  ceo: Crown,
};

export const LoginCard: React.FC<LoginCardProps> = ({
  selectedRole,
  onSelectRole,
  onAuthSuccess,
}) => {
  const [viewMode, setViewMode] = useState<CardViewMode>('login');

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<AuthSuccessResult | null>(null);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetEmailError, setResetEmailError] = useState<string | undefined>();
  const [isResetSubmitting, setIsResetSubmitting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const selectedRoleOption = ROLE_MAP[selectedRole];

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (fieldErrors.email) {
      setFieldErrors((prev) => ({ ...prev, email: validateEmail(value) }));
    }
    if (authError) {
      setAuthError(null);
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({
        ...prev,
        password: value.length >= 8 ? undefined : prev.password,
      }));
    }
    if (authError) {
      setAuthError(null);
    }
  };

  const handleLoginSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    const errors = validateLoginForm(email, password);
    if (errors.email || errors.password) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    const result = await authenticateUser({
      email,
      password,
      rememberMe,
      requestedRole: selectedRole,
    });

    setIsSubmitting(false);

    if (result.status === 'error') {
      setAuthError(result.message);
      return;
    }

    setAuthSuccess(result);
    onAuthSuccess?.(result);
  };

  const openForgotPassword = () => {
    setViewMode('forgot-password');
    setResetEmail(email.trim());
    setResetEmailError(undefined);
    setResetFeedback(null);
  };

  const backToLogin = () => {
    setViewMode('login');
    setResetFeedback(null);
    setResetEmailError(undefined);
  };

  const handleResetSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResetFeedback(null);

    const err = validateEmail(resetEmail);
    if (err) {
      setResetEmailError(err);
      return;
    }

    setResetEmailError(undefined);
    setIsResetSubmitting(true);
    const result = await requestPasswordReset(resetEmail);
    setIsResetSubmitting(false);

    setResetFeedback({
      type: result.status === 'sent' ? 'success' : 'error',
      message: result.message,
    });
  };

  return (
    <section className="bgg-split-form-card" aria-label="Account Sign In">
      <div className="bgg-split-brand-row">
        <BrandLogo size={34} />
        <div className="bgg-split-brand-copy">
          <span className="bgg-split-brand-name">
            <BrandWordmark />
          </span>
          <span className="bgg-split-brand-sub">Company Management System</span>
        </div>
      </div>

      {viewMode === 'login' ? (
        <>
          <div className="bgg-split-heading-wrap">
            <h1 className="bgg-split-heading">Sign In</h1>
            <p className="bgg-split-subtitle">
              Sign in to access your company workspace &mdash; enter your company email and password.
            </p>
          </div>

          <div className="bgg-split-role-section">
            <div className="bgg-split-label-row">
              <span className="bgg-split-field-label">Role</span>
              <span className="bgg-requested-role-pill">
                Selected: <strong>{selectedRoleOption.label}</strong>
              </span>
            </div>
            <div className="bgg-split-role-pills" role="radiogroup" aria-label="Company Roles">
              {ROLES.map((role) => {
                const IconComponent = ROLE_ICONS[role.id];
                const isSelected = selectedRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isSubmitting}
                    onClick={() => onSelectRole(role.id)}
                    className={`bgg-split-role-chip ${isSelected ? 'is-selected' : ''}`}
                    data-role-id={role.id}
                  >
                    <IconComponent size={13} aria-hidden="true" />
                    <span>{role.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <form className="bgg-split-form" onSubmit={handleLoginSubmit} noValidate>
            <div className="bgg-field-group">
              <label htmlFor="bgg-email" className="bgg-split-field-label">
                Company Email
              </label>
              <div className={`bgg-input-wrapper ${fieldErrors.email ? 'has-error' : ''}`}>
                <Mail size={17} className="bgg-input-icon" aria-hidden="true" />
                <input
                  id="bgg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your company email"
                  aria-label="Email address"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'bgg-email-error' : undefined}
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>
              {fieldErrors.email && (
                <p id="bgg-email-error" className="bgg-field-error" role="alert">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="bgg-field-group">
              <div className="bgg-split-label-row">
                <label htmlFor="bgg-password" className="bgg-split-field-label">
                  Password
                </label>
                <button
                  type="button"
                  className="bgg-forgot-link"
                  onClick={openForgotPassword}
                  disabled={isSubmitting}
                >
                  Forgot password?
                </button>
              </div>
              <div className={`bgg-input-wrapper ${fieldErrors.password ? 'has-error' : ''}`}>
                <Lock size={17} className="bgg-input-icon" aria-hidden="true" />
                <input
                  id="bgg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  aria-label="Password"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'bgg-password-error' : undefined}
                  value={password}
                  onChange={(e) => handlePasswordChange(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
                <button
                  type="button"
                  className="bgg-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  disabled={isSubmitting}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="bgg-password-error" className="bgg-field-error" role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div className="bgg-split-options-row">
              <label className="bgg-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isSubmitting}
                />
                <span>Remember me</span>
              </label>
            </div>

            {authError && (
              <div className="bgg-alert bgg-alert-error" role="alert">
                <AlertCircle size={17} className="bgg-alert-icon" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            {authSuccess && (
              <div className="bgg-alert bgg-alert-success" role="status">
                <CheckCircle2 size={17} className="bgg-alert-icon" aria-hidden="true" />
                <div>
                  <strong>{authSuccess.verifiedDashboardTitle}</strong>
                  <p>{authSuccess.message}</p>
                </div>
              </div>
            )}

            <button type="submit" className="bgg-split-submit-btn" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={17} className="bgg-spin" aria-hidden="true" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </>
      ) : (
        <div className="bgg-forgot-view">
          <div className="bgg-split-heading-wrap">
            <h1 className="bgg-split-heading">Reset Password</h1>
            <p className="bgg-split-subtitle">
              Enter your registered company email address to receive recovery instructions.
            </p>
          </div>

          <form className="bgg-split-form" onSubmit={handleResetSubmit} noValidate>
            <div className="bgg-field-group">
              <label htmlFor="bgg-reset-email" className="bgg-split-field-label">
                Recovery Email
              </label>
              <div className={`bgg-input-wrapper ${resetEmailError ? 'has-error' : ''}`}>
                <Mail size={17} className="bgg-input-icon" aria-hidden="true" />
                <input
                  id="bgg-reset-email"
                  name="resetEmail"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  aria-label="Recovery email address"
                  aria-invalid={Boolean(resetEmailError)}
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetEmailError) {
                      setResetEmailError(validateEmail(e.target.value));
                    }
                  }}
                  disabled={isResetSubmitting}
                  required
                />
              </div>
              {resetEmailError && (
                <p className="bgg-field-error" role="alert">
                  {resetEmailError}
                </p>
              )}
            </div>

            {resetFeedback && (
              <div
                className={`bgg-alert ${
                  resetFeedback.type === 'success' ? 'bgg-alert-success' : 'bgg-alert-error'
                }`}
                role={resetFeedback.type === 'error' ? 'alert' : 'status'}
              >
                {resetFeedback.type === 'success' ? (
                  <CheckCircle2 size={17} className="bgg-alert-icon" aria-hidden="true" />
                ) : (
                  <AlertCircle size={17} className="bgg-alert-icon" aria-hidden="true" />
                )}
                <span>{resetFeedback.message}</span>
              </div>
            )}

            <button
              type="submit"
              className="bgg-split-submit-btn"
              disabled={isResetSubmitting}
            >
              {isResetSubmitting ? (
                <>
                  <Loader2 size={17} className="bgg-spin" aria-hidden="true" />
                  <span>Sending Instructions...</span>
                </>
              ) : (
                <span>Send Reset Instructions</span>
              )}
            </button>

            <button
              type="button"
              className="bgg-back-login-btn"
              onClick={backToLogin}
              disabled={isResetSubmitting}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Sign In</span>
            </button>
          </form>
        </div>
      )}

      <div className="bgg-split-security-note">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>Authorized Personnel Only</span>
      </div>
    </section>
  );
};
