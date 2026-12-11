// ============================================
// JPID PUBLIC SCHOOL — Navbar Component
// ============================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LogIn,
  LogOut,
  LayoutDashboard,
  ChevronDown,
  Shield,
  FileText,
  CreditCard,
  MessageSquareWarning,
  KeyRound,
  CalendarCheck,
  DollarSign,
  User,
  Bell,
} from 'lucide-react';
import { NAV_LINKS } from '../../../lib/constants';
import { Button } from '../../common/ui/Button';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { MobileDrawer } from './MobileDrawer';
import { NotificationBell } from '../../common/notifications/NotificationBell';
import { useAuth } from '../../../hooks/useAuth';
import schoolLogo from '../../../assets/jpid-logo.png';
import './Navbar.css';

export function Navbar() {
  const { t } = useTranslation();
  const location = useLocation();
  const { isAuthenticated, user, openLoginModal, logout } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const handleScroll = useCallback(() => {
    setIsScrolled(window.scrollY > 20);
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  // Close user dropdown menu on route change
  useEffect(() => {
    setIsUserMenuOpen(false);
  }, [location.pathname]);

  // Close user menu on outside click or Escape key
  useEffect(() => {
    if (!isUserMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isUserMenuOpen]);

  const toggleDrawer = () => setIsDrawerOpen((prev) => !prev);
  const closeDrawer = () => setIsDrawerOpen(false);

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

  return (
    <>
      <header
        className={`navbar ${isScrolled ? 'navbar--scrolled' : 'navbar--transparent'}`}
        role="banner"
      >
        <div className="navbar__inner">
          {/* Logo */}
          <Link to="/" className="navbar__logo" aria-label="JPID Public School - Home">
            <img
              src={schoolLogo}
              alt={t('common.schoolName')}
              className="navbar__logo-img"
              width={42}
              height={42}
            />
            <div className="navbar__logo-text">
              <span className="navbar__logo-name">{t('common.schoolName')}</span>
              <span className="navbar__logo-tagline">{t('common.established')}</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            className={`navbar__nav ${isTeacher ? 'navbar__nav--teacher' : ''}`}
            aria-label="Main navigation"
          >
            {isTeacher ? (
              /* Teacher Portal: STRICTLY only 3 sections, no separate Dashboard or Home */
              <>
                <NavLink
                  to="/teacher/attendance"
                  className={({ isActive }) =>
                    `navbar__nav-link ${isActive ? 'navbar__nav-link--active' : ''}`
                  }
                >
                  <CalendarCheck size={16} style={{ marginRight: '6px' }} />
                  {t('teacher.nav.markAttendance', 'Mark Attendance')}
                </NavLink>

                <NavLink
                  to="/teacher/salary"
                  className={({ isActive }) =>
                    `navbar__nav-link ${isActive ? 'navbar__nav-link--active' : ''}`
                  }
                >
                  <DollarSign size={16} style={{ marginRight: '6px' }} />
                  {t('teacher.nav.salaryDashboard', 'Salary Dashboard')}
                </NavLink>

                <NavLink
                  to="/teacher/profile"
                  className={({ isActive }) =>
                    `navbar__nav-link ${isActive ? 'navbar__nav-link--active' : ''}`
                  }
                >
                  <User size={16} style={{ marginRight: '6px' }} />
                  {t('teacher.nav.myProfile', 'My Profile')}
                </NavLink>
              </>
            ) : (
              /* Public / Student / Admin Navigation */
              <>
                {NAV_LINKS.map((link) => (
                  <NavLink
                    key={link.path}
                    to={link.path}
                    className={({ isActive }) =>
                      `navbar__nav-link ${isActive ? 'navbar__nav-link--active' : ''}`
                    }
                    end={link.path === '/'}
                  >
                    {t(link.labelKey)}
                  </NavLink>
                ))}

                {/* Authenticated Complain Link (Student ONLY — hidden for Admin) */}
                {isStudent && (
                  <NavLink
                    to="/complaints"
                    className={({ isActive }) =>
                      `navbar__nav-link ${isActive ? 'navbar__nav-link--active' : ''}`
                    }
                  >
                    {t('nav.complain', 'Complain')}
                  </NavLink>
                )}

                {/* Fee Portal Button — Absolute last navigation item (Hidden for Admin users) */}
                {!isAdmin && (
                  <NavLink
                    to="/fee-portal"
                    className={({ isActive }) =>
                      `navbar__fee-btn ${isActive ? 'navbar__fee-btn--active' : ''}`
                    }
                  >
                    <CreditCard size={15} />
                    <span>{t('nav.feePortal')}</span>
                  </NavLink>
                )}
              </>
            )}
          </nav>


          {/* Right Controls */}
          <div className="navbar__controls">
            <NotificationBell />
            <LanguageSwitcher />
            <ThemeToggle />

            {/* Auth CTA / User Account Dropdown */}
            <div className="navbar__cta">
              {isAuthenticated && user ? (
                <div className="navbar__user-menu-wrap" ref={userMenuRef}>
                  <button
                    type="button"
                    className={`navbar__user-btn ${isUserMenuOpen ? 'navbar__user-btn--active' : ''}`}
                    onClick={() => setIsUserMenuOpen((prev) => !prev)}
                    aria-expanded={isUserMenuOpen}
                    aria-haspopup="true"
                  >
                    <div className="navbar__avatar">
                      {student?.profilePhotoUrl ? (
                        <img
                          src={student.profilePhotoUrl}
                          alt={user.name}
                          className="navbar__avatar-img"
                        />
                      ) : user?.teacherRecord?.photoUrl ? (
                        <img
                          src={user.teacherRecord.photoUrl}
                          alt={user.name}
                          className="navbar__avatar-img"
                        />
                      ) : (
                        <span className="navbar__avatar-initials">{initials}</span>
                      )}
                    </div>
                    <div className="navbar__user-details">
                      <span className="navbar__user-name">{user.name}</span>
                      {student ? (
                        <span className="navbar__user-sub">
                          {t('auth.dropdown.admissionNo')} {student.admissionNumber}
                        </span>
                      ) : user.teacherRecord ? (
                        <span className="navbar__user-sub">{user.teacherRecord.designation || 'Teacher'}</span>
                      ) : (
                        <span className="navbar__user-sub">{user.role}</span>
                      )}
                    </div>
                    <ChevronDown
                      size={14}
                      className={`navbar__chevron ${isUserMenuOpen ? 'navbar__chevron--open' : ''}`}
                    />
                  </button>

                  {/* Dropdown Menu */}
                  {isUserMenuOpen && (
                    <div className="navbar__dropdown" role="menu">
                      <div className="navbar__dropdown-header">
                        <div className="navbar__dropdown-name">{user.name}</div>
                        {student && (
                          <div className="navbar__dropdown-meta">
                            Class {student.class}-{student.section} • Roll {student.rollNumber}
                          </div>
                        )}
                      </div>

                      <div className="navbar__dropdown-divider" />

                      {isAdmin && (
                        <>
                          <Link
                            to="/admin/teachers"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <Shield size={16} />
                            <span>{t('admin.teachers.title')}</span>
                          </Link>

                          <Link
                            to="/admin/admissions"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <FileText size={16} />
                            <span>{t('admin.admissions.title')}</span>
                          </Link>

                          <Link
                            to="/admin/fees"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <CreditCard size={16} />
                            <span>{t('admin.fees.title')}</span>
                          </Link>

                          <Link
                            to="/admin/attendance"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <CalendarCheck size={16} />
                            <span>{t('admin.attendance.title', 'Attendance Management')}</span>
                          </Link>

                          <Link
                            to="/admin/complaints"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <MessageSquareWarning size={16} />
                            <span>{t('admin.complaints.title', 'Complaints')}</span>
                          </Link>

                          <Link
                            to="/admin/notifications"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <Bell size={16} />
                            <span>Notifications</span>
                          </Link>

                          <div className="navbar__dropdown-divider" />
                        </>
                      )}

                      {isStudent && (
                        <>
                          <Link
                            to="/student/dashboard"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <LayoutDashboard size={16} />
                            <span>{t('auth.dropdown.dashboard')}</span>
                          </Link>


                          <Link
                            to="/student/change-password"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <KeyRound size={16} />
                            <span>{t('auth.changePassword.title', 'Set Your New Password')}</span>
                            {user.mustChangePassword && (
                              <span
                                style={{
                                  marginLeft: 'auto',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  background: 'var(--color-error)',
                                  color: '#fff',
                                  borderRadius: '999px',
                                  letterSpacing: '0.02em',
                                }}
                              >
                                Action Required
                              </span>
                            )}
                          </Link>

                          <div className="navbar__dropdown-divider" />
                        </>
                      )}

                      {isTeacher && (
                        <>
                          <Link
                            to="/teacher/attendance"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <CalendarCheck size={16} />
                            <span>{t('teacher.nav.markAttendance', 'Mark Attendance')}</span>
                          </Link>

                          <Link
                            to="/teacher/salary"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <DollarSign size={16} />
                            <span>{t('teacher.nav.salaryDashboard', 'Salary Dashboard')}</span>
                          </Link>

                          <Link
                            to="/teacher/profile"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <User size={16} />
                            <span>{t('teacher.nav.myProfile', 'My Profile')}</span>
                          </Link>

                          <Link
                            to="/teacher/change-password"
                            className="navbar__dropdown-item"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                          >
                            <KeyRound size={16} />
                            <span>{t('auth.changePassword.title', 'Change Password')}</span>
                            {user.mustChangePassword && (
                              <span
                                style={{
                                  marginLeft: 'auto',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  background: 'var(--color-error)',
                                  color: '#fff',
                                  borderRadius: '999px',
                                  letterSpacing: '0.02em',
                                }}
                              >
                                Action Required
                              </span>
                            )}
                          </Link>

                          <div className="navbar__dropdown-divider" />
                        </>
                      )}

                      <button
                        type="button"
                        className="navbar__dropdown-item navbar__dropdown-item--logout"
                        role="menuitem"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          logout();
                        }}
                      >
                        <LogOut size={16} />
                        <span>{t('auth.logout')}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Button variant="accent" size="sm" onClick={() => openLoginModal()}>
                  <LogIn size={14} />
                  {t('auth.portalLogin')}
                </Button>
              )}
            </div>

            {/* Hamburger (mobile) */}
            <button
              className={`navbar__hamburger ${isDrawerOpen ? 'navbar__hamburger--open' : ''}`}
              onClick={toggleDrawer}
              aria-label={isDrawerOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isDrawerOpen}
            >
              <span className="navbar__hamburger-line" />
              <span className="navbar__hamburger-line" />
              <span className="navbar__hamburger-line" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <MobileDrawer isOpen={isDrawerOpen} onClose={closeDrawer} />
    </>
  );
}
