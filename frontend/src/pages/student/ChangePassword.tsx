// ============================================
// JPID PUBLIC SCHOOL — Change Password Page
// ============================================
// First-login mandatory password change screen for students.
//
// Security Invariants:
// - Only accessible by authenticated students.
// - Password is sent to backend; backend clears must_change_password
//   via admin API. Client never calls Supabase Auth directly.
// - Cancellation logs the student out completely.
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
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { changePassword } from '../../services/auth/authService';
import './ChangePassword.css';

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

export function ChangePassword() {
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

    // Validate
    if (trimmedNew.length < 8) {
      setError(t('auth.changePassword.errorTooShort'));
      return;
    }
    if (trimmedNew !== trimmedConfirm) {
      setError(t('auth.changePassword.errorMismatch'));
      return;
    }

    // Prevent reusing mobile as new password (client-side hint only; server doesn't know mobile)
    // We don't display the mobile, so this is a best-effort prevention
    if (user?.phone && trimmedNew === user.phone) {
      setError(t('auth.changePassword.errorSameAsMobile'));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changePassword(trimmedNew);
      if (!result.success) {
        setError(result.error || t('common.error'));
        return;
      }

      // Clear the flag in context
      clearMustChangePassword();
      setIsSuccess(true);

      // Redirect to dashboard after short delay
      setTimeout(() => {
        navigate('/student/dashboard', { replace: true });
      }, 2000);
    } catch (err: any) {
      setError(err?.message || t('common.error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="change-password-page page-container">
      <div className="change-password-card">
        {/* Brand header */}
        <div className="change-password-card__brand">
          <span className="change-password-card__brand-badge">
            <ShieldCheck size={12} />
            JPID Student Portal
          </span>
          <div className="change-password-card__lock-icon">
            <KeyRound size={22} />
          </div>
          <h1 className="change-password-card__title">
            {t('auth.changePassword.title')}
          </h1>
          <p className="change-password-card__subtitle">
            {t('auth.changePassword.subtitle')}
          </p>
        </div>

        {/* Success state */}
        {isSuccess ? (
          <div className="change-password-success">
            <div className="change-password-success__icon">
              <CheckCircle2 size={28} />
            </div>
            <p className="change-password-success__title">
              {t('auth.changePassword.successTitle')}
            </p>
            <p className="change-password-success__msg">
              {t('auth.changePassword.successMessage')}
            </p>
          </div>
        ) : (
          <form className="change-password-form" onSubmit={handleSubmit} noValidate>
            {/* New password */}
            <div className="change-password-field">
              <label className="change-password-label" htmlFor="cp-new">
                {t('auth.changePassword.newPassword')}
              </label>
              <div className="change-password-input-wrap">
                <input
                  id="cp-new"
                  type={showNew ? 'text' : 'password'}
                  className="change-password-input"
                  placeholder={t('auth.changePassword.newPasswordPlaceholder')}
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); setError(null); }}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  className="change-password-toggle"
                  onClick={() => setShowNew((p) => !p)}
                  aria-label={showNew ? t('auth.form.hidePassword') : t('auth.form.showPassword')}
                  tabIndex={-1}
                >
                  {showNew ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {/* Strength bars */}
              {newPassword.length > 0 && (
                <div className="change-password-strength" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className={`change-password-strength__bar ${strengthClass(i)}`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Confirm password */}
            <div className="change-password-field">
              <label className="change-password-label" htmlFor="cp-confirm">
                {t('auth.changePassword.confirmPassword')}
              </label>
              <div className="change-password-input-wrap">
                <input
                  id="cp-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  className="change-password-input"
                  placeholder={t('auth.changePassword.confirmPasswordPlaceholder')}
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setError(null); }}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  className="change-password-toggle"
                  onClick={() => setShowConfirm((p) => !p)}
                  aria-label={showConfirm ? t('auth.form.hidePassword') : t('auth.form.showPassword')}
                  tabIndex={-1}
                >
                  {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {/* Error */}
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
                id="btn-set-password"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 size={18} className="change-password-spinner" />
                ) : (
                  <ShieldCheck size={18} />
                )}
                <span>
                  {isSubmitting
                    ? t('auth.changePassword.submitting')
                    : t('auth.changePassword.submit')}
                </span>
              </button>

              <button
                type="button"
                className="change-password-cancel"
                id="btn-cancel-logout"
                onClick={handleCancel}
                disabled={isSubmitting}
              >
                <LogOut size={16} />
                <span>{t('auth.changePassword.cancelLogout')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
