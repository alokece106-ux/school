// ============================================
// JPID PUBLIC SCHOOL — Admin Admission Enquiries
// ============================================

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search,
  Filter,
  Eye,
  Trash2,
  X,
  UserCheck,
  Phone,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { ADMISSION_CLASSES } from '../../../lib/constants';
import { admissionService } from '../../../services/admissions/admissionService';
import type { AdmissionEnquiry, AdmissionStatus } from '../../../types';
import './AdmissionEnquiries.css';

const STATUS_LIST: AdmissionStatus[] = [
  'New',
  'Contacted',
  'Under Review',
  'Admitted',
  'Rejected',
  'Closed',
];

export function AdmissionEnquiries() {
  const { t } = useTranslation();
  const [enquiries, setEnquiries] = useState<AdmissionEnquiry[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Modals
  const [detailEnquiry, setDetailEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [deleteConfirmEnquiry, setDeleteConfirmEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchEnquiries = async () => {
    try {
      setLoading(true);
      const data = await admissionService.getEnquiries({
        search: searchQuery,
        classApplying: selectedClass,
        status: selectedStatus,
      });
      setEnquiries(data);
    } catch (err) {
      console.error('Failed to load enquiries:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnquiries();
  }, [searchQuery, selectedClass, selectedStatus]);

  const handleStatusChange = async (id: string, newStatus: AdmissionStatus) => {
    try {
      await admissionService.updateStatus(id, newStatus);
      fetchEnquiries();
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleDeleteEnquiry = async () => {
    if (!deleteConfirmEnquiry) return;
    try {
      setActionLoading(true);
      await admissionService.deleteEnquiry(deleteConfirmEnquiry.id);
      setDeleteConfirmEnquiry(null);
      fetchEnquiries();
    } catch (err) {
      console.error('Failed to delete enquiry:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Helper to mask Aadhaar for privacy in general listing
  const getMaskedAadhaar = (num: string) => {
    const clean = num.replace(/\D/g, '');
    if (clean.length === 12) {
      return `•••• •••• ${clean.slice(-4)}`;
    }
    return '•••• •••• ••••';
  };

  return (
    <div className="admin-admissions">
      {/* Header */}
      <div className="admin-admissions__header">
        <div>
          <h1 className="admin-admissions__title">
            {t('admin.admissions.title')}
          </h1>
          <p className="admin-admissions__subtitle">
            {t('admin.admissions.subtitle')}
          </p>
        </div>

        <button
          type="button"
          className="admin-admissions__refresh-btn"
          onClick={fetchEnquiries}
          title="Refresh enquiries"
        >
          <RefreshCw size={16} className={loading ? 'spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Toolbar / Filters */}
      <div className="admin-admissions__toolbar">
        <div className="admin-admissions__search">
          <Search size={18} className="admin-admissions__search-icon" />
          <input
            type="text"
            className="admin-admissions__search-input"
            placeholder={t('admin.admissions.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="admin-admissions__filter-group">
          {/* Class Filter */}
          <div className="admin-admissions__filter-item">
            <Filter size={15} />
            <select
              className="admin-admissions__select"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              aria-label="Filter by class"
            >
              <option value="all">{t('admin.admissions.allClasses')}</option>
              {ADMISSION_CLASSES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="admin-admissions__filter-item">
            <select
              className="admin-admissions__select"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">{t('admin.admissions.allStatuses')}</option>
              {STATUS_LIST.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="admin-admissions__count">
          Showing <strong>{enquiries.length}</strong> enquiries
        </div>
      </div>

      {/* Main Table */}
      {loading ? (
        <div className="admin-admissions__loading">
          <RefreshCw size={28} className="spin" />
          <p>{t('common.loading')}</p>
        </div>
      ) : enquiries.length === 0 ? (
        <div className="admin-admissions__empty">
          <UserCheck size={36} />
          <h3>No Admission Enquiries Found</h3>
          <p>Enquiries submitted by parents will automatically appear here.</p>
        </div>
      ) : (
        <div className="admin-admissions__table-wrap">
          <table className="admin-admissions__table">
            <thead>
              <tr>
                <th>{t('admin.admissions.table.enquiryId')}</th>
                <th>{t('admin.admissions.table.student')}</th>
                <th>{t('admin.admissions.table.class')}</th>
                <th>{t('admin.admissions.table.parent')}</th>
                <th>{t('admin.admissions.table.mobile')}</th>
                <th>{t('admin.admissions.table.aadhaar')}</th>
                <th>{t('admin.admissions.table.date')}</th>
                <th>{t('admin.admissions.table.status')}</th>
                <th style={{ textAlign: 'right' }}>
                  {t('admin.admissions.table.actions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {enquiries.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="admin-admissions__id-badge">
                      {item.enquiry_id}
                    </span>
                  </td>
                  <td>
                    <strong className="admin-admissions__student-name">
                      {item.student_name}
                    </strong>
                    <div className="admin-admissions__meta-sub">
                      {item.gender}
                    </div>
                  </td>
                  <td>
                    <span className="admin-admissions__class-pill">
                      {item.class_applying_for}
                    </span>
                  </td>
                  <td>
                    <div className="admin-admissions__parent-names">
                      <span>F: {item.father_guardian_name}</span>
                      <span>M: {item.mother_name}</span>
                    </div>
                  </td>
                  <td>
                    <a
                      href={`tel:${item.mobile_number}`}
                      className="admin-admissions__phone-link"
                    >
                      <Phone size={13} />
                      <span>{item.mobile_number}</span>
                    </a>
                  </td>
                  <td>
                    <span
                      className="admin-admissions__aadhaar-masked"
                      title="Masked for privacy"
                    >
                      {getMaskedAadhaar(item.aadhaar_number)}
                    </span>
                  </td>
                  <td>
                    <span className="admin-admissions__date">
                      {new Date(item.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </td>
                  <td>
                    <select
                      className={`admin-admissions__status-select admin-admissions__status-select--${item.status
                        .toLowerCase()
                        .replace(/\s+/g, '-')}`}
                      value={item.status}
                      onChange={(e) =>
                        handleStatusChange(item.id, e.target.value as AdmissionStatus)
                      }
                      aria-label="Change status"
                    >
                      {STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div className="admin-admissions__actions">
                      <button
                        type="button"
                        className="admin-admissions__action-btn admin-admissions__action-btn--view"
                        onClick={() => setDetailEnquiry(item)}
                        title="View complete details"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className="admin-admissions__action-btn admin-admissions__action-btn--delete"
                        onClick={() => setDeleteConfirmEnquiry(item)}
                        title="Delete enquiry"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Protected Detail View */}
      {detailEnquiry && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal--lg">
            <div className="admin-modal__header">
              <div>
                <h2>{t('admin.admissions.detail.title')}</h2>
                <span className="admin-admissions__id-badge">
                  {detailEnquiry.enquiry_id}
                </span>
              </div>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setDetailEnquiry(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="admin-modal__body admin-detail-body">
              {/* Student Section */}
              <div className="admin-detail-card">
                <h3>{t('admin.admissions.detail.studentInfo')}</h3>
                <div className="admin-detail-grid">
                  <div>
                    <label>Full Name</label>
                    <p>{detailEnquiry.student_name}</p>
                  </div>
                  <div>
                    <label>Date of Birth</label>
                    <p>{detailEnquiry.date_of_birth}</p>
                  </div>
                  <div>
                    <label>Gender</label>
                    <p>{detailEnquiry.gender}</p>
                  </div>
                  <div>
                    <label>Class Applying For</label>
                    <p>
                      <strong>{detailEnquiry.class_applying_for}</strong>
                    </p>
                  </div>
                </div>
              </div>

              {/* Parents Section */}
              <div className="admin-detail-card">
                <h3>{t('admin.admissions.detail.parentInfo')}</h3>
                <div className="admin-detail-grid">
                  <div>
                    <label>Father's / Guardian's Name</label>
                    <p>{detailEnquiry.father_guardian_name}</p>
                  </div>
                  <div>
                    <label>Mother's Name</label>
                    <p>{detailEnquiry.mother_name}</p>
                  </div>
                  <div>
                    <label>Mobile Number</label>
                    <p>
                      <a href={`tel:${detailEnquiry.mobile_number}`}>
                        {detailEnquiry.mobile_number}
                      </a>
                    </p>
                  </div>
                </div>
              </div>

              {/* Other Details */}
              <div className="admin-detail-card">
                <h3>{t('admin.admissions.detail.otherInfo')}</h3>
                <div className="admin-detail-grid">
                  <div>
                    <label>Religion</label>
                    <p>{detailEnquiry.religion}</p>
                  </div>
                  <div>
                    <label>Caste</label>
                    <p>{detailEnquiry.caste || 'Not provided'}</p>
                  </div>
                  <div>
                    <label>Aadhaar Number (Protected)</label>
                    <p className="admin-detail__aadhaar">
                      {detailEnquiry.aadhaar_number}
                    </p>
                  </div>
                  <div>
                    <label>Submission Date</label>
                    <p>
                      {new Date(detailEnquiry.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label>Residential Address</label>
                    <p>{detailEnquiry.address}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="admin-modal__actions">
              <button
                type="button"
                className="admin-modal__btn-secondary"
                onClick={() => setDetailEnquiry(null)}
              >
                {t('admin.admissions.detail.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {deleteConfirmEnquiry && (
        <div className="admin-modal-overlay">
          <div className="admin-modal admin-modal--sm">
            <div className="admin-modal__header">
              <h2
                style={{
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <ShieldAlert size={20} />
                Delete Admission Enquiry
              </h2>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setDeleteConfirmEnquiry(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="admin-modal__body">
              <p>
                Are you sure you want to delete enquiry{' '}
                <strong>{deleteConfirmEnquiry.enquiry_id}</strong> for{' '}
                <strong>{deleteConfirmEnquiry.student_name}</strong>? This action
                cannot be undone.
              </p>
            </div>
            <div className="admin-modal__actions">
              <button
                type="button"
                className="admin-modal__btn-secondary"
                onClick={() => setDeleteConfirmEnquiry(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-modal__btn-danger"
                onClick={handleDeleteEnquiry}
                disabled={actionLoading}
              >
                {actionLoading ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
