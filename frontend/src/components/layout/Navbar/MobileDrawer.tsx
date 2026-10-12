import { useState, useEffect } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LogIn,
  LogOut,
  User,
  LayoutDashboard,
  Shield,
  FileText,
  CreditCard,
  MessageSquareWarning,
  X,
  ChevronDown,
  KeyRound,
} from 'lucide-react';
import { NAV_LINKS } from '../../../lib/constants';
import { Button } from '../../common/ui/Button';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../../../hooks/useAuth';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileDrawer({ isOpen, onClose }: MobileDrawerProps) {
  const { t } = useTranslation();
  const { isAuthenticated, user, openLoginModal, logout } = useAuth();
  const [isProfileExpanded, setIsProfileExpanded] = useState(false);

  const student = user?.studentRecord;
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase()
    : 'U';

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      setIsProfileExpanded(false);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Close on escape
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleEsc);
    }
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleLoginClick = () => {
    onClose();
    openLoginModal();
  };

  const handleLogoutClick = () => {
    onClose();
    logout();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`drawer-backdrop ${isOpen ? 'drawer-backdrop--open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <nav
        className={`drawer ${isOpen ? 'drawer--open' : ''}`}
        aria-label="Mobile navigation"
        role="dialog"
        aria-modal={isOpen}
      >
        {/* Drawer Header with Close Button */}
        <div className="drawer__header">
          <span className="drawer__header-title">{t('common.menu', 'Menu')}</span>
          <button
            type="button"
            className="drawer__close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* User Card if Authenticated (Non-Student: Admin or Teacher) */}
        {isAuthenticated && user && user.role !== 'student' && (
          <div className="drawer__user-card">
            <div className="drawer__user-avatar">
              <span>{initials}</span>
            </div>
            <div className="drawer__user-details">
              <span className="drawer__user-name">{user.name}</span>
              <span className="drawer__user-sub">{user.role}</span>
            </div>
          </div>
        )}

        {/* Admin Shortcuts */}
        {isAuthenticated && user?.role === 'admin' && (
          <div className="drawer__student-links">
            <Link
              to="/admin/teachers"
              className="drawer__student-link"
              onClick={onClose}
            >
              <Shield size={18} />
              <span>{t('admin.teachers.title')}</span>
            </Link>
            <Link
              to="/admin/admissions"
              className="drawer__student-link"
              onClick={onClose}
            >
              <FileText size={18} />
              <span>{t('admin.admissions.title')}</span>
            </Link>
            <Link
              to="/admin/fees"
              className="drawer__student-link"
              onClick={onClose}
            >
              <CreditCard size={18} />
              <span>{t('admin.fees.title')}</span>
            </Link>
            <Link
              to="/admin/complaints"
              className="drawer__student-link"
              onClick={onClose}
            >
              <MessageSquareWarning size={18} />
              <span>{t('admin.complaints.title', 'Complaints')}</span>
            </Link>
          </div>
        )}

        {/* Teacher Portal Shortcuts */}
        {isAuthenticated && user?.role === 'teacher' && (
          <div className="drawer__student-links">
            <Link
              to="/complaints"
              className="drawer__student-link"
              onClick={onClose}
            >
              <MessageSquareWarning size={18} />
              <span>{t('nav.complain', 'Complain')}</span>
            </Link>
          </div>
        )}

        <div className="drawer__divider" />

        <div className="drawer__nav">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.path}
              to={link.path}
              onClick={onClose}
              className={({ isActive }) =>
                `drawer__nav-link ${isActive ? 'drawer__nav-link--active' : ''}`
              }
              end={link.path === '/'}
            >
              {t(link.labelKey)}
            </NavLink>
          ))}

          {/* Complain Link — visible in main mobile navigation for all visitors (public & authenticated) */}
          <NavLink
            to="/complaints"
            onClick={onClose}
            className={({ isActive }) =>
              `drawer__nav-link drawer__nav-link--complaint ${isActive ? 'drawer__nav-link--active' : ''}`
            }
          >
            <MessageSquareWarning size={18} />
            <span>{t('nav.complain', 'Complain')}</span>
          </NavLink>
        </div>

        <div className="drawer__divider" />

        {/* Controls */}
        <div className="drawer__controls drawer__controls--lang">
          <span className="drawer__controls-label">{t('common.language')}</span>
          <LanguageSwitcher variant="full" />
        </div>

        <div className="drawer__controls drawer__controls--theme">
          <span className="drawer__controls-label">{t('common.theme')}</span>
          <ThemeToggle />
        </div>

        <div className="drawer__divider" />

        {/* Auth CTA / Student Profile Card & Fee Portal Button */}
        <div className="drawer__cta">
          {isAuthenticated && user ? (
            user.role === 'student' ? (
              <div className="drawer__student-profile-wrapper">
                {/* Replaces Login with Student Profile Card */}
                <button
                  type="button"
                  className={`drawer__student-profile-card ${isProfileExpanded ? 'drawer__student-profile-card--open' : ''}`}
                  onClick={() => setIsProfileExpanded((prev) => !prev)}
                  aria-expanded={isProfileExpanded}
                  aria-label="Student profile details and actions"
                >
                  <div className="drawer__user-avatar">
                    {student?.profilePhotoUrl ? (
                      <img src={student.profilePhotoUrl} alt={user.name} />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div className="drawer__user-details">
                    <span className="drawer__user-name">{user.name}</span>
                    <div className="drawer__student-meta-line">
                      <span className="drawer__student-badge">Student</span>
                      <span className="drawer__user-sub">
                        {t('auth.dropdown.admissionNo')} {student?.admissionNumber || '—'}
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`drawer__student-chevron ${isProfileExpanded ? 'drawer__student-chevron--rotated' : ''}`}
                  />
                </button>

                {/* Account Details & Logout when clicking profile area */}
                {isProfileExpanded && (
                  <div className="drawer__student-expanded-details">
                    <div className="drawer__student-info-grid">
                      {student && (
                        <>
                          <div className="drawer__student-info-row">
                            <span className="drawer__student-info-label">Class & Section:</span>
                            <span className="drawer__student-info-value">
                              Class {student.class}-{student.section}
                            </span>
                          </div>
                          <div className="drawer__student-info-row">
                            <span className="drawer__student-info-label">Roll Number:</span>
                            <span className="drawer__student-info-value">{student.rollNumber}</span>
                          </div>
                          {student.academicSession && (
                            <div className="drawer__student-info-row">
                              <span className="drawer__student-info-label">Academic Session:</span>
                              <span className="drawer__student-info-value">{student.academicSession}</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="drawer__student-quick-links">
                      <Link
                        to="/student/dashboard"
                        className="drawer__student-quick-link"
                        onClick={onClose}
                      >
                        <LayoutDashboard size={15} />
                        <span>{t('auth.dropdown.dashboard')}</span>
                      </Link>

                      <Link
                        to="/student/profile"
                        className="drawer__student-quick-link"
                        onClick={onClose}
                      >
                        <User size={15} />
                        <span>{t('auth.dropdown.myProfile')}</span>
                      </Link>

                      <Link
                        to="/fee-portal"
                        className="drawer__student-quick-link"
                        onClick={onClose}
                      >
                        <CreditCard size={15} />
                        <span>{t('nav.feePortal')}</span>
                      </Link>

                      <Link
                        to="/complaints"
                        className="drawer__student-quick-link"
                        onClick={onClose}
                      >
                        <MessageSquareWarning size={15} />
                        <span>{t('nav.complain', 'Complain')}</span>
                      </Link>

                      <Link
                        to="/student/change-password"
                        className="drawer__student-quick-link"
                        onClick={onClose}
                      >
                        <KeyRound size={15} />
                        <span>{t('auth.changePassword.title', 'Set Your New Password')}</span>
                        {user?.mustChangePassword && (
                          <span className="drawer__badge-required">Action Required</span>
                        )}
                      </Link>
                    </div>

                    <Button
                      variant="outline-light"
                      size="sm"
                      fullWidth
                      onClick={handleLogoutClick}
                      className="drawer__student-logout-btn"
                    >
                      <LogOut size={15} />
                      {t('auth.logout')}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <Button variant="outline-light" size="lg" fullWidth onClick={handleLogoutClick}>
                <LogOut size={16} />
                {t('auth.logout')}
              </Button>
            )
          ) : (
            <Button variant="accent" size="lg" fullWidth onClick={handleLoginClick}>
              <LogIn size={16} />
              {t('auth.portalLogin')}
            </Button>
          )}

          {/* Fee Portal Button — Absolute last item in mobile navigation menu */}
          <NavLink
            to={isAuthenticated && user?.role === 'admin' ? '/admin/fees' : '/fee-portal'}
            className={({ isActive }) =>
              `drawer__fee-btn ${isActive ? 'drawer__fee-btn--active' : ''}`
            }
            onClick={onClose}
          >
            <CreditCard size={18} />
            <span>{t('nav.feePortal')}</span>
          </NavLink>
        </div>

      </nav>
    </>
  );
}
