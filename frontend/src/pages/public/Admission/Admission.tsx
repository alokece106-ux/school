// ============================================
// JPID PUBLIC SCHOOL — Admission Page & Enquiry Form
// ============================================

import { useState, useRef, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  GraduationCap,
  Sparkles,
  ArrowDown,
  CheckCircle,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  User,
  Users,
  Home,
  ShieldCheck,
} from 'lucide-react';
import {
  ADMISSION_CLASSES,
  ADMISSION_GENDERS,
  ADMISSION_RELIGIONS,
} from '../../../lib/constants';
import { admissionService } from '../../../services/admissions/admissionService';
import type { AdmissionFormData } from '../../../types';
import './Admission.css';

const INITIAL_FORM_STATE: AdmissionFormData = {
  studentName: '',
  dateOfBirth: '',
  gender: '',
  classApplyingFor: '',
  fatherGuardianName: '',
  motherName: '',
  mobileNumber: '',
  address: '',
  religion: '',
  caste: '',
  aadhaarNumber: '',
};

export function Admission() {
  const { t } = useTranslation();
  const formRef = useRef<HTMLDivElement>(null);

  const [formData, setFormData] = useState<AdmissionFormData>(INITIAL_FORM_STATE);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submittedEnquiryId, setSubmittedEnquiryId] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Today's date in YYYY-MM-DD for max date restriction
  const maxDate = new Date().toISOString().split('T')[0];

  const handleScrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Clear field-specific error as user types
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleResetSuccess = () => {
    setSubmittedEnquiryId(null);
    setFormData(INITIAL_FORM_STATE);
    setFieldErrors({});
    setSubmissionError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmissionError(null);
    setFieldErrors({});

    // Client-side pre-validation
    const errors: Record<string, string> = {};

    if (!formData.studentName.trim()) {
      errors.studentName = t('admission.validation.studentName');
    }

    if (!formData.dateOfBirth) {
      errors.dateOfBirth = t('admission.validation.dateOfBirth');
    } else {
      const dob = new Date(formData.dateOfBirth);
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (isNaN(dob.getTime()) || dob > today) {
        errors.dateOfBirth = t('admission.validation.dateFuture');
      }
    }

    if (!formData.gender) {
      errors.gender = t('admission.validation.gender');
    }

    if (!formData.classApplyingFor) {
      errors.classApplyingFor = t('admission.validation.classApplyingFor');
    }

    if (!formData.fatherGuardianName.trim()) {
      errors.fatherGuardianName = t('admission.validation.fatherGuardianName');
    }

    if (!formData.motherName.trim()) {
      errors.motherName = t('admission.validation.motherName');
    }

    const cleanMobile = formData.mobileNumber.trim();
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      errors.mobileNumber = t('admission.validation.mobileNumber');
    }

    if (!formData.address.trim()) {
      errors.address = t('admission.validation.address');
    }

    if (!formData.religion) {
      errors.religion = t('admission.validation.religion');
    }

    const cleanAadhaar = formData.aadhaarNumber.replace(/\s+/g, '').trim();
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      errors.aadhaarNumber = t('admission.validation.aadhaarNumber');
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      // Focus the first invalid field
      const firstErrorField = Object.keys(errors)[0];
      const el = document.getElementById(`admission-${firstErrorField}`);
      el?.focus();
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await admissionService.submitEnquiry(formData);

      if (result.success && result.enquiry) {
        setSubmittedEnquiryId(result.enquiry.enquiry_id);
        setFormData(INITIAL_FORM_STATE);
      } else {
        setSubmissionError(result.message || t('admission.error.generic'));
        if (result.errors) {
          setFieldErrors(result.errors);
        }
      }
    } catch {
      setSubmissionError(t('admission.error.generic'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="admission-page page-container">
      {/* 1. Admission Introduction */}
      <section className="admission-hero" aria-label="Admission Introduction">
        <div className="admission-hero__glow" />
        <div className="admission-hero__content">
          <div className="admission-hero__badge">
            <GraduationCap size={16} />
            <span>JPID Admissions 2026–27</span>
          </div>

          <h1 className="admission-hero__title">
            {t('admission.intro.heading')}
          </h1>

          <p className="admission-hero__paragraph">
            {t('admission.intro.paragraph')}
          </p>

          <div className="admission-hero__highlight">
            <Sparkles size={18} className="admission-hero__highlight-icon" />
            <span>{t('admission.intro.highlight')}</span>
          </div>

          <button
            type="button"
            className="admission-hero__cta"
            onClick={handleScrollToForm}
          >
            <span>{t('admission.intro.cta')}</span>
            <ArrowDown size={18} />
          </button>
        </div>
      </section>

      {/* 2. Admission Enquiry Form Card */}
      <div className="admission-form-wrapper" ref={formRef}>
        {submittedEnquiryId ? (
          /* Success Message Card */
          <div className="admission-success-card" role="status" aria-live="polite">
            <div className="admission-success-card__icon-ring">
              <CheckCircle size={44} className="admission-success-card__icon" />
            </div>

            <h2 className="admission-success-card__title">
              {t('admission.success.heading')}
            </h2>

            <p className="admission-success-card__message">
              {t('admission.success.message')}
            </p>

            <div className="admission-success-card__id-box">
              <span className="admission-success-card__id-label">
                {t('admission.success.enquiryIdLabel')}
              </span>
              <div className="admission-success-card__id-value-wrap">
                <span className="admission-success-card__id-value">
                  {submittedEnquiryId}
                </span>
                <button
                  type="button"
                  className="admission-success-card__copy-btn"
                  onClick={() => handleCopyId(submittedEnquiryId)}
                  title="Copy Enquiry ID"
                  aria-label="Copy Enquiry ID"
                >
                  {isCopied ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>
              {isCopied && (
                <span className="admission-success-card__copied-badge">
                  {t('admission.success.copied')}
                </span>
              )}
            </div>

            <button
              type="button"
              className="admission-success-card__btn"
              onClick={handleResetSuccess}
            >
              {t('admission.success.doneBtn')}
            </button>
          </div>
        ) : (
          /* Main Form */
          <form className="admission-form" onSubmit={handleSubmit} noValidate>
            <div className="admission-form__header">
              <h2 className="admission-form__heading">
                {t('admission.form.heading')}
              </h2>
              <p className="admission-form__description">
                {t('admission.form.description')}
              </p>
            </div>

            {submissionError && (
              <div className="admission-form__alert-error" role="alert">
                <AlertCircle size={20} className="admission-form__alert-icon" />
                <span>{submissionError}</span>
              </div>
            )}

            {/* Subsection 1: Student Details */}
            <div className="admission-form-section">
              <div className="admission-form-section__header">
                <div className="admission-form-section__icon-wrap">
                  <User size={18} />
                </div>
                <h3 className="admission-form-section__title">
                  {t('admission.form.studentDetails')}
                </h3>
              </div>

              <div className="admission-form__grid">
                {/* Student Name */}
                <div className="admission-field">
                  <label htmlFor="admission-studentName" className="admission-field__label">
                    {t('admission.form.studentName')} <span className="req">*</span>
                  </label>
                  <input
                    type="text"
                    id="admission-studentName"
                    name="studentName"
                    className={`admission-field__input ${
                      fieldErrors.studentName ? 'admission-field__input--error' : ''
                    }`}
                    placeholder={t('admission.form.studentNamePlaceholder')}
                    value={formData.studentName}
                    onChange={handleChange}
                    autoComplete="off"
                    disabled={isSubmitting}
                  />
                  {fieldErrors.studentName && (
                    <span className="admission-field__error-text">
                      {fieldErrors.studentName}
                    </span>
                  )}
                </div>

                {/* Date of Birth */}
                <div className="admission-field">
                  <label htmlFor="admission-dateOfBirth" className="admission-field__label">
                    {t('admission.form.dateOfBirth')} <span className="req">*</span>
                  </label>
                  <input
                    type="date"
                    id="admission-dateOfBirth"
                    name="dateOfBirth"
                    max={maxDate}
                    className={`admission-field__input ${
                      fieldErrors.dateOfBirth ? 'admission-field__input--error' : ''
                    }`}
                    value={formData.dateOfBirth}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.dateOfBirth && (
                    <span className="admission-field__error-text">
                      {fieldErrors.dateOfBirth}
                    </span>
                  )}
                </div>

                {/* Gender */}
                <div className="admission-field">
                  <label htmlFor="admission-gender" className="admission-field__label">
                    {t('admission.form.gender')} <span className="req">*</span>
                  </label>
                  <select
                    id="admission-gender"
                    name="gender"
                    className={`admission-field__select ${
                      fieldErrors.gender ? 'admission-field__select--error' : ''
                    }`}
                    value={formData.gender}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  >
                    <option value="">{t('admission.form.selectGender')}</option>
                    {ADMISSION_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {t(`admission.form.genderOptions.${g}`)}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.gender && (
                    <span className="admission-field__error-text">
                      {fieldErrors.gender}
                    </span>
                  )}
                </div>

                {/* Class Applying For */}
                <div className="admission-field">
                  <label htmlFor="admission-classApplyingFor" className="admission-field__label">
                    {t('admission.form.classApplyingFor')} <span className="req">*</span>
                  </label>
                  <select
                    id="admission-classApplyingFor"
                    name="classApplyingFor"
                    className={`admission-field__select ${
                      fieldErrors.classApplyingFor ? 'admission-field__select--error' : ''
                    }`}
                    value={formData.classApplyingFor}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  >
                    <option value="">{t('admission.form.selectClass')}</option>
                    {ADMISSION_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.classApplyingFor && (
                    <span className="admission-field__error-text">
                      {fieldErrors.classApplyingFor}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Subsection 2: Parent / Guardian Details */}
            <div className="admission-form-section">
              <div className="admission-form-section__header">
                <div className="admission-form-section__icon-wrap">
                  <Users size={18} />
                </div>
                <h3 className="admission-form-section__title">
                  {t('admission.form.parentDetails')}
                </h3>
              </div>

              <div className="admission-form__grid">
                {/* Father's / Guardian's Name */}
                <div className="admission-field">
                  <label
                    htmlFor="admission-fatherGuardianName"
                    className="admission-field__label"
                  >
                    {t('admission.form.fatherGuardianName')} <span className="req">*</span>
                  </label>
                  <input
                    type="text"
                    id="admission-fatherGuardianName"
                    name="fatherGuardianName"
                    className={`admission-field__input ${
                      fieldErrors.fatherGuardianName ? 'admission-field__input--error' : ''
                    }`}
                    placeholder={t('admission.form.fatherGuardianPlaceholder')}
                    value={formData.fatherGuardianName}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.fatherGuardianName && (
                    <span className="admission-field__error-text">
                      {fieldErrors.fatherGuardianName}
                    </span>
                  )}
                </div>

                {/* Mother's Name */}
                <div className="admission-field">
                  <label htmlFor="admission-motherName" className="admission-field__label">
                    {t('admission.form.motherName')} <span className="req">*</span>
                  </label>
                  <input
                    type="text"
                    id="admission-motherName"
                    name="motherName"
                    className={`admission-field__input ${
                      fieldErrors.motherName ? 'admission-field__input--error' : ''
                    }`}
                    placeholder={t('admission.form.motherPlaceholder')}
                    value={formData.motherName}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.motherName && (
                    <span className="admission-field__error-text">
                      {fieldErrors.motherName}
                    </span>
                  )}
                </div>

                {/* Mobile Number */}
                <div className="admission-field">
                  <label htmlFor="admission-mobileNumber" className="admission-field__label">
                    {t('admission.form.mobileNumber')} <span className="req">*</span>
                  </label>
                  <input
                    type="tel"
                    id="admission-mobileNumber"
                    name="mobileNumber"
                    maxLength={10}
                    inputMode="numeric"
                    className={`admission-field__input ${
                      fieldErrors.mobileNumber ? 'admission-field__input--error' : ''
                    }`}
                    placeholder={t('admission.form.mobilePlaceholder')}
                    value={formData.mobileNumber}
                    onChange={(e) => {
                      // Only allow digits
                      const val = e.target.value.replace(/\D/g, '');
                      setFormData((p) => ({ ...p, mobileNumber: val }));
                      if (fieldErrors.mobileNumber) {
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.mobileNumber;
                          return next;
                        });
                      }
                    }}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.mobileNumber && (
                    <span className="admission-field__error-text">
                      {fieldErrors.mobileNumber}
                    </span>
                  )}
                </div>

                {/* Religion */}
                <div className="admission-field">
                  <label htmlFor="admission-religion" className="admission-field__label">
                    {t('admission.form.religion')} <span className="req">*</span>
                  </label>
                  <select
                    id="admission-religion"
                    name="religion"
                    className={`admission-field__select ${
                      fieldErrors.religion ? 'admission-field__select--error' : ''
                    }`}
                    value={formData.religion}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  >
                    <option value="">{t('admission.form.selectReligion')}</option>
                    {ADMISSION_RELIGIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.religion && (
                    <span className="admission-field__error-text">
                      {fieldErrors.religion}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Subsection 3: Other Details */}
            <div className="admission-form-section">
              <div className="admission-form-section__header">
                <div className="admission-form-section__icon-wrap">
                  <Home size={18} />
                </div>
                <h3 className="admission-form-section__title">
                  {t('admission.form.otherDetails')}
                </h3>
              </div>

              {/* Full Width Address */}
              <div className="admission-field admission-field--full">
                <label htmlFor="admission-address" className="admission-field__label">
                  {t('admission.form.address')} <span className="req">*</span>
                </label>
                <textarea
                  id="admission-address"
                  name="address"
                  rows={3}
                  className={`admission-field__textarea ${
                    fieldErrors.address ? 'admission-field__textarea--error' : ''
                  }`}
                  placeholder={t('admission.form.addressPlaceholder')}
                  value={formData.address}
                  onChange={handleChange}
                  disabled={isSubmitting}
                />
                {fieldErrors.address && (
                  <span className="admission-field__error-text">
                    {fieldErrors.address}
                  </span>
                )}
              </div>

              <div className="admission-form__grid" style={{ marginTop: 'var(--space-4)' }}>
                {/* Caste (Only Optional Field) */}
                <div className="admission-field">
                  <label htmlFor="admission-caste" className="admission-field__label">
                    {t('admission.form.caste')}{' '}
                    <span className="admission-field__optional">
                      {t('admission.form.optional')}
                    </span>
                  </label>
                  <input
                    type="text"
                    id="admission-caste"
                    name="caste"
                    className="admission-field__input"
                    placeholder={t('admission.form.castePlaceholder')}
                    value={formData.caste}
                    onChange={handleChange}
                    disabled={isSubmitting}
                  />
                </div>

                {/* Aadhaar Number */}
                <div className="admission-field">
                  <label htmlFor="admission-aadhaarNumber" className="admission-field__label">
                    {t('admission.form.aadhaarNumber')} <span className="req">*</span>
                  </label>
                  <input
                    type="text"
                    id="admission-aadhaarNumber"
                    name="aadhaarNumber"
                    maxLength={12}
                    inputMode="numeric"
                    className={`admission-field__input ${
                      fieldErrors.aadhaarNumber ? 'admission-field__input--error' : ''
                    }`}
                    placeholder={t('admission.form.aadhaarPlaceholder')}
                    value={formData.aadhaarNumber}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setFormData((p) => ({ ...p, aadhaarNumber: val }));
                      if (fieldErrors.aadhaarNumber) {
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.aadhaarNumber;
                          return next;
                        });
                      }
                    }}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.aadhaarNumber && (
                    <span className="admission-field__error-text">
                      {fieldErrors.aadhaarNumber}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Form Submit Footer */}
            <div className="admission-form__footer">
              <div className="admission-form__security-note">
                <ShieldCheck size={16} />
                <span>Information submitted is confidential and encrypted.</span>
              </div>

              <button
                type="submit"
                className="admission-form__submit-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    <span>{t('admission.form.submitting')}</span>
                  </>
                ) : (
                  <span>{t('admission.form.submitBtn')}</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
