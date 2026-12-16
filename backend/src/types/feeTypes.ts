// ============================================
// JPID PUBLIC SCHOOL — Fee Management System Types
// ============================================

export type MonthStatusType = 'PAID' | 'PARTIAL' | 'PENDING';
export type PaymentMode = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'online' | 'other';
export type AllocationCategory = 'monthly_fee' | 'old_dues' | 'admission_fee' | 'advance' | 'advance_consumed' | 'adjustment';

export interface FeeStructureInfo {
  id: string;
  name: string;
  applicableClass: string;
  monthlyTuitionFee: number;
  description?: string;
  isActive: boolean;
}

export interface FeeComponentItem {
  id: string;
  name: string;
  componentType: 'monthly' | 'one_time' | 'annual';
  amount: number;
  applicableMonths?: number[] | null;
  sortOrder: number;
}

export interface PaymentAllocationItem {
  id: string;
  paymentId: string;
  componentId?: string | null;
  componentName?: string;
  billingMonth?: number | null;
  billingMonthName?: string;
  billingYear?: number | null;
  amount: number;
  allocationType: AllocationCategory;
  notes?: string | null;
}

export interface FeePaymentRecord {
  id: string;
  receiptNumber: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  amount: number;
  paymentDate: string;
  paymentMode: PaymentMode;
  transactionReference?: string | null;
  status: 'completed' | 'cancelled' | 'void';
  academicSessionName?: string;
  notes?: string | null;
  allocations: PaymentAllocationItem[];
}

export interface MonthlyLedgerItem {
  monthNumber: number; // 4=Apr, 5=May, ..., 12=Dec, 1=Jan, 2=Feb, 3=Mar
  monthName: string;
  billingYear: number;
  expectedAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: MonthStatusType;
  allocations: PaymentAllocationItem[];
}

export interface StudentFeeSummary {
  studentId: string;
  admissionNumber: string;
  admissionId?: string;
  studentName: string;
  className: string;
  sectionName: string;
  rollNumber?: number | null;
  mobileNumber?: string;
  feeStructureName: string;
  monthlyTuitionFee: number;
  totalHistoricalPaid: number;
  monthlyFeePaid: number;
  oldDuesPaid: number;
  admissionFeesPaid: number;
  advanceCredit: number;
  currentOutstandingDue: number;
  feeStatus: MonthStatusType;
  notes?: string | null;
}

export interface StudentFeeProfile {
  student: StudentFeeSummary;
  feeStructure: FeeStructureInfo;
  components: FeeComponentItem[];
  ledger: MonthlyLedgerItem[];
  payments: FeePaymentRecord[];
  activeSessionName?: string;
}

export interface DefaulterRecord {
  studentId: string;
  admissionNumber: string;
  studentName: string;
  className: string;
  sectionName: string;
  mobileNumber: string;
  monthlyFee: number;
  totalPaid: number;
  outstandingAmount: number;
  pendingMonthsCount: number;
  pendingMonthsList: string[];
}

export interface ClassFeeMetric {
  className: string;
  studentCount: number;
  totalExpected: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
}

export interface MonthFeeMetric {
  monthNumber: number;
  monthName: string;
  billingYear: number;
  totalExpected: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate?: number;
}

export interface FeeDashboardMetrics {
  totalExpected: number;
  totalCollected: number;
  totalOutstanding: number;
  currentMonthExpected: number;
  currentMonthCollection: number;
  currentMonthOutstanding: number;
  collectionEfficiency: number;
  totalStudents: number;
  paidStudentsCount: number;
  partiallyPaidStudentsCount: number;
  pendingStudentsCount: number;
  defaulterCount: number;
  totalMonthlyTuitionCollected: number;
  totalOldDuesCollected: number;
  totalAdmissionFeesCollected: number;
  totalAdvanceCredit: number;
  totalPaymentsCount: number;
  activeSessionName?: string;
  classWiseSummary: ClassFeeMetric[];
  monthWiseSummary: MonthFeeMetric[];
  recentPayments?: FeePaymentRecord[];
}

export interface StudentFeeListFilters {
  search?: string;
  class?: string;
  section?: string;
  feeStatus?: 'ALL' | 'PAID' | 'PARTIAL' | 'PENDING';
  page?: number;
  limit?: number;
}

export interface CreatePaymentInput {
  studentId: string;
  amount: number;
  paymentDate: string;
  paymentMode: PaymentMode;
  /** Optional — if omitted or autoGenerateReceipt=true, backend generates a unique RCP-XXXXXX number */
  receiptNumber?: string;
  autoGenerateReceipt?: boolean;
  transactionReference?: string;
  notes?: string;
  allocations?: Array<{
    componentId?: string;
    billingMonth?: number;
    billingYear?: number;
    amount: number;
    allocationType: AllocationCategory;
    notes?: string;
  }>;
}
