// ============================================
// JPID PUBLIC SCHOOL — Login Modal
// ============================================

import { useState, useEffect, useRef, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  X,
  Eye,
  EyeOff,
  GraduationCap,
  BookOpen,
  ShieldCheck,
  LogIn,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import type { UserRole } from '../../../types';
import './LoginModal.css';

const ROLES: { key: UserRole; labelKey: string; Icon: typeof GraduationCap }[] = [
  { key: 'student', labelKey: 'auth.roles.student', Icon: GraduationCap },
  { key: 'teacher', labelKey: 'auth.roles.teacher', Icon: BookOpen },
  { key: 'admin', labelKey: 'auth.roles.admin', Icon: ShieldCheck },
];

const IDENTIFIER_LABELS: Record<UserRole, string> = {
  student: 'auth.form.studentId',
  teacher: 'auth.form.teacherId',
  admin: 'auth.form.adminId',
};

const IDENTIFIER_PLACEHOLDERS: Record<UserRole, string> = {
  student: 'auth.form.studentIdPlaceholder',
  teacher: 'auth.form.teacherIdPlaceholder',
  admin: 'auth.form.adminIdPlaceholder',
};

export function LoginModal() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    isLoginModalOpen,
    closeLoginModal,
    login,
    intendedPath,
  } = useAuth();

  const [role, setRole] = useState<UserRole>('student');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [isSendingRecovery, setIsSendingRecovery] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  // Sync Chrome/browser autofilled DOM values into React controlled state
  const syncDomInputsToState = () => {
    const domIdentifier = firstInputRef.current?.value;
    const domPassword = passwordInputRef.current?.value;

    if (typeof domIdentifier === 'string' && domIdentifier !== identifier) {
      setIdentifier(domIdentifier);
    }
    if (typeof domPassword === 'string' && domPassword !== password) {
      setPassword(domPassword);
    }
  };

  // Reset form when modal opens/closes without clobbering immediate browser autofill
  useEffect(() => {
    if (isLoginModalOpen) {
      isSubmittingRef.current = false;
      setShowPassword(false);
      setError(null);
      setIsLoading(false);

      if (!firstInputRef.current?.value) {
        setIdentifier('');
      }
      if (!passwordInputRef.current?.value) {
        setPassword('');
      }

      // Focus the identifier input after animation and capture any browser autofill
      const focusTimer = setTimeout(() => {
        firstInputRef.current?.focus();
        syncDomInputsToState();
      }, 200);
      const autofillTimer = setTimeout(() => {
        syncDomInputsToState();
      }, 450);

      return () => {
        clearTimeout(focusTimer);
        clearTimeout(autofillTimer);
      };
    } else {
      isSubmittingRef.current = false;
      setIdentifier('');
      setPassword('');
      setError(null);
      setIsLoading(false);
    }
  }, [isLoginModalOpen]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isLoginModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isLoginModalOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isLoginModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLoginModal();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isLoginModalOpen, closeLoginModal]);

  // Handle form submission
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingRef.current || isLoading) {
      return;
    }

    setError(null);

    // Read directly from live DOM inputs/FormData first so Chrome autofill values
    // are captured accurately even if React state lagged behind autofill events.
    const formData = new FormData(e.currentTarget);
    const rawIdentifier =
      firstInputRef.current?.value ??
      (typeof formData.get('username') === 'string' ? String(formData.get('username')) : '') ??
      identifier;
    const rawPassword =
      passwordInputRef.current?.value ??
      (typeof formData.get('password') === 'string' ? String(formData.get('password')) : '') ??
      password;

    const normalizedIdentifier = rawIdentifier.trim();

    if (rawIdentifier !== identifier) {
      setIdentifier(rawIdentifier);
    }
    if (rawPassword !== password) {
      setPassword(rawPassword);
    }

    if (!normalizedIdentifier) {
      setError('auth.error.idRequired');
      return;
    }
    // Never trim or alter the password value
    if (!rawPassword) {
      setError('auth.error.passwordRequired');
      return;
    }

    isSubmittingRef.current = true;
    setIsLoading(true);

    try {
      const result = await login(role, normalizedIdentifier, rawPassword);
      if (result.success && result.user) {
        closeLoginModal();
        const authoritativeRole = result.user.role;

        // Post-login redirect logic:
        // Teacher lands directly on My Profile page (/teacher/profile),
        // without being automatically redirected to Change Password.
        if (authoritativeRole === 'teacher') {
          if (
            intendedPath &&
            intendedPath !== '/teacher/change-password' &&
            intendedPath !== '/login' &&
            intendedPath !== '/teacher' &&
            intendedPath !== '/teacher/dashboard'
          ) {
            navigate(intendedPath);
          } else {
            navigate('/teacher/profile');
          }
        } else if (authoritativeRole === 'student') {
          // Student lands directly on Student Dashboard (/student/dashboard),
          // without being automatically redirected to Change Password.
          if (
            intendedPath &&
            intendedPath !== '/student/change-password' &&
            intendedPath !== '/login' &&
            intendedPath !== '/student' &&
            intendedPath !== '/student/dashboard'
          ) {
            navigate(intendedPath);
          } else {
            navigate('/student/dashboard');
          }
        } else if (authoritativeRole === 'admin') {
          if (
            intendedPath &&
            intendedPath !== '/login' &&
            intendedPath !== '/admin'
          ) {
            navigate(intendedPath);
          } else {
            navigate('/admin/teachers');
          }
        } else if (intendedPath) {
          navigate(intendedPath);
        } else {
          navigate('/');
        }
      } else {
        setError(result.error ?? 'auth.error.invalidCredentials');
      }
    } catch {
      setError('auth.error.generic');
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
    }
  };

  // Handle backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      closeLoginModal();
    }
  };

  if (!isLoginModalOpen) return null;

  return (
    <div
      className="login-backdrop"
      onClick={handleBackdropClick}
      aria-hidden="true"
    >
      <div
        className="login-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        ref={modalRef}
      >
        {/* Close Button */}
        <button
          className="login-modal__close"
          onClick={closeLoginModal}
          aria-label={t('auth.close')}
          type="button"
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div className="login-modal__header">
          <div className="login-modal__brand">
            <div className="login-modal__brand-icon">JPID</div>
          </div>
          <h2 id="login-modal-title" className="login-modal__title">
            {t('auth.title')}
          </h2>
          <p className="login-modal__subtitle">{t('auth.subtitle')}</p>
          {intendedPath && (
            <p className="login-modal__intent-msg">{t('auth.loginRequired')}</p>
          )}
        </div>

        {/* Role Selector */}
        <div className="login-modal__roles" role="tablist" aria-label={t('auth.selectRole')}>
          {ROLES.map(({ key, labelKey, Icon }) => (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={role === key}
              className={`login-modal__role-tab ${role === key ? 'login-modal__role-tab--active' : ''}`}
              onClick={() => {
                setRole(key);
                setError(null);
              }}
            >
              <Icon size={16} />
              <span>{t(labelKey)}</span>
            </button>
          ))}
        </div>

        {/* Form */}
        <form className="login-modal__form" onSubmit={handleSubmit} noValidate>
          {/* Identifier */}
          <div className="login-modal__field">
            <label htmlFor="login-identifier" className="login-modal__label">
              {t(IDENTIFIER_LABELS[role])}
            </label>
            <input
              ref={firstInputRef}
              id="login-identifier"
              name="username"
              type={role === 'teacher' ? 'email' : 'text'}
              className="login-modal__input"
              placeholder={t(IDENTIFIER_PLACEHOLDERS[role])}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setError(null);
              }}
              onInput={(e) => {
                const nextValue = e.currentTarget.value;
                if (nextValue !== identifier) {
                  setIdentifier(nextValue);
                }
                setError(null);
              }}
              onAnimationStart={(e) => {
                if (e.animationName === 'loginAutoFillStart') {
                  syncDomInputsToState();
                }
              }}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={isLoading}
            />
          </div>

          {/* Password */}
          <div className="login-modal__field">
            <label htmlFor="login-password" className="login-modal__label">
              {t('auth.form.password')}
            </label>
            <div className="login-modal__password-wrap">
              <input
                ref={passwordInputRef}
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="login-modal__input login-modal__input--password"
                placeholder={t('auth.form.passwordPlaceholder')}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                onInput={(e) => {
                  const nextValue = e.currentTarget.value;
                  if (nextValue !== password) {
                    setPassword(nextValue);
                  }
                  setError(null);
                }}
                onAnimationStart={(e) => {
                  if (e.animationName === 'loginAutoFillStart') {
                    syncDomInputsToState();
                  }
                }}
                autoComplete="current-password"
                disabled={isLoading}
              />
              <button
                type="button"
                className="login-modal__password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t('auth.form.hidePassword') : t('auth.form.showPassword')}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Remember Me */}
          <label className="login-modal__remember">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={isLoading}
            />
            <span>{t('auth.form.rememberMe')}</span>
          </label>

          {/* Error Message */}
          {error && (
            <p className="login-modal__error" role="alert">
              {error.startsWith('auth.') ? t(error) : error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            className="login-modal__submit"
            disabled={isLoading}
          >
            {isLoading ? (
              <Loader2 size={18} className="login-modal__spinner" />
            ) : (
              <LogIn size={18} />
            )}
            <span>{isLoading ? t('auth.form.loggingIn') : t('auth.form.login')}</span>
          </button>

          {/* Student Hint */}
          {role === 'student' && (
            <p className="login-modal__demo-hint">
              {t('auth.demoHint')}
            </p>
          )}

          {/* Teacher Hint & Account Recovery */}
          {role === 'teacher' && (
            <div style={{ marginTop: 10, textAlign: 'center' }}>
              <p className="login-modal__demo-hint" style={{ margin: 0 }}>
                {t('auth.teacherDemoHint', 'Login with your registered Email Address and registered Mobile Number.')}
              </p>
              <button
                type="button"
                disabled={isSendingRecovery || isLoading}
                onClick={async () => {
                  const cleanId = (firstInputRef.current?.value || identifier).trim();
                  setError(null);
                  setRecoveryNotice(null);
                  if (!cleanId) {
                    setError('Please enter your registered Teacher Email or Mobile Number first to request recovery.');
                    return;
                  }
                  setIsSendingRecovery(true);
                  try {
                    const apiBase = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
                    const res = await fetch(`${apiBase}/auth/teacher-recovery-request`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ identifier: cleanId }),
                    });
                    const data = await res.json().catch(() => ({}));
                    setRecoveryNotice(
                      data.message ||
                        'School administrators have been notified to assist with your account recovery.'
                    );
                  } catch {
                    setError('Unable to send recovery request right now. Please contact school administration.');
                  } finally {
                    setIsSendingRecovery(false);
                  }
                }}
                style={{
                  marginTop: 6,
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--color-secondary)',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                }}
              >
                {isSendingRecovery ? 'Sending recovery request...' : 'Forgot Password? Request Admin Recovery'}
              </button>
              {recoveryNotice && (
                <p
                  role="status"
                  style={{
                    marginTop: 6,
                    fontSize: '0.78rem',
                    color: '#16a34a',
                    fontWeight: 600,
                  }}
                >
                  {recoveryNotice}
                </p>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
