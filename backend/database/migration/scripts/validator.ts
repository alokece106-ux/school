// ============================================
// JPID PUBLIC SCHOOL — Migration Data Validator
// ============================================

import type { NormalizedStudentFeeRow, ValidationError } from './types.js';

export function validateRows(rows: NormalizedStudentFeeRow[]): {
  validRows: NormalizedStudentFeeRow[];
  errors: ValidationError[];
  warnings: ValidationError[];
  duplicateAdmissionNumbers: number[];
} {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // 1. Check for duplicate admission numbers across the dataset
  const admissionOccurrences = new Map<number, number[]>();
  for (const row of rows) {
    if (row.admissionNumber > 0) {
      const existing = admissionOccurrences.get(row.admissionNumber) || [];
      existing.push(row.rowNumber);
      admissionOccurrences.set(row.admissionNumber, existing);
    }
  }

  const duplicateAdmissionNumbers: number[] = [];
  for (const [admNo, rowNums] of admissionOccurrences.entries()) {
    if (rowNums.length > 1) {
      duplicateAdmissionNumbers.push(admNo);
      for (const rNum of rowNums) {
        errors.push({
          rowNumber: rNum,
          admissionNumber: admNo,
          field: 'admissionNumber',
          severity: 'ERROR',
          message: `Conflicting duplicate admission number '${admNo}' detected on rows ${rowNums.join(', ')}. Ambiguous records cannot be silently merged.`,
          value: admNo,
        });
      }
    }
  }

  // 2. Validate individual row integrity
  const validRows: NormalizedStudentFeeRow[] = [];

  for (const row of rows) {
    let hasRowErrors = false;

    // Admission number validation
    if (!row.admissionNumber || row.admissionNumber <= 0) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'admissionNumber',
        severity: 'ERROR',
        message: 'Missing or invalid admission number (must be a positive integer).',
        value: row.raw,
      });
      hasRowErrors = true;
    } else if (duplicateAdmissionNumbers.includes(row.admissionNumber)) {
      // Already recorded duplicate error above
      hasRowErrors = true;
    }

    // Student name validation
    if (!row.studentName || row.studentName.trim().length === 0) {
      errors.push({
        rowNumber: row.rowNumber,
        admissionNumber: row.admissionNumber || undefined,
        field: 'studentName',
        severity: 'ERROR',
        message: 'Student name is missing or empty.',
      });
      hasRowErrors = true;
    }

    // Monthly fee validation
    if (row.monthlyFee < 0 || isNaN(row.monthlyFee)) {
      errors.push({
        rowNumber: row.rowNumber,
        admissionNumber: row.admissionNumber || undefined,
        studentName: row.studentName,
        field: 'monthlyFee',
        severity: 'ERROR',
        message: `Invalid monthly fee: '${row.monthlyFee}'. Fee must be greater than or equal to 0.`,
        value: row.monthlyFee,
      });
      hasRowErrors = true;
    } else if (row.monthlyFee === 0) {
      warnings.push({
        rowNumber: row.rowNumber,
        admissionNumber: row.admissionNumber,
        studentName: row.studentName,
        field: 'monthlyFee',
        severity: 'WARNING',
        message: 'Monthly fee is recorded as ₹0. Verify if this student is on a full scholarship or special waiver.',
        value: 0,
      });
    }

    // Mobile number validation (non-fatal warning if malformed)
    if (row.mobileNumber) {
      const cleanPhone = row.mobileNumber.replace(/[^0-9]/g, '');
      if (cleanPhone.length !== 10) {
        warnings.push({
          rowNumber: row.rowNumber,
          admissionNumber: row.admissionNumber,
          studentName: row.studentName,
          field: 'mobileNumber',
          severity: 'WARNING',
          message: `Phone number '${row.mobileNumber}' is not a standard 10-digit Indian mobile number.`,
          value: row.mobileNumber,
        });
      }
    }

    // Month deposits validation (no negative deposits)
    for (const [monthNum, amt] of Object.entries(row.monthDeposits)) {
      if (typeof amt === 'number' && (amt < 0 || isNaN(amt))) {
        errors.push({
          rowNumber: row.rowNumber,
          admissionNumber: row.admissionNumber,
          studentName: row.studentName,
          field: `monthDeposits[${monthNum}]`,
          severity: 'ERROR',
          message: `Negative or invalid deposited amount (${amt}) recorded for month ${monthNum}.`,
          value: amt,
        });
        hasRowErrors = true;
      }
    }

    // Reconcile total deposited reported vs month sum if both provided
    if (
      row.totalDepositedReported !== undefined &&
      Math.abs(row.totalDepositedReported - row.totalDepositedFromMonths) > 0.01
    ) {
      warnings.push({
        rowNumber: row.rowNumber,
        admissionNumber: row.admissionNumber,
        studentName: row.studentName,
        field: 'totalDeposited',
        severity: 'WARNING',
        message: `Reported total deposited (₹${row.totalDepositedReported}) does not match sum of month-wise deposits (₹${row.totalDepositedFromMonths}). Month-wise deposits will be used as ledger authority.`,
        value: { reported: row.totalDepositedReported, computed: row.totalDepositedFromMonths },
      });
    }

    // Pending dues validation
    if (row.totalPendingReported < 0) {
      warnings.push({
        rowNumber: row.rowNumber,
        admissionNumber: row.admissionNumber,
        studentName: row.studentName,
        field: 'totalPending',
        severity: 'WARNING',
        message: `Reported pending amount is negative (₹${row.totalPendingReported}). Treated as advance credit.`,
        value: row.totalPendingReported,
      });
    }

    if (!hasRowErrors) {
      validRows.push(row);
    }
  }

  return {
    validRows,
    errors,
    warnings,
    duplicateAdmissionNumbers,
  };
}
