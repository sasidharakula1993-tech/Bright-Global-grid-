import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { ROLE_MAP } from '../constants/roles';
import type { AuthSuccessResult, RoleId } from '../types/auth';
import { validateEmail, validateLoginForm } from '../utils/validation';
import { authenticateUser, requestPasswordReset } from '../services/authService';
import { BrandLogo, BrandWordmark } from './BrandLogo';

interface LoginCardProps {
  selectedRole: RoleId;
  onAuthSuccess?: (result: AuthSuccessResult) => void;
}

type CardViewMode = 'login' | 'forgot-password';

export const LoginCard: React.FC<LoginCardProps> = ({
  selectedRole,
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
    <section className="bgg-login-card" aria-label="Account Sign In">
      <div className="bgg-login-brand">
        <BrandLogo size={46} className="bgg-login-logo" />
        <p className="bgg-login-brand-name">
          <BrandWordmark />
        </p>
      </div>

      {viewMode === 'login' ? (
        <>
          <div className="bgg-login-heading-group">
            <h2 className="bgg-login-heading">
              Welcome <span className="bgg-text-blue">Back!</span>
            </h2>
            <p className="bgg-login-subheading">
              Sign in to access your company workspace
            </p>
            <div className="bgg-requested-role-pill" title="Requested login role (verified by backend after authentication)">
              <span>Requested Role:</span>
              <strong>{selectedRoleOption.label}</strong>
            </div>
          </div>

          <form
            className="bgg-login-form"
            onSubmit={handleLoginSubmit}
            noValidate
          >
            <div className="bgg-field-group">
              <div
                className={`bgg-input-wrapper ${
                  fieldErrors.email ? 'has-error' : ''
                }`}
              >
                <Mail
                  size={18}
                  className="bgg-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="bgg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  aria-label="Email address"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? 'bgg-email-error' : undefined
                  }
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
              <div
                className={`bgg-input-wrapper ${
                  fieldErrors.password ? 'has-error' : ''
                }`}
              >
                <Lock
                  size={18}
                  className="bgg-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="bgg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  aria-label="Password"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? 'bgg-password-error' : undefined
                  }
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
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {fieldErrors.password && (
                <p
                  id="bgg-password-error"
                  className="bgg-field-error"
                  role="alert"
                >
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div className="bgg-form-options">
              <label className="bgg-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isSubmitting}
                />
                <span>Remember Me</span>
              </label>

              <button
                type="button"
                className="bgg-forgot-link"
                onClick={openForgotPassword}
                disabled={isSubmitting}
              >
                Forgot Password?
              </button>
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

            <button
              type="submit"
              className="bgg-signin-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="bgg-spin" aria-hidden="true" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <LogIn size={18} strokeWidth={2.2} aria-hidden="true" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </form>
        </>
      ) : (
        <div className="bgg-forgot-view">
          <div className="bgg-login-heading-group">
            <h2 className="bgg-login-heading">
              Reset <span className="bgg-text-blue">Password</span>
            </h2>
            <p className="bgg-login-subheading">
              Enter your registered company email address to receive recovery
              instructions
            </p>
          </div>

          <form
            className="bgg-login-form"
            onSubmit={handleResetSubmit}
            noValidate
          >
            <div className="bgg-field-group">
              <div
                className={`bgg-input-wrapper ${
                  resetEmailError ? 'has-error' : ''
                }`}
              >
                <Mail
                  size={18}
                  className="bgg-input-icon"
                  aria-hidden="true"
                />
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
                  resetFeedback.type === 'success'
                    ? 'bgg-alert-success'
                    : 'bgg-alert-error'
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
              className="bgg-signin-btn"
              disabled={isResetSubmitting}
            >
              {isResetSubmitting ? (
                <>
                  <Loader2 size={18} className="bgg-spin" aria-hidden="true" />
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

      <div className="bgg-security-footer">
        <div className="bgg-security-divider" aria-hidden="true" />
        <div className="bgg-security-badge">
          <ShieldCheck
            size={18}
            strokeWidth={2.2}
            className="bgg-security-icon"
            aria-hidden="true"
          />
          <span>Authorized Personnel Only</span>
        </div>
      </div>
    </section>
  );
};
