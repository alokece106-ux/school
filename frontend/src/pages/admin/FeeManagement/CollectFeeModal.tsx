// ============================================
// JPID PUBLIC SCHOOL — Admin Collect Fee Modal
// ============================================
// 3-Step fee collection workflow:
//   Step 1: Search & select student
//   Step 2: Select pending months / enter amount + payment details
//   Step 3: Success + Printable Receipt
// ============================================

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Search,
  User,
  ChevronRight,
  CreditCard,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Printer,
  ArrowLeft,
} from 'lucide-react';
import type {
  StudentFeeSummary,
  StudentFeeProfile,
  MonthlyLedgerItem,
  FeePaymentRecord,
  PaymentMode,
} from '../../../types/feeTypes';
import { FeeService } from '../../../services/fees/feeService';
import './CollectFeeModal.css';

interface CollectFeeModalProps {
  onClose: () => void;
  onSuccess: (payment?: FeePaymentRecord) => void;
}

type Step = 'search' | 'collect' | 'success';

const PAYMENT_MODE_OPTIONS: { value: PaymentMode; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'online', label: 'Online' },
  { value: 'other', label: 'Other' },
];

const ACADEMIC_MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

function computeAllocations(
  selectedMonths: MonthlyLedgerItem[],
  payAmount: number
): Array<{ month: MonthlyLedgerItem; allocatedAmount: number }> {
  const sorted = [...selectedMonths].sort(
    (a, b) =>
      ACADEMIC_MONTH_ORDER.indexOf(a.monthNumber) - ACADEMIC_MONTH_ORDER.indexOf(b.monthNumber)
  );
  let remaining = payAmount;
  return sorted.map((month) => {
    if (remaining <= 0) return { month, allocatedAmount: 0 };
    const alloc = Math.min(month.dueAmount, remaining);
    remaining -= alloc;
    return { month, allocatedAmount: alloc };
  });
}

