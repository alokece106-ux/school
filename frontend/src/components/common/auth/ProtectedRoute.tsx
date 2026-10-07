// ============================================
// JPID PUBLIC SCHOOL — Protected Route
// ============================================
// Wraps restricted routes. If unauthenticated,
// opens the login modal with the current path
// as the intended destination. Shows a friendly
// message instead of a blank page.
// ============================================

import { useEffect } from 'react';
import { useLocation, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { Button } from '../ui/Button';
import type { UserRole } from '../../../types';
import './ProtectedRoute.css';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Roles allowed to access this route. Defaults to any authenticated user. */
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, user, mustChangePassword, openLoginModal, isLoading } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();

  const CHANGE_PASSWORD_PATH = '/student/change-password';

  // Auto-open login modal when unauthenticated user lands on protected route
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      openLoginModal(location.pathname);
    }
  }, [isLoading, isAuthenticated, location.pathname, openLoginModal]);

  // Loading state while restoring initial Supabase session
  if (isLoading) {
    return (
      <section className="protected-gate">
        <div className="container protected-gate__inner">
          <div className="protected-gate__spinner" />
          <p className="protected-gate__text">Verifying secure session...</p>
        </div>
      </section>
    );
  }

  // Not authenticated — show friendly gate message
  if (!isAuthenticated) {
    return (
      <section className="protected-gate">
        <div className="container protected-gate__inner">
          <div className="protected-gate__icon">
            <Lock size={32} />
          </div>
          <h2 className="protected-gate__title">{t('auth.gate.title')}</h2>
          <p className="protected-gate__text">{t('auth.gate.description')}</p>
          <Button
            variant="accent"
            size="md"
            onClick={() => openLoginModal(location.pathname)}
          >
            {t('auth.gate.loginButton')}
          </Button>
        </div>
      </section>
    );
  }

  // Student must change password — redirect to change-password page unless already there
  if (
    mustChangePassword &&
    user?.role === 'student' &&
    location.pathname !== CHANGE_PASSWORD_PATH
  ) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  }

  // Authenticated but wrong role
  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return (
      <section className="protected-gate">
        <div className="container protected-gate__inner">
          <div className="protected-gate__icon">
            <Lock size={32} />
          </div>
          <h2 className="protected-gate__title">{t('auth.gate.unauthorizedTitle')}</h2>
          <p className="protected-gate__text">{t('auth.gate.unauthorizedDescription')}</p>
        </div>
      </section>
    );
  }

  // Authorized — render children
  return <>{children}</>;
}
