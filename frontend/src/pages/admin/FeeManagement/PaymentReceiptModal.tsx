// ============================================
// JPID PUBLIC SCHOOL — Official Payment Receipt Modal
// ============================================

import React, { useState, useEffect } from 'react';
import { X, Printer, CheckCircle, Calendar, CreditCard, User, Hash, Loader2 } from 'lucide-react';
import type { FeePaymentRecord } from '../../../types/feeTypes';
import { FeeService } from '../../../services/fees/feeService';
import './PaymentReceiptModal.css';

interface PaymentReceiptModalProps {
  payment: FeePaymentRecord;
  onClose: () => void;
  onOpenStudentProfile?: (admissionNumber: string) => void;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  payment,
  onClose,
  onOpenStudentProfile: _onOpenStudentProfile,
}) => {
  const [receiptData, setReceiptData] = useState<FeePaymentRecord>(payment);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  // Ensure full receipt data and allocations are loaded
  useEffect(() => {
    setReceiptData(payment);
    if (!payment.allocations || payment.allocations.length === 0) {
      const identifier = payment.receiptNumber || payment.id;
      if (identifier) {
        setLoadingDetails(true);
        FeeService.getPaymentDetails(identifier)
          .then((fullData) => {
            if (fullData) {
              setReceiptData(fullData);
            }
          })
          .catch((err) => {
            console.warn('Could not fetch extra receipt allocations:', err);
          })
          .finally(() => {
            setLoadingDetails(false);
          });
      }
    }
  }, [payment]);

  useEffect(() => {
    const handleBeforePrint = () => {
      document.body.classList.add('fee-receipt-printing');
    };
    const handleAfterPrint = () => {
      document.body.classList.remove('fee-receipt-printing');
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      document.body.classList.remove('fee-receipt-printing');
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  const handlePrint = () => {
    if (loadingDetails) return;
    document.body.classList.add('fee-receipt-printing');
    requestAnimationFrame(() => {
      window.print();
    });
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
            disabled={loadingDetails}
            title="Print Official Receipt"
          >
            {loadingDetails ? (
              <>
                <Loader2 size={16} className="fee-receipt-spinner" />
                <span>Loading Details...</span>
              </>
            ) : (
              <>
                <Printer size={16} />
                <span>Print Receipt</span>
              </>
            )}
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
        <div className="fee-receipt-paper printable-content" id="fee-printable-receipt">
          {/* Header */}
          <div className="fee-receipt-header">
            <div className="fee-receipt-header__brand">
              <h2 className="fee-receipt-school-name" id="receipt-title">JPID PUBLIC SCHOOL</h2>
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
                {receiptData.receiptNumber}
              </strong>
            </div>

            <div className="fee-receipt-meta-item">
              <span className="fee-receipt-meta-label">
                <Calendar size={13} />
                Payment Date:
              </span>
              <strong className="fee-receipt-meta-val">{receiptData.paymentDate}</strong>
            </div>

            <div className="fee-receipt-meta-item">
              <span className="fee-receipt-meta-label">
                <CreditCard size={13} />
                Payment Mode:
              </span>
              <span className="fee-receipt-badge-mode">
                {(receiptData.paymentMode || 'CASH').toUpperCase()}
              </span>
            </div>

            {receiptData.transactionReference && (
              <div className="fee-receipt-meta-item">
                <span className="fee-receipt-meta-label">Reference No:</span>
                <span className="fee-receipt-meta-val">{receiptData.transactionReference}</span>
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
                <h4 className="fee-receipt-student-name">{receiptData.studentName}</h4>
                <div className="fee-receipt-student-sub">
                  <span>Admission No: <strong>{receiptData.admissionNumber}</strong></span>
                </div>
              </div>
            </div>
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
                {receiptData.allocations && receiptData.allocations.length > 0 ? (
                  receiptData.allocations.map((alloc, idx) => (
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
                          ? `${alloc.billingMonthName} ${alloc.billingYear || 2027}`
                          : `General Session ${(receiptData.academicSessionName || '2027-28').replace('-', '–')}`}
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
                    <td>Academic Session {(receiptData.academicSessionName || '2027-28').replace('-', '–')}</td>
                    <td style={{ textAlign: 'right' }} className="fee-receipt-amt">
                      ₹{receiptData.amount.toLocaleString('en-IN')}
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
                    ₹{receiptData.amount.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Remarks */}
          {receiptData.notes && (
            <div className="fee-receipt-notes">
              <span className="fee-receipt-notes-label">Remarks:</span>
              <p className="fee-receipt-notes-val">{receiptData.notes}</p>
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
