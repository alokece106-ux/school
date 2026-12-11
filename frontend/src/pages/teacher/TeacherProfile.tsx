// ============================================
// JPID PUBLIC SCHOOL — Teacher: My Profile
// ============================================
// Displays the authenticated teacher's profile information.
// Provides secure credentials review and password management action.
// ============================================

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Mail,
  Phone,
  BookOpen,
  GraduationCap,
  Calendar,
  ShieldCheck,
  KeyRound,
  Sparkles,
  CheckCircle2,
  Building2,
  Briefcase,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { teacherService } from '../../services/teachers/teacherService';
import { Button } from '../../components/common/ui/Button';
import { NotificationPromptCard } from '../../components/common/notifications/NotificationPromptCard';
import type { Teacher } from '../../types';
import './TeacherPages.css';

export function TeacherProfile() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profile, setProfile] = useState<Teacher | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      try {
        const data = await teacherService.getMyTeacherProfile();
        if (mounted && data) {
          setProfile(data);
        }
      } catch (err) {
        console.warn('Could not fetch server profile, using session record:', err);
      }
    }
    loadProfile();
    return () => {
      mounted = false;
    };
  }, []);

  // Use server profile if loaded; fallback to authenticated teacher record
  const teacher = profile || (user?.teacherRecord as any);

  // Strictly use saved teacher information; avoid dummy or placeholder strings
  const name = teacher?.name?.trim() || user?.name?.trim() || 'Faculty Member';
  const designation = teacher?.designation?.trim() || 'Faculty Member';
  const qualification = teacher?.qualification?.trim() || null;
  const subject = teacher?.subject?.trim() || null;
  const email = teacher?.contactEmail?.trim() || user?.email?.trim() || null;
  const phone = teacher?.contactPhone?.trim() || user?.phone?.trim() || null;
  const joinedYear = teacher?.joinedYear ? Number(teacher.joinedYear) : null;
  const currentYear = new Date().getFullYear();
  const experienceYears = joinedYear && joinedYear <= currentYear ? currentYear - joinedYear : null;
  const bio = teacher?.bio?.trim() || null;
  const photoUrl = teacher?.photoUrl || null;

  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((n: string) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="teacher-page">
      {/* Header */}
      <div className="teacher-page__header">
        <div>
          <div className="teacher-page__badge">
            <Sparkles size={14} />
            <span>{t('teacher.badge', 'Teacher Portal')}</span>
          </div>
          <h1 className="teacher-page__title">
            {t('teacher.profile.title', 'Faculty Profile & Account')}
          </h1>
          <p className="teacher-page__subtitle">
            {t('teacher.profile.subtitle', 'Your registered academic credentials, department details, and login identity.')}
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => navigate('/teacher/change-password')}>
          <KeyRound size={16} />
          <span>{t('auth.changePassword.title', 'Change Password')}</span>
        </Button>
      </div>

      {/* Notification Permission Prompt & Status */}
      <NotificationPromptCard audience="teacher" />

      {/* Main Grid */}
      <div className="teacher-profile-grid">
        {/* Left Column: Profile Overview Card */}
        <aside className="teacher-profile-card">
          <div className="teacher-profile-avatar-wrap">
            <div className="teacher-profile-avatar">
              {photoUrl ? (
                <img src={photoUrl} alt={name} />
              ) : (
                <span className="teacher-profile-initials">{initials}</span>
              )}
            </div>
          </div>

          <h2 className="teacher-profile-name">{name}</h2>
          <div className="teacher-profile-designation">{designation}</div>

          <div className="teacher-profile-status-badge">
            <CheckCircle2 size={14} />
            <span>Active Faculty</span>
          </div>

          <div className="teacher-profile-card__divider" />

          <div className="teacher-profile-account-status">
            <span className="teacher-profile-account-label">Portal Account Status</span>
            <div className="teacher-profile-account-badge">
              <ShieldCheck size={16} />
              <span>Verified &amp; Active</span>
            </div>
          </div>
        </aside>

        {/* Right Column: Detailed Sections */}
        <main className="teacher-profile-details">
          {/* Section 1: Academic & Designation Details */}
          <section className="teacher-profile-section">
            <div className="teacher-profile-section__header">
              <div className="teacher-profile-section__icon-badge">
                <GraduationCap size={18} />
              </div>
              <h3 className="teacher-profile-section__title">
                Academic &amp; Designation Details
              </h3>
            </div>

            <div className="teacher-info-grid">
              {/* Full Name */}
              <div className="teacher-info-tile">
                <span className="teacher-info-label">Full Name</span>
                <span className="teacher-info-value">{name}</span>
              </div>

              {/* Designation */}
              <div className="teacher-info-tile">
                <span className="teacher-info-label">Designation</span>
                <span className="teacher-info-value">{designation}</span>
              </div>

              {/* Assigned Subject */}
              {subject && (
                <div className="teacher-info-tile">
                  <span className="teacher-info-label">Assigned Subject</span>
                  <span className="teacher-info-value">
                    <span className="teacher-info-inline">
                      <BookOpen size={14} className="teacher-info-icon" />
                      <span>{subject}</span>
                    </span>
                  </span>
                </div>
              )}

              {/* Educational Qualification */}
              {qualification && (
                <div className="teacher-info-tile">
                  <span className="teacher-info-label">Educational Qualification</span>
                  <span className="teacher-info-value">
                    <span className="teacher-info-inline">
                      <GraduationCap size={14} className="teacher-info-icon" />
                      <span>{qualification}</span>
                    </span>
                  </span>
                </div>
              )}

              {/* Teaching Since */}
              {joinedYear && (
                <div className="teacher-info-tile">
                  <span className="teacher-info-label">Teaching Since</span>
                  <span className="teacher-info-value">
                    <span className="teacher-info-inline">
                      <Calendar size={14} className="teacher-info-icon" />
                      <span>{joinedYear}</span>
                    </span>
                  </span>
                </div>
              )}

              {/* Experience (where already available) */}
              {experienceYears !== null && experienceYears >= 0 && (
                <div className="teacher-info-tile">
                  <span className="teacher-info-label">Experience</span>
                  <span className="teacher-info-value">
                    <span className="teacher-info-inline">
                      <Briefcase size={14} className="teacher-info-icon" />
                      <span>{experienceYears === 0 ? 'First Year' : `${experienceYears}+ Years`}</span>
                    </span>
                  </span>
                </div>
              )}

              {/* Institution */}
              <div className="teacher-info-tile">
                <span className="teacher-info-label">Institution</span>
                <span className="teacher-info-value">
                  <span className="teacher-info-inline">
                    <Building2 size={14} className="teacher-info-icon" />
                    <span>JPID Public School, Bahraich</span>
                  </span>
                </span>
              </div>
            </div>

            {/* Faculty Biography / Description (only if saved in database) */}
            {bio && (
              <div className="teacher-profile-bio-box">
                <span className="teacher-info-label">Faculty Biography / Description</span>
                <p className="teacher-profile-bio-text">{bio}</p>
              </div>
            )}
          </section>

          {/* Section 2: Contact Information & Portal Credentials */}
          <section className="teacher-profile-section">
            <div className="teacher-profile-section__header">
              <div className="teacher-profile-section__icon-badge teacher-profile-section__icon-badge--blue">
                <ShieldCheck size={18} />
              </div>
              <h3 className="teacher-profile-section__title">
                Contact Information &amp; Portal Credentials
              </h3>
            </div>

            <div className="teacher-info-grid">
              {email && (
                <div className="teacher-info-tile">
                  <span className="teacher-info-label">Registered Email (Portal Login ID)</span>
                  <span className="teacher-info-value">
                    <span className="teacher-info-inline">
                      <Mail size={15} className="teacher-info-icon teacher-info-icon--blue" />
                      <span className="teacher-info-text--email">{email}</span>
                    </span>
                  </span>
                </div>
              )}

              {phone && (
                <div className="teacher-info-tile">
                  <span className="teacher-info-label">Registered Mobile Number</span>
                  <span className="teacher-info-value">
                    <span className="teacher-info-inline">
                      <Phone size={15} className="teacher-info-icon teacher-info-icon--green" />
                      <span>{phone}</span>
                    </span>
                  </span>
                </div>
              )}

              <div className="teacher-info-tile">
                <span className="teacher-info-label">Security Credentials</span>
                <div className="teacher-info-action">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/teacher/change-password')}
                  >
                    <KeyRound size={14} />
                    <span>Change Password</span>
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

