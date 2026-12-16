// ============================================
// JPID PUBLIC SCHOOL — Student Fee View
// ============================================
// Protected component for displaying an authenticated student's OWN
// fee summary, month-wise ledger, and payment receipts.
//
// Security Invariants:
// - Never displays financial data to unauthenticated visitors.
// - Never exposes public admission/mobile number lookup.
// - Student identity is derived strictly server-side from auth.uid().
// - Teacher accounts are strictly blocked from financial data.
// ============================================

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Lock,
  ShieldAlert,
  Calendar,
  FileText,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Clock,
  ExternalLink,
} from 'lucide-react';
import type { StudentFeeProfile } from '../../types/feeTypes';
import { FeeService } from '../../services/fees/feeService';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/ui/Button';
import './StudentFeeView.css';

export function StudentFeeView() {
  const { user, isAuthenticated, isLoading: isAuthLoading, openLoginModal } = useAuth();
  const [profile, setProfile] = useState<StudentFeeProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);

  useEffect(() => {
    // Only attempt to fetch if user is authenticated as a student
    if (isAuthenticated && user?.role === 'student') {
      setLoading(true);
      setError(null);
      FeeService.getMyFeeProfile()
        .then((data) => {
          setProfile(data);
        })
        .catch((err) => {
          setError(err.message || 'No fee profile linked to this account.');
          setProfile(null);
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setProfile(null);
    }
  }, [isAuthenticated, user?.role]);

  const togglePayment = (id: string) => {
    setExpandedPaymentId(expandedPaymentId === id ? null : id);
  };

  // 1. Auth Loading State
  if (isAuthLoading) {
    return (
      <div className="fee-loading-state" style={{ padding: '3rem 1rem', textAlign: 'center' }}>
        <RefreshCw size={28} className="fee-spin" style={{ margin: '0 auto 1rem' }} />
        <p>Verifying secure session...</p>
      </div>
    );
  }

  // 2. Unauthenticated Visitor Gate — Never reveal any financial data or lookup
  if (!isAuthenticated) {
    return (
      <div className="student-fee-gate-card">
        <div className="student-fee-gate-card__icon">
          <Lock size={36} />
        </div>
        <h3 className="student-fee-gate-card__title">Student Authentication Required</h3>
        <p className="student-fee-gate-card__desc">
          Student fee structures, monthly tuition ledgers, and payment receipts are confidential.
          Please log in with your authorized student credentials to view your records.
        </p>
        <div style={{ marginTop: '1.5rem' }}>
          <Button variant="accent" onClick={() => openLoginModal('/fee-portal')}>
            Log In to Student Portal
          </Button>
        </div>
      </div>
    );
  }

  // 3. Admin Account State — Direct to Admin Fee Management
  if (user?.role === 'admin') {
    return (
      <div className="student-fee-gate-card">
        <div className="student-fee-gate-card__icon" style={{ background: 'var(--color-primary-soft)', color: 'var(--color-primary)' }}>
          <ExternalLink size={36} />
        </div>
        <h3 className="student-fee-gate-card__title">Administrator Mode Detected</h3>
        <p className="student-fee-gate-card__desc">
          You are currently logged in with administrator privileges. To search, inspect, and manage
          all student fee profiles, track defaulters, and record new payments, please use the Admin
          Fee Management module.
        </p>
        <div style={{ marginTop: '1.5rem' }}>
          <Link to="/admin/fees">
            <Button variant="primary">
              Open Admin Fee Management
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // 4. Teacher Account State — Blocked from financial records
  if (user?.role === 'teacher') {
    return (
      <div className="student-fee-gate-card">
        <div className="student-fee-gate-card__icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
          <ShieldAlert size={36} />
        </div>
        <h3 className="student-fee-gate-card__title">Financial Access Restricted</h3>
        <p className="student-fee-gate-card__desc">
          Teacher accounts do not have permission to view student financial ledgers or payment receipts.
          If you require administrative assistance, please contact the school administration office.
        </p>
      </div>
    );
  }

  // 5. Student Account — Loading Profile
  if (loading) {
    return (
      <div className="fee-loading-state" style={{ padding: '3rem 1rem', textAlign: 'center' }}>
        <RefreshCw size={28} className="fee-spin" style={{ margin: '0 auto 1rem' }} />
        <p>Loading your verified fee profile...</p>
      </div>
    );
  }

  // 6. Student Account — Account Not Yet Linked / In Preparation (Phase 2.1 status)
  if (error || !profile) {
    return (
      <div className="student-fee-gate-card">
        <div className="student-fee-gate-card__icon" style={{ background: 'var(--color-surface-hover)', color: 'var(--color-text-secondary)' }}>
          <Clock size={36} />
        </div>
        <h3 className="student-fee-gate-card__title">Student Profile in Preparation</h3>
        <p className="student-fee-gate-card__desc">
          Welcome, <strong>{user?.name || 'Student'}</strong>. Your student portal account is
          being prepared and linked with the authoritative school fee database. Your month-wise tuition
          ledger and verified receipts will appear here once administrative provisioning is finalized.
        </p>
        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: '0.75rem' }}>
          For any immediate fee receipts or inquiries, please visit the school fee office.
        </p>
      </div>
    );
  }

  // 7. Student Account — Loaded Verified Fee Profile
  const student = profile.student;

  return (
    <div className="student-fee-view">
      <div className="student-fee-content">
        {/* Header Card */}
        <div className="student-fee-profile-header">
          <div className="student-fee-profile-header__student">
            <h2 className="student-fee-name">{student.studentName}</h2>
            <div className="student-fee-meta">
              <span className="fee-badge fee-badge--adm">Adm No: {student.admissionNumber}</span>
              <span>
                Class {student.className} • Section {student.sectionName}
              </span>
              <span
                className={`fee-badge ${
                  student.feeStatus === 'PAID'
                    ? 'fee-badge--paid'
                    : student.feeStatus === 'PARTIAL'
                    ? 'fee-badge--partial'
                    : 'fee-badge--pending'
                }`}
              >
                {student.feeStatus}
              </span>
            </div>
          </div>

          <div className="student-fee-profile-header__structure">
            <span className="student-fee-structure-label">Applicable Fee Plan:</span>
            <strong className="student-fee-structure-name">{profile.feeStructure.name}</strong>
            <span className="student-fee-rate">
              ₹{profile.feeStructure.monthlyTuitionFee.toLocaleString('en-IN')} / month
            </span>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="student-fee-kpis">
          <div className="fee-kpi-card fee-kpi-card--deposited">
            <span className="fee-kpi-card__label">Total Deposited</span>
            <span className="fee-kpi-card__value">₹{student.totalHistoricalPaid.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--outstanding">
            <span className="fee-kpi-card__label">Balance Due</span>
            <span className="fee-kpi-card__value">₹{student.currentOutstandingDue.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--tuition">
            <span className="fee-kpi-card__label">Tuition Paid</span>
            <span className="fee-kpi-card__value">₹{student.monthlyFeePaid.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--old-dues">
            <span className="fee-kpi-card__label">Old Dues Paid</span>
            <span className="fee-kpi-card__value">₹{student.oldDuesPaid.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--admission">
            <span className="fee-kpi-card__label">Composite & Admission</span>
            <span className="fee-kpi-card__value">₹{student.admissionFeesPaid.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--advance">
            <span className="fee-kpi-card__label">Advance Credit</span>
            <span className="fee-kpi-card__value">₹{student.advanceCredit.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Month-wise Ledger Card */}
        <div className="student-fee-card">
          <div className="student-fee-card__header">
            <div className="student-fee-card__title-wrap">
              <Calendar size={18} />
              <h4 className="student-fee-card__title">
                Monthly Fee Ledger (Session {(profile.activeSessionName || '2027-28').replace('-', '–')})
              </h4>
            </div>
            <span className="student-fee-card__subtitle">April to March Billing Cycle</span>
          </div>

          <div className="fee-table-responsive">
            <table className="fee-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Expected Fee</th>
                  <th>Amount Paid</th>
                  <th>Balance Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {profile.ledger.map((item) => (
                  <tr key={item.monthNumber}>
                    <td>
                      <strong>{item.monthName}</strong> {item.billingYear}
                    </td>
                    <td>₹{item.expectedAmount.toLocaleString('en-IN')}</td>
                    <td className="fee-text-green">
                      {item.paidAmount > 0 ? `₹${item.paidAmount.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className={item.dueAmount > 0 ? 'fee-text-red' : 'fee-text-muted'}>
                      {item.dueAmount > 0 ? `₹${item.dueAmount.toLocaleString('en-IN')}` : '₹0'}
                    </td>
                    <td>
                      <span
                        className={`fee-badge ${
                          item.status === 'PAID'
                            ? 'fee-badge--paid'
                            : item.status === 'PARTIAL'
                            ? 'fee-badge--partial'
                            : 'fee-badge--pending'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Verified Payment Receipts Card */}
        <div className="student-fee-card">
          <div className="student-fee-card__header">
            <div className="student-fee-card__title-wrap">
              <FileText size={18} />
              <h4 className="student-fee-card__title">Verified Payment Receipts ({profile.payments.length})</h4>
            </div>
            <span className="student-fee-card__subtitle">Authoritative Transaction History</span>
          </div>

          {profile.payments.length === 0 ? (
            <div className="fee-empty-state">
              <FileText size={32} className="fee-empty-state__icon" />
              <h4>No payment transactions on record</h4>
              <p>No payments have been recorded for this student yet.</p>
            </div>
          ) : (
            <div className="student-fee-receipts-list">
              {profile.payments.map((p) => {
                const isExpanded = expandedPaymentId === p.id;
                return (
                  <div key={p.id} className="fee-receipt-card">
                    <div
                      className="fee-receipt-card__header"
                      onClick={() => togglePayment(p.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="fee-receipt-card__main-info">
                        <span className="fee-receipt-card__number">{p.receiptNumber}</span>
                        <span className="fee-receipt-card__date">{p.paymentDate}</span>
                        <span className="fee-badge fee-badge--mode">{p.paymentMode.toUpperCase()}</span>
                      </div>

                      <div className="fee-receipt-card__amount-row">
                        <span className="fee-receipt-card__amount">₹{p.amount.toLocaleString('en-IN')}</span>
                        <button
                          type="button"
                          className="fee-receipt-card__toggle"
                          aria-label="Toggle allocation details"
                        >
                          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="fee-receipt-card__details">
                        {p.notes && (
                          <p className="fee-receipt-card__remarks">
                            <strong>Remarks:</strong> {p.notes}
                          </p>
                        )}

                        <h5 className="fee-allocations-title">Itemized Payment Breakdown:</h5>
                        <div className="fee-allocations-table-wrap">
                          <table className="fee-allocations-table">
                            <thead>
                              <tr>
                                <th>Category</th>
                                <th>Billing Period</th>
                                <th>Allocated Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {p.allocations.map((a) => (
                                <tr key={a.id}>
                                  <td>
                                    <span className="fee-alloc-type">
                                      {a.allocationType === 'monthly_fee'
                                        ? 'Monthly Tuition Fee'
                                        : a.allocationType === 'old_dues'
                                        ? 'Old Fee / Previous Dues'
                                        : a.allocationType === 'admission_fee'
                                        ? 'Admission / Composite Fee'
                                        : 'Advance Deposit'}
                                    </span>
                                  </td>
                                  <td>
                                    {a.billingMonthName ? `${a.billingMonthName} ${a.billingYear || 2026}` : '—'}
                                  </td>
                                  <td className="fee-text-bold">₹{a.amount.toLocaleString('en-IN')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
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
    </div>
  );
}