export function CollectFeeModal({ onClose, onSuccess }: CollectFeeModalProps) {
  const [step, setStep] = useState<Step>('search');

  // Step 1
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StudentFeeSummary[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Step 2
  const [selectedStudent, setSelectedStudent] = useState<StudentFeeSummary | null>(null);
  const [profile, setProfile] = useState<StudentFeeProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [selectedMonths, setSelectedMonths] = useState<Set<string>>(new Set());
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Step 3
  const [completedPayment, setCompletedPayment] = useState<FeePaymentRecord | null>(null);

  useEffect(() => {
    if (step === 'search') setTimeout(() => searchRef.current?.focus(), 100);
  }, [step]);

  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await FeeService.searchStudents({ search: searchQuery.trim(), limit: 8 });
        setSearchResults(res.data);
      } catch { setSearchResults([]); }
      finally { setIsSearching(false); }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectStudent = useCallback(async (student: StudentFeeSummary) => {
    setSelectedStudent(student);
    setLoadingProfile(true);
    setProfile(null);
    setSelectedMonths(new Set());
    setPaymentAmount('');
    setSubmitError(null);
    try {
      const p = await FeeService.getStudentProfile(student.admissionNumber);
      setProfile(p);
    } catch (err: any) {
      setSubmitError(`Failed to load profile: ${err.message}`);
    } finally { setLoadingProfile(false); }
    setStep('collect');
  }, []);

  const pendingMonths = profile?.ledger.filter((m) => m.status !== 'PAID') ?? [];

  const mkKey = (m: MonthlyLedgerItem) => `${m.monthNumber}-${m.billingYear}`;

  const toggleMonth = (monthKey: string) => {
    setSelectedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(monthKey)) next.delete(monthKey);
      else next.add(monthKey);
      const newTotal = pendingMonths
        .filter((m) => next.has(mkKey(m)))
        .reduce((sum, m) => sum + m.dueAmount, 0);
      if (newTotal > 0) setPaymentAmount(newTotal.toFixed(0));
      return next;
    });
  };

  const isManualMode = selectedMonths.size === 0;
  const selectedMonthList = pendingMonths.filter((m) => selectedMonths.has(mkKey(m)));
  const targetMonths = isManualMode ? pendingMonths : selectedMonthList;
  const targetTotal = targetMonths.reduce((sum, m) => sum + m.dueAmount, 0);
  const selectedTotal = selectedMonthList.reduce((sum, m) => sum + m.dueAmount, 0);
  const payAmount = parseFloat(paymentAmount) || 0;

  const allocations = computeAllocations(targetMonths, payAmount);
  const allocatedFeeTotal = allocations.reduce((sum, a) => sum + a.allocatedAmount, 0);
  const advanceAmount = Math.max(0, Math.round((payAmount - allocatedFeeTotal) * 100) / 100);
  const isOverpay = advanceAmount > 0.01;
  const isUnderpay = !isManualMode && (payAmount - targetTotal) < -0.01 && targetMonths.length > 0;
  const remainingDueAfterPay = isManualMode
    ? Math.max(0, Math.round((targetTotal - payAmount) * 100) / 100)
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!selectedStudent || !profile) return;
    if (payAmount <= 0) {
      setSubmitError('Please enter a valid payment amount greater than ₹0.');
      return;
    }

    const allocationItems: Array<{
      billingMonth?: number;
      billingYear?: number;
      amount: number;
      allocationType: 'monthly_fee' | 'advance';
      notes?: string;
    }> = [];

    let usedTotal = 0;
    for (const alloc of allocations) {
      if (alloc.allocatedAmount <= 0) continue;
      const rounded = Math.round(alloc.allocatedAmount * 100) / 100;
      allocationItems.push({
        billingMonth: alloc.month.monthNumber,
        billingYear: alloc.month.billingYear,
        amount: rounded,
        allocationType: 'monthly_fee',
      });
      usedTotal += rounded;
    }
    const remainingForAdvance = Math.round((payAmount - usedTotal) * 100) / 100;
    if (remainingForAdvance > 0.01) {
      allocationItems.push({
        amount: remainingForAdvance,
        allocationType: 'advance',
        notes: isManualMode ? 'Advance payment (manual collection)' : 'Advance payment',
      });
      usedTotal += remainingForAdvance;
    }
    const drift = Math.round((payAmount - usedTotal) * 100) / 100;
    if (Math.abs(drift) > 0.001 && allocationItems.length > 0) {
      allocationItems[allocationItems.length - 1].amount =
        Math.round((allocationItems[allocationItems.length - 1].amount + drift) * 100) / 100;
    }

    setIsSubmitting(true);
    try {
      const clientTxRef = `col_${selectedStudent.studentId.slice(0, 8)}_${Date.now()}`;
      const result = await FeeService.recordPayment({
        studentId: selectedStudent.studentId,
        amount: payAmount,
        paymentDate: paymentDate || new Date().toISOString().split('T')[0],
        paymentMode,
        autoGenerateReceipt: true,
        transactionReference: clientTxRef,
        notes: paymentNotes.trim() || undefined,
        allocations: allocationItems,
      });
      setCompletedPayment(result);
      setStep('success');
      onSuccess(result);
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to record payment. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="cfm-backdrop" role="dialog" aria-modal="true" aria-label="Collect Fee">
      <div className="cfm-dialog">

        {/* ── Header ── */}
        <div className="cfm-header">
          <div className="cfm-header__left">
            {step !== 'search' && (
              <button type="button" className="cfm-back-btn"
                onClick={() => { if (step === 'collect') setStep('search'); else if (step === 'success') setStep('collect'); }}>
                <ArrowLeft size={16} />
              </button>
            )}
            <div>
              <h2 className="cfm-header__title">
                {step === 'search' && 'Collect Fee'}
                {step === 'collect' && `Collect Fee — ${selectedStudent?.studentName}`}
                {step === 'success' && 'Payment Successful'}
              </h2>
              <p className="cfm-header__sub">
                {step === 'search' && 'Search for a student to collect fee'}
                {step === 'collect' && `${selectedStudent?.admissionNumber} · Class ${selectedStudent?.className} ${selectedStudent?.sectionName}`}
                {step === 'success' && completedPayment?.receiptNumber}
              </p>
            </div>
          </div>
          <button type="button" className="cfm-close-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        {/* Steps indicator */}
        <div className="cfm-steps no-print">
          {(['search', 'collect', 'success'] as Step[]).map((s, i) => (
            <div key={s} className={`cfm-step ${step === s ? 'cfm-step--active' : ''} ${
              (step === 'collect' && i === 0) || (step === 'success' && i < 2) ? 'cfm-step--done' : ''
            }`}>
              <div className="cfm-step__dot">{i + 1}</div>
              <span className="cfm-step__label">{s === 'search' ? 'Student' : s === 'collect' ? 'Payment' : 'Receipt'}</span>
              {i < 2 && <ChevronRight size={14} className="cfm-step__sep" />}
            </div>
          ))}
        </div>

        {/* ════════════ STEP 1: SEARCH ════════════ */}
        {step === 'search' && (
          <div className="cfm-body">
            <div className="cfm-search-wrap">
              <Search size={18} className="cfm-search-icon" />
              <input ref={searchRef} type="text" className="cfm-search-input"
                placeholder="Search by admission number, name, or mobile..."
                value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} autoComplete="off" />
              {isSearching && <div className="cfm-spinner cfm-spinner--sm" />}
            </div>
            {searchQuery.trim() ? (
              <div className="cfm-search-results">
                {searchResults.length === 0 && !isSearching ? (
                  <div className="cfm-empty"><User size={36} /><p>No students found for "<strong>{searchQuery}</strong>"</p></div>
                ) : searchResults.map((s) => (
                  <button key={s.studentId} type="button" className="cfm-student-card" onClick={() => handleSelectStudent(s)}>
                    <div className="cfm-student-card__avatar"><User size={20} /></div>
                    <div className="cfm-student-card__info">
                      <div className="cfm-student-card__name">{s.studentName}</div>
                      <div className="cfm-student-card__meta">
                        <code className="cfm-badge cfm-badge--adm">{s.admissionNumber}</code>
                        <span>Class {s.className} · {s.sectionName}</span>
                        {s.rollNumber != null && <span>Roll {s.rollNumber}</span>}
                        {s.mobileNumber && <span>{s.mobileNumber}</span>}
                      </div>
                    </div>
                    <div className="cfm-student-card__right">
                      <span className={`cfm-status-pill cfm-status-pill--${s.feeStatus.toLowerCase()}`}>{s.feeStatus}</span>
                      <span className="cfm-student-card__due">₹{s.currentOutstandingDue.toLocaleString('en-IN')} due</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="cfm-search-hint">
                <Search size={44} />
                <p>Type a student's <strong>name</strong>, <strong>admission number</strong>, or <strong>mobile</strong> to begin</p>
              </div>
            )}
          </div>
        )}

        {/* ════════════ STEP 2: COLLECT ════════════ */}
        {step === 'collect' && selectedStudent && (
          <div className="cfm-body">
            {loadingProfile ? (
              <div className="cfm-loading"><div className="cfm-spinner" /><p>Loading fee profile…</p></div>
            ) : profile ? (
              <form onSubmit={handleSubmit} noValidate>
                {/* Student info card */}
                <div className="cfm-student-info-card">
                  <div className="cfm-sic-row">
                    <div className="cfm-sic-item"><span className="cfm-sic-label">Student</span><span className="cfm-sic-value cfm-sic-value--name">{selectedStudent.studentName}</span></div>
                    <div className="cfm-sic-item"><span className="cfm-sic-label">Adm. No</span><code className="cfm-badge cfm-badge--adm">{selectedStudent.admissionNumber}</code></div>
                    <div className="cfm-sic-item"><span className="cfm-sic-label">Class</span><span className="cfm-sic-value">Class {selectedStudent.className} · {selectedStudent.sectionName}</span></div>
                    {selectedStudent.rollNumber != null && <div className="cfm-sic-item"><span className="cfm-sic-label">Roll</span><span className="cfm-sic-value">{selectedStudent.rollNumber}</span></div>}
                    {selectedStudent.mobileNumber && <div className="cfm-sic-item"><span className="cfm-sic-label">Mobile</span><span className="cfm-sic-value">{selectedStudent.mobileNumber}</span></div>}
                    <div className="cfm-sic-item"><span className="cfm-sic-label">Monthly Fee</span><span className="cfm-sic-value cfm-sic-value--fee">₹{selectedStudent.monthlyTuitionFee.toLocaleString('en-IN')}/mo</span></div>
                    <div className="cfm-sic-item"><span className="cfm-sic-label">Outstanding</span><span className="cfm-sic-value cfm-sic-value--due">₹{selectedStudent.currentOutstandingDue.toLocaleString('en-IN')}</span></div>
                  </div>
                </div>

                {/* Month tiles */}
                <div className="cfm-section">
                  <div className="cfm-section-header">
                    <h3 className="cfm-section-title"><Calendar size={15} />Month-wise Pending Fee</h3>
                    <span className="cfm-section-hint">Select months to pay, or enter an amount below for auto-allocation</span>
                  </div>
                  {pendingMonths.length === 0 ? (
                    <div className="cfm-empty"><CheckCircle2 size={32} /><p>All monthly fees are fully paid</p></div>
                  ) : (
                    <div className="cfm-month-grid">
                      {pendingMonths.map((month) => {
                        const key = mkKey(month);
                        const isSel = selectedMonths.has(key);
                        return (
                          <button key={key} type="button"
                            className={`cfm-month-tile ${isSel ? 'cfm-month-tile--selected' : ''} cfm-month-tile--${month.status.toLowerCase()}`}
                            onClick={() => toggleMonth(key)} aria-pressed={isSel}>
                            <div className="cfm-month-tile__header">
                              <span className="cfm-month-tile__name">{month.monthName} {month.billingYear}</span>
                              <span className={`cfm-month-tile__status cfm-month-tile__status--${month.status.toLowerCase()}`}>{month.status}</span>
                            </div>
                            <div className="cfm-month-tile__rows">
                              <div className="cfm-month-tile__row"><span>Expected</span><span>₹{month.expectedAmount.toLocaleString('en-IN')}</span></div>
                              {month.paidAmount > 0 && <div className="cfm-month-tile__row cfm-month-tile__row--paid"><span>Paid</span><span>₹{month.paidAmount.toLocaleString('en-IN')}</span></div>}
                              <div className="cfm-month-tile__row cfm-month-tile__row--due"><span>Outstanding</span><strong>₹{month.dueAmount.toLocaleString('en-IN')}</strong></div>
                            </div>
                            {isSel && <div className="cfm-month-tile__check"><CheckCircle2 size={18} /></div>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Payment details */}
                <div className="cfm-section">
                  <div className="cfm-section-header">
                    <h3 className="cfm-section-title"><CreditCard size={15} />Payment Details</h3>
                  </div>
                  <div className="cfm-form-grid">
                    <div className="cfm-form-group cfm-form-group--full">
                      <label className="cfm-label" htmlFor="cfm-amount">
                        Payment Amount <span className="cfm-required">*</span>
                        {selectedMonths.size > 0 ? (
                          <span className="cfm-label-hint">Selected: ₹{selectedTotal.toLocaleString('en-IN')}</span>
                        ) : (
                          <span className="cfm-label-hint">Manual collection (auto-allocates across pending dues)</span>
                        )}
                      </label>
                      <div className="cfm-amount-wrap">
                        <span className="cfm-amount-prefix">₹</span>
                        <input id="cfm-amount" type="number" min="0" step="1" className="cfm-input cfm-input--amount"
                          placeholder="Enter payment amount" value={paymentAmount}
                          onChange={(e) => setPaymentAmount(e.target.value)} required />
                      </div>
                      {isOverpay && (
                        <p className="cfm-field-note cfm-field-note--info">
                          ₹{advanceAmount.toFixed(0)} excess → recorded as advance credit
                        </p>
                      )}
                      {isUnderpay && (
                        <p className="cfm-field-note cfm-field-note--warn">
                          Partial payment → ₹{Math.abs(payAmount - targetTotal).toFixed(0)} will remain outstanding
                        </p>
                      )}
                      {isManualMode && remainingDueAfterPay > 0 && payAmount > 0 && (
                        <p className="cfm-field-note cfm-field-note--warn">
                          Partial payment → ₹{remainingDueAfterPay.toFixed(0)} will remain outstanding across pending months
                        </p>
                      )}
                    </div>

                    <div className="cfm-form-group">
                      <label className="cfm-label" htmlFor="cfm-date">Payment Date <span className="cfm-label-hint">(blank = today)</span></label>
                      <input id="cfm-date" type="date" className="cfm-input" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                    </div>

                    <div className="cfm-form-group">
                      <label className="cfm-label">Payment Mode <span className="cfm-required">*</span></label>
                      <div className="cfm-mode-grid">
                        {PAYMENT_MODE_OPTIONS.map((opt) => (
                          <button key={opt.value} type="button"
                            className={`cfm-mode-btn ${paymentMode === opt.value ? 'cfm-mode-btn--selected' : ''}`}
                            onClick={() => setPaymentMode(opt.value)}>{opt.label}</button>
                        ))}
                      </div>
                    </div>

                    <div className="cfm-form-group cfm-form-group--full">
                      <label className="cfm-label" htmlFor="cfm-notes">Note <span className="cfm-label-optional">(optional)</span></label>
                      <input id="cfm-notes" type="text" className="cfm-input"
                        placeholder="e.g. Paid by father, cheque no. 1234…"
                        value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} maxLength={200} />
                    </div>
                  </div>

                  {/* Allocation preview */}
                  {payAmount > 0 && (
                    <div className="cfm-alloc-preview">
                      <div className="cfm-alloc-preview__header">
                        <h4 className="cfm-alloc-preview__title">Allocation Preview</h4>
                        {isManualMode && (
                          <span className="cfm-alloc-mode-badge">Auto-allocated across pending dues</span>
                        )}
                      </div>
                      <table className="cfm-alloc-table">
                        <thead><tr><th>Month</th><th>Outstanding</th><th>Will Pay</th></tr></thead>
                        <tbody>
                          {allocations
                            .filter((a) => a.allocatedAmount > 0 || !isManualMode)
                            .map(({ month, allocatedAmount }) => (
                              <tr key={mkKey(month)} className={allocatedAmount === 0 ? 'cfm-alloc-row--zero' : ''}>
                                <td>{month.monthName} {month.billingYear}</td>
                                <td>₹{month.dueAmount.toLocaleString('en-IN')}</td>
                                <td className={allocatedAmount > 0 && allocatedAmount < month.dueAmount ? 'cfm-alloc-partial' : ''}>
                                  {allocatedAmount > 0 ? `₹${allocatedAmount.toLocaleString('en-IN')}` : <span className="cfm-alloc-none">—</span>}
                                </td>
                              </tr>
                            ))}
                          {isOverpay && (
                            <tr className="cfm-alloc-row--advance">
                              <td>Advance Credit</td><td>—</td><td>₹{advanceAmount.toFixed(0)}</td>
                            </tr>
                          )}
                        </tbody>
                        <tfoot>
                          <tr>
                            <th>Total</th>
                            <th>₹{targetTotal.toLocaleString('en-IN')}</th>
                            <th>₹{payAmount.toLocaleString('en-IN')}</th>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>

                {submitError && (
                  <div className="cfm-error-banner"><AlertCircle size={16} /><span>{submitError}</span></div>
                )}

                <div className="cfm-footer">
                  <button type="button" className="cfm-btn cfm-btn--ghost" onClick={() => setStep('search')}>← Back</button>
                  <button type="submit" className="cfm-btn cfm-btn--primary"
                    disabled={isSubmitting || payAmount <= 0}>
                    {isSubmitting ? (<><div className="cfm-spinner cfm-spinner--sm" />Processing…</>) : (
                      <><CreditCard size={16} />Collect ₹{payAmount > 0 ? payAmount.toLocaleString('en-IN') : '—'}</>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="cfm-error-banner"><AlertCircle size={16} /><span>{submitError || 'Failed to load profile.'}</span></div>
            )}
          </div>
        )}

        {/* ════════════ STEP 3: SUCCESS + RECEIPT ════════════ */}
        {step === 'success' && completedPayment && (
          <div className="cfm-body">
            <div className="cfm-success-banner no-print">
              <CheckCircle2 size={32} />
              <div>
                <h3>Payment Recorded Successfully!</h3>
                <p>Receipt <strong>{completedPayment.receiptNumber}</strong> has been generated.</p>
              </div>
            </div>

            {/* Printable receipt */}
            <div className="cfm-receipt printable-content" id="cfm-printable-receipt">
              <div className="cfm-receipt__header">
                <div className="cfm-receipt__logo-wrap">
                  <div className="cfm-receipt__logo-circle">
                    <span className="cfm-receipt__logo-text">JPID</span>
                  </div>
                </div>
                <div className="cfm-receipt__school-name">JPID PUBLIC SCHOOL</div>
                <div className="cfm-receipt__school-addr">TARAPURKHURD, BAHRAICH</div>
                <div className="cfm-receipt__type-line">
                  Fee Payment Receipt &nbsp;·&nbsp; <span className="cfm-receipt__rcpno">{completedPayment.receiptNumber}</span>
                </div>
              </div>

              <hr className="cfm-receipt__rule" />

              <div className="cfm-receipt__info-grid">
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Receipt no.</span>
                  <strong className="cfm-receipt__info-val cfm-receipt__info-val--code">{completedPayment.receiptNumber}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Date</span>
                  <strong className="cfm-receipt__info-val">{completedPayment.paymentDate}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Student</span>
                  <strong className="cfm-receipt__info-val">{completedPayment.studentName}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Class</span>
                  <strong className="cfm-receipt__info-val">{selectedStudent?.className} · {selectedStudent?.sectionName}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Roll no.</span>
                  <strong className="cfm-receipt__info-val">{selectedStudent?.rollNumber ?? '—'}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Adm. No.</span>
                  <strong className="cfm-receipt__info-val">{completedPayment.admissionNumber}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Phone</span>
                  <strong className="cfm-receipt__info-val">{selectedStudent?.mobileNumber || '—'}</strong>
                </div>
                <div className="cfm-receipt__info-cell">
                  <span className="cfm-receipt__info-label">Payment mode</span>
                  <strong className="cfm-receipt__info-val">{completedPayment.paymentMode.toUpperCase()}</strong>
                </div>
              </div>

              <hr className="cfm-receipt__rule" />

              <div className="cfm-receipt__amount-row">
                <span className="cfm-receipt__amount-label">Amount paid</span>
                <span className="cfm-receipt__amount-val">₹{completedPayment.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              <div className="cfm-receipt__fee-box">
                {(() => {
                  const special = completedPayment.allocations.filter((a) => a.allocationType !== 'monthly_fee' && a.allocationType !== 'advance');
                  const monthly = completedPayment.allocations.filter((a) => a.allocationType === 'monthly_fee');
                  const advance = completedPayment.allocations.filter((a) => a.allocationType === 'advance');
                  return (
                    <>
                      <div className="cfm-receipt__fee-header">FEE DETAILS</div>
                      {special.map((a, i) => (
                        <div key={i} className="cfm-receipt__fee-row cfm-receipt__fee-row--special">
                          <span>{a.componentName || a.allocationType}</span>
                          <span>₹{a.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                      {monthly.length > 0 && (
                        <>
                          <div className="cfm-receipt__fee-subheader">CURRENT FEE</div>
                          {monthly.map((a, i) => (
                            <div key={i} className="cfm-receipt__fee-row">
                              <span>{a.billingMonthName ? `${a.billingMonthName} ${a.billingYear || ''}`.trim() : 'Monthly Tuition Fee'}</span>
                              <span>₹{a.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                            </div>
                          ))}
                        </>
                      )}
                      {advance.map((a, i) => (
                        <div key={i} className="cfm-receipt__fee-row cfm-receipt__fee-row--advance">
                          <span>Advance Credit</span>
                          <span>₹{a.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                      <div className="cfm-receipt__fee-total">
                        <span>Total Paid</span>
                        <strong>₹{completedPayment.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                      </div>
                    </>
                  );
                })()}
              </div>

              {completedPayment.notes && (
                <div className="cfm-receipt__note">
                  <span className="cfm-receipt__note-label">Note: </span>
                  <span>{completedPayment.notes}</span>
                </div>
              )}

              <div className="cfm-receipt__footer">
                <div className="cfm-receipt__footer-notices">
                  <p>• Computer generated official receipt of JPID Public School.</p>
                  <p>• Retain this receipt for fee reconciliation records.</p>
                </div>
                <div className="cfm-receipt__sign-block">
                  <div className="cfm-receipt__sign-line" />
                  <span>Authorized Signatory / Accounts</span>
                </div>
              </div>
            </div>

            <div className="cfm-success-actions no-print">
              <button type="button" className="cfm-btn cfm-btn--print" onClick={() => window.print()}>
                <Printer size={16} />Print Receipt
              </button>
              <button type="button" className="cfm-btn cfm-btn--ghost" onClick={onClose}>
                Close &amp; Return to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
