// ============================================
// JPID PUBLIC SCHOOL — Migration Fee Engine
// ============================================
// Maps legacy monthly fees and deposited collections into
// shared fee structures, monthly components, payment allocations,
// advance credits, and opening balance liabilities.
// ============================================

import {
  type IndianMonthNumber,
  type NormalizedStudentFeeRow,
  type ProposedFeeStructure,
  type ProposedStudentPlan,
  MONTH_ORDER,
  INDIAN_MONTH_NAMES,
} from './types.js';

export class MigrationFeeEngine {
  /**
   * Discovers distinct monthly fee amounts across all valid rows
   * and generates shared fee structures to avoid duplicate structures.
   */
  static buildSharedFeeStructures(rows: NormalizedStudentFeeRow[]): Map<number, ProposedFeeStructure> {
    const structures = new Map<number, ProposedFeeStructure>();

    for (const row of rows) {
      const fee = row.monthlyFee;
      if (!structures.has(fee)) {
        structures.set(fee, {
          monthlyAmount: fee,
          name: `Tuition Fee Plan — ₹${fee}/month`,
          frequency: 'monthly',
          studentsAssignedCount: 0,
        });
      }
      const item = structures.get(fee)!;
      item.studentsAssignedCount++;
    }

    return structures;
  }

  /**
   * Generates complete proposed plan for each student:
   * 1. Student master details (admission number, admission ID, name, phone).
   * 2. Fee assignment to shared structure.
   * 3. Opening balance record for historical arrears (if present).
   * 4. Fee payments & monthly allocations (April=4 .. March=3).
   * 5. Excess deposit preservation as advance credit without fake future payments.
   */
  static buildStudentPlan(
    row: NormalizedStudentFeeRow,
    migrationDate: string = new Date().toISOString().split('T')[0]
  ): ProposedStudentPlan {
    const admissionId = `ADM-${row.admissionNumber}`;
    const monthlyFee = row.monthlyFee;

    // 1. Opening balance calculation (historical arrears brought forward)
    let openingBalance: ProposedStudentPlan['openingBalance'];
    if (row.openingBalanceReported && row.openingBalanceReported > 0) {
      openingBalance = {
        amount: row.openingBalanceReported,
        balanceType: 'due',
        sourceReference: `Legacy System Export — Arrears`,
      };
    }

    // 2. Monthly payment allocations
    const allocations: Array<{
      month: IndianMonthNumber;
      amount: number;
      allocationType: 'fee' | 'advance';
    }> = [];

    let totalAllocated = 0;

    for (const monthNum of MONTH_ORDER) {
      const deposited = row.monthDeposits[monthNum] || 0;
      if (deposited > 0) {
        if (deposited <= monthlyFee) {
          // Standard or partial payment for this month
          allocations.push({
            month: monthNum,
            amount: deposited,
            allocationType: 'fee',
          });
          totalAllocated += deposited;
        } else {
          // Deposited more than standard monthly fee for this single month
          // Allocate standard monthly fee, attribute remainder to advance
          allocations.push({
            month: monthNum,
            amount: monthlyFee,
            allocationType: 'fee',
          });
          const surplus = deposited - monthlyFee;
          allocations.push({
            month: monthNum,
            amount: surplus,
            allocationType: 'advance',
          });
          totalAllocated += deposited;
        }
      }
    }

    // 3. Build payment records if any money was deposited
    const payments: ProposedStudentPlan['payments'] = [];
    if (totalAllocated > 0) {
      payments.push({
        amount: totalAllocated,
        receiptNumber: row.receiptNumber || `MIG-REC-${row.admissionNumber}`,
        paymentMode: 'cash',
        paymentDate: migrationDate,
        isMigrated: true,
        migrationSource: 'legacy_fee_export',
        allocations,
      });
    }

    return {
      admissionNumber: row.admissionNumber,
      admissionId,
      fullName: row.studentName,
      contactPhone: row.mobileNumber,
      monthlyFee,
      openingBalance,
      payments,
    };
  }
}
