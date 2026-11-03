// ============================================
// JPID PUBLIC SCHOOL — Teacher: Change Password
// ============================================
// First-login mandatory & self-service password change screen for teachers.
// Security Invariants:
// - Only accessible by authenticated teachers.
// - Password is sent to backend; backend clears must_change_password
//   via Supabase Auth admin API.
// ============================================

import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  LogOut,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { changePassword } from '../../services/auth/authService';
import '../student/ChangePassword.css';

function getPasswordStrength(pwd: string): 0 | 1 | 2 | 3 {
  if (pwd.length < 8) return 0;
  let score = 0;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  if (score === 0) return 1;
  if (score === 1) return 2;
  return 3;
}

export function TeacherChangePassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { logout, clearMustChangePassword, user } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const strength = getPasswordStrength(newPassword);

  const strengthClass = (index: number): string => {
    if (strength === 0 || newPassword.length === 0) return '';
    if (strength === 1 && index === 0) return 'change-password-strength__bar--weak';
    if (strength === 2 && index < 2) return 'change-password-strength__bar--medium';
    if (strength === 3 && index < 3) return 'change-password-strength__bar--strong';
    return '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedNew = newPassword.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (trimmedNew.length < 8) {
      setError(t('auth.changePassword.errorTooShort', 'Password must be at least 8 characters.'));
      return;
    }
    if (trimmedNew !== trimmedConfirm) {
      setError(t('auth.changePassword.errorMismatch', 'Passwords do not match.'));
      return;
    }

    if (user?.phone && trimmedNew === user.phone) {
      setError(t('auth.changePassword.errorSameAsMobile', 'Your new password cannot be the same as your mobile number.'));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changePassword(trimmedNew);
      if (!result.success) {
        setError(result.error || t('common.error', 'Operation failed.'));
        return;
      }

      clearMustChangePassword();
      setIsSuccess(true);

      setTimeout(() => {
        navigate('/teacher/attendance', { replace: true });
      }, 1800);
    } catch (err: any) {
      setError(err?.message || t('common.error', 'Operation failed.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (user?.mustChangePassword) {
      await logout();
      navigate('/', { replace: true });
    } else {
      navigate('/teacher/profile', { replace: true });
    }
  };

  return (
    <div className="change-password-page">
      <div className="change-password-card">
        {/* Brand */}
        <div className="change-password-card__brand">
          <div className="change-password-card__icon" style={{ background: 'hsla(42, 78%, 55%, 0.15)', color: 'var(--color-accent)' }}>
            <KeyRound size={28} />
          </div>
          <h1 className="change-password-card__title">
            {user?.mustChangePassword
              ? t('auth.changePassword.titleFirstLogin', 'Set Your New Teacher Password')
              : t('auth.changePassword.title', 'Change Your Password')}
          </h1>
          <p className="change-password-card__subtitle">
            {user?.mustChangePassword
              ? t(
                  'auth.changePassword.teacherSubtitle',
                  'Welcome to JPID Teacher Portal! Your initial password was set to your registered mobile number. Please create a strong, private password to continue.'
                )
              : t('auth.changePassword.changeSubtitle', 'Enter your new password below to update your security credentials.')}
          </p>
        </div>

        {isSuccess ? (
          <div className="change-password-success" role="status">
            <CheckCircle2 size={40} className="change-password-success__icon" />
            <h2 className="change-password-success__title">
              {t('auth.changePassword.successTitle', 'Password Updated Successfully!')}
            </h2>
            <p className="change-password-success__text">
              {t('auth.changePassword.teacherRedirect', 'Redirecting to your Teacher Dashboard...')}
            </p>
          </div>
        ) : (
          <form className="change-password-form" onSubmit={handleSubmit} noValidate>
            {/* New Password */}
            <div className="change-password-field">
              <label htmlFor="teacher-new-pwd" className="change-password-label">
                {t('auth.changePassword.newPassword', 'New Password')}
              </label>
              <div className="change-password-input-wrap">
                <input
                  id="teacher-new-pwd"
                  type={showNew ? 'text' : 'password'}
                  className="change-password-input"
                  placeholder={t('auth.changePassword.newPasswordPlaceholder', 'Minimum 8 characters')}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  required
                />
                <button
                  type="button"
                  className="change-password-toggle-eye"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showNew ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {/* Password Strength Indicator */}
              {newPassword.length > 0 && (
                <div className="change-password-strength" aria-live="polite">
                  <div className="change-password-strength__bars">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className={`change-password-strength__bar ${strengthClass(i)}`} />
                    ))}
                  </div>
                  <span className="change-password-strength__label">
                    {strength === 1 && t('auth.changePassword.strengthWeak', 'Weak')}
                    {strength === 2 && t('auth.changePassword.strengthMedium', 'Medium')}
                    {strength === 3 && t('auth.changePassword.strengthStrong', 'Strong')}
                  </span>
                </div>
              )}
            </div>

            {/* Confirm Password */}
            <div className="change-password-field">
              <label htmlFor="teacher-confirm-pwd" className="change-password-label">
                {t('auth.changePassword.confirmPassword', 'Confirm New Password')}
              </label>
              <div className="change-password-input-wrap">
                <input
                  id="teacher-confirm-pwd"
                  type={showConfirm ? 'text' : 'password'}
                  className="change-password-input"
                  placeholder={t('auth.changePassword.confirmPasswordPlaceholder', 'Re-enter your new password')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  required
                />
                <button
                  type="button"
                  className="change-password-toggle-eye"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="change-password-error" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Actions */}
            <div className="change-password-actions">
              <button
                type="submit"
                className="change-password-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 size={18} className="change-password-spinner" />
                ) : (
                  <ShieldCheck size={18} />
                )}
                <span>
                  {isSubmitting
                    ? t('auth.changePassword.submitting', 'Updating...')
                    : t('auth.changePassword.submit', 'Save New Password')}
                </span>
              </button>

              <button
                type="button"
                className="change-password-cancel"
                onClick={handleCancel}
                disabled={isSubmitting}
              >
                {user?.mustChangePassword ? <LogOut size={16} /> : null}
                <span>
                  {user?.mustChangePassword
                    ? t('auth.changePassword.cancelLogout', 'Cancel & Log Out')
                    : t('common.cancel', 'Cancel')}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

