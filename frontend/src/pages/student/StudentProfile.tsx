// ============================================
// JPID PUBLIC SCHOOL — Student Profile Page
// ============================================

import { useState, useRef, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  Trash2,
  Lock,
  User,
  Hash,
  BookOpen,
  Calendar,
  AlertCircle,
  CheckCircle2,
  X,
  Upload,
  Loader2,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { studentService } from '../../services/students/studentService';
import { Button } from '../../components/common/ui/Button';
import './StudentProfile.css';

export function StudentProfile() {
  const { t } = useTranslation();
  const { user, updateStudentRecord } = useAuth();
  const student = user?.studentRecord;

  // Photo state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase()
    : 'ST';

  // Trigger file dialog
  const handleSelectClick = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    fileInputRef.current?.click();
  };

  // File chosen
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Local validation
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setErrorMsg(t('student.photo.errorInvalidType'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg(t('student.photo.errorTooLarge'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objectUrl);
    setIsPreviewOpen(true);

    // Reset input so same file can be selected again if needed
    e.target.value = '';
  };

  // Confirm photo upload
  const handleConfirmUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setErrorMsg(null);

    const res = await studentService.uploadProfilePhoto(selectedFile);
    setIsUploading(false);

    if (res.success && res.profilePhotoUrl) {
      updateStudentRecord({ profilePhotoUrl: res.profilePhotoUrl });
      setSuccessMsg(t('student.profile.photoUpdated'));
      closePreviewModal();
    } else {
      setErrorMsg(res.error ? t(res.error) : t('student.photo.errorGeneric'));
      closePreviewModal();
    }
  };

  // Close preview modal
  const closePreviewModal = () => {
    if (previewUrl && selectedFile) {
      URL.revokeObjectURL(previewUrl);
    }
    setIsPreviewOpen(false);
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  // Remove photo
  const handleRemovePhoto = async () => {
    if (!window.confirm(t('student.profile.removePhotoConfirm'))) return;

    setIsUploading(true);
    setErrorMsg(null);

    const res = await studentService.removeProfilePhoto();
    setIsUploading(false);

    if (res.success) {
      updateStudentRecord({ profilePhotoUrl: null });
      setSuccessMsg(t('student.profile.photoRemoved'));
    } else {
      setErrorMsg(res.error ? t(res.error) : t('student.photo.errorGeneric'));
    }
  };

  return (
    <div className="student-profile page-container">
      {/* Header */}
      <header className="student-profile__header">
        <h1 className="student-profile__title">{t('student.profile.title')}</h1>
        <p className="student-profile__subtitle">{t('student.profile.subtitle')}</p>
      </header>

      {/* Notifications */}
      {successMsg && (
        <div className="student-profile__alert student-profile__alert--success" role="alert">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="student-profile__alert student-profile__alert--error" role="alert">
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="student-profile__layout">
        {/* Left Column: Photo Card */}
        <aside className="student-profile__photo-card">
          <h2 className="student-profile__card-title">
            <Camera size={18} />
            {t('student.profile.profilePhoto')}
          </h2>

          <div className="student-profile__avatar-container">
            {student?.profilePhotoUrl ? (
              <img
                src={student.profilePhotoUrl}
                alt={user?.name}
                className="student-profile__avatar-img"
              />
            ) : (
              <div className="student-profile__avatar-fallback">{initials}</div>
            )}
          </div>

          <p className="student-profile__photo-note">
            JPG or PNG format. Maximum file size 5MB.
          </p>

          <div className="student-profile__photo-actions">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/jpeg,image/png,image/jpg"
              style={{ display: 'none' }}
              aria-label="Upload profile photo"
            />

            <Button
              variant="accent"
              size="md"
              fullWidth
              onClick={handleSelectClick}
              disabled={isUploading}
            >
              <Upload size={16} />
              {student?.profilePhotoUrl
                ? t('student.profile.changePhoto')
                : t('student.profile.uploadPhoto')}
            </Button>

            {student?.profilePhotoUrl && (
              <Button
                variant="outline"
                size="md"
                fullWidth
                onClick={handleRemovePhoto}
                disabled={isUploading}
              >
                <Trash2 size={16} />
                {t('student.profile.removePhoto')}
              </Button>
            )}
          </div>
        </aside>

        {/* Right Column: Read-only Student Info */}
        <main className="student-profile__info-card">
          <div className="student-profile__card-header">
            <h2 className="student-profile__card-title">
              <GraduationCap size={20} />
              {t('student.profile.studentInfo')}
            </h2>
            <span className="student-profile__managed-badge">
              <Lock size={13} />
              Read-Only
            </span>
          </div>

          {/* Managed by school alert banner */}
          <div className="student-profile__school-notice">
            <Lock size={16} className="student-profile__notice-icon" />
            <span>{t('student.profile.schoolManaged')}</span>
          </div>

          {/* Info Grid */}
          <div className="student-profile__info-grid">
            <div className="profile-field">
              <div className="profile-field__icon">
                <User size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.fullName')}</span>
                <span className="profile-field__value">{student?.name || user?.name}</span>
              </div>
            </div>

            <div className="profile-field">
              <div className="profile-field__icon">
                <Hash size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.admissionId')}</span>
                <span className="profile-field__value">{student?.admissionId || '—'}</span>
              </div>
            </div>

            <div className="profile-field">
              <div className="profile-field__icon">
                <Hash size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.admissionNo')}</span>
                <span className="profile-field__value">{student?.admissionNumber ?? '—'}</span>
              </div>
            </div>

            <div className="profile-field">
              <div className="profile-field__icon">
                <BookOpen size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.class')}</span>
                <span className="profile-field__value">{student?.class || '—'}</span>
              </div>
            </div>

            <div className="profile-field">
              <div className="profile-field__icon">
                <BookOpen size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.section')}</span>
                <span className="profile-field__value">{student?.section || '—'}</span>
              </div>
            </div>

            <div className="profile-field">
              <div className="profile-field__icon">
                <Hash size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.rollNumber')}</span>
                <span className="profile-field__value">{student?.rollNumber ?? '—'}</span>
              </div>
            </div>

            <div className="profile-field">
              <div className="profile-field__icon">
                <Calendar size={16} />
              </div>
              <div className="profile-field__content">
                <span className="profile-field__label">{t('student.profile.academicSession')}</span>
                <span className="profile-field__value">{student?.academicSession || '2026–27'}</span>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Photo Preview Confirmation Modal */}
      {isPreviewOpen && previewUrl && (
        <div className="modal-backdrop" onClick={closePreviewModal} aria-hidden="true">
          <div
            className="photo-preview-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="photo-preview-title"
          >
            <div className="photo-preview-modal__header">
              <h3 id="photo-preview-title" className="photo-preview-modal__title">
                {t('student.profile.previewTitle')}
              </h3>
              <button
                className="photo-preview-modal__close"
                onClick={closePreviewModal}
                type="button"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="photo-preview-modal__body">
              <img
                src={previewUrl}
                alt="Photo preview"
                className="photo-preview-modal__img"
              />
            </div>

            <div className="photo-preview-modal__footer">
              <Button variant="ghost" size="md" onClick={closePreviewModal} disabled={isUploading}>
                {t('common.cancel')}
              </Button>
              <Button variant="accent" size="md" onClick={handleConfirmUpload} disabled={isUploading}>
                {isUploading ? (
                  <Loader2 size={16} className="spinner" />
                ) : (
                  <Upload size={16} />
                )}
                <span>{isUploading ? t('student.profile.uploading') : t('student.profile.confirmUpload')}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
