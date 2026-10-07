// ============================================
// JPID PUBLIC SCHOOL — Complaint Submission Page
// ============================================

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MessageSquareWarning,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  CheckCircle,
  HelpCircle,
  ShieldCheck,
  RefreshCw,
  FileText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { ComplaintService } from '../../../services/complaints/complaintService';
import type { ComplaintRecord } from '../../../types';
import './ComplaintPage.css';

export function ComplaintPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  // Form State
  const [studentName, setStudentName] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [parentName, setParentName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [description, setDescription] = useState('');

  // Status flags
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedComplaint, setSubmittedComplaint] = useState<ComplaintRecord | null>(null);

  // Student's own past complaints
  const [myComplaints, setMyComplaints] = useState<ComplaintRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [expandedComplaintId, setExpandedComplaintId] = useState<string | null>(null);

  // Auto-fill student profile from DB / Auth context
  useEffect(() => {
    let isMounted = true;

    async function loadStudentData() {
      // 1. Initial quick fill from auth context
      if (user?.studentRecord) {
        setStudentName(user.studentRecord.name || '');
        setAdmissionNumber(String(user.studentRecord.admissionNumber || ''));
        if (user.studentRecord.parentName) {
          setParentName(user.studentRecord.parentName);
        }
        if (user.studentRecord.mobileNumber) {
          setMobileNumber(user.studentRecord.mobileNumber);
        }
      } else if (user?.name) {
        setStudentName(user.name);
      }

      // 2. Fetch authoritative database profile from backend API
      try {
        const dbProfile = await ComplaintService.getStudentProfile();
        if (isMounted && dbProfile) {
          if (dbProfile.student_name) setStudentName(dbProfile.student_name);
          if (dbProfile.admission_number) setAdmissionNumber(dbProfile.admission_number);
          if (dbProfile.parent_name) setParentName(dbProfile.parent_name);
          if (dbProfile.mobile_number) setMobileNumber(dbProfile.mobile_number);
          setProfileLoaded(true);
        }
      } catch (err) {
        console.warn('Could not load student profile from backend:', err);
      }
    }

    loadStudentData();
    loadMyComplaints();

    return () => {
      isMounted = false;
    };
  }, [user]);

  const loadMyComplaints = async () => {
    try {
      setLoadingHistory(true);
      const list = await ComplaintService.getMyComplaints();
      setMyComplaints(list);
    } catch (err) {
      console.warn('Failed to load past complaints:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const isStudent = user?.role === 'student';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    const cleanStudentName = studentName.trim();
    const cleanAdmissionNo = admissionNumber.trim();
    const cleanParentName = parentName.trim();
    const cleanMobile = mobileNumber.trim().replace(/\D/g, '');
    const cleanDescription = description.trim();

    if (!cleanStudentName) {
      setErrorMessage(t('complaints.error.studentName', 'Please provide the student name.'));
      return;
    }
    if (!cleanAdmissionNo) {
      setErrorMessage(t('complaints.error.admissionNumber', 'Please provide the admission number.'));
      return;
    }
    if (!cleanParentName) {
      setErrorMessage(t('complaints.error.parentName', 'Please provide the parent or guardian name.'));
      return;
    }
    if (!cleanMobile || cleanMobile.length < 10) {
      setErrorMessage(t('complaints.error.mobile', 'Please enter a valid 10-digit mobile number.'));
      return;
    }
    if (!cleanDescription || cleanDescription.length < 5) {
      setErrorMessage(t('complaints.error.description', 'Please describe your issue or concern in detail (minimum 5 characters).'));
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await ComplaintService.submitComplaint({
        student_name: cleanStudentName,
        admission_number: cleanAdmissionNo,
        parent_name: cleanParentName,
        mobile_number: cleanMobile,
        description: cleanDescription,
      });

      setSubmittedComplaint(result);
      setDescription('');
      loadMyComplaints();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to submit complaint. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Resolved':
        return (
          <span className="complaint-status-badge complaint-status-badge--resolved">
            <CheckCircle size={13} />
            <span>{t('complaints.status.resolved', 'Resolved')}</span>
          </span>
        );
      case 'In Progress':
        return (
          <span className="complaint-status-badge complaint-status-badge--progress">
            <Clock size={13} />
            <span>{t('complaints.status.inProgress', 'In Progress')}</span>
          </span>
        );
      case 'New':
      default:
        return (
          <span className="complaint-status-badge complaint-status-badge--new">
            <AlertCircle size={13} />
            <span>{t('complaints.status.new', 'New')}</span>
          </span>
        );
    }
  };

  return (
    <div className="complaint-page page-container">
      {/* Page Header */}
      <section className="complaint-header">
        <div className="container">
          <div className="complaint-header__icon">
            <MessageSquareWarning size={32} />
          </div>
          <h1 className="complaint-header__title">
            {t('complaints.pageTitle', 'Submit a Complaint')}
          </h1>
          <p className="complaint-header__description">
            {t(
              'complaints.pageDescription',
              'Please describe the issue or concern you are facing in detail. Our school team will review your complaint and take the necessary action.'
            )}
          </p>
        </div>
      </section>

      {/* Main Content Area */}
      <section className="complaint-content">
        <div className="container complaint-content__container">
          {/* Submission Card */}
          <div className="complaint-card">
            {/* Supporting Text Callout */}
            <div className="complaint-callout">
              <div className="complaint-callout__icon">
                <HelpCircle size={20} />
              </div>
              <div className="complaint-callout__text">
                <p>
                  {t(
                    'complaints.supportingText',
                    'Your concern matters to us. Please provide accurate details so that we can understand the issue and assist you appropriately.'
                  )}
                </p>
              </div>
            </div>

            {/* Success Banner */}
            {submittedComplaint && (
              <div className="complaint-success-banner" role="alert">
                <div className="complaint-success-banner__icon">
                  <CheckCircle2 size={24} />
                </div>
                <div className="complaint-success-banner__body">
                  <h3 className="complaint-success-banner__title">
                    {t('complaints.successTitle', 'Complaint Submitted Successfully!')}
                  </h3>
                  <p className="complaint-success-banner__msg">
                    {t(
                      'complaints.successMsg',
                      'Your complaint has been logged and assigned reference ID'
                    )}{' '}
                    <strong>{submittedComplaint.complaint_id}</strong>. Our school team will review it shortly.
                  </p>
                  <div className="complaint-success-banner__meta">
                    <span>
                      <strong>Status:</strong> {getStatusBadge(submittedComplaint.status)}
                    </span>
                    <span>
                      <strong>Date:</strong> {new Date(submittedComplaint.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="complaint-btn complaint-btn--secondary"
                    onClick={() => setSubmittedComplaint(null)}
                  >
                    {t('complaints.submitAnother', 'Submit Another Complaint')}
                  </button>
                </div>
              </div>
            )}

            {/* Error Message */}
            {errorMessage && (
              <div className="complaint-error-banner" role="alert">
                <AlertCircle size={18} />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Complaint Form */}
            <form onSubmit={handleSubmit} className="complaint-form" noValidate>
              {isStudent && (
                <div className="complaint-form__autofill-notice">
                  <ShieldCheck size={16} />
                  <span>
                    {t(
                      'complaints.autofillNotice',
                      'Verified Student Profile: Student details have been auto-populated from your school record.'
                    )}
                  </span>
                </div>
              )}

              <div className="complaint-form__grid">
                {/* Field 1: Student Name */}
                <div className="complaint-form__group">
                  <label htmlFor="student-name" className="complaint-form__label">
                    {t('complaints.fields.studentName', 'Student Name')} <span className="req">*</span>
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    className={`complaint-form__input ${isStudent && (user?.studentRecord?.name || profileLoaded) ? 'complaint-form__input--readonly' : ''}`}
                    placeholder="e.g. Rohit Sharma"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    readOnly={isStudent && Boolean(user?.studentRecord?.name || profileLoaded)}
                    required
                  />
                  {isStudent && (user?.studentRecord?.name || profileLoaded) && (
                    <span className="complaint-form__hint">Auto-filled from student profile</span>
                  )}
                </div>

                {/* Field 2: Admission Number */}
                <div className="complaint-form__group">
                  <label htmlFor="admission-number" className="complaint-form__label">
                    {t('complaints.fields.admissionNumber', 'Admission Number')} <span className="req">*</span>
                  </label>
                  <input
                    id="admission-number"
                    type="text"
                    className={`complaint-form__input ${isStudent && (user?.studentRecord?.admissionNumber || profileLoaded) ? 'complaint-form__input--readonly' : ''}`}
                    placeholder="e.g. ABHI2168"
                    value={admissionNumber}
                    onChange={(e) => setAdmissionNumber(e.target.value)}
                    readOnly={isStudent && Boolean(user?.studentRecord?.admissionNumber || profileLoaded)}
                    required
                  />
                  {isStudent && (user?.studentRecord?.admissionNumber || profileLoaded) && (
                    <span className="complaint-form__hint">Auto-filled from student profile</span>
                  )}
                </div>

                {/* Field 3: Parent Name */}
                <div className="complaint-form__group">
                  <label htmlFor="parent-name" className="complaint-form__label">
                    {t('complaints.fields.parentName', 'Parent Name')} <span className="req">*</span>
                  </label>
                  <input
                    id="parent-name"
                    type="text"
                    className={`complaint-form__input ${isStudent && parentName && profileLoaded ? 'complaint-form__input--readonly' : ''}`}
                    placeholder="e.g. Rajesh Sharma"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    readOnly={isStudent && Boolean(parentName && profileLoaded)}
                    required
                  />
                  {isStudent && Boolean(parentName && profileLoaded) && (
                    <span className="complaint-form__hint">Auto-filled from student profile</span>
                  )}
                </div>

                {/* Field 4: Mobile Number */}
                <div className="complaint-form__group">
                  <label htmlFor="mobile-number" className="complaint-form__label">
                    {t('complaints.fields.mobileNumber', 'Mobile Number')} <span className="req">*</span>
                  </label>
                  <input
                    id="mobile-number"
                    type="tel"
                    maxLength={10}
                    className="complaint-form__input"
                    placeholder="e.g. 9876543210"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                    required
                  />
                  {isStudent && mobileNumber && (
                    <span className="complaint-form__hint">Contact number for updates</span>
                  )}
                </div>
              </div>

              {/* Field 5: Describe Your Issue */}
              <div className="complaint-form__group complaint-form__group--full">
                <label htmlFor="complaint-description" className="complaint-form__label">
                  {t('complaints.fields.describeIssue', 'Describe Your Issue')} <span className="req">*</span>
                </label>
                <textarea
                  id="complaint-description"
                  className="complaint-form__textarea"
                  rows={6}
                  placeholder={t(
                    'complaints.fields.describePlaceholder',
                    'Please explain the issue or concern in detail, including relevant dates, classes, or specific circumstances...'
                  )}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
                <div className="complaint-form__textarea-footer">
                  <span className="complaint-form__char-count">
                    {description.length} characters
                  </span>
                  <span className="complaint-form__helper">Minimum 5 characters</span>
                </div>
              </div>

              {/* Submit Button */}
              <div className="complaint-form__actions">
                <button
                  type="submit"
                  disabled={isSubmitting || !description.trim()}
                  className="complaint-btn complaint-btn--primary"
                >
                  {isSubmitting ? (
                    <>
                      <div className="complaint-spinner" />
                      <span>{t('complaints.submitting', 'Submitting Complaint...')}</span>
                    </>
                  ) : (
                    <>
                      <Send size={18} />
                      <span>{t('complaints.submitButton', 'Submit Complaint')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Section: My Submitted Complaints */}
          <div className="complaint-history-section">
            <div className="complaint-history-header">
              <div className="complaint-history-header__left">
                <FileText size={20} />
                <h2>{t('complaints.historyTitle', 'My Submitted Complaints')}</h2>
                {myComplaints.length > 0 && (
                  <span className="complaint-count-badge">{myComplaints.length}</span>
                )}
              </div>
              <button
                type="button"
                className="complaint-history-refresh"
                onClick={loadMyComplaints}
                disabled={loadingHistory}
                aria-label="Refresh complaints history"
              >
                <RefreshCw size={15} className={loadingHistory ? 'complaint-spin' : ''} />
                <span>{t('common.refresh', 'Refresh')}</span>
              </button>
            </div>

            {loadingHistory ? (
              <div className="complaint-history-loading">
                <div className="complaint-spinner" />
                <p>Loading your complaint history...</p>
              </div>
            ) : myComplaints.length === 0 ? (
              <div className="complaint-history-empty">
                <MessageSquareWarning size={36} className="complaint-history-empty__icon" />
                <p className="complaint-history-empty__title">
                  {t('complaints.emptyHistory', 'No complaints submitted yet.')}
                </p>
                <p className="complaint-history-empty__sub">
                  Any issues or concerns you submit using the form above will appear here with real-time status updates.
                </p>
              </div>
            ) : (
              <div className="complaint-history-list">
                {myComplaints.map((item) => {
                  const isExpanded = expandedComplaintId === item.id;
                  return (
                    <div key={item.id} className="complaint-history-item">
                      <div
                        className="complaint-history-item__header"
                        onClick={() =>
                          setExpandedComplaintId(isExpanded ? null : item.id)
                        }
                      >
                        <div className="complaint-history-item__main">
                          <div className="complaint-history-item__top">
                            <span className="complaint-history-item__id">
                              {item.complaint_id}
                            </span>
                            {getStatusBadge(item.status)}
                          </div>
                          <p className="complaint-history-item__preview">
                            {item.description}
                          </p>
                          <div className="complaint-history-item__meta">
                            <span>
                              {new Date(item.created_at).toLocaleDateString(undefined, {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <span>•</span>
                            <span>Adm No: {item.admission_number}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="complaint-history-item__toggle"
                          aria-label={isExpanded ? 'Collapse' : 'Expand'}
                        >
                          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="complaint-history-item__details">
                          <div className="complaint-history-item__full-desc">
                            <h4>Full Issue Description:</h4>
                            <p>{item.description}</p>
                          </div>

                          {item.admin_notes && (
                            <div className="complaint-history-item__admin-response">
                              <h4>School Administration Response:</h4>
                              <p>{item.admin_notes}</p>
                            </div>
                          )}

                          <div className="complaint-history-item__footer-meta">
                            <div>
                              <strong>Student:</strong> {item.student_name}
                            </div>
                            <div>
                              <strong>Parent:</strong> {item.parent_name}
                            </div>
                            <div>
                              <strong>Contact:</strong> {item.mobile_number}
                            </div>
                            {item.resolved_at && (
                              <div>
                                <strong>Resolved on:</strong>{' '}
                                {new Date(item.resolved_at).toLocaleDateString()}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
