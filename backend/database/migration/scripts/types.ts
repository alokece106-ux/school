// ============================================
// JPID PUBLIC SCHOOL — Historical Migration Types (Actual Export)
// ============================================

export type IndianMonthNumber = 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 1 | 2 | 3;

export const INDIAN_MONTH_NAMES: Record<IndianMonthNumber, string> = {
  4: 'April',
  5: 'May',
  6: 'June',
  7: 'July',
  8: 'August',
  9: 'September',
  10: 'October',
  11: 'November',
  12: 'December',
  1: 'January',
  2: 'February',
  3: 'March',
};

export const MONTH_ORDER: IndianMonthNumber[] = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

// Raw CSV Row Interfaces matching the actual exported files
export interface ExportStudent {
  student_id: string;
  admission_number: string;
  admission_id: string;
  student_name: string;
  class: string;
  section: string;
  roll_number: string;
  mobile_number: string;
  date_of_birth: string;
  gender: string;
  father_or_guardian_name: string;
  mother_name: string;
  address: string;
  academic_session: string;
  admission_date: string;
  status: string;
  auth_user_id: string;
  total_fee: string;
  start_year: string;
  start_month: string;
  notes: string;
  photo_url: string;
  created_at: string;
  updated_at: string;
}

export interface ExportEnrollment {
  enrollment_id: string;
  student_id: string;
  academic_session: string;
  class: string;
  section: string;
  roll_number: string;
  enrollment_date: string;
  active_status: string;
  start_year: string;
  start_month: string;
}

export interface ExportFeeStructure {
  fee_structure_id: string;
  academic_session: string;
  fee_structure_name: string;
  description: string;
  applicable_class: string;
  active: string;
  monthly_fee: string;
  created_at: string;
  updated_at: string;
}

export interface ExportFeeComponent {
  fee_component_id: string;
  fee_structure_id: string;
  component_name: string;
  component_type: string;
  amount: string;
  frequency: string;
  applicable_month: string;
  mandatory: string;
  active: string;
  updated_at: string;
}

export interface ExportFeeAssignment {
  assignment_id: string;
  student_id: string;
  fee_structure_id: string;
  academic_session_id: string;
  effective_from: string;
  effective_to: string;
  assigned_monthly_fee: string;
  discount: string;
  active: string;
  created_at: string;
  updated_at: string;
}

export interface ExportPayment {
  payment_id: string;
  student_id: string;
  admission_number: string;
  student_name: string;
  payment_date: string;
  amount_paid: string;
  old_fee_amount: string;
  admission_fee_amount: string;
  payment_mode: string;
  receipt_number: string;
  original_receipt_number: string;
  transaction_reference_no: string;
  academic_session_id: string;
  payment_status: string;
  remarks: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ExportAllocation {
  allocation_id: string;
  payment_id: string;
  student_id: string;
  billing_month: string;
  billing_year: string;
  allocated_amount: string;
  allocation_type: string;
  fee_component_id: string;
  academic_session_id: string;
  created_at: string;
  updated_at: string;
}

export interface ExportMonthlyStatus {
  student_id: string;
  admission_number: string;
  student_name: string;
  academic_session: string;
  class: string;
  section: string;
  billing_month: string;
  billing_year: string;
  billing_month_name: string;
  monthly_fee_amount: string;
  amount_paid: string;
  amount_due: string;
  status: string;
}

export interface ExportOpeningBalance {
  opening_balance_id: string;
  student_id: string;
  academic_session_id: string;
  opening_due_paid_amount: string;
  opening_credit_amount: string;
  balance_type: string;
  effective_date: string;
  source_reference: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface StudentReconciliationAudit {
  studentId: string;
  admissionNumber: string;
  studentName: string;
  className: string;
  sectionName: string;
  monthlyFeeExpected: number;
  monthlyAmountPaid: number;
  oldDuesPaid: number;
  admissionFeesPaid: number;
  totalHistoricalPayments: number;
  currentOutstandingDue: number;
  advanceCredit: number;
  sourceReportedTotalPaid: number;
  sourceReportedTotalDue: number;
  differencePaid: number;
  differenceDue: number;
  reconciliationStatus: 'BALANCED' | 'DISCREPANCY' | 'ADVANCE_CREDIT' | 'NO_PAYMENTS';
  notes: string;
}

export interface DataQualityIssue {
  category: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  identifier: string;
  details: string;
  actionTakenOrRequired: string;
}

export interface ManualReviewRecord {
  issueType: string;
  admissionNumber: string;
  studentName: string;
  className: string;
  description: string;
  suggestedAction: string;
}

export interface MigrationSummaryReport {
  timestamp: string;
  executionMode: 'DRY_RUN' | 'ACTUAL_IMPORT';
  academicSession: string;
  counts: {
    students: number;
    enrollments: number;
    feeStructures: number;
    feeComponents: number;
    feeAssignments: number;
    payments: number;
    allocations: number;
    monthlyStatusRecords: number;
    openingBalanceRecordsInExport: number;
    openingBalancesImportedAsLiabilities: number;
  };
  financials: {
    totalPaymentsAmountPaid: number;
    totalPaymentsOldFee: number;
    totalPaymentsAdmissionFee: number;
    totalEconomicPaymentValue: number;
    totalMonthlyFeeAllocated: number;
    totalOldDuesAllocated: number;
    totalAdmissionFeeAllocated: number;
    totalAllocatedAmount: number;
    totalMonthlyFeeOutstandingDue: number;
  };
  reconciliationStats: {
    balancedStudents: number;
    studentsWithZeroPayments: number;
    studentsWithDiscrepancies: number;
    studentsWithCrossSessionAdvances: number;
  };
  dataQualityIssuesCount: number;
  manualReviewItemsCount: number;
}
