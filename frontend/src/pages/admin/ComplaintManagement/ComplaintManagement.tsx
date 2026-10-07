// ============================================
// JPID PUBLIC SCHOOL — Admin Complaint Management
// ============================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageSquareWarning,
  Search,
  Filter,
  Eye,
  CheckCircle,
  Clock,
  AlertCircle,
  X,
  RefreshCw,
  User,
  Phone,
  Calendar,
  Save,
  CheckCircle2,
} from 'lucide-react';
import { ComplaintService } from '../../../services/complaints/complaintService';
import type { ComplaintRecord, ComplaintStatus } from '../../../types';
import './ComplaintManagement.css';

export function ComplaintManagement() {
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');

  // Detail Modal State
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);
  const [newStatus, setNewStatus] = useState<ComplaintStatus>('New');
  const [adminNotes, setAdminNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusUpdateSuccess, setStatusUpdateSuccess] = useState(false);

  // Load complaints from backend
  const fetchComplaints = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await ComplaintService.getAllComplaints();
      setComplaints(data);
    } catch (err: any) {
      console.error('Failed to load complaints:', err);
      setError(err?.message || 'Failed to load complaints. Please check server connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  // Filter complaints client-side for instant responsive typing
  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      // Status filter
      if (statusFilter !== 'all' && c.status !== statusFilter) {
        return false;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          c.student_name?.toLowerCase().includes(q) ||
          c.admission_number?.toLowerCase().includes(q) ||
          c.parent_name?.toLowerCase().includes(q) ||
          c.mobile_number?.toLowerCase().includes(q) ||
          c.complaint_id?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [complaints, statusFilter, searchQuery]);

  // Counts for metric chips
  const metrics = useMemo(() => {
    const total = complaints.length;
    const newCount = complaints.filter((c) => c.status === 'New').length;
    const progressCount = complaints.filter((c) => c.status === 'In Progress').length;
    const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
    return { total, newCount, progressCount, resolvedCount };
  }, [complaints]);

  // Open modal
  const handleOpenDetails = (complaint: ComplaintRecord) => {
    setSelectedComplaint(complaint);
    setNewStatus(complaint.status);
    setAdminNotes(complaint.admin_notes || '');
    setStatusUpdateSuccess(false);
  };

  // Close modal
  const handleCloseDetails = () => {
    setSelectedComplaint(null);
    setStatusUpdateSuccess(false);
  };

  // Save status update
  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;

    try {
      setIsUpdatingStatus(true);
      const updated = await ComplaintService.updateComplaintStatus(
        selectedComplaint.id,
        newStatus,
        adminNotes
      );

      // Update in local state
      setComplaints((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setSelectedComplaint(updated);
      setStatusUpdateSuccess(true);
      setTimeout(() => setStatusUpdateSuccess(false), 3000);
    } catch (err: any) {
      alert(err?.message || 'Failed to update complaint status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const getStatusBadge = (status: ComplaintStatus) => {
    switch (status) {
      case 'Resolved':
        return (
          <span className="admin-cmp-badge admin-cmp-badge--resolved">
            <CheckCircle size={13} />
            <span>Resolved</span>
          </span>
        );
      case 'In Progress':
        return (
          <span className="admin-cmp-badge admin-cmp-badge--progress">
            <Clock size={13} />
            <span>In Progress</span>
          </span>
        );
      case 'New':
      default:
        return (
          <span className="admin-cmp-badge admin-cmp-badge--new">
            <AlertCircle size={13} />
            <span>New</span>
          </span>
        );
    }
  };

  return (
    <div className="admin-complaints-dashboard">
      {/* Top Banner & Header */}
      <div className="admin-complaints-header">
        <div>
          <h1 className="admin-complaints-title">Complaint Management</h1>
          <p className="admin-complaints-subtitle">
            Review, track, and resolve complaints submitted by students and parents.
          </p>
        </div>
        <button
          type="button"
          className="admin-complaints-refresh-btn"
          onClick={fetchComplaints}
          disabled={loading}
          aria-label="Refresh complaints"
        >
          <RefreshCw size={16} className={loading ? 'admin-cmp-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Overview Metric Chips */}
      <div className="admin-complaints-metrics">
        <button
          type="button"
          className={`admin-metric-card ${statusFilter === 'all' ? 'admin-metric-card--active' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          <div className="admin-metric-card__value">{metrics.total}</div>
          <div className="admin-metric-card__label">Total Complaints</div>
        </button>

        <button
          type="button"
          className={`admin-metric-card admin-metric-card--new ${statusFilter === 'New' ? 'admin-metric-card--active' : ''}`}
          onClick={() => setStatusFilter('New')}
        >
          <div className="admin-metric-card__value">{metrics.newCount}</div>
          <div className="admin-metric-card__label">New Issues</div>
        </button>

        <button
          type="button"
          className={`admin-metric-card admin-metric-card--progress ${statusFilter === 'In Progress' ? 'admin-metric-card--active' : ''}`}
          onClick={() => setStatusFilter('In Progress')}
        >
          <div className="admin-metric-card__value">{metrics.progressCount}</div>
          <div className="admin-metric-card__label">In Progress</div>
        </button>

        <button
          type="button"
          className={`admin-metric-card admin-metric-card--resolved ${statusFilter === 'Resolved' ? 'admin-metric-card--active' : ''}`}
          onClick={() => setStatusFilter('Resolved')}
        >
          <div className="admin-metric-card__value">{metrics.resolvedCount}</div>
          <div className="admin-metric-card__label">Resolved</div>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="admin-complaints-toolbar">
        <div className="admin-complaints-search">
          <Search size={18} className="admin-complaints-search__icon" />
          <input
            type="text"
            className="admin-complaints-search__input"
            placeholder="Search by student name, admission no, parent name, mobile..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="admin-complaints-search__clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="admin-complaints-filter-group">
          <Filter size={16} className="admin-complaints-filter__icon" />
          <select
            className="admin-complaints-filter__select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
          >
            <option value="all">All Statuses ({metrics.total})</option>
            <option value="New">New ({metrics.newCount})</option>
            <option value="In Progress">In Progress ({metrics.progressCount})</option>
            <option value="Resolved">Resolved ({metrics.resolvedCount})</option>
          </select>
        </div>
      </div>

      {/* Main Table / State View */}
      <div className="admin-complaints-table-container">
        {loading ? (
          <div className="admin-complaints-state admin-complaints-state--loading">
            <div className="admin-cmp-spinner" />
            <p>Loading complaints records...</p>
          </div>
        ) : error ? (
          <div className="admin-complaints-state admin-complaints-state--error">
            <AlertCircle size={36} />
            <p className="admin-complaints-state__title">Failed to load complaints</p>
            <p className="admin-complaints-state__msg">{error}</p>
            <button
              type="button"
              className="admin-cmp-btn admin-cmp-btn--retry"
              onClick={fetchComplaints}
            >
              Retry
            </button>
          </div>
        ) : filteredComplaints.length === 0 ? (
          <div className="admin-complaints-state admin-complaints-state--empty">
            <MessageSquareWarning size={42} className="admin-cmp-empty-icon" />
            <p className="admin-complaints-state__title">
              {complaints.length === 0
                ? 'No complaints have been submitted yet.'
                : 'No complaints match your search or filter.'}
            </p>
            {complaints.length > 0 && (
              <button
                type="button"
                className="admin-cmp-btn admin-cmp-btn--retry"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="admin-complaints-table">
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Admission Number</th>
                  <th>Parent Name</th>
                  <th>Mobile Number</th>
                  <th>Issue</th>
                  <th>Submitted Date</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredComplaints.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="admin-cmp-student-cell">
                        <span className="admin-cmp-student-name">{c.student_name}</span>
                        <span className="admin-cmp-ref-id">{c.complaint_id}</span>
                      </div>
                    </td>
                    <td>
                      <span className="admin-cmp-adm-no">{c.admission_number}</span>
                    </td>
                    <td>{c.parent_name}</td>
                    <td>
                      <a href={`tel:${c.mobile_number}`} className="admin-cmp-phone-link">
                        {c.mobile_number}
                      </a>
                    </td>
                    <td>
                      <p className="admin-cmp-issue-preview" title={c.description}>
                        {c.description}
                      </p>
                    </td>
                    <td>
                      <div className="admin-cmp-date-cell">
                        <span>
                          {new Date(c.created_at).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        <span className="admin-cmp-date-time">
                          {new Date(c.created_at).toLocaleTimeString(undefined, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </td>
                    <td>{getStatusBadge(c.status)}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="admin-cmp-action-btn"
                        onClick={() => handleOpenDetails(c)}
                        title="View details and update status"
                      >
                        <Eye size={16} />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Complaint Details Modal */}
      {selectedComplaint && (
        <div className="admin-cmp-modal-overlay" onClick={handleCloseDetails}>
          <div
            className="admin-cmp-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cmp-modal-title"
          >
            {/* Modal Header */}
            <div className="admin-cmp-modal__header">
              <div>
                <div className="admin-cmp-modal__pretitle">Complaint Details</div>
                <h2 id="cmp-modal-title" className="admin-cmp-modal__title">
                  {selectedComplaint.complaint_id}
                </h2>
              </div>
              <div className="admin-cmp-modal__header-right">
                {getStatusBadge(selectedComplaint.status)}
                <button
                  type="button"
                  className="admin-cmp-modal__close-btn"
                  onClick={handleCloseDetails}
                  aria-label="Close modal"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="admin-cmp-modal__body">
              {/* Toast for update success */}
              {statusUpdateSuccess && (
                <div className="admin-cmp-toast-success">
                  <CheckCircle2 size={18} />
                  <span>Complaint status updated successfully!</span>
                </div>
              )}

              {/* Section 1: Student Information */}
              <div className="admin-cmp-card">
                <h3 className="admin-cmp-card__title">
                  <User size={18} />
                  <span>Student Information</span>
                </h3>
                <div className="admin-cmp-grid">
                  <div className="admin-cmp-field">
                    <span className="admin-cmp-field__label">Student Name</span>
                    <span className="admin-cmp-field__value">
                      {selectedComplaint.student_name}
                    </span>
                  </div>
                  <div className="admin-cmp-field">
                    <span className="admin-cmp-field__label">Admission Number</span>
                    <span className="admin-cmp-field__value admin-cmp-adm-no">
                      {selectedComplaint.admission_number}
                    </span>
                  </div>
                  <div className="admin-cmp-field">
                    <span className="admin-cmp-field__label">Parent / Guardian Name</span>
                    <span className="admin-cmp-field__value">
                      {selectedComplaint.parent_name}
                    </span>
                  </div>
                  <div className="admin-cmp-field">
                    <span className="admin-cmp-field__label">Mobile Number</span>
                    <span className="admin-cmp-field__value">
                      <a
                        href={`tel:${selectedComplaint.mobile_number}`}
                        className="admin-cmp-phone-link"
                      >
                        <Phone size={14} />
                        <span>{selectedComplaint.mobile_number}</span>
                      </a>
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Complaint Information */}
              <div className="admin-cmp-card">
                <h3 className="admin-cmp-card__title">
                  <MessageSquareWarning size={18} />
                  <span>Complaint Information</span>
                </h3>

                <div className="admin-cmp-field admin-cmp-field--full">
                  <span className="admin-cmp-field__label">Full Issue Description</span>
                  <div className="admin-cmp-field__desc-box">
                    {selectedComplaint.description}
                  </div>
                </div>

                <div className="admin-cmp-grid admin-cmp-grid--meta">
                  <div className="admin-cmp-field">
                    <span className="admin-cmp-field__label">Submitted Date & Time</span>
                    <span className="admin-cmp-field__value">
                      <Calendar size={14} />
                      <span>
                        {new Date(selectedComplaint.created_at).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </span>
                  </div>

                  <div className="admin-cmp-field">
                    <span className="admin-cmp-field__label">Current Status</span>
                    <div className="admin-cmp-field__value">
                      {getStatusBadge(selectedComplaint.status)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Status & Resolution Workflow */}
              <div className="admin-cmp-card admin-cmp-card--action">
                <h3 className="admin-cmp-card__title">
                  <Save size={18} />
                  <span>Update Complaint Status</span>
                </h3>

                <form onSubmit={handleSaveStatus}>
                  <div className="admin-cmp-form-row">
                    <label className="admin-cmp-form-label">Change Status:</label>
                    <div className="admin-cmp-status-selector">
                      <label
                        className={`admin-cmp-radio-label ${newStatus === 'New' ? 'admin-cmp-radio-label--active-new' : ''}`}
                      >
                        <input
                          type="radio"
                          name="complaintStatus"
                          value="New"
                          checked={newStatus === 'New'}
                          onChange={() => setNewStatus('New')}
                        />
                        <span>New</span>
                      </label>

                      <label
                        className={`admin-cmp-radio-label ${newStatus === 'In Progress' ? 'admin-cmp-radio-label--active-progress' : ''}`}
                      >
                        <input
                          type="radio"
                          name="complaintStatus"
                          value="In Progress"
                          checked={newStatus === 'In Progress'}
                          onChange={() => setNewStatus('In Progress')}
                        />
                        <span>In Progress</span>
                      </label>

                      <label
                        className={`admin-cmp-radio-label ${newStatus === 'Resolved' ? 'admin-cmp-radio-label--active-resolved' : ''}`}
                      >
                        <input
                          type="radio"
                          name="complaintStatus"
                          value="Resolved"
                          checked={newStatus === 'Resolved'}
                          onChange={() => setNewStatus('Resolved')}
                        />
                        <span>Resolved</span>
                      </label>
                    </div>
                  </div>

                  <div className="admin-cmp-form-row">
                    <label className="admin-cmp-form-label" htmlFor="adminNotesInput">
                      Resolution / Admin Action Notes:
                    </label>
                    <textarea
                      id="adminNotesInput"
                      className="admin-cmp-textarea"
                      rows={3}
                      placeholder="Note down actions taken, staff contacted, or resolution response..."
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                    />
                  </div>

                  <div className="admin-cmp-modal__actions">
                    <button
                      type="button"
                      className="admin-cmp-btn admin-cmp-btn--cancel"
                      onClick={handleCloseDetails}
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingStatus}
                      className="admin-cmp-btn admin-cmp-btn--save"
                    >
                      {isUpdatingStatus ? (
                        <>
                          <div className="admin-cmp-spinner admin-cmp-spinner--sm" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <Save size={16} />
                          <span>Save Status Change</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
