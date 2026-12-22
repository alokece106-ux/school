// ============================================
// JPID PUBLIC SCHOOL — Student Dashboard
// ============================================

import { useState, useEffect, useRef, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  User,
  Hash,
  GraduationCap,
  BookOpen,
  Award,
  Users,
  Phone,
  MapPin,
  Calendar,
  Camera,
  Upload,
  Trash2,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  CalendarCheck,
  Bell,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  LayoutGrid,
  Clock,
  ArrowUpRight,
  CreditCard,
  KeyRound,
  ClipboardList,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { studentService } from '../../services/students/studentService';
import { AttendanceService, type StudentAttendanceSummary } from '../../services/attendance/attendanceService';
import { Button } from '../../components/common/ui/Button';
import type { StudentRecord } from '../../types';
import {
  AttendanceIllustration,
  ResultsIllustration,
  NoticesIllustration,
  FeePortalIllustration,
  CardDotPattern,
} from './StudentCornerIllustrations';
import './StudentDashboard.css';

// Supported image formats and size limit (5MB)
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function StudentDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, updateStudentRecord } = useAuth();

  // Local student profile state
  const [profile, setProfile] = useState<StudentRecord | null>(user?.studentRecord || null);
  const [isLoading, setIsLoading] = useState<boolean>(!user?.studentRecord);

  // Photo upload and preview state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load verified student profile from authoritative backend on mount
  useEffect(() => {
    let isMounted = true;

    studentService
      .getMyStudentProfile()
      .then((data) => {
        if (isMounted && data) {
          setProfile(data);
          // Sync with auth user context if photo was updated
          if (data.profilePhotoUrl && data.profilePhotoUrl !== user?.studentRecord?.profilePhotoUrl) {
            updateStudentRecord({ profilePhotoUrl: data.profilePhotoUrl });
          }
        }
      })
      .catch((err) => {
        console.warn('[StudentDashboard] Error loading verified profile:', err);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.studentRecord?.profilePhotoUrl, updateStudentRecord]);

  // Attendance summary for Student Corner card
  const [attendanceSummary, setAttendanceSummary] = useState<StudentAttendanceSummary | null>(null);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    AttendanceService.getMyAttendanceSummary()
      .then((summary) => {
        if (isMounted) {
          setAttendanceSummary(summary);
        }
      })
      .catch((err) => {
        console.warn('[StudentDashboard] Error loading attendance summary:', err);
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingAttendance(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Priority to live fetched data, falling back to session-cached auth record
  const student = profile || user?.studentRecord;

  // Initials for avatar fallback
  const studentName = student?.name || user?.name || '';
  const initials = studentName
    ? studentName
        .split(' ')
        .map((n) => n[0])
        .filter(Boolean)
        .join('')
        .substring(0, 2)
        .toUpperCase()
    : 'ST';

  // Photo selection handler
  const handleSelectClick = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input value to allow re-selection of the same file if needed
    e.target.value = '';

    // Validate mime-type
    if (!ALLOWED_PHOTO_TYPES.includes(file.type.toLowerCase())) {
      setErrorMsg(
        t(
          'student.profile.errorInvalidFormat',
          'Invalid image format. Supported formats: JPG, JPEG, PNG, or WEBP.'
        )
      );
      return;
    }

    // Validate size limit (<= 5MB)
    if (file.size > MAX_PHOTO_BYTES) {
      setErrorMsg(
        t('student.profile.errorTooLarge', 'Image is too large. Maximum allowable file size is 5 MB.')
      );
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objectUrl);
    setIsPreviewOpen(true);
    setErrorMsg(null);
  };

  const closePreviewModal = () => {
    if (previewUrl && selectedFile) {
      URL.revokeObjectURL(previewUrl);
    }
    setIsPreviewOpen(false);
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  // Upload photo to secure storage and persist database record
  const handleConfirmUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setErrorMsg(null);

    try {
      const res = await studentService.uploadProfilePhoto(selectedFile, student?.id);
      setIsUploading(false);

      if (res.success && (res.profilePhotoUrl || res.photoUrl)) {
        const photoUrl = res.profilePhotoUrl || res.photoUrl || null;
        updateStudentRecord({ profilePhotoUrl: photoUrl });
        setProfile((prev) => (prev ? { ...prev, profilePhotoUrl: photoUrl } : prev));
        setSuccessMsg(
          t('student.profile.photoUpdated', 'Profile photo updated successfully!')
        );
        closePreviewModal();

        // Auto-dismiss success message
        setTimeout(() => setSuccessMsg(null), 5000);
      } else {
        setErrorMsg(
          res.error ||
            t('student.profile.errorUploadFailed', 'Failed to upload photo. Please try again.')
        );
        closePreviewModal();
      }
    } catch (err: any) {
      setIsUploading(false);
      setErrorMsg(
        err?.message ||
          t('student.profile.errorUploadFailed', 'An unexpected error occurred during photo upload.')
      );
      closePreviewModal();
    }
  };

  // Remove photo handler
  const handleRemovePhoto = async () => {
    if (
      !window.confirm(
        t('student.profile.removePhotoConfirm', 'Are you sure you want to remove your profile photo?')
      )
    )
      return;

    setIsUploading(true);
    setErrorMsg(null);

    try {
      const res = await studentService.removeProfilePhoto(student?.id);
      setIsUploading(false);

      if (res.success) {
        updateStudentRecord({ profilePhotoUrl: null });
        setProfile((prev) => (prev ? { ...prev, profilePhotoUrl: null } : prev));
        setSuccessMsg(t('student.profile.photoRemoved', 'Profile photo removed.'));
        setTimeout(() => setSuccessMsg(null), 4000);
      } else {
        setErrorMsg(
          res.error || t('student.profile.errorRemoveFailed', 'Failed to remove photo.')
        );
      }
    } catch (err: any) {
      setIsUploading(false);
      setErrorMsg(
        err?.message || t('student.profile.errorRemoveFailed', 'Error removing photo.')
      );
    }
  };

  // 9 Student Information Fields with comprehensive i18n
  const notProvidedStr = t('student.info.notProvided', 'Not provided');
  const studentInfoItems = [
    {
      id: 'name',
      label: t('student.info.fullName', 'Full Name'),
      value: student?.name || user?.name || notProvidedStr,
      icon: User,
    },
    {
      id: 'admission-number',
      label: t('student.info.admissionNumber', 'Admission Number'),
      value: student?.admissionNumber || notProvidedStr,
      icon: Hash,
    },
    {
      id: 'class',
      label: t('student.info.class', 'Class'),
      value: student?.class
        ? student.class.toString().toLowerCase().startsWith('class')
          ? student.class
          : `Class ${student.class}`
        : notProvidedStr,
      icon: GraduationCap,
    },
    {
      id: 'section',
      label: t('student.info.section', 'Section'),
      value: student?.section
        ? student.section.toString().toLowerCase().startsWith('section')
          ? student.section
          : `Section ${student.section}`
        : notProvidedStr,
      icon: BookOpen,
    },
    {
      id: 'roll-number',
      label: t('student.info.rollNumber', 'Roll Number'),
      value:
        student?.rollNumber != null && student.rollNumber !== 0
          ? String(student.rollNumber)
          : student?.rollNumber === 0
          ? '0'
          : notProvidedStr,
      icon: Award,
    },
    {
      id: 'parent-name',
      label: t('student.info.parentName', 'Parent/Guardian Name'),
      value: student?.parentName || notProvidedStr,
      icon: Users,
    },
    {
      id: 'mobile-number',
      label: t('student.info.mobileNumber', 'Mobile Number'),
      value: student?.mobileNumber || user?.phone || notProvidedStr,
      icon: Phone,
    },
    {
      id: 'address',
      label: t('student.info.address', 'Address'),
      value: student?.address || notProvidedStr,
      icon: MapPin,
    },
    {
      id: 'academic-session',
      label: t('student.info.academicSession', 'Academic Session'),
      value: student?.academicSession || notProvidedStr,
      icon: Calendar,
    },
  ];

  return (
    <div className="student-dashboard page-container">
      {/* 1. Dashboard Heading & Welcome Area + Compact Academic Session Card */}
      <header className="student-dashboard__header">
        <div className="student-dashboard__header-text">
          <div className="student-dashboard__badge">
            <Sparkles size={14} className="student-dashboard__badge-icon" />
            <span>{t('student.dashboard.badge', 'JPID Student Portal')}</span>
          </div>
          <h1 className="student-dashboard__title">
            {t('student.dashboard.title', 'Student Dashboard')}
          </h1>
          <p className="student-dashboard__welcome">
            {t('student.dashboard.welcomePrefix', 'Welcome back,')}{' '}
            <span className="student-dashboard__student-name">
              {studentName || t('student.dashboard.studentFallback', 'Student')}
            </span>
            {t(
              'student.dashboard.welcomeSuffix',
              '! Access your academic profile and portal services below.'
            )}
          </p>
        </div>

        {/* Compact Academic Session Card & Action Buttons */}
        <div className="student-dashboard__header-right">
          <div
            className="student-dashboard__session-card"
            aria-label={t('student.dashboard.academicSession', 'Current Academic Session')}
          >
            <div className="student-dashboard__session-icon-box">
              <Calendar size={22} />
            </div>
            <div className="student-dashboard__session-content">
              <span className="student-dashboard__session-label">
                {t('student.dashboard.academicSession', 'Academic Session')}
              </span>
              <div className="student-dashboard__session-val-row">
                <span className="student-dashboard__session-val">
                  {student?.academicSession || '2026–27'}
                </span>
                <span className="student-dashboard__session-chip">
                  {t('student.dashboard.active', 'Active')}
                </span>
              </div>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/student/change-password')}
            className="student-dashboard__change-password-btn"
          >
            <KeyRound size={16} />
            <span>{t('auth.changePassword.title', 'Change Password')}</span>
          </Button>
        </div>
      </header>

      {/* Status Notifications */}
      {successMsg && (
        <div className="student-dashboard__alert student-dashboard__alert--success" role="alert">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
          <button
            type="button"
            className="student-dashboard__alert-close"
            onClick={() => setSuccessMsg(null)}
            aria-label="Dismiss message"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="student-dashboard__alert student-dashboard__alert--error" role="alert">
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
          <button
            type="button"
            className="student-dashboard__alert-close"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 2 & 3. 2-Column Profile Section (Stacked vertically on mobile) */}
      <section className="student-dashboard__profile-layout" aria-label="Student Profile Section">
        {/* Left Column: Profile Photo Card */}
        <div className="student-photo-card">
          <div className="student-photo-card__header">
            <h2 className="student-photo-card__title">
              <Camera size={18} className="student-photo-card__title-icon" />
              <span>{t('student.profile.title', 'Profile Photo')}</span>
            </h2>
          </div>

          <div className="student-photo-card__body">
            <div className="student-photo-card__avatar-wrapper">
              <div className="student-photo-card__avatar-circle">
                {student?.profilePhotoUrl ? (
                  <img
                    src={student.profilePhotoUrl}
                    alt={studentName || t('student.dashboard.studentFallback', 'Student')}
                    className="student-photo-card__avatar-img"
                  />
                ) : (
                  <div className="student-photo-card__avatar-fallback">
                    {initials}
                  </div>
                )}
              </div>
              <div
                className="student-photo-card__camera-badge"
                title={t('student.profile.title', 'Profile Photo')}
                aria-hidden="true"
              >
                <Camera size={16} />
              </div>
            </div>

            <p className="student-photo-card__hint">
              {t('student.profile.photoHint', 'JPG, PNG, or WEBP. Max file size 5MB.')}
            </p>

            {/* Hidden file input */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/jpeg,image/png,image/jpg,image/webp"
              style={{ display: 'none' }}
              aria-label={t('student.profile.choosePhoto', 'Choose profile photograph')}
            />

            <div className="student-photo-card__actions">
              <Button
                variant="accent"
                size="md"
                fullWidth
                onClick={handleSelectClick}
                disabled={isUploading}
                id="student-dashboard-upload-photo-btn"
              >
                <Upload size={16} />
                <span>
                  {student?.profilePhotoUrl
                    ? t('student.profile.changePhoto', 'Change Photo')
                    : t('student.profile.uploadPhoto', 'Upload Photo')}
                </span>
              </Button>

              {student?.profilePhotoUrl && (
                <Button
                  variant="outline"
                  size="sm"
                  fullWidth
                  onClick={handleRemovePhoto}
                  disabled={isUploading}
                  className="student-photo-card__remove-btn"
                >
                  <Trash2 size={15} />
                  <span>{t('student.profile.removePhoto', 'Remove Photo')}</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Student Information Card */}
        <div className="student-info-main-card">
          <div className="student-info-main-card__header">
            <div className="student-info-main-card__header-left">
              <div className="student-info-main-card__header-icon">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h2 className="student-info-main-card__title">
                  {t('student.info.title', 'Student Information')}
                </h2>
                <p className="student-info-main-card__subtitle">
                  {t(
                    'student.info.subtitle',
                    'Official verified school record from your authenticated student account'
                  )}
                </p>
              </div>
            </div>

            {isLoading && (
              <div className="student-info-main-card__loading-indicator">
                <RefreshCw size={14} className="student-dashboard-spin" />
                <span>{t('student.info.syncing', 'Syncing live record...')}</span>
              </div>
            )}
          </div>

          <div className="student-info-main-card__grid">
            {studentInfoItems.map((item) => {
              const Icon = item.icon;
              const isNotProvided =
                item.value === 'Not provided' ||
                item.value === 'उपलब्ध नहीं' ||
                item.value === notProvidedStr;

              return (
                <div key={item.id} className="student-info-field-card">
                  <div className="student-info-field-card__icon-box">
                    <Icon size={18} />
                  </div>
                  <div className="student-info-field-card__content">
                    <span className="student-info-field-card__label">{item.label}</span>
                    <span
                      className={`student-info-field-card__val ${
                        isNotProvided ? 'student-info-field-card__val--na' : ''
                      }`}
                    >
                      {item.value}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Student Corner Section — 2x2 Grid Matching Reference Design */}
      <section
        className="student-corner-section"
        aria-label={t('student.corner.heading', 'Student Corner')}
      >
        <div className="student-corner-header">
          <div className="student-corner-header__title-row">
            <div className="student-corner-header__icon-box" aria-hidden="true">
              <LayoutGrid size={26} className="student-corner-header__icon" />
            </div>
            <div className="student-corner-header__text-group">
              <h2 className="student-corner-header__title">
                {t('student.corner.heading', 'Student Corner')}
              </h2>
              <div className="student-corner-header__accent" aria-hidden="true" />
              <p className="student-corner-header__subtitle">
                {t(
                  'student.corner.subtitle',
                  'Your academic life, organized in one place.'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="student-corner-section__grid">
          {/* Card 1 — Attendance */}
          <div
            className="student-corner-card student-corner-card--clickable"
            id="student-corner-card-attendance"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/student/attendance')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/student/attendance');
              }
            }}
            aria-label={`${t('student.corner.attendance.title', 'Attendance')} - ${t('student.attendance.viewDetails', 'View attendance details')}`}
          >
            <CardDotPattern />
            <div className="student-corner-card__content-row">
              <div className="student-corner-card__icon-container" aria-hidden="true">
                <CalendarCheck size={26} />
              </div>
              <div className="student-corner-card__details">
                <h3 className="student-corner-card__title">
                  {t('student.corner.attendance.title', 'Attendance')}
                </h3>
                <p className="student-corner-card__desc">
                  {t(
                    'student.corner.attendance.desc',
                    'Track attendance and monthly summaries.'
                  )}
                </p>

                {/* 4 Attendance Statistics strictly: Total Classes, Present, Absent, % Attendance */}
                <div className="student-corner-card__stats-grid">
                  <div className="student-corner-card__stat-item">
                    <span className="student-corner-card__stat-label">
                      {t('student.attendance.totalClasses', 'Total Classes')}
                    </span>
                    <span className="student-corner-card__stat-value">
                      {isLoadingAttendance ? '—' : (attendanceSummary?.totalClasses ?? 0)}
                    </span>
                  </div>
                  <div className="student-corner-card__stat-item student-corner-card__stat-item--present">
                    <span className="student-corner-card__stat-label">
                      {t('student.attendance.present', 'Present')}
                    </span>
                    <span className="student-corner-card__stat-value">
                      {isLoadingAttendance ? '—' : (attendanceSummary?.present ?? 0)}
                    </span>
                  </div>
                  <div className="student-corner-card__stat-item student-corner-card__stat-item--absent">
                    <span className="student-corner-card__stat-label">
                      {t('student.attendance.absent', 'Absent')}
                    </span>
                    <span className="student-corner-card__stat-value">
                      {isLoadingAttendance ? '—' : (attendanceSummary?.absent ?? 0)}
                    </span>
                  </div>
                  <div className="student-corner-card__stat-item student-corner-card__stat-item--percent">
                    <span className="student-corner-card__stat-label">
                      {t('student.attendance.percentage', '% Attendance')}
                    </span>
                    <span className="student-corner-card__stat-value">
                      {isLoadingAttendance ? '—' : `${attendanceSummary?.percentage ?? 0}%`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <AttendanceIllustration />
          </div>

          {/* Card 2 — Results */}
          <div className="student-corner-card" id="student-corner-card-results">
            <CardDotPattern />
            <div className="student-corner-card__content-row">
              <div className="student-corner-card__icon-container" aria-hidden="true">
                <GraduationCap size={26} />
              </div>
              <div className="student-corner-card__details">
                <h3 className="student-corner-card__title">
                  {t('student.corner.results.title', 'Results')}
                </h3>
                <p className="student-corner-card__desc">
                  {t(
                    'student.corner.results.desc',
                    'Exam marks and academic performance.'
                  )}
                </p>
                <div className="student-corner-card__badge-pill">
                  <Clock size={13} className="student-corner-card__badge-icon" />
                  <span>{t('student.corner.comingSoon', 'COMING SOON')}</span>
                </div>
              </div>
            </div>
            <ResultsIllustration />
          </div>

          {/* Card 3 — Notices */}
          <div className="student-corner-card" id="student-corner-card-notices">
            <CardDotPattern />
            <div className="student-corner-card__content-row">
              <div className="student-corner-card__icon-container" aria-hidden="true">
                <Bell size={26} />
              </div>
              <div className="student-corner-card__details">
                <h3 className="student-corner-card__title">
                  {t('student.corner.notices.title', 'Notices')}
                </h3>
                <p className="student-corner-card__desc">
                  {t(
                    'student.corner.notices.desc',
                    'School updates, circulars and announcements.'
                  )}
                </p>
                <div className="student-corner-card__badge-pill">
                  <Clock size={13} className="student-corner-card__badge-icon" />
                  <span>{t('student.corner.comingSoon', 'COMING SOON')}</span>
                </div>
              </div>
            </div>
            <NoticesIllustration />
          </div>

          {/* Card 4 — Fee Portal */}
          <div
            className="student-corner-card student-corner-card--fee"
            id="student-corner-card-fee-portal"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/fee-portal')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/fee-portal');
              }
            }}
            aria-label={`${t('student.corner.feePortal.title', 'Fee Portal')} - ${t('student.corner.feePortal.openPortal', 'Open Portal')}`}
          >
            <CardDotPattern className="student-corner-card__dots--green" />
            <div className="student-corner-card__content-row">
              <div
                className="student-corner-card__icon-container student-corner-card__icon-container--green"
                aria-hidden="true"
              >
                <CreditCard size={26} />
              </div>
              <div className="student-corner-card__details">
                <h3 className="student-corner-card__title">
                  {t('student.corner.feePortal.title', 'Fee Portal')}
                </h3>
                <p className="student-corner-card__desc">
                  {t('student.corner.feePortal.desc', 'View dues and payment history.')}
                </p>
                <button
                  type="button"
                  className="student-corner-card__fee-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/fee-portal');
                  }}
                  id="student-corner-open-fee-portal-btn"
                >
                  <span className="student-corner-card__fee-btn-icon" aria-hidden="true">
                    <ArrowUpRight size={13} strokeWidth={2.8} />
                  </span>
                  <span>{t('student.corner.feePortal.openPortal', 'OPEN PORTAL')}</span>
                </button>
              </div>
            </div>
            <FeePortalIllustration />
          </div>

          {/* Card 5 — Self Test */}
          <div
            className="student-corner-card"
            id="student-corner-card-self-test"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/student/self-test')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/student/self-test');
              }
            }}
            aria-label="Self Test - Practice chapter-wise MCQs"
          >
            <CardDotPattern />
            <div className="student-corner-card__content-row">
              <div className="student-corner-card__icon-container" aria-hidden="true">
                <ClipboardList size={26} />
              </div>
              <div className="student-corner-card__details">
                <h3 className="student-corner-card__title">
                  {t('student.corner.selfTest.title', 'Self Test')}
                </h3>
                <p className="student-corner-card__desc">
                  {t(
                    'student.corner.selfTest.desc',
                    'Chapter-wise 20 MCQ practice tests with instant results and review.'
                  )}
                </p>
                <button
                  type="button"
                  className="student-corner-card__fee-btn"
                  style={{ background: 'var(--color-primary)', color: '#fff' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/student/self-test');
                  }}
                  id="student-corner-open-self-test-btn"
                >
                  <span className="student-corner-card__fee-btn-icon" aria-hidden="true">
                    <ArrowUpRight size={13} strokeWidth={2.8} />
                  </span>
                  <span>{t('student.corner.selfTest.open', 'OPEN SELF TEST')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Photo Preview & Confirmation Modal */}
      {isPreviewOpen && previewUrl && (
        <div className="student-modal-backdrop" onClick={closePreviewModal} aria-hidden="true">
          <div
            className="student-photo-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-photo-modal-title"
          >
            <div className="student-photo-modal__header">
              <h3 id="student-photo-modal-title" className="student-photo-modal__title">
                {t('student.profile.previewTitle', 'Preview Profile Photo')}
              </h3>
              <button
                className="student-photo-modal__close"
                onClick={closePreviewModal}
                type="button"
                aria-label={t('student.profile.cancel', 'Close modal')}
              >
                <X size={18} />
              </button>
            </div>

            <div className="student-photo-modal__body">
              <div className="student-photo-modal__preview-circle">
                <img
                  src={previewUrl}
                  alt="Chosen profile photo preview"
                  className="student-photo-modal__preview-img"
                />
              </div>
              <p className="student-photo-modal__filename">
                {selectedFile?.name} ({(selectedFile ? selectedFile.size / 1024 : 0).toFixed(1)} KB)
              </p>
              <p className="student-photo-modal__instruction">
                {t(
                  'student.profile.previewInstruction',
                  'Confirm your new profile photo. It will be securely stored and linked to your student account.'
                )}
              </p>
            </div>

            <div className="student-photo-modal__footer">
              <Button
                variant="ghost"
                size="md"
                onClick={closePreviewModal}
                disabled={isUploading}
              >
                {t('student.profile.cancel', 'Cancel')}
              </Button>
              <Button
                variant="accent"
                size="md"
                onClick={handleConfirmUpload}
                disabled={isUploading}
                id="student-dashboard-confirm-photo-btn"
              >
                {isUploading ? (
                  <Loader2 size={16} className="student-dashboard-spin" />
                ) : (
                  <Upload size={16} />
                )}
                <span>
                  {isUploading
                    ? t('student.profile.uploading', 'Uploading...')
                    : t('student.profile.savePhoto', 'Save & Update Photo')}
                </span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
