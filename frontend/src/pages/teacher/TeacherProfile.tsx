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
  User,
  Mail,
  Phone,
  BookOpen,
  GraduationCap,
  Calendar,
  ShieldCheck,
  KeyRound,
  FileText,
  Sparkles,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { teacherService } from '../../services/teachers/teacherService';
import { Button } from '../../components/common/ui/Button';
import type { Teacher } from '../../types';
import './TeacherPages.css';

export function TeacherProfile() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profile, setProfile] = useState<Teacher | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      try {
        setLoading(true);
        const data = await teacherService.getMyTeacherProfile();
        if (mounted && data) {
          setProfile(data);
        }
      } catch (err) {
        console.warn('Could not fetch server profile, using session record:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadProfile();
    return () => {
      mounted = false;
    };
  }, []);

  // Fallback to auth context teacherRecord if API is loading or in development
  const teacher = profile || (user?.teacherRecord as any);

  const name = teacher?.name || user?.name || 'Faculty Member';
  const designation = teacher?.designation || 'Teacher';
  const qualification = teacher?.qualification || 'Graduate, B.Ed.';
  const subject = teacher?.subject || 'Academics';
  const email = teacher?.contactEmail || user?.email || 'N/A';
  const phone = teacher?.contactPhone || user?.phone || 'N/A';
  const joinedYear = teacher?.joinedYear || 2020;
  const bio = teacher?.bio || 'Dedicated educator serving at JPID Public School.';
  const photoUrl = teacher?.photoUrl || null;

  const initials = name
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="teacher-page page-container">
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

      {/* Main Grid */}
      <div className="teacher-profile-grid">
        {/* Left Column: Avatar & Summary Card */}
        <aside className="teacher-profile-sidebar">
          <div className="teacher-profile-avatar">
            {photoUrl ? (
              <img src={photoUrl} alt={name} />
            ) : (
              <span>{initials}</span>
            )}
          </div>

          <h2 className="teacher-profile-name">{name}</h2>
          <div className="teacher-profile-designation">{designation}</div>

          <div className="teacher-profile-badge">
            <CheckCircle2 size={14} />
            <span>Active Faculty</span>
          </div>

          <div style={{ width: '100%', borderTop: '1px solid var(--color-border)', paddingTop: '16px', marginTop: 'auto' }}>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Portal Account Status
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#16a34a', fontWeight: 600, fontSize: '0.875rem' }}>
              <ShieldCheck size={16} />
              <span>Verified & Active</span>
            </div>
          </div>
        </aside>

        {/* Right Column: Detailed Sections */}
        <main className="teacher-profile-details">
          {/* Section 1: Academic & Faculty Information */}
          <div className="teacher-profile-section">
            <h3 className="teacher-profile-section__title">
              <GraduationCap size={20} />
              <span>Academic & Designation Details</span>
            </h3>

            <div className="teacher-info-grid">
              <div className="teacher-info-item">
                <span className="teacher-info-label">Full Name</span>
                <span className="teacher-info-value">{name}</span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Designation</span>
                <span className="teacher-info-value">{designation}</span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Assigned Subject</span>
                <span className="teacher-info-value">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <BookOpen size={14} color="var(--color-secondary)" />
                    {subject}
                  </span>
                </span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Educational Qualification</span>
                <span className="teacher-info-value">{qualification}</span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Teaching Since</span>
                <span className="teacher-info-value">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={14} color="var(--color-secondary)" />
                    {joinedYear} ({new Date().getFullYear() - joinedYear}+ years exp)
                  </span>
                </span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Institution</span>
                <span className="teacher-info-value">JPID Public School, Bahraich</span>
              </div>
            </div>

            {bio && (
              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--color-border)' }}>
                <span className="teacher-info-label">Faculty Biography / Description</span>
                <p style={{ marginTop: '6px', fontSize: '0.9375rem', lineHeight: 1.6, color: 'var(--color-text-main)' }}>
                  {bio}
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Contact & Portal Credentials */}
          <div className="teacher-profile-section">
            <h3 className="teacher-profile-section__title">
              <ShieldCheck size={20} />
              <span>Contact Information & Portal Credentials</span>
            </h3>

            <div className="teacher-info-grid">
              <div className="teacher-info-item">
                <span className="teacher-info-label">Registered Email (Portal Login ID)</span>
                <span className="teacher-info-value" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Mail size={15} color="#0284c7" />
                  <strong>{email}</strong>
                </span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Registered Mobile Number</span>
                <span className="teacher-info-value" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Phone size={15} color="#16a34a" />
                  <strong>{phone}</strong>
                </span>
              </div>

              <div className="teacher-info-item">
                <span className="teacher-info-label">Security Credentials</span>
                <span className="teacher-info-value">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/teacher/change-password')}
                  >
                    <KeyRound size={14} />
                    <span>Change Password</span>
                  </Button>
                </span>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

