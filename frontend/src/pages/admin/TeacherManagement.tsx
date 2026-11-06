// ============================================
// JPID PUBLIC SCHOOL — Admin Teacher Management
// ============================================
// Protected page: Admin only.
// Full CRUD interface to add, edit, toggle active status,
// upload photos, and delete teacher records.
// ============================================

import { useState, useEffect, useRef, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import {
  UserPlus,
  Edit2,
  Trash2,
  Upload,
  CheckCircle,
  XCircle,
  Search,
  ShieldAlert,
  X,
  Sparkles,
  RefreshCw,
  Image as ImageIcon,
  KeyRound,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  Check,
} from 'lucide-react';
import type { Teacher } from '../../types';
import {
  getAllTeachersAdmin,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  uploadTeacherPhoto,
  provisionTeacherAccount,
  resetTeacherPassword,
  type TeacherFormData,
} from '../../services/teachers/teacherService';
import { Button } from '../../components/common/ui/Button';
import { AuthContext } from '../../contexts/AuthProvider';
import './TeacherManagement.css';

export function TeacherManagement() {
  const { t } = useTranslation();
  const { openLoginModal } = useContext(AuthContext);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [deleteConfirmTeacher, setDeleteConfirmTeacher] = useState<Teacher | null>(null);
  const [photoModalTeacher, setPhotoModalTeacher] = useState<Teacher | null>(null);
  const [resetConfirmTeacher, setResetConfirmTeacher] = useState<Teacher | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Form states
  const [formData, setFormData] = useState<TeacherFormData>({
    name: '',
    designation: '',
    qualification: '',
    subject: '',
    contactEmail: '',
    contactPhone: '',
    joinedYear: new Date().getFullYear(),
    bio: '',
    isActive: true,
  });

  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchTeachers = async () => {
    try {
      setLoading(true);
      setFetchError(null);
      const data = await getAllTeachersAdmin();
      setTeachers(data);
    } catch (err: any) {
      console.error('Failed to load teachers:', err);
      setFetchError(err.message || 'Failed to load teachers for administration.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  const handleOpenAddModal = () => {
    setEditingTeacher(null);
    setFormData({
      name: '',
      designation: 'Teacher',
      qualification: '',
      subject: '',
      contactEmail: '',
      contactPhone: '',
      joinedYear: new Date().getFullYear(),
      bio: '',
      isActive: true,
    });
    setFormError(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setFormData({
      name: teacher.name,
      designation: teacher.designation,
      qualification: teacher.qualification,
      subject: teacher.subject,
      contactEmail: teacher.contactEmail || '',
      contactPhone: teacher.contactPhone || '',
      joinedYear: teacher.joinedYear || new Date().getFullYear(),
      bio: teacher.bio || '',
      isActive: teacher.isActive,
    });
    setFormError(null);
    setIsFormModalOpen(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    // 1. Mandatory base fields
    if (!formData.name.trim() || !formData.subject.trim() || !formData.qualification.trim()) {
      setFormError(t('admin.teachers.validationError'));
      return;
    }

    const email = formData.contactEmail?.trim().toLowerCase();
    const phone = formData.contactPhone?.trim();
    const phoneDigits = (phone || '').replace(/\D/g, '');

    // 2. Email & mobile validation
    if (!editingTeacher) {
      // Mandatory for new teacher registration
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFormError('A valid email address is mandatory for creating a new teacher account.');
        return;
      }
      if (!phone || phoneDigits.length < 10) {
        setFormError('A valid 10-digit mobile number is mandatory (used as initial login password).');
        return;
      }
    } else {
      // For editing: validate format if provided
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFormError('Please enter a valid email address format.');
        return;
      }
      if (phone && phoneDigits.length < 10) {
        setFormError('Mobile number must be at least 10 digits.');
        return;
      }
    }

    // 3. Email uniqueness validation against other teachers
    if (email) {
      const emailConflict = teachers.find(
        (t) => t.contactEmail?.toLowerCase() === email && (!editingTeacher || t.id !== editingTeacher.id)
      );
      if (emailConflict) {
        setFormError(`A teacher with email "${email}" already exists (${emailConflict.name}).`);
        return;
      }
    }

    try {
      setFormSubmitting(true);
      setFormError(null);

      if (editingTeacher) {
        const res = await updateTeacher(editingTeacher.id, formData);
        if (!res.success) throw new Error(res.error);
        setNotification({
          type: 'success',
          message: `Teacher record for "${formData.name}" updated successfully.`,
        });
      } else {
        const res = await createTeacher(formData);
        if (!res.success) throw new Error(res.error);
        setNotification({
          type: 'success',
          message: `Teacher "${formData.name}" added successfully! Portal account created (Login ID: ${email}, Password: ${phone}).`,
        });
      }

      setIsFormModalOpen(false);
      fetchTeachers();
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleProvisionAccount = async (teacher: Teacher) => {
    try {
      setFormSubmitting(true);
      const res = await provisionTeacherAccount(teacher.id);
      if (res.success) {
        setNotification({
          type: 'success',
          message: `Login account created for ${teacher.name}! Email ID: ${teacher.contactEmail}, Initial password: ${teacher.contactPhone}`,
        });
        fetchTeachers();
      } else {
        setNotification({
          type: 'error',
          message: res.error || 'Failed to activate teacher login account.',
        });
      }
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Error creating account.',
      });
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetConfirmTeacher) return;
    try {
      setFormSubmitting(true);
      const res = await resetTeacherPassword(resetConfirmTeacher.id);
      if (res.success) {
        setNotification({
          type: 'success',
          message: res.message || `Password reset to registered mobile (${resetConfirmTeacher.contactPhone}) for ${resetConfirmTeacher.name}.`,
        });
        setResetConfirmTeacher(null);
      } else {
        setNotification({
          type: 'error',
          message: res.error || 'Failed to reset teacher password.',
        });
      }
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Error resetting password.',
      });
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleToggleStatus = async (teacher: Teacher) => {
    try {
      await updateTeacher(teacher.id, { isActive: !teacher.isActive });
      fetchTeachers();
    } catch (err) {
      console.error('Failed to toggle active status:', err);
    }
  };

  const handleDeleteTeacher = async () => {
    if (!deleteConfirmTeacher) return;
    try {
      setFormSubmitting(true);
      await deleteTeacher(deleteConfirmTeacher.id);
      setDeleteConfirmTeacher(null);
      fetchTeachers();
    } catch (err) {
      console.error('Failed to delete teacher:', err);
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setFilePreview(URL.createObjectURL(file));
    }
  };

  const handleUploadPhoto = async () => {
    if (!photoModalTeacher || !selectedFile) return;

    try {
      setFormSubmitting(true);
      const res = await uploadTeacherPhoto(photoModalTeacher.id, selectedFile);
      if (!res.success) {
        alert(res.error || 'Upload failed');
      } else {
        setPhotoModalTeacher(null);
        setSelectedFile(null);
        setFilePreview(null);
        fetchTeachers();
      }
    } catch (err) {
      alert('Photo upload failed');
    } finally {
      setFormSubmitting(false);
    }
  };

  const filteredTeachers = teachers.filter(
    (t) =>
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.designation.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="admin-teachers">
      {/* Header */}
      <div className="admin-teachers__header">
        <div>
          <div className="admin-teachers__badge">
            <Sparkles size={14} />
            <span>Admin Control Panel</span>
          </div>
          <h1 className="admin-teachers__title">{t('admin.teachers.title')}</h1>
          <p className="admin-teachers__subtitle">{t('admin.teachers.subtitle')}</p>
        </div>

        <Button variant="accent" size="md" onClick={handleOpenAddModal}>
          <UserPlus size={18} />
          <span>{t('admin.teachers.addBtn')}</span>
        </Button>
      </div>

      {/* Toolbar */}
      <div className="admin-teachers__toolbar">
        <div className="admin-teachers__search">
          <Search size={18} className="admin-teachers__search-icon" />
          <input
            type="text"
            className="admin-teachers__search-input"
            placeholder={t('teachers.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="admin-teachers__count">
          Total: <strong>{teachers.length}</strong> teachers ({teachers.filter((t) => t.isActive).length} active)
        </div>
      </div>

      {/* Action Notification Banner */}
      {notification && (
        <div
          className={`admin-teachers__notification admin-teachers__notification--${notification.type}`}
          role="alert"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {notification.type === 'success' ? <Check size={18} /> : <AlertCircle size={18} />}
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
            aria-label="Dismiss message"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Main Table */}
      {loading ? (
        <div className="admin-teachers__loading">
          <RefreshCw size={28} className="spin" />
          <p>{t('common.loading')}</p>
        </div>
      ) : fetchError ? (
        <div className="admin-teachers__error-box">
          <ShieldAlert size={32} className="admin-teachers__error-icon" />
          <div className="admin-teachers__error-text">
            <strong>Unable to Load Teachers</strong>
            <p>{fetchError}</p>
          </div>
          {fetchError.toLowerCase().includes('session') ||
          fetchError.toLowerCase().includes('log in') ||
          fetchError.toLowerCase().includes('unauthorized') ||
          fetchError.toLowerCase().includes('expired') ||
          fetchError.toLowerCase().includes('revoked') ? (
            <Button variant="accent" size="sm" onClick={() => openLoginModal('/admin/teachers')}>
              Log In Again
            </Button>
          ) : (
            <Button variant="accent" size="sm" onClick={fetchTeachers}>
              <RefreshCw size={14} /> Retry
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="admin-teachers__table-wrap">
            <table className="admin-teachers__table">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Subject</th>
                  <th>Qualification</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTeachers.map((teacher) => {
                  const initials = teacher.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .substring(0, 2);

                  return (
                    <tr key={teacher.id} className={!teacher.isActive ? 'tr--inactive' : ''}>
                      <td>
                        <div className="admin-teachers__avatar-cell">
                          {teacher.photoUrl ? (
                            <img src={teacher.photoUrl} alt={teacher.name} className="admin-teachers__avatar" />
                          ) : (
                            <div className="admin-teachers__initials">{initials}</div>
                          )}
                          <button
                            className="admin-teachers__photo-btn"
                            title="Upload / Change Photo"
                            onClick={() => {
                              setPhotoModalTeacher(teacher);
                              setSelectedFile(null);
                              setFilePreview(null);
                            }}
                          >
                            <Upload size={12} />
                          </button>
                        </div>
                      </td>
                      <td>
                        <strong className="admin-teachers__name">{teacher.name}</strong>
                      </td>
                      <td>{teacher.designation}</td>
                      <td>
                        <span className="admin-teachers__subject-pill">{teacher.subject}</span>
                      </td>
                      <td>{teacher.qualification}</td>
                      <td>
                        <div className="admin-teachers__contact-cell">
                          {teacher.contactEmail ? (
                            <span className="admin-teachers__contact-email">{teacher.contactEmail}</span>
                          ) : (
                            <span className="admin-teachers__contact-missing">No Email</span>
                          )}
                          {teacher.contactPhone ? (
                            <span>{teacher.contactPhone}</span>
                          ) : (
                            <span className="admin-teachers__contact-missing">No Mobile</span>
                          )}
                          {teacher.accountStatus === 'invalid_mapping' || (teacher.userId && teacher.isAccountVerified === false) ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                              <span
                                className="admin-teachers__badge-missing"
                                style={{
                                  background: 'hsla(0, 84%, 60%, 0.15)',
                                  color: '#ef4444',
                                  border: '1px solid hsla(0, 84%, 60%, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                                title={teacher.accountWarning || 'Account mapping is unverified or invalid. Please re-provision.'}
                              >
                                <AlertCircle size={12} />
                                <span>Invalid Account Link</span>
                              </span>
                              <span style={{ fontSize: '0.75rem', color: '#ef4444' }}>
                                Needs re-provisioning
                              </span>
                              {teacher.contactEmail && teacher.contactPhone && teacher.contactPhone.replace(/\D/g, '').length >= 10 && (
                                <button
                                  type="button"
                                  className="admin-teachers__badge-activate"
                                  onClick={() => handleProvisionAccount(teacher)}
                                  title="Re-provision teacher portal login account"
                                  disabled={formSubmitting}
                                >
                                  <UserCheck size={12} />
                                  <span>Re-provision</span>
                                </button>
                              )}
                            </div>
                          ) : teacher.userId && teacher.isAccountVerified !== false ? (
                            <span className="admin-teachers__badge-active" title="Portal login account provisioned and active">
                              <ShieldCheck size={12} />
                              <span>Login Active</span>
                            </span>
                          ) : teacher.contactEmail && teacher.contactPhone && teacher.contactPhone.replace(/\D/g, '').length >= 10 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                              <button
                                type="button"
                                className="admin-teachers__badge-activate"
                                onClick={() => handleProvisionAccount(teacher)}
                                title="Create and link teacher portal login account"
                                disabled={formSubmitting}
                              >
                                <UserCheck size={12} />
                                <span>Activate Login</span>
                              </button>
                              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                Account needs provisioning
                              </span>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
                              <span className="admin-teachers__badge-missing" title="Add email and mobile to enable portal login">
                                No Login Account
                              </span>
                              <span style={{ fontSize: '0.75rem', color: '#d97706' }}>
                                Add email &amp; phone to provision
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`admin-teachers__status-btn ${
                            teacher.isActive
                              ? 'admin-teachers__status-btn--active'
                              : 'admin-teachers__status-btn--inactive'
                          }`}
                          onClick={() => handleToggleStatus(teacher)}
                          title="Click to toggle active status"
                        >
                          {teacher.isActive ? (
                            <>
                              <CheckCircle size={14} /> Active
                            </>
                          ) : (
                            <>
                              <XCircle size={14} /> Inactive
                            </>
                          )}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="admin-teachers__actions">
                          {teacher.userId && teacher.isAccountVerified !== false && teacher.accountStatus !== 'invalid_mapping' && (
                            <button
                              className="admin-teachers__action-btn admin-teachers__action-btn--reset"
                              onClick={() => setResetConfirmTeacher(teacher)}
                              title="Reset password to registered mobile"
                            >
                              <KeyRound size={16} />
                            </button>
                          )}
                          <button
                            className="admin-teachers__action-btn admin-teachers__action-btn--edit"
                            onClick={() => handleOpenEditModal(teacher)}
                            title="Edit details"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            className="admin-teachers__action-btn admin-teachers__action-btn--delete"
                            onClick={() => setDeleteConfirmTeacher(teacher)}
                            title="Delete teacher"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View (<= 768px) */}
          <div className="admin-teachers__mobile-list">
            {filteredTeachers.map((teacher) => {
              const initials = teacher.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .substring(0, 2);

              return (
                <div
                  key={teacher.id}
                  className={`admin-teacher-card ${!teacher.isActive ? 'admin-teacher-card--inactive' : ''}`}
                >
                  <div className="admin-teacher-card__header">
                    <div className="admin-teachers__avatar-cell">
                      {teacher.photoUrl ? (
                        <img src={teacher.photoUrl} alt={teacher.name} className="admin-teachers__avatar" />
                      ) : (
                        <div className="admin-teachers__initials">{initials}</div>
                      )}
                      <button
                        className="admin-teachers__photo-btn"
                        title="Upload / Change Photo"
                        onClick={() => {
                          setPhotoModalTeacher(teacher);
                          setSelectedFile(null);
                          setFilePreview(null);
                        }}
                      >
                        <Upload size={12} />
                      </button>
                    </div>

                    <div className="admin-teacher-card__identity">
                      <strong className="admin-teacher-card__name">{teacher.name}</strong>
                      <div className="admin-teacher-card__designation-line">
                        <span>{teacher.designation}</span>
                        {teacher.qualification && (
                          <span className="admin-teacher-card__qualification"> • {teacher.qualification}</span>
                        )}
                      </div>
                      <div style={{ marginTop: '4px' }}>
                        <span className="admin-teachers__subject-pill">{teacher.subject}</span>
                      </div>
                    </div>

                    <div className="admin-teacher-card__status-btn-wrap">
                      <button
                        type="button"
                        className={`admin-teachers__status-btn ${
                          teacher.isActive
                            ? 'admin-teachers__status-btn--active'
                            : 'admin-teachers__status-btn--inactive'
                        }`}
                        onClick={() => handleToggleStatus(teacher)}
                        title="Click to toggle active status"
                      >
                        {teacher.isActive ? (
                          <>
                            <CheckCircle size={13} /> Active
                          </>
                        ) : (
                          <>
                            <XCircle size={13} /> Inactive
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="admin-teacher-card__details">
                    <div className="admin-teacher-card__detail-row">
                      <span className="admin-teacher-card__detail-label">Email</span>
                      {teacher.contactEmail ? (
                        <span className="admin-teachers__contact-email">{teacher.contactEmail}</span>
                      ) : (
                        <span className="admin-teachers__contact-missing">No Email</span>
                      )}
                    </div>
                    <div className="admin-teacher-card__detail-row">
                      <span className="admin-teacher-card__detail-label">Phone</span>
                      {teacher.contactPhone ? (
                        <span className="admin-teacher-card__contact-phone">{teacher.contactPhone}</span>
                      ) : (
                        <span className="admin-teachers__contact-missing">No Mobile</span>
                      )}
                    </div>
                    <div className="admin-teacher-card__account-section">
                      {teacher.accountStatus === 'invalid_mapping' || (teacher.userId && teacher.isAccountVerified === false) ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                          <span
                            className="admin-teachers__badge-missing"
                            style={{
                              background: 'hsla(0, 84%, 60%, 0.15)',
                              color: '#ef4444',
                              border: '1px solid hsla(0, 84%, 60%, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title={teacher.accountWarning || 'Account mapping is unverified or invalid. Please re-provision.'}
                          >
                            <AlertCircle size={12} />
                            <span>Invalid Account Link</span>
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#ef4444' }}>
                            Needs re-provisioning
                          </span>
                          {teacher.contactEmail && teacher.contactPhone && teacher.contactPhone.replace(/\D/g, '').length >= 10 && (
                            <button
                              type="button"
                              className="admin-teachers__badge-activate"
                              onClick={() => handleProvisionAccount(teacher)}
                              title="Re-provision teacher portal login account"
                              disabled={formSubmitting}
                            >
                              <UserCheck size={12} />
                              <span>Re-provision</span>
                            </button>
                          )}
                        </div>
                      ) : teacher.userId && teacher.isAccountVerified !== false ? (
                        <span className="admin-teachers__badge-active" title="Portal login account provisioned and active">
                          <ShieldCheck size={12} />
                          <span>Login Active</span>
                        </span>
                      ) : teacher.contactEmail && teacher.contactPhone && teacher.contactPhone.replace(/\D/g, '').length >= 10 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                          <button
                            type="button"
                            className="admin-teachers__badge-activate"
                            onClick={() => handleProvisionAccount(teacher)}
                            title="Create and link teacher portal login account"
                            disabled={formSubmitting}
                          >
                            <UserCheck size={12} />
                            <span>Activate Login</span>
                          </button>
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                            Account needs provisioning
                          </span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
                          <span className="admin-teachers__badge-missing" title="Add email and mobile to enable portal login">
                            No Login Account
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#d97706' }}>
                            Add email &amp; phone to provision
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="admin-teacher-card__actions">
                    {teacher.userId && teacher.isAccountVerified !== false && teacher.accountStatus !== 'invalid_mapping' && (
                      <button
                        className="admin-teachers__action-btn admin-teachers__action-btn--reset"
                        onClick={() => setResetConfirmTeacher(teacher)}
                        title="Reset password to registered mobile"
                      >
                        <KeyRound size={15} />
                        <span>Reset Password</span>
                      </button>
                    )}
                    <button
                      className="admin-teachers__action-btn admin-teachers__action-btn--edit"
                      onClick={() => handleOpenEditModal(teacher)}
                      title="Edit details"
                    >
                      <Edit2 size={15} />
                      <span>Edit</span>
                    </button>
                    <button
                      className="admin-teachers__action-btn admin-teachers__action-btn--delete"
                      onClick={() => setDeleteConfirmTeacher(teacher)}
                      title="Delete teacher"
                    >
                      <Trash2 size={15} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal: Add / Edit Teacher */}
      {isFormModalOpen && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <div className="admin-modal__header">
              <h2>{editingTeacher ? t('admin.teachers.editTitle') : t('admin.teachers.addTitle')}</h2>
              <button className="admin-modal__close" onClick={() => setIsFormModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="admin-modal__form">
              {formError && <div className="admin-modal__error">{formError}</div>}

              <div className="admin-form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Shri Ramesh Kumar"
                />
              </div>

              <div className="admin-form-row">
                <div className="admin-form-group">
                  <label>Designation *</label>
                  <input
                    type="text"
                    required
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    placeholder="e.g. Senior Teacher"
                  />
                </div>

                <div className="admin-form-group">
                  <label>Subject *</label>
                  <input
                    type="text"
                    required
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="e.g. Mathematics"
                  />
                </div>
              </div>

              <div className="admin-form-row">
                <div className="admin-form-group">
                  <label>Qualification *</label>
                  <input
                    type="text"
                    required
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    placeholder="e.g. M.Sc., B.Ed."
                  />
                </div>

                <div className="admin-form-group">
                  <label>Joining Year</label>
                  <input
                    type="number"
                    value={formData.joinedYear}
                    onChange={(e) => setFormData({ ...formData, joinedYear: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="admin-form-row">
                <div className="admin-form-group">
                  <label>Email Address {!editingTeacher && '*'}</label>
                  <input
                    type="email"
                    required={!editingTeacher}
                    value={formData.contactEmail}
                    onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                    placeholder="email@jpidschool.edu.in"
                  />
                  <span className="admin-form-hint">
                    {editingTeacher
                      ? 'Teacher portal Login ID. Enter valid email to enable portal login.'
                      : 'Mandatory: Used as the portal Login ID. Must be a unique email.'}
                  </span>
                </div>

                <div className="admin-form-group">
                  <label>Contact Phone / Mobile {!editingTeacher && '*'}</label>
                  <input
                    type="tel"
                    required={!editingTeacher}
                    value={formData.contactPhone}
                    onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                    placeholder="9839400000"
                  />
                  <span className="admin-form-hint">
                    {editingTeacher
                      ? 'Registered 10-digit mobile number. Serves as initial password.'
                      : 'Mandatory: Serves as initial login password (min 10 digits).'}
                  </span>
                </div>
              </div>

              <div className="admin-form-group">
                <label>Biography / Description</label>
                <textarea
                  rows={3}
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  placeholder="Brief profile note..."
                />
              </div>

              <div className="admin-modal__actions">
                <Button type="button" variant="outline" onClick={() => setIsFormModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="accent" disabled={formSubmitting}>
                  {formSubmitting ? 'Saving...' : 'Save Teacher'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {deleteConfirmTeacher && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal--sm">
            <div className="admin-modal__header">
              <h2 style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldAlert size={20} />
                Delete Teacher Record
              </h2>
              <button className="admin-modal__close" onClick={() => setDeleteConfirmTeacher(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="admin-modal__body">
              <p>
                Are you sure you want to delete <strong>{deleteConfirmTeacher.name}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="admin-modal__actions">
              <Button variant="outline" onClick={() => setDeleteConfirmTeacher(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                className="admin-btn-danger"
                onClick={handleDeleteTeacher}
                disabled={formSubmitting}
              >
                {formSubmitting ? 'Deleting...' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reset Password Confirmation */}
      {resetConfirmTeacher && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal--sm">
            <div className="admin-modal__header">
              <h2 style={{ color: '#d97706', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <KeyRound size={20} />
                Reset Teacher Password
              </h2>
              <button className="admin-modal__close" onClick={() => setResetConfirmTeacher(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="admin-modal__body">
              <p style={{ marginBottom: '12px' }}>
                Reset portal login password for <strong>{resetConfirmTeacher.name}</strong>?
              </p>
              <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
                Their password will be reset to their registered mobile number (<strong>{resetConfirmTeacher.contactPhone || 'N/A'}</strong>). The teacher will be required to choose a new password upon their next login.
              </p>
            </div>
            <div className="admin-modal__actions">
              <Button variant="outline" onClick={() => setResetConfirmTeacher(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                onClick={handleResetPassword}
                disabled={formSubmitting || !resetConfirmTeacher.contactPhone}
              >
                {formSubmitting ? 'Resetting...' : 'Confirm Reset Password'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Photo Upload */}
      {photoModalTeacher && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal--sm">
            <div className="admin-modal__header">
              <h2>Upload Teacher Photo</h2>
              <button className="admin-modal__close" onClick={() => setPhotoModalTeacher(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="admin-modal__body">
              <p style={{ marginBottom: '16px' }}>
                Target Teacher: <strong>{photoModalTeacher.name}</strong>
              </p>

              <div
                className="admin-photo-dropzone"
                onClick={() => fileInputRef.current?.click()}
              >
                {filePreview ? (
                  <img src={filePreview} alt="Preview" className="admin-photo-preview" />
                ) : photoModalTeacher.photoUrl ? (
                  <img src={photoModalTeacher.photoUrl} alt="Current" className="admin-photo-preview" />
                ) : (
                  <div className="admin-photo-placeholder">
                    <ImageIcon size={32} />
                    <span>Click to select JPG or PNG photo</span>
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
            </div>
            <div className="admin-modal__actions">
              <Button variant="outline" onClick={() => setPhotoModalTeacher(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                disabled={!selectedFile || formSubmitting}
                onClick={handleUploadPhoto}
              >
                {formSubmitting ? 'Uploading...' : 'Save Photo'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
