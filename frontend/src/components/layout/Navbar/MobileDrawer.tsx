// ============================================
// JPID PUBLIC SCHOOL — Mobile Drawer
// ============================================

import { useEffect } from 'react';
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

        {/* User Card if Authenticated */}
        {isAuthenticated && user && (
          <div className="drawer__user-card">
            <div className="drawer__user-avatar">
              {student?.profilePhotoUrl ? (
                <img src={student.profilePhotoUrl} alt={user.name} />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="drawer__user-details">
              <span className="drawer__user-name">{user.name}</span>
              {student ? (
                <span className="drawer__user-sub">
                  Class {student.class}-{student.section} • Roll {student.rollNumber}
                </span>
              ) : (
                <span className="drawer__user-sub">{user.role}</span>
              )}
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

        {/* Student Portal Shortcuts */}
        {isAuthenticated && user?.role === 'student' && (
          <div className="drawer__student-links">
            <Link
              to="/student/dashboard"
              className="drawer__student-link"
              onClick={onClose}
            >
              <LayoutDashboard size={18} />
              <span>{t('auth.dropdown.dashboard')}</span>
            </Link>
            <Link
              to="/student/profile"
              className="drawer__student-link"
              onClick={onClose}
            >
              <User size={18} />
              <span>{t('auth.dropdown.myProfile')}</span>
            </Link>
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

          {/* Authenticated Complain Link — visually distinct with icon */}
          {isAuthenticated &&
            (user?.role === 'student' || user?.role === 'teacher' || user?.role === 'admin') && (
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
            )}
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

        {/* Auth CTA & Fee Portal Button */}
        <div className="drawer__cta">
          {isAuthenticated ? (
            <Button variant="outline-light" size="lg" fullWidth onClick={handleLogoutClick}>
              <LogOut size={16} />
              {t('auth.logout')}
            </Button>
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
