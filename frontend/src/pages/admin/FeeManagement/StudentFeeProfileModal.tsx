// ============================================
// JPID PUBLIC SCHOOL — Student Fee Profile Modal
// ============================================

import { useState } from 'react';
import {
  X,
  User,
  Calendar,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PlusCircle,
  FileText,
} from 'lucide-react';
import type {
  StudentFeeProfile,
  CreatePaymentInput,
  AllocationCategory,
} from '../../../types/feeTypes';
import { FeeService } from '../../../services/fees/feeService';
import './StudentFeeProfileModal.css';

interface StudentFeeProfileModalProps {
  profile: StudentFeeProfile;
  onClose: () => void;
  onPaymentSuccess?: () => void;
}

export function StudentFeeProfileModal({
  profile,
  onClose,
  onPaymentSuccess,
}: StudentFeeProfileModalProps) {
  const [activeSubTab, setActiveSubTab] = useState<'ledger' | 'payments' | 'new-payment'>('ledger');
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);

  // New Payment Form State
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank_transfer' | 'cheque'>('cash');
  const [receiptNumber, setReceiptNumber] = useState<string>(`RCP-${Date.now().toString().slice(-6)}`);
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [allocationType, setAllocationType] = useState<AllocationCategory>('monthly_fee');
  const [allocationMonth, setAllocationMonth] = useState<number>(4); // April default
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const student = profile.student;

  const toggleExpandPayment = (id: string) => {
    setExpandedPaymentId(expandedPaymentId === id ? null : id);
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const amt = parseFloat(paymentAmount);
    if (isNaN(amt) || amt <= 0) {
      setFormError('Please enter a valid payment amount.');
      return;
    }

    if (!receiptNumber.trim()) {
      setFormError('Receipt number is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const input: CreatePaymentInput = {
        studentId: student.studentId,
        amount: amt,
        paymentDate,
        paymentMode,
        receiptNumber: receiptNumber.trim(),
        notes: paymentNotes.trim() || undefined,
        allocations: [
          {
            amount: amt,
            allocationType,
            billingMonth: allocationType === 'monthly_fee' ? allocationMonth : undefined,
            billingYear: 2026,
            notes: paymentNotes.trim() || undefined,
          },
        ],
      };

      await FeeService.recordPayment(input);
      setFormSuccess(`Payment ${receiptNumber} recorded successfully!`);
      setPaymentAmount('');
      setReceiptNumber(`RCP-${Date.now().toString().slice(-6)}`);
      setPaymentNotes('');

      if (onPaymentSuccess) {
        setTimeout(() => {
          onPaymentSuccess();
        }, 800);
      }
    } catch (err: any) {
      setFormError(err.message || 'Failed to record payment transaction.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fee-modal-overlay" role="dialog" aria-modal="true">
      <div className="fee-modal-container">
        {/* Modal Header */}
        <div className="fee-modal-header">
          <div className="fee-modal-header__info">
            <div className="fee-modal-header__avatar">
              <User size={24} />
            </div>
            <div>
              <div className="fee-modal-header__title-row">
                <h2 className="fee-modal-header__title">{student.studentName}</h2>
                <span className="fee-badge fee-badge--adm">{student.admissionNumber}</span>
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
              <p className="fee-modal-header__subtitle">
                Class {student.className} • Section {student.sectionName} • Roll {student.rollNumber ?? '—'} • Phone:{' '}
                {student.mobileNumber || 'N/A'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="fee-modal-close-btn"
            onClick={onClose}
            aria-label="Close fee profile"
          >
            <X size={20} />
          </button>
        </div>

        {/* Structure Banner */}
        <div className="fee-structure-banner">
          <div className="fee-structure-banner__item">
            <span className="fee-structure-banner__label">Fee Structure:</span>
            <span className="fee-structure-banner__value">{profile.feeStructure.name}</span>
          </div>
          <div className="fee-structure-banner__item">
            <span className="fee-structure-banner__label">Monthly Tuition:</span>
            <span className="fee-structure-banner__value fee-structure-banner__value--highlight">
              ₹{profile.feeStructure.monthlyTuitionFee.toLocaleString('en-IN')}/mo
            </span>
          </div>
        </div>

        {/* Financial KPI Summary Cards */}
        <div className="fee-modal-kpis">
          <div className="fee-kpi-card fee-kpi-card--deposited">
            <span className="fee-kpi-card__label">Total Deposited</span>
            <span className="fee-kpi-card__value">₹{student.totalHistoricalPaid.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--outstanding">
            <span className="fee-kpi-card__label">Outstanding Due</span>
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
            <span className="fee-kpi-card__label">Admission/Composite</span>
            <span className="fee-kpi-card__value">₹{student.admissionFeesPaid.toLocaleString('en-IN')}</span>
          </div>

          <div className="fee-kpi-card fee-kpi-card--advance">
            <span className="fee-kpi-card__label">Advance Credit</span>
            <span className="fee-kpi-card__value">₹{student.advanceCredit.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="fee-modal-tabs" role="tablist">
          <button
            type="button"
            className={`fee-modal-tab ${activeSubTab === 'ledger' ? 'fee-modal-tab--active' : ''}`}
            onClick={() => setActiveSubTab('ledger')}
          >
            <Calendar size={16} />
            <span>Month-wise Ledger (2026–27)</span>
          </button>

          <button
            type="button"
            className={`fee-modal-tab ${activeSubTab === 'payments' ? 'fee-modal-tab--active' : ''}`}
            onClick={() => setActiveSubTab('payments')}
          >
            <CreditCard size={16} />
            <span>Payment Receipts ({profile.payments.length})</span>
          </button>

          <button
            type="button"
            className={`fee-modal-tab ${activeSubTab === 'new-payment' ? 'fee-modal-tab--active' : ''}`}
            onClick={() => setActiveSubTab('new-payment')}
          >
            <PlusCircle size={16} />
            <span>Record Payment</span>
          </button>
        </div>

        {/* Modal Content Panels */}
        <div className="fee-modal-body">
          {/* 1. Month-Wise Fee Ledger */}
          {activeSubTab === 'ledger' && (
            <div className="fee-ledger-view">
              <div className="fee-table-responsive">
                <table className="fee-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Expected Fee</th>
                      <th>Amount Paid</th>
                      <th>Balance Due</th>
                      <th>Status</th>
                      <th>Allocations</th>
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
                        <td>
                          {item.allocations.length > 0 ? (
                            <span className="fee-tag">
                              {item.allocations.length} receipt{item.allocations.length > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="fee-text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. Payment Receipts List */}
          {activeSubTab === 'payments' && (
            <div className="fee-payments-view">
              {profile.payments.length === 0 ? (
                <div className="fee-empty-state">
                  <FileText size={36} className="fee-empty-state__icon" />
                  <h4>No payment receipts recorded</h4>
                  <p>This student currently has zero historical payment transactions on record.</p>
                </div>
              ) : (
                <div className="fee-receipts-list">
                  {profile.payments.map((p) => {
                    const isExpanded = expandedPaymentId === p.id;
                    return (
                      <div key={p.id} className="fee-receipt-card">
                        <div
                          className="fee-receipt-card__header"
                          onClick={() => toggleExpandPayment(p.id)}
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

                        {/* Expandable itemized allocations */}
                        {isExpanded && (
                          <div className="fee-receipt-card__details">
                            {p.notes && (
                              <p className="fee-receipt-card__remarks">
                                <strong>Remarks:</strong> {p.notes}
                              </p>
                            )}

                            <h5 className="fee-allocations-title">Itemized Allocations Breakdown:</h5>
                            <div className="fee-allocations-table-wrap">
                              <table className="fee-allocations-table">
                                <thead>
                                  <tr>
                                    <th>Category</th>
                                    <th>Period / Month</th>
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
                                            : 'Advance Fee'}
                                        </span>
                                      </td>
                                      <td>{a.billingMonthName ? `${a.billingMonthName} ${a.billingYear || 2026}` : '—'}</td>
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
          )}

          {/* 3. New Payment Entry Form */}
          {activeSubTab === 'new-payment' && (
            <div className="fee-new-payment-view">
              <form className="fee-payment-form" onSubmit={handleCreatePayment}>
                {formError && (
                  <div className="fee-alert fee-alert--error">
                    <AlertCircle size={18} />
                    <span>{formError}</span>
                  </div>
                )}

                {formSuccess && (
                  <div className="fee-alert fee-alert--success">
                    <CheckCircle2 size={18} />
                    <span>{formSuccess}</span>
                  </div>
                )}

                <div className="fee-form-grid">
                  <div className="fee-form-group">
                    <label htmlFor="receiptNumber">Receipt Number *</label>
                    <input
                      id="receiptNumber"
                      type="text"
                      className="fee-input"
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                      required
                    />
                  </div>

                  <div className="fee-form-group">
                    <label htmlFor="paymentDate">Payment Date *</label>
                    <input
                      id="paymentDate"
                      type="date"
                      className="fee-input"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      required
                    />
                  </div>

                  <div className="fee-form-group">
                    <label htmlFor="paymentMode">Payment Mode *</label>
                    <select
                      id="paymentMode"
                      className="fee-select"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as any)}
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI / Online</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="cheque">Cheque</option>
                    </select>
                  </div>

                  <div className="fee-form-group">
                    <label htmlFor="paymentAmount">Amount Paid (₹) *</label>
                    <input
                      id="paymentAmount"
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder={`e.g. ${student.monthlyTuitionFee}`}
                      className="fee-input"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      required
                    />
                  </div>

                  <div className="fee-form-group">
                    <label htmlFor="allocationType">Fee Allocation Category *</label>
                    <select
                      id="allocationType"
                      className="fee-select"
                      value={allocationType}
                      onChange={(e) => setAllocationType(e.target.value as any)}
                    >
                      <option value="monthly_fee">Monthly Tuition Fee</option>
                      <option value="old_dues">Old Dues / Previous Balance</option>
                      <option value="admission_fee">Admission / Composite Fee</option>
                      <option value="advance">Advance Deposit</option>
                    </select>
                  </div>

                  {allocationType === 'monthly_fee' && (
                    <div className="fee-form-group">
                      <label htmlFor="allocationMonth">Billing Month (2026–27) *</label>
                      <select
                        id="allocationMonth"
                        className="fee-select"
                        value={allocationMonth}
                        onChange={(e) => setAllocationMonth(parseInt(e.target.value, 10))}
                      >
                        <option value={4}>April 2026</option>
                        <option value={5}>May 2026</option>
                        <option value={6}>June 2026</option>
                        <option value={7}>July 2026</option>
                        <option value={8}>August 2026</option>
                        <option value={9}>September 2026</option>
                        <option value={10}>October 2026</option>
                        <option value={11}>November 2026</option>
                        <option value={12}>December 2026</option>
                        <option value={1}>January 2027</option>
                        <option value={2}>February 2027</option>
                        <option value={3}>March 2027</option>
                      </select>
                    </div>
                  )}

                  <div className="fee-form-group fee-form-group--full">
                    <label htmlFor="paymentNotes">Notes / Remarks</label>
                    <input
                      id="paymentNotes"
                      type="text"
                      placeholder="Optional remarks (e.g. With ID card fee)"
                      className="fee-input"
                      value={paymentNotes}
                      onChange={(e) => setPaymentNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="fee-form-actions">
                  <button type="submit" className="fee-btn fee-btn--primary" disabled={isSubmitting}>
                    {isSubmitting ? 'Recording Payment...' : 'Record Payment & Allocate'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
