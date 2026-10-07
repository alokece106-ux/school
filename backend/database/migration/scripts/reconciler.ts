// ============================================
// JPID PUBLIC SCHOOL — Student Reconciliation Engine (Actual Export)
// ============================================

import type {
  ExportStudent,
  ExportPayment,
  ExportAllocation,
  ExportMonthlyStatus,
  StudentReconciliationAudit,
} from './types.js';

export class MigrationReconciler {
  /**
   * Reconciles financial figures for each student between:
   * - fee_payments (actual receipts: amount_paid + admission_fee_amount)
   * - payment_allocations (monthly_fee + old_dues + admission_fee)
   * - monthly_fee_status (monthly_fee_amount, amount_paid, amount_due)
   */
  static reconcileAll(
    students: ExportStudent[],
    payments: ExportPayment[],
    allocations: ExportAllocation[],
    monthlyStatus: ExportMonthlyStatus[]
  ): StudentReconciliationAudit[] {
    // 1. Group payments by student
    const paymentsByStudent = new Map<
      string,
      { amountPaid: number; oldFee: number; admFee: number; total: number }
    >();

    for (const p of payments) {
      const sId = p.student_id;
      const current = paymentsByStudent.get(sId) || {
        amountPaid: 0,
        oldFee: 0,
        admFee: 0,
        total: 0,
      };
      const aPaid = parseFloat(p.amount_paid) || 0;
      const oFee = parseFloat(p.old_fee_amount) || 0;
      const adFee = parseFloat(p.admission_fee_amount) || 0;
      const tValue = aPaid + adFee; // Full economic transaction value

      current.amountPaid += aPaid;
      current.oldFee += oFee;
      current.admFee += adFee;
      current.total += tValue;
      paymentsByStudent.set(sId, current);
    }

    // 2. Group allocations by student
    const allocsByStudent = new Map<
      string,
      { monthly: number; oldDues: number; admission: number; total: number }
    >();

    for (const a of allocations) {
      const sId = a.student_id;
      const current = allocsByStudent.get(sId) || {
        monthly: 0,
        oldDues: 0,
        admission: 0,
        total: 0,
      };
      const amt = parseFloat(a.allocated_amount) || 0;
      if (a.allocation_type === 'monthly_fee') current.monthly += amt;
      else if (a.allocation_type === 'old_dues') current.oldDues += amt;
      else if (a.allocation_type === 'admission_fee') current.admission += amt;
      current.total += amt;
      allocsByStudent.set(sId, current);
    }

    // 3. Group monthly fee status by student
    const statusByStudent = new Map<
      string,
      { expectedFee: number; paidFee: number; dueFee: number; recordsCount: number }
    >();

    for (const st of monthlyStatus) {
      const sId = st.student_id;
      const current = statusByStudent.get(sId) || {
        expectedFee: 0,
        paidFee: 0,
        dueFee: 0,
        recordsCount: 0,
      };
      current.expectedFee += parseFloat(st.monthly_fee_amount) || 0;
      current.paidFee += parseFloat(st.amount_paid) || 0;
      current.dueFee += parseFloat(st.amount_due) || 0;
      current.recordsCount++;
      statusByStudent.set(sId, current);
    }

    // 4. Perform reconciliation per student
    const results: StudentReconciliationAudit[] = [];

    for (const s of students) {
      const sId = s.student_id;
      const pay = paymentsByStudent.get(sId) || { amountPaid: 0, oldFee: 0, admFee: 0, total: 0 };
      const al = allocsByStudent.get(sId) || { monthly: 0, oldDues: 0, admission: 0, total: 0 };
      const st = statusByStudent.get(sId) || { expectedFee: 0, paidFee: 0, dueFee: 0, recordsCount: 0 };

      const monthlyFeeExpected = st.expectedFee;
      const monthlyAmountPaid = al.monthly;
      const oldDuesPaid = al.oldDues;
      const admissionFeesPaid = al.admission;
      const totalHistoricalPayments = pay.total;
      const currentOutstandingDue = st.dueFee;

      // In the source system:
      // Reported monthly status paid fee should match monthly allocations
      const diffMonthlyPaid = monthlyAmountPaid - st.paidFee;
      // Payment total must equal allocation total
      const diffPaymentAlloc = totalHistoricalPayments - al.total;

      let status: StudentReconciliationAudit['reconciliationStatus'] = 'BALANCED';
      let notes = 'Financials balanced across payments, allocations, and monthly status.';

      if (totalHistoricalPayments === 0 && st.paidFee === 0) {
        status = 'NO_PAYMENTS';
        notes = `No payments on record. Full pending amount: ₹${currentOutstandingDue}.`;
      } else if (Math.abs(diffMonthlyPaid) > 0.01 || Math.abs(diffPaymentAlloc) > 0.01) {
        status = 'DISCREPANCY';
        notes = `Discrepancy detected: Pay vs Alloc Diff = ₹${diffPaymentAlloc}, Monthly Status Diff = ₹${diffMonthlyPaid}.`;
      } else if (monthlyAmountPaid > monthlyFeeExpected) {
        status = 'ADVANCE_CREDIT';
        notes = `Student holds advance credit: ₹${monthlyAmountPaid - monthlyFeeExpected}.`;
      }

      results.push({
        studentId: sId,
        admissionNumber: s.admission_number,
        studentName: s.student_name,
        className: s.class,
        sectionName: s.section,
        monthlyFeeExpected,
        monthlyAmountPaid,
        oldDuesPaid,
        admissionFeesPaid,
        totalHistoricalPayments,
        currentOutstandingDue,
        advanceCredit: monthlyAmountPaid > monthlyFeeExpected ? monthlyAmountPaid - monthlyFeeExpected : 0,
        sourceReportedTotalPaid: st.paidFee + oldDuesPaid + admissionFeesPaid,
        sourceReportedTotalDue: st.dueFee,
        differencePaid: diffMonthlyPaid,
        differenceDue: 0,
        reconciliationStatus: status,
        notes,
      });
    }

    return results;
  }
}
