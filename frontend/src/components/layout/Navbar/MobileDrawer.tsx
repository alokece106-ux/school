import { useState, useEffect } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LogOut,
  User,
  LayoutDashboard,
  Shield,
  FileText,
  CreditCard,
  MessageSquareWarning,
  X,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Home,
  Info,
  GraduationCap,
  Users,
  Image as ImageIcon,
  Gamepad2,
  CalendarCheck,
  DollarSign,
  Bell,
} from 'lucide-react';
import { NAV_LINKS } from '../../../lib/constants';
import { Button } from '../../common/ui/Button';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../../../hooks/useAuth';

const NAV_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  '/': Home,
  '/about': Info,
  '/academics': GraduationCap,
  '/admission': FileText,
  '/teachers': Users,
  '/gallery': ImageIcon,
  '/games': Gamepad2,
};

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileDrawer({ isOpen, onClose }: MobileDrawerProps) {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, user, openLoginModal, logout } = useAuth();
  const [isProfileExpanded, setIsProfileExpanded] = useState(false);

  // Role determinations - robust and case-insensitive
  const isStudent = Boolean(
    isAuthenticated &&
      user &&
      (user.role === 'student' ||
        (typeof user.role === 'string' && user.role.trim().toLowerCase() === 'student') ||
        Boolean(user.studentRecord))
  );

  const isTeacher = Boolean(
    isAuthenticated &&
      user &&
      !isStudent &&
      (user.role === 'teacher' ||
        (typeof user.role === 'string' && user.role.trim().toLowerCase() === 'teacher') ||
        Boolean(user.teacherRecord))
  );

  const isAdmin = Boolean(
    isAuthenticated &&
      user &&
      !isStudent &&
      !isTeacher &&
      (user.role === 'admin' ||
        (typeof user.role === 'string' && user.role.trim().toLowerCase() === 'admin'))
  );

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
        {/* Drawer Header with Close Button — "MENU" heading removed */}
        <div className="drawer__header">
          <button
            type="button"
            className="drawer__close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Top Items: 1. Login/Profile, 2. Fee Portal Button */}
        <div className="drawer__top-actions">
          {/* 1. Login / Student / Teacher / Admin Profile */}
          {isAuthenticated && user ? (
            isStudent ? (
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
                        to="/notifications"
                        className="drawer__student-quick-link"
                        onClick={onClose}
                      >
                        <Bell size={15} />
                        <span>Notifications</span>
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
              /* Authenticated Admin or Teacher Profile & Shortcuts */
              <div className="drawer__user-card-wrapper">
                <div className="drawer__user-card">
                  <div className="drawer__user-avatar">
                    {isTeacher && user.teacherRecord?.photoUrl ? (
                      <img src={user.teacherRecord.photoUrl} alt={user.name} />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div className="drawer__user-details">
                    <span className="drawer__user-name">{user.name}</span>
                    <span className="drawer__user-sub">
                      {isTeacher
                        ? (user.teacherRecord?.designation || 'Teacher')
                        : isAdmin
                        ? t('auth.roles.admin', 'Admin')
                        : user.role}
                    </span>
                  </div>
                </div>

                {/* Admin Shortcuts */}
                {isAdmin && (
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
                      to="/admin/attendance"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <CalendarCheck size={18} />
                      <span>{t('admin.attendance.title', 'Attendance Management')}</span>
                    </Link>
                    <Link
                      to="/admin/complaints"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <MessageSquareWarning size={18} />
                      <span>{t('admin.complaints.title', 'Complaints')}</span>
                    </Link>
                    <Link
                      to="/admin/notifications"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <Bell size={18} />
                      <span>Notifications</span>
                    </Link>
                  </div>
                )}

                {/* Teacher Navigation Links + Faculty Details */}
                {isTeacher && (
                  <div className="drawer__student-links">
                    <Link
                      to="/teacher/attendance"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <CalendarCheck size={16} />
                      <span>{t('teacher.nav.markAttendance', 'Mark Attendance')}</span>
                    </Link>
                    <Link
                      to="/teacher/salary"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <DollarSign size={16} />
                      <span>{t('teacher.nav.salaryDashboard', 'Salary Dashboard')}</span>
                    </Link>
                    <Link
                      to="/teacher/profile"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <User size={16} />
                      <span>{t('teacher.nav.myProfile', 'My Profile')}</span>
                    </Link>
                    <Link
                      to="/notifications"
                      className="drawer__student-link"
                      onClick={onClose}
                    >
                      <Bell size={16} />
                      <span>Notifications</span>
                    </Link>
                    {user?.mustChangePassword && (
                      <Link
                        to="/teacher/change-password"
                        className="drawer__student-link"
                        onClick={onClose}
                        style={{ marginTop: '4px' }}
                      >
                        <KeyRound size={16} />
                        <span>{t('auth.changePassword.title', 'Change Password')}</span>
                        <span className="drawer__badge-required" style={{ marginLeft: 'auto' }}>
                          Action Required
                        </span>
                      </Link>
                    )}
                  </div>
                )}

                <Button
                  variant="outline-light"
                  size="sm"
                  fullWidth
                  onClick={handleLogoutClick}
                  className="drawer__user-logout-btn"
                >
                  <LogOut size={15} />
                  {t('auth.logout')}
                </Button>
              </div>
            )
          ) : (
            /* Logged out: Login Option directly below drawer top */
            <button
              type="button"
              className="drawer__login-btn"
              onClick={handleLoginClick}
              aria-label="Open portal login"
            >
              <div className="drawer__login-btn-left">
                <User size={18} className="drawer__login-btn-icon" />
                <span className="drawer__login-btn-text">
                  {i18n.language?.startsWith('hi') ? 'लॉगिन' : 'Login'}
                </span>
              </div>
              <ChevronRight size={18} className="drawer__login-btn-arrow" />
            </button>
          )}

          {/* 2. Fee Portal Button — Hidden for teachers and admin users */}
          {!isTeacher && !isAdmin && (
            <NavLink
              to="/fee-portal"
              className={({ isActive }) =>
                `drawer__fee-btn ${isActive ? 'drawer__fee-btn--active' : ''}`
              }
              onClick={onClose}
            >
              <CreditCard size={18} />
              <span>{t('nav.feePortal')}</span>
            </NavLink>
          )}
        </div>

        {/* Navigation Links — always show public nav for ALL users */}
        <div className="drawer__nav">
          <>
            {NAV_LINKS.map((link) => {
              const IconComponent = NAV_ICONS[link.path];
              return (
                <NavLink
                  key={link.path}
                  to={link.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `drawer__nav-link ${isActive ? 'drawer__nav-link--active' : ''}`
                  }
                  end={link.path === '/'}
                >
                  {IconComponent && <IconComponent size={18} />}
                  <span>{t(link.labelKey)}</span>
                </NavLink>
              );
            })}

            {/* Complain Link — visible to all non-admin users */}
            {!isAdmin && (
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
          </>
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
      </nav>
    </>
  );
}
