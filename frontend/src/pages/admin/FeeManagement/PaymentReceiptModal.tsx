// ============================================
// JPID PUBLIC SCHOOL — Official Payment Receipt Modal
// ============================================

import React from 'react';
import { X, Printer, CheckCircle, Calendar, CreditCard, User, Hash } from 'lucide-react';
import type { FeePaymentRecord } from '../../../types/feeTypes';
import './PaymentReceiptModal.css';

interface PaymentReceiptModalProps {
  payment: FeePaymentRecord;
  onClose: () => void;
  onOpenStudentProfile?: (admissionNumber: string) => void;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  payment,
  onClose,
  onOpenStudentProfile,
}) => {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fee-receipt-modal-backdrop" onClick={onClose}>
      <div
        className="fee-receipt-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
      >
        {/* Modal Actions Bar (hidden on print) */}
        <div className="fee-receipt-modal__actions no-print">
          <button
            type="button"
            className="fee-receipt-print-btn"
            onClick={handlePrint}
            title="Print Official Receipt"
          >
            <Printer size={16} />
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            className="fee-receipt-close-btn"
            onClick={onClose}
            aria-label="Close receipt"
          >
            <X size={20} />
          </button>
        </div>

        {/* Printable Receipt Paper */}
        <div className="fee-receipt-paper printable-content">
          {/* Header */}
          <div className="fee-receipt-header">
            <div className="fee-receipt-header__brand">
              <h2 className="fee-receipt-school-name">JPID PUBLIC SCHOOL</h2>
              <p className="fee-receipt-school-sub">Affiliated to CBSE, New Delhi • Established 2000</p>
              <p className="fee-receipt-school-loc">Knowledge • Wisdom • Excellence</p>
            </div>
            <div className="fee-receipt-header__badge-wrap">
              <span className="fee-receipt-type-badge">OFFICIAL FEE RECEIPT</span>
              <span className="fee-receipt-status-pill">
                <CheckCircle size={14} />
                <span>PAID</span>
              </span>
            </div>
          </div>

          <div className="fee-receipt-divider" />

          {/* Key Receipt Meta Grid */}
          <div className="fee-receipt-meta-grid">
            <div className="fee-receipt-meta-item">
              <span className="fee-receipt-meta-label">
                <Hash size={13} />
                Receipt Number:
              </span>
              <strong className="fee-receipt-meta-val fee-receipt-meta-val--code">
                {payment.receiptNumber}
              </strong>
            </div>

            <div className="fee-receipt-meta-item">
              <span className="fee-receipt-meta-label">
                <Calendar size={13} />
                Payment Date:
              </span>
              <strong className="fee-receipt-meta-val">{payment.paymentDate}</strong>
            </div>

            <div className="fee-receipt-meta-item">
              <span className="fee-receipt-meta-label">
                <CreditCard size={13} />
                Payment Mode:
              </span>
              <span className="fee-receipt-badge-mode">
                {payment.paymentMode.toUpperCase()}
              </span>
            </div>

            {payment.transactionReference && (
              <div className="fee-receipt-meta-item">
                <span className="fee-receipt-meta-label">Reference No:</span>
                <span className="fee-receipt-meta-val">{payment.transactionReference}</span>
              </div>
            )}
          </div>

          {/* Student Info Box */}
          <div className="fee-receipt-student-box">
            <div className="fee-receipt-student-info">
              <div className="fee-receipt-student-icon">
                <User size={18} />
              </div>
              <div>
                <h4 className="fee-receipt-student-name">{payment.studentName}</h4>
                <div className="fee-receipt-student-sub">
                  <span>Admission No: <strong>{payment.admissionNumber}</strong></span>
                </div>
              </div>
            </div>

            {onOpenStudentProfile && (
              <button
                type="button"
                className="fee-receipt-profile-btn no-print"
                onClick={() => {
                  onClose();
                  onOpenStudentProfile(payment.admissionNumber);
                }}
              >
                View Full Student Ledger →
              </button>
            )}
          </div>

          {/* Itemized Allocations Breakdown Table */}
          <div className="fee-receipt-allocations-section">
            <h5 className="fee-receipt-section-heading">Payment Allocation Breakdown</h5>
            <table className="fee-receipt-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fee Category</th>
                  <th>Billing Month / Period</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {payment.allocations && payment.allocations.length > 0 ? (
                  payment.allocations.map((alloc, idx) => (
                    <tr key={alloc.id || idx}>
                      <td>{idx + 1}</td>
                      <td>
                        <strong className="fee-receipt-alloc-category">
                          {alloc.componentName ||
                            (alloc.allocationType === 'monthly_fee'
                              ? 'Monthly Tuition Fee'
                              : alloc.allocationType === 'old_dues'
                              ? 'Old Fee / Previous Dues'
                              : alloc.allocationType === 'admission_fee'
                              ? 'Admission / Composite Fee'
                              : 'Advance Credit')}
                        </strong>
                      </td>
                      <td>
                        {alloc.billingMonthName
                          ? `${alloc.billingMonthName} ${alloc.billingYear || 2026}`
                          : 'General Session 2026–27'}
                      </td>
                      <td style={{ textAlign: 'right' }} className="fee-receipt-amt">
                        ₹{alloc.amount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td>1</td>
                    <td>Fee Deposit</td>
                    <td>Academic Session 2026–27</td>
                    <td style={{ textAlign: 'right' }} className="fee-receipt-amt">
                      ₹{payment.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="fee-receipt-total-label">
                    Total Amount Received:
                  </td>
                  <td style={{ textAlign: 'right' }} className="fee-receipt-total-amt">
                    ₹{payment.amount.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Remarks */}
          {payment.notes && (
            <div className="fee-receipt-notes">
              <span className="fee-receipt-notes-label">Remarks:</span>
              <p className="fee-receipt-notes-val">{payment.notes}</p>
            </div>
          )}

          {/* Footer & Signature */}
          <div className="fee-receipt-footer">
            <div className="fee-receipt-footer__notes">
              <p>• Computer generated official receipt of JPID Public School.</p>
              <p>• Retain this receipt for academic fee reconciliation records.</p>
            </div>
            <div className="fee-receipt-footer__sign">
              <div className="fee-receipt-sign-line" />
              <span>Authorized Signatory / Accounts</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
