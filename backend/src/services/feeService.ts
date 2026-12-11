// ============================================
// JPID PUBLIC SCHOOL — Fee Management Service
// ============================================
// Core service handling student fee profiles, month-wise ledgers,
// payment transactions, itemized allocations, dashboard metrics,
// and defaulter calculations.
//
// Invariants:
// - Supports PostgreSQL Supabase when configured with fallback to
//   verified authoritative migration store.
// - All UI metrics are calculated dynamically from underlying records.
// - Historical transactions remain strictly read-only and immutable.
// - Admission numbers are preserved verbatim as the school identifier.
// ============================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { parseCSVToObjects } from '../lib/csvParser.js';
import { NotificationService } from './notificationService.js';

interface ExportStudent {
  student_id: string;
  admission_number: string;
  admission_id: string;
  student_name: string;
  class: string;
  section: string;
  roll_number: string;
  mobile_number: string;
  date_of_admission?: string;
  user_id?: string | null;
  notes?: string;
}

export interface RegisterStudentData {
  id: string;
  admissionNumber: string;
  admissionId?: string;
  fullName: string;
  className: string;
  sectionName: string;
  rollNumber?: number | string | null;
  mobileNumber?: string | null;
  dateOfAdmission?: string;
  structureId?: string;
  feeStructureName?: string;
  monthlyFee?: number;
  userId?: string | null;
}

interface ExportEnrollment {
  student_id: string;
  class: string;
  section: string;
}

interface ExportFeeStructure {
  fee_structure_id: string;
  fee_structure_name: string;
  monthly_fee: string;
  description?: string;
  active: string;
}

interface ExportFeeComponent {
  fee_component_id: string;
  fee_structure_id: string;
  component_name: string;
  component_type: string;
  amount: string;
}

interface ExportFeeAssignment {
  student_id: string;
  fee_structure_id: string;
}

interface ExportPayment {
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
  original_receipt_number?: string;
  transaction_reference_no?: string;
  academic_session_id?: string;
  payment_status: string;
  remarks?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

interface ExportAllocation {
  allocation_id: string;
  payment_id: string;
  student_id: string;
  billing_month: string;
  billing_year: string;
  allocated_amount: string;
  allocation_type: string;
  fee_component_id: string;
  academic_session_id?: string;
  created_at?: string;
  updated_at?: string;
}
import type {
  StudentFeeSummary,
  StudentFeeProfile,
  FeePaymentRecord,
  PaymentAllocationItem,
  MonthlyLedgerItem,
  FeeDashboardMetrics,
  DefaulterRecord,
  StudentFeeListFilters,
  CreatePaymentInput,
  ClassFeeMetric,
  MonthFeeMetric,
  MonthStatusType,
  PaymentMode,
  AllocationCategory,
} from '../types/feeTypes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Standard academic session month order (April = 4 ... March = 3)
const ACADEMIC_MONTHS = [
  { num: 4, name: 'April', yearOffset: 0 },
  { num: 5, name: 'May', yearOffset: 0 },
  { num: 6, name: 'June', yearOffset: 0 },
  { num: 7, name: 'July', yearOffset: 0 },
  { num: 8, name: 'August', yearOffset: 0 },
  { num: 9, name: 'September', yearOffset: 0 },
  { num: 10, name: 'October', yearOffset: 0 },
  { num: 11, name: 'November', yearOffset: 0 },
  { num: 12, name: 'December', yearOffset: 0 },
  { num: 1, name: 'January', yearOffset: 1 },
  { num: 2, name: 'February', yearOffset: 1 },
  { num: 3, name: 'March', yearOffset: 1 },
];

const MONTH_NAMES_MAP: Record<number, string> = {
  1: 'January',
  2: 'February',
  3: 'March',
  4: 'April',
  5: 'May',
  6: 'June',
  7: 'July',
  8: 'August',
  9: 'September',
  10: 'October',
  11: 'November',
  12: 'December',
};

export function getAcademicMonthIndex(monthNum: number): number {
  const idx = ACADEMIC_MONTHS.findIndex((m) => m.num === monthNum);
  return idx >= 0 ? idx : 0;
}

export function getBillingStartMonthIndex(dateOfAdmission?: string): number {
  if (!dateOfAdmission) return 0;
  try {
    const parts = dateOfAdmission.split('-');
    if (parts.length >= 2) {
      const monthNum = parseInt(parts[1], 10);
      if (monthNum >= 1 && monthNum <= 12) {
        return getAcademicMonthIndex(monthNum);
      }
    }
  } catch {
    /* fallback to index 0 (April) */
  }
  return 0;
}

// In-Memory Cached Migration Store
interface CachedDataStore {
  students: ExportStudent[];
  enrollments: ExportEnrollment[];
  structures: ExportFeeStructure[];
  components: ExportFeeComponent[];
  assignments: ExportFeeAssignment[];
  payments: ExportPayment[];
  allocations: ExportAllocation[];
  studentMap: Map<string, ExportStudent>;
  studentByAdmMap: Map<string, ExportStudent>;
  enrollmentMap: Map<string, ExportEnrollment>;
  assignmentMap: Map<string, ExportFeeAssignment>;
  structureMap: Map<string, ExportFeeStructure>;
  paymentsByStudent: Map<string, ExportPayment[]>;
  allocationsByPayment: Map<string, ExportAllocation[]>;
  allocationsByStudent: Map<string, ExportAllocation[]>;
}

let cachedStore: CachedDataStore | null = null;

function getMigrationStore(): CachedDataStore {
  if (cachedStore) return cachedStore;

  const inputDir = path.resolve(__dirname, '../../database/migration/input');
  const studentsFile = path.join(inputDir, 'students_export.csv');
  const enrollmentsFile = path.join(inputDir, 'student_enrollments_export.csv');
  const structuresFile = path.join(inputDir, 'fee_structures_export.csv');
  const componentsFile = path.join(inputDir, 'fee_components_export.csv');
  const assignmentsFile = path.join(inputDir, 'student_fee_assignments_export.csv');
  const paymentsFile = path.join(inputDir, 'fee_payments_export.csv');
  const allocationsFile = path.join(inputDir, 'payment_allocations_export.csv');

  const students = fs.existsSync(studentsFile) ? parseCSVToObjects<ExportStudent>(studentsFile) : [];
  const enrollments = fs.existsSync(enrollmentsFile) ? parseCSVToObjects<ExportEnrollment>(enrollmentsFile) : [];
  const structures = fs.existsSync(structuresFile) ? parseCSVToObjects<ExportFeeStructure>(structuresFile) : [];
  const components = fs.existsSync(componentsFile) ? parseCSVToObjects<ExportFeeComponent>(componentsFile) : [];
  const assignments = fs.existsSync(assignmentsFile) ? parseCSVToObjects<ExportFeeAssignment>(assignmentsFile) : [];
  const payments = fs.existsSync(paymentsFile) ? parseCSVToObjects<ExportPayment>(paymentsFile) : [];
  const allocations = fs.existsSync(allocationsFile) ? parseCSVToObjects<ExportAllocation>(allocationsFile) : [];

  const studentMap = new Map<string, ExportStudent>();
  const studentByAdmMap = new Map<string, ExportStudent>();
  for (const s of students) {
    studentMap.set(s.student_id, s);
    studentByAdmMap.set(s.admission_number.trim().toUpperCase(), s);
  }

  const enrollmentMap = new Map<string, ExportEnrollment>();
  for (const e of enrollments) {
    enrollmentMap.set(e.student_id, e);
  }

  const assignmentMap = new Map<string, ExportFeeAssignment>();
  for (const a of assignments) {
    assignmentMap.set(a.student_id, a);
  }

  const structureMap = new Map<string, ExportFeeStructure>();
  for (const st of structures) {
    structureMap.set(st.fee_structure_id, st);
  }

  const paymentsByStudent = new Map<string, ExportPayment[]>();
  for (const p of payments) {
    const list = paymentsByStudent.get(p.student_id) || [];
    list.push(p);
    paymentsByStudent.set(p.student_id, list);
  }

  const allocationsByPayment = new Map<string, ExportAllocation[]>();
  const allocationsByStudent = new Map<string, ExportAllocation[]>();
  for (const a of allocations) {
    const pList = allocationsByPayment.get(a.payment_id) || [];
    pList.push(a);
    allocationsByPayment.set(a.payment_id, pList);

    const sList = allocationsByStudent.get(a.student_id) || [];
    sList.push(a);
    allocationsByStudent.set(a.student_id, sList);
  }

  cachedStore = {
    students,
    enrollments,
    structures,
    components,
    assignments,
    payments,
    allocations,
    studentMap,
    studentByAdmMap,
    enrollmentMap,
    assignmentMap,
    structureMap,
    paymentsByStudent,
    allocationsByPayment,
    allocationsByStudent,
  };

  return cachedStore;
}

let lastAllocatedSequence = 0;
let sequenceMutex: Promise<any> = Promise.resolve();
let dbSyncPromise: Promise<void> | null = null;

async function acquireSequenceLock<T>(fn: () => Promise<T>): Promise<T> {
  let release: () => void;
  const currentLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previousLock = sequenceMutex;
  sequenceMutex = currentLock;
  await previousLock;
  try {
    return await fn();
  } finally {
    release!();
  }
}

export class FeeService {
  /**
   * Helper: Build student summary object from student record
   */
  private static computeStudentSummary(
    student: ExportStudent,
    store: CachedDataStore
  ): StudentFeeSummary {
    const enrollment = store.enrollmentMap.get(student.student_id);
    const assignment = store.assignmentMap.get(student.student_id);
    const structure = assignment ? store.structureMap.get(assignment.fee_structure_id) : null;
    const monthlyFee = structure ? parseFloat(structure.monthly_fee) || 0 : 0;

    const studentPayments = store.paymentsByStudent.get(student.student_id) || [];
    const studentAllocations = store.allocationsByStudent.get(student.student_id) || [];

    let totalPaid = 0;
    let monthlyFeePaid = 0;
    let oldDuesPaid = 0;
    let admissionFeesPaid = 0;
    let advanceCredit = 0;

    for (const p of studentPayments) {
      const amtPaid = parseFloat(p.amount_paid) || 0;
      const admAmt = parseFloat(p.admission_fee_amount) || 0;
      totalPaid += amtPaid + admAmt;
    }

    for (const a of studentAllocations) {
      const amt = parseFloat(a.allocated_amount) || 0;
      if (a.allocation_type === 'monthly_fee') {
        monthlyFeePaid += amt;
      } else if (a.allocation_type === 'old_dues') {
        oldDuesPaid += amt;
      } else if (a.allocation_type === 'admission_fee') {
        admissionFeesPaid += amt;
      } else if (a.allocation_type === 'advance') {
        advanceCredit += amt;
      }
    }

    // Expected monthly fees for session starting from admission month
    // Standard full session = 12 months. Mid-year admissions bill from admission month to March.
    const startBillingIdx = getBillingStartMonthIndex(student.date_of_admission);
    const activeBillingMonths = 12 - startBillingIdx;
    const expectedTuitionAnnual = monthlyFee * activeBillingMonths;
    const currentOutstandingDue = Math.max(0, expectedTuitionAnnual - monthlyFeePaid);

    let feeStatus: MonthStatusType = 'PENDING';
    if (monthlyFeePaid >= expectedTuitionAnnual && expectedTuitionAnnual > 0) {
      feeStatus = 'PAID';
    } else if (monthlyFeePaid > 0) {
      feeStatus = 'PARTIAL';
    }

    return {
      studentId: student.student_id,
      admissionNumber: student.admission_number,
      admissionId: student.admission_id,
      studentName: student.student_name,
      className: student.class || enrollment?.class || 'N/A',
      sectionName: student.section || enrollment?.section || 'A',
      rollNumber: student.roll_number ? parseInt(student.roll_number, 10) || null : null,
      mobileNumber: student.mobile_number,
      feeStructureName: structure ? structure.fee_structure_name : `Monthly Fee - Class ${student.class}`,
      monthlyTuitionFee: monthlyFee,
      totalHistoricalPaid: totalPaid,
      monthlyFeePaid,
      oldDuesPaid,
      admissionFeesPaid,
      advanceCredit,
      currentOutstandingDue,
      feeStatus,
      notes: student.notes || null,
    };
  }

  /**
   * Synchronize Supabase database payments and allocations into in-memory migration store.
   * Ensures receipts created in past server sessions (or by concurrent workers) are reflected
   * in store.payments, student profiles, and sequential receipt generator.
   */
  static async syncDatabasePaymentsToStore(): Promise<void> {
    if (!isSupabaseConfigured) return;
    try {
      const store = getMigrationStore();
      const { data: dbPayments, error } = await supabase
        .from('fee_payments')
        .select(`
          id,
          receipt_number,
          student_id,
          amount,
          payment_date,
          payment_mode,
          transaction_reference,
          notes,
          status,
          created_at,
          students ( admission_number, full_name ),
          payment_allocations (
            id,
            for_month,
            amount,
            allocation_type,
            component_id,
            created_at
          )
        `)
        .order('created_at', { ascending: true });

      if (error || !dbPayments) return;

      for (const dp of dbPayments) {
        if (!dp.receipt_number) continue;
        const receiptUpper = dp.receipt_number.toUpperCase();
        const match = receiptUpper.match(/RCP-(\d+)$/i);
        if (match) {
          const seq = parseInt(match[1], 10);
          if (seq > lastAllocatedSequence) {
            lastAllocatedSequence = seq;
          }
        }

        const existingIndex = store.payments.findIndex(
          (p) => p.payment_id === dp.id || p.receipt_number.toUpperCase() === receiptUpper
        );

        if (existingIndex >= 0) {
          store.payments[existingIndex].receipt_number = dp.receipt_number;
          continue;
        }

        const studentData = (Array.isArray(dp.students) ? dp.students[0] : dp.students) as any;
        const student =
          store.studentMap.get(dp.student_id) ||
          (studentData?.admission_number
            ? store.studentByAdmMap.get(String(studentData.admission_number).trim().toUpperCase())
            : null);

        const studentId = student?.student_id || dp.student_id;
        const admNo = student?.admission_number || studentData?.admission_number || '';
        const sName = student?.student_name || studentData?.full_name || '';

        const expPayment: ExportPayment = {
          payment_id: dp.id,
          student_id: studentId,
          admission_number: admNo,
          student_name: sName,
          payment_date: dp.payment_date,
          amount_paid: Number(dp.amount).toFixed(2),
          old_fee_amount: '0.00',
          admission_fee_amount: '0.00',
          payment_mode: dp.payment_mode as PaymentMode,
          receipt_number: dp.receipt_number,
          original_receipt_number: dp.receipt_number,
          transaction_reference_no: dp.transaction_reference || '',
          academic_session_id: '2026-27',
          payment_status: dp.status || 'completed',
          remarks: dp.notes || '',
          created_by: 'admin',
          created_at: dp.created_at || new Date().toISOString(),
          updated_at: dp.created_at || new Date().toISOString(),
        };

        store.payments.push(expPayment);
        const sPayList = store.paymentsByStudent.get(studentId) || [];
        sPayList.push(expPayment);
        store.paymentsByStudent.set(studentId, sPayList);

        const rawDbAllocs = Array.isArray(dp.payment_allocations) ? dp.payment_allocations : [];
        const expAllocs: ExportAllocation[] = rawDbAllocs.map((da: any, idx: number) => ({
          allocation_id: da.id || `db_alloc_${dp.id}_${idx}`,
          payment_id: dp.id,
          student_id: studentId,
          billing_month: da.for_month ? String(da.for_month) : '',
          billing_year: '2026',
          allocated_amount: Number(da.amount).toFixed(2),
          allocation_type: da.allocation_type === 'fee' ? 'monthly_fee' : (da.allocation_type || 'monthly_fee'),
          fee_component_id: da.component_id || 'monthly_fee',
          academic_session_id: '2026-27',
          created_at: da.created_at || new Date().toISOString(),
          updated_at: da.created_at || new Date().toISOString(),
        }));

        store.allocations.push(...expAllocs);
        store.allocationsByPayment.set(dp.id, expAllocs);
        const sAllocList = store.allocationsByStudent.get(studentId) || [];
        sAllocList.push(...expAllocs);
        store.allocationsByStudent.set(studentId, sAllocList);
      }
    } catch (syncErr) {
      console.warn('[FeeService] Sync from database failed:', syncErr);
    }
  }

  /**
   * Ensures database payments and receipts are loaded into store before servicing reads/writes.
   */
  static async ensureDatabaseSynced(): Promise<void> {
    if (!isSupabaseConfigured) return;
    if (!dbSyncPromise) {
      dbSyncPromise = this.syncDatabasePaymentsToStore().catch((err) => {
        console.warn('[FeeService] ensureDatabaseSynced error:', err);
        dbSyncPromise = null;
      });
    }
    await dbSyncPromise;
  }

  /**
   * 1. Search students with pagination & filters
   */
  static async searchStudents(filters: StudentFeeListFilters = {}) {
    await this.ensureDatabaseSynced();
    const store = getMigrationStore();
    let result = store.students.map((s) => this.computeStudentSummary(s, store));

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.admissionNumber.toLowerCase().includes(q) ||
          s.studentName.toLowerCase().includes(q) ||
          (s.mobileNumber && s.mobileNumber.includes(q))
      );
    }

    if (filters.class && filters.class !== 'ALL') {
      result = result.filter((s) => s.className.toUpperCase() === filters.class?.toUpperCase());
    }

    if (filters.section && filters.section !== 'ALL') {
      result = result.filter((s) => s.sectionName.toUpperCase() === filters.section?.toUpperCase());
    }

    if (filters.feeStatus && filters.feeStatus !== 'ALL') {
      result = result.filter((s) => s.feeStatus === filters.feeStatus);
    }

    const total = result.length;
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 20));
    const offset = (page - 1) * limit;
    const paginated = result.slice(offset, offset + limit);

    return {
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: paginated,
    };
  }

  /**
   * 2. Get Student Fee Profile (Summary, Fee Structure, Ledger, Payment Receipts)
   */
  static async getStudentFeeProfile(studentIdOrAdm: string): Promise<{
    success: boolean;
    data?: StudentFeeProfile;
    error?: string;
  }> {
    await this.ensureDatabaseSynced();
    const store = getMigrationStore();
    const query = studentIdOrAdm.trim().toUpperCase();
    let student = store.studentMap.get(studentIdOrAdm) || store.studentByAdmMap.get(query);

    // Fallback: If not in memory store, fetch from Supabase database and register
    if (!student && isSupabaseConfigured) {
      try {
        let queryBuilder = supabase
          .from('students')
          .select(`
            id,
            admission_number,
            admission_id,
            full_name,
            contact_phone,
            date_of_admission,
            user_id,
            student_enrollments (
              roll_number,
              classes (id, name),
              sections (id, name),
              academic_sessions (id, name, is_current)
            )
          `);

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(studentIdOrAdm);
        if (isUuid) {
          queryBuilder = queryBuilder.eq('id', studentIdOrAdm);
        } else {
          queryBuilder = queryBuilder.or(`admission_number.ilike.${studentIdOrAdm},admission_id.ilike.${studentIdOrAdm}`);
        }

        const { data: dbStudent } = await queryBuilder.maybeSingle();

        if (dbStudent) {
          const enrollments = Array.isArray(dbStudent.student_enrollments) ? dbStudent.student_enrollments : [];
          const curEnrollment = enrollments.find((e: any) => e.academic_sessions?.is_current) || enrollments[0];
          const className = (curEnrollment as any)?.classes?.name || '';
          const sectionName = (curEnrollment as any)?.sections?.name || 'A';
          const rollNumber = (curEnrollment as any)?.roll_number || null;

          // Fetch assignment separately to avoid PostgREST relationship ambiguity
          let structureId = '';
          let structureName = `Monthly Fee - Class ${className}`;
          let monthlyFee = 0;

          try {
            const { data: assignments } = await supabase
              .from('student_fee_assignments')
              .select('structure_id, fee_structures (id, name, fee_components (amount, component_type))')
              .eq('student_id', dbStudent.id)
              .limit(1);

            const curAssignment = assignments?.[0];
            structureId = curAssignment?.structure_id || '';
            const feeStruct = curAssignment?.fee_structures as any;
            if (feeStruct) {
              structureName = feeStruct.name || structureName;
              const comps = Array.isArray(feeStruct.fee_components) ? feeStruct.fee_components : [];
              const tuitionComp = comps.find((c: any) => c.component_type === 'monthly');
              monthlyFee = tuitionComp?.amount ? parseFloat(tuitionComp.amount) : 0;
            }
          } catch (assignErr) {
            console.warn('[FeeService] Fallback assignment fetch note:', assignErr);
          }

          this.registerStudent({
            id: dbStudent.id,
            admissionNumber: dbStudent.admission_number,
            admissionId: dbStudent.admission_id,
            fullName: dbStudent.full_name,
            className,
            sectionName,
            rollNumber,
            mobileNumber: dbStudent.contact_phone,
            dateOfAdmission: dbStudent.date_of_admission,
            structureId,
            feeStructureName: structureName,
            monthlyFee,
            userId: dbStudent.user_id,
          });

          student = store.studentMap.get(dbStudent.id);
        }
      } catch (err) {
        console.warn('[FeeService] Fallback database student fetch failed:', err);
      }
    }

    if (!student) {
      return { success: false, error: `Student '${studentIdOrAdm}' not found.` };
    }

    const summary = this.computeStudentSummary(student, store);
    const assignment = store.assignmentMap.get(student.student_id);
    const structure = assignment ? store.structureMap.get(assignment.fee_structure_id) : null;
    const monthlyTuition = structure ? parseFloat(structure.monthly_fee) || 0 : 0;

    // Fee Structure Info
    const feeStructureInfo = {
      id: structure ? structure.fee_structure_id : student.class,
      name: structure ? structure.fee_structure_name : `Monthly Fee - Class ${student.class}`,
      applicableClass: student.class,
      monthlyTuitionFee: monthlyTuition,
      description: structure?.description || undefined,
      isActive: structure?.active === 't',
    };

    // Applicable components
    const components = store.components
      .filter((c) => c.fee_structure_id === structure?.fee_structure_id || c.fee_structure_id === '*')
      .map((c) => ({
        id: c.fee_component_id,
        name: c.component_name,
        componentType: c.component_type as 'monthly' | 'one_time' | 'annual',
        amount: parseFloat(c.amount) || 0,
        applicableMonths: null,
        sortOrder: c.component_type === 'monthly' ? 1 : 2,
      }));

    // Build Month-wise Ledger for Academic Session 2026-27 (April 2026 to March 2027)
    // Respects admission month: pre-admission months have expected = 0, due = 0, status = 'PAID'.
    // Admission month and subsequent months charge full monthly tuition.
    const startBillingIdx = getBillingStartMonthIndex(student.date_of_admission);
    const rawAllocations = store.allocationsByStudent.get(student.student_id) || [];
    const baseYear = 2026;

    const ledger: MonthlyLedgerItem[] = ACADEMIC_MONTHS.map((m, mIdx) => {
      const isBeforeAdmission = mIdx < startBillingIdx;
      const billingYear = baseYear + m.yearOffset;
      const monthAllocations = rawAllocations.filter(
        (a) =>
          a.allocation_type === 'monthly_fee' &&
          parseInt(a.billing_month, 10) === m.num &&
          (parseInt(a.billing_year, 10) === billingYear || !a.billing_year)
      );

      const paidForMonth = monthAllocations.reduce(
        (sum, a) => sum + (parseFloat(a.allocated_amount) || 0),
        0
      );

      const expected = isBeforeAdmission ? 0 : monthlyTuition;
      const due = Math.max(0, expected - paidForMonth);

      let status: MonthStatusType = 'PENDING';
      if (isBeforeAdmission) {
        status = 'PAID';
      } else if (paidForMonth >= expected && expected > 0) {
        status = 'PAID';
      } else if (paidForMonth > 0) {
        status = 'PARTIAL';
      }

      return {
        monthNumber: m.num,
        monthName: m.name,
        billingYear,
        expectedAmount: expected,
        paidAmount: paidForMonth,
        dueAmount: due,
        status,
        allocations: monthAllocations.map((a) => ({
          id: a.allocation_id,
          paymentId: a.payment_id,
          componentId: a.fee_component_id,
          componentName: 'Monthly Tuition Fee',
          billingMonth: m.num,
          billingMonthName: m.name,
          billingYear,
          amount: parseFloat(a.allocated_amount) || 0,
          allocationType: 'monthly_fee',
          notes: null,
        })),
      };
    });

    // Payments with itemized allocations
    const rawPayments = store.paymentsByStudent.get(student.student_id) || [];
    const payments: FeePaymentRecord[] = rawPayments.map((p) => this.formatPaymentRecord(p, store));

    return {
      success: true,
      data: {
        student: summary,
        feeStructure: feeStructureInfo,
        components,
        ledger,
        payments,
      },
    };
  }

  /**
   * Registers or updates a student in the fee engine memory store.
   * Keeps search results, fee profile lookups, and ledgers in sync.
   */
  static registerStudent(data: RegisterStudentData): void {
    const store = getMigrationStore();
    const adm = data.admissionNumber.trim().toUpperCase();

    // Ensure fee structure exists in store if provided
    if (data.structureId && data.monthlyFee !== undefined) {
      if (!store.structureMap.has(data.structureId)) {
        const newStruct: ExportFeeStructure = {
          fee_structure_id: data.structureId,
          fee_structure_name: data.feeStructureName || `Monthly Fee - Class ${data.className}`,
          monthly_fee: String(data.monthlyFee),
          active: 't',
        };
        store.structures.push(newStruct);
        store.structureMap.set(data.structureId, newStruct);
      }
    }

    const existingStudent = store.studentMap.get(data.id) || store.studentByAdmMap.get(adm);
    const exportStudent: ExportStudent = {
      student_id: data.id,
      admission_number: data.admissionNumber.trim(),
      admission_id: data.admissionId || data.admissionNumber.trim(),
      student_name: data.fullName.trim(),
      class: data.className,
      section: data.sectionName,
      roll_number: data.rollNumber !== undefined && data.rollNumber !== null ? String(data.rollNumber) : '',
      mobile_number: data.mobileNumber || '',
      date_of_admission: data.dateOfAdmission,
      user_id: data.userId || null,
    };

    if (existingStudent) {
      Object.assign(existingStudent, exportStudent);
    } else {
      store.students.push(exportStudent);
    }

    store.studentMap.set(data.id, exportStudent);
    store.studentByAdmMap.set(adm, exportStudent);

    // Update enrollment map
    store.enrollmentMap.set(data.id, {
      student_id: data.id,
      class: data.className,
      section: data.sectionName,
    });

    // Update assignment map
    if (data.structureId) {
      store.assignmentMap.set(data.id, {
        student_id: data.id,
        fee_structure_id: data.structureId,
      });
    }
  }

  /**
   * 2b. Get Student Fee Profile derived strictly from authenticated user_id
   * Enforces server-side identity: auth.uid() -> profiles.user_id -> students.user_id
   */
  static async getStudentProfileByUserId(userId: string): Promise<{
    success: boolean;
    data?: StudentFeeProfile;
    error?: string;
  }> {
    if (isSupabaseConfigured) {
      try {
        const { data: studentRecord, error } = await supabase
          .from('students')
          .select('id, admission_number, user_id')
          .eq('user_id', userId)
          .maybeSingle();

        if (error) {
          console.error('Error finding student by user_id in database:', error.message);
        }

        if (studentRecord) {
          return this.getStudentFeeProfile(studentRecord.admission_number || studentRecord.id);
        }
      } catch (err) {
        console.error('Database query error in getStudentProfileByUserId:', err);
      }
    }

    const store = getMigrationStore();
    const student = store.students.find((s) => (s as any).user_id === userId);
    if (student) {
      return this.getStudentFeeProfile(student.admission_number || student.student_id);
    }

    return {
      success: false,
      error: 'No student profile is currently linked to this authenticated user account.',
    };
  }

  /**
   * Helper: Resolve student record metadata by authenticated user_id
   */
  static async getStudentByUserId(
    userId: string
  ): Promise<{ id: string; admissionNumber: string } | null> {
    if (isSupabaseConfigured) {
      try {
        const { data: studentRecord, error } = await supabase
          .from('students')
          .select('id, admission_number, user_id')
          .eq('user_id', userId)
          .maybeSingle();

        if (!error && studentRecord) {
          return { id: studentRecord.id, admissionNumber: studentRecord.admission_number };
        }
      } catch (err) {
        console.error('Database query error in getStudentByUserId:', err);
      }
    }

    const store = getMigrationStore();
    const student = store.students.find((s) => (s as any).user_id === userId);
    if (student) {
      return { id: student.student_id, admissionNumber: student.admission_number };
    }

    return null;
  }

  /**
   * Helper: Standardize export payment and its allocations into FeePaymentRecord
   */
  private static formatPaymentRecord(p: ExportPayment, store: CachedDataStore): FeePaymentRecord {
    const pAllocations = store.allocationsByPayment.get(p.payment_id) || [];
    const amtPaid = parseFloat(p.amount_paid) || 0;
    const admAmt = parseFloat(p.admission_fee_amount) || 0;

    return {
      id: p.payment_id,
      receiptNumber: p.receipt_number,
      studentId: p.student_id,
      admissionNumber: p.admission_number,
      studentName: p.student_name,
      amount: amtPaid + admAmt,
      paymentDate: p.payment_date,
      paymentMode: (p.payment_mode as any) || 'cash',
      transactionReference: p.transaction_reference_no || null,
      status: (p.payment_status as any) || 'completed',
      notes: p.remarks || null,
      allocations: pAllocations.map((a) => ({
        id: a.allocation_id,
        paymentId: a.payment_id,
        componentId: a.fee_component_id,
        componentName:
          a.allocation_type === 'monthly_fee'
            ? 'Monthly Tuition Fee'
            : a.allocation_type === 'old_dues'
            ? 'Old Fee / Previous Dues'
            : a.allocation_type === 'admission_fee'
            ? 'Admission / Composite Fee'
            : 'Advance Credit',
        billingMonth: a.billing_month ? parseInt(a.billing_month, 10) : null,
        billingMonthName: a.billing_month ? MONTH_NAMES_MAP[parseInt(a.billing_month, 10)] : undefined,
        billingYear: a.billing_year ? parseInt(a.billing_year, 10) : null,
        amount: parseFloat(a.allocated_amount) || 0,
        allocationType: a.allocation_type as any,
        notes: null,
      })),
    };
  }

  /**
   * 3. Get Payment Details by Receipt Number or Payment ID
   */
  static async getPaymentDetails(paymentIdOrReceipt: string): Promise<{
    success: boolean;
    data?: FeePaymentRecord;
    error?: string;
  }> {
    await this.ensureDatabaseSynced();
    const store = getMigrationStore();
    const query = paymentIdOrReceipt.trim().toUpperCase();

    const payment = store.payments.find(
      (p) => p.payment_id === paymentIdOrReceipt || p.receipt_number.toUpperCase() === query
    );

    if (!payment) {
      return { success: false, error: `Payment receipt '${paymentIdOrReceipt}' not found.` };
    }

    return {
      success: true,
      data: this.formatPaymentRecord(payment, store),
    };
  }

  /**
   * 4. Get Admin Fee Dashboard Metrics
   */
  static async getDashboardMetrics(): Promise<{
    success: boolean;
    data: FeeDashboardMetrics;
  }> {
    await this.ensureDatabaseSynced();
    const store = getMigrationStore();
    const students = store.students.map((s) => this.computeStudentSummary(s, store));

    let totalCollected = 0;
    let totalMonthlyTuition = 0;
    let totalOldDues = 0;
    let totalAdmissionFee = 0;
    let totalAdvance = 0;

    for (const p of store.payments) {
      const amtPaid = parseFloat(p.amount_paid) || 0;
      const admAmt = parseFloat(p.admission_fee_amount) || 0;
      totalCollected += amtPaid + admAmt;
    }

    for (const a of store.allocations) {
      const amt = parseFloat(a.allocated_amount) || 0;
      if (a.allocation_type === 'monthly_fee') totalMonthlyTuition += amt;
      else if (a.allocation_type === 'old_dues') totalOldDues += amt;
      else if (a.allocation_type === 'admission_fee') totalAdmissionFee += amt;
      else if (a.allocation_type === 'advance') totalAdvance += amt;
    }

    const totalOutstanding = students.reduce((sum, s) => sum + s.currentOutstandingDue, 0);

    const paidStudentsCount = students.filter((s) => s.feeStatus === 'PAID').length;
    const partiallyPaidStudentsCount = students.filter((s) => s.feeStatus === 'PARTIAL').length;
    const pendingStudentsCount = students.filter((s) => s.feeStatus === 'PENDING').length;

    // Defaulters: students with positive outstanding amount and zero or partial payments
    const defaulters = students.filter((s) => s.currentOutstandingDue > 0);

    // Class-wise Summary
    const classMap = new Map<string, { count: number; expected: number; collected: number; outstanding: number }>();
    for (const s of students) {
      const c = s.className || 'Unknown';
      const cur = classMap.get(c) || { count: 0, expected: 0, collected: 0, outstanding: 0 };
      const exp = s.monthlyTuitionFee * 12;
      cur.count++;
      cur.expected += exp;
      cur.collected += s.monthlyFeePaid;
      cur.outstanding += s.currentOutstandingDue;
      classMap.set(c, cur);
    }

    const classWiseSummary: ClassFeeMetric[] = Array.from(classMap.entries())
      .map(([className, m]) => ({
        className,
        studentCount: m.count,
        totalExpected: m.expected,
        totalCollected: m.collected,
        totalOutstanding: m.outstanding,
        collectionRate: m.expected > 0 ? Math.round((m.collected / m.expected) * 100) : 0,
      }))
      .sort((a, b) => a.className.localeCompare(b.className));

    // Annual Expected Fee across all enrolled students
    const totalExpected = students.reduce((sum, s) => sum + s.monthlyTuitionFee * 12, 0);
    const collectionEfficiency = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0;

    // Month-wise Summary across all students
    const monthWiseSummary: MonthFeeMetric[] = ACADEMIC_MONTHS.map((m) => {
      const monthAllocs = store.allocations.filter(
        (a) => a.allocation_type === 'monthly_fee' && parseInt(a.billing_month, 10) === m.num
      );
      const collected = monthAllocs.reduce((sum, a) => sum + (parseFloat(a.allocated_amount) || 0), 0);
      const mExpected = students.reduce((sum, s) => sum + s.monthlyTuitionFee, 0);
      const outstanding = Math.max(0, mExpected - collected);
      const collectionRate = mExpected > 0 ? Math.round((collected / mExpected) * 1000) / 10 : 0;

      return {
        monthNumber: m.num,
        monthName: m.name,
        billingYear: 2026 + m.yearOffset,
        totalExpected: mExpected,
        totalCollected: collected,
        totalOutstanding: outstanding,
        collectionRate,
      };
    });

    // Current month collection (matches current calendar month or fallback to September = 9)
    const currentMonthNum = new Date().getMonth() + 1;
    const currentMonthMetric =
      monthWiseSummary.find((m) => m.monthNumber === currentMonthNum) ||
      monthWiseSummary.find((m) => m.monthNumber === 9) ||
      monthWiseSummary[0];

    // Sorted recent payments
    const rawRecent = [...store.payments]
      .sort((a, b) => (b.payment_date || '').localeCompare(a.payment_date || '') || b.receipt_number.localeCompare(a.receipt_number))
      .slice(0, 20);
    const recentPayments = rawRecent.map((p) => this.formatPaymentRecord(p, store));

    return {
      success: true,
      data: {
        totalExpected,
        totalCollected,
        totalOutstanding,
        currentMonthExpected: currentMonthMetric?.totalExpected || 0,
        currentMonthCollection: currentMonthMetric?.totalCollected || 0,
        currentMonthOutstanding: currentMonthMetric?.totalOutstanding || 0,
        collectionEfficiency,
        totalStudents: students.length,
        paidStudentsCount,
        partiallyPaidStudentsCount,
        pendingStudentsCount,
        defaulterCount: defaulters.length,
        totalOldDuesCollected: totalOldDues,
        totalAdmissionFeesCollected: totalAdmissionFee,
        totalAdvanceCredit: totalAdvance,
        classWiseSummary,
        monthWiseSummary,
        recentPayments,
      },
    };
  }

  /**
   * 4b. Get Recent Payment Transactions
   */
  static async getRecentPayments(limit = 20): Promise<{
    success: boolean;
    total: number;
    data: FeePaymentRecord[];
  }> {
    const store = getMigrationStore();
    const safeLimit = Math.min(100, Math.max(1, limit));
    const sorted = [...store.payments]
      .sort((a, b) => (b.payment_date || '').localeCompare(a.payment_date || '') || b.receipt_number.localeCompare(a.receipt_number))
      .slice(0, safeLimit);

    return {
      success: true,
      total: store.payments.length,
      data: sorted.map((p) => this.formatPaymentRecord(p, store)),
    };
  }

  /**
   * 5. Get Defaulter List
   */
  static async getDefaulters(): Promise<{
    success: boolean;
    total: number;
    data: DefaulterRecord[];
  }> {
    await this.ensureDatabaseSynced();
    const store = getMigrationStore();
    const students = store.students.map((s) => this.computeStudentSummary(s, store));

    const defaulters: DefaulterRecord[] = [];

    for (const s of students) {
      if (s.currentOutstandingDue > 0) {
        // Calculate pending months
        const sAllocs = store.allocationsByStudent.get(s.studentId) || [];
        const pendingMonthsList: string[] = [];

        for (const m of ACADEMIC_MONTHS) {
          const mPaid = sAllocs
            .filter((a) => a.allocation_type === 'monthly_fee' && parseInt(a.billing_month, 10) === m.num)
            .reduce((sum, a) => sum + (parseFloat(a.allocated_amount) || 0), 0);

          if (mPaid < s.monthlyTuitionFee) {
            pendingMonthsList.push(m.name);
          }
        }

        defaulters.push({
          studentId: s.studentId,
          admissionNumber: s.admissionNumber,
          studentName: s.studentName,
          className: s.className,
          sectionName: s.sectionName,
          mobileNumber: s.mobileNumber || 'N/A',
          monthlyFee: s.monthlyTuitionFee,
          totalPaid: s.totalHistoricalPaid,
          outstandingAmount: s.currentOutstandingDue,
          pendingMonthsCount: pendingMonthsList.length,
          pendingMonthsList,
        });
      }
    }

    // Sort by largest outstanding balance first
    defaulters.sort((a, b) => b.outstandingAmount - a.outstandingAmount);

    return {
      success: true,
      total: defaulters.length,
      data: defaulters,
    };
  }

  /**
   * Helper: Determine the authoritative maximum receipt sequence across both
   * in-memory store and live Supabase database.
   */
  static async getAuthoritativeMaxReceiptSeq(): Promise<number> {
    const store = getMigrationStore();
    let maxSeq = lastAllocatedSequence;

    for (const p of store.payments) {
      const match = p.receipt_number.match(/RCP-(\d+)$/i);
      if (match) {
        const seq = parseInt(match[1], 10);
        if (seq > maxSeq) maxSeq = seq;
      }
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('fee_payments')
          .select('receipt_number')
          .order('receipt_number', { ascending: false })
          .limit(50);

        if (!error && data && Array.isArray(data)) {
          for (const row of data) {
            if (row.receipt_number) {
              const match = row.receipt_number.match(/RCP-(\d+)$/i);
              if (match) {
                const seq = parseInt(match[1], 10);
                if (seq > maxSeq) maxSeq = seq;
              }
            }
          }
        }
      } catch (dbErr) {
        console.warn('[FeeService] Failed to query max receipt from Supabase:', dbErr);
      }
    }

    if (maxSeq > lastAllocatedSequence) {
      lastAllocatedSequence = maxSeq;
    }
    return maxSeq;
  }

  /**
   * 6. Generate the next sequential receipt number (RCP-XXXXXX pattern)
   * Scans authoritative database and in-memory store, uses mutex lock to prevent
   * concurrency races, and guarantees safe unique sequences.
   */
  static async generateNextReceiptNumber(): Promise<string> {
    return acquireSequenceLock(async () => {
      await this.ensureDatabaseSynced();
      const maxSeq = await this.getAuthoritativeMaxReceiptSeq();
      const nextSeq = Math.max(maxSeq + 1, lastAllocatedSequence + 1);
      lastAllocatedSequence = nextSeq;
      return `RCP-${String(nextSeq).padStart(6, '0')}`;
    });
  }

  /**
   * Synchronous receipt generator fallback for synchronous callers.
   */
  static generateNextReceiptNumberSync(): string {
    const store = getMigrationStore();
    let maxSeq = lastAllocatedSequence;
    for (const p of store.payments) {
      const match = p.receipt_number.match(/RCP-(\d+)$/i);
      if (match) {
        const seq = parseInt(match[1], 10);
        if (seq > maxSeq) maxSeq = seq;
      }
    }
    const nextSeq = Math.max(maxSeq + 1, lastAllocatedSequence + 1);
    lastAllocatedSequence = nextSeq;
    return `RCP-${String(nextSeq).padStart(6, '0')}`;
  }

  /**
   * Auto-allocate payment amount across student's outstanding monthly dues
   * in academic order (April to March), assigning any remaining balance to advance credit.
   */
  static computeAutoAllocations(
    studentId: string,
    amount: number
  ): Array<{
    billingMonth?: number;
    billingYear?: number;
    amount: number;
    allocationType: AllocationCategory;
    notes?: string;
  }> {
    const store = getMigrationStore();
    const student = store.studentMap.get(studentId);
    if (!student) return [];

    const startBillingIdx = getBillingStartMonthIndex(student.date_of_admission);
    const rawAllocations = store.allocationsByStudent.get(student.student_id) || [];
    const assignment = store.assignmentMap.get(student.student_id);
    const structure = assignment ? store.structureMap.get(assignment.fee_structure_id) : null;
    const monthlyTuition = structure ? parseFloat(structure.monthly_fee) || 0 : 0;
    const baseYear = 2026;

    let remaining = amount;
    const result: Array<{
      billingMonth?: number;
      billingYear?: number;
      amount: number;
      allocationType: AllocationCategory;
      notes?: string;
    }> = [];

    for (let mIdx = 0; mIdx < ACADEMIC_MONTHS.length; mIdx++) {
      if (remaining <= 0) break;
      const m = ACADEMIC_MONTHS[mIdx];
      const isBeforeAdmission = mIdx < startBillingIdx;
      if (isBeforeAdmission) continue;

      const billingYear = baseYear + m.yearOffset;
      const monthAllocations = rawAllocations.filter(
        (a) =>
          a.allocation_type === 'monthly_fee' &&
          parseInt(a.billing_month, 10) === m.num &&
          (parseInt(a.billing_year, 10) === billingYear || !a.billing_year)
      );

      const paidForMonth = monthAllocations.reduce(
        (sum, a) => sum + (parseFloat(a.allocated_amount) || 0),
        0
      );
      const expected = monthlyTuition;
      const due = Math.max(0, expected - paidForMonth);

      if (due > 0) {
        const alloc = Math.min(due, remaining);
        const roundedAlloc = Math.round(alloc * 100) / 100;
        result.push({
          billingMonth: m.num,
          billingYear,
          amount: roundedAlloc,
          allocationType: 'monthly_fee',
        });
        remaining -= roundedAlloc;
      }
    }

    const remainingAdvance = Math.round(remaining * 100) / 100;
    if (remainingAdvance > 0.01) {
      result.push({
        amount: remainingAdvance,
        allocationType: 'advance',
        notes: 'Advance credit payment',
      });
    }

    return result;
  }

  /**
   * 7. Create New Payment Entry (Transactional Validation)
   */
  static async recordPayment(input: CreatePaymentInput): Promise<{
    success: boolean;
    data?: FeePaymentRecord;
    error?: string;
  }> {
    await this.ensureDatabaseSynced();
    const store = getMigrationStore();
    const student = store.studentMap.get(input.studentId);

    if (!student) {
      return { success: false, error: 'Student record not found.' };
    }

    // 1. Idempotency Guard: prevent duplicate payments on retries
    if (input.transactionReference && input.transactionReference.trim()) {
      const txRef = input.transactionReference.trim();
      const existingByRef = store.payments.find(
        (p) => p.student_id === student.student_id && p.transaction_reference_no === txRef
      );
      if (existingByRef) {
        return {
          success: true,
          data: this.formatPaymentRecord(existingByRef, store),
        };
      }
    }

    // Secondary Idempotency Guard: identical payment within last 15 seconds
    const recentDuplicate = store.payments.find((p) => {
      if (p.student_id !== student.student_id) return false;
      if (Math.abs(parseFloat(p.amount_paid) - input.amount) > 0.01) return false;
      if (p.payment_mode !== input.paymentMode) return false;
      if (p.payment_date !== (input.paymentDate || new Date().toISOString().split('T')[0])) return false;
      if (!p.created_at) return false;
      const ageMs = Date.now() - new Date(p.created_at).getTime();
      return ageMs >= 0 && ageMs < 15000;
    });
    if (recentDuplicate) {
      return {
        success: true,
        data: this.formatPaymentRecord(recentDuplicate, store),
      };
    }

    // 2. Resolve allocations (auto-allocate if none provided or empty)
    let allocations = input.allocations;
    if (!allocations || allocations.length === 0) {
      allocations = this.computeAutoAllocations(student.student_id, input.amount);
    }

    // 3. Validate allocations sum equals total amount
    const allocSum = allocations.reduce((sum, a) => sum + a.amount, 0);
    if (Math.abs(allocSum - input.amount) > 0.01) {
      return {
        success: false,
        error: `Sum of allocations (₹${allocSum.toFixed(2)}) must exactly equal payment amount (₹${input.amount.toFixed(2)}).`,
      };
    }

    const newPaymentDate = input.paymentDate || new Date().toISOString().split('T')[0];
    const isManualReceipt = Boolean(
      input.receiptNumber && input.receiptNumber.trim() && !input.autoGenerateReceipt
    );

    // 4. Resolve Database Context (Student & Active Session) if configured
    let dbStudent: any = null;
    let activeSessionId: string | null = null;

    if (isSupabaseConfigured) {
      try {
        const { data: foundStudent } = await supabase
          .from('students')
          .select('id, admission_number')
          .or(`id.eq.${student.student_id},admission_number.eq.${student.admission_number}`)
          .maybeSingle();
        dbStudent = foundStudent;

        const { data: activeSession } = await supabase
          .from('academic_sessions')
          .select('id')
          .eq('is_current', true)
          .maybeSingle();

        if (activeSession) {
          activeSessionId = activeSession.id;
        } else {
          const { data: anySession } = await supabase
            .from('academic_sessions')
            .select('id')
            .order('start_date', { ascending: false })
            .limit(1)
            .maybeSingle();
          activeSessionId = anySession?.id || null;
        }
      } catch (err: any) {
        console.error('[FeeService] Supabase context lookup error:', err);
      }
    } else if (process.env.NODE_ENV === 'production') {
      return {
        success: false,
        error: 'Database service is not configured. Fee payments cannot be accepted in production.',
      };
    }

    // 5. Atomic persistence with collision retry loop
    const MAX_ATTEMPTS = 5;
    let attempt = 0;
    let finalReceiptNum = '';
    let dbPaymentId: string | null = null;
    let newPaymentId = `pay_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    while (attempt < MAX_ATTEMPTS) {
      attempt++;

      if (isManualReceipt) {
        finalReceiptNum = input.receiptNumber!.trim();
        const existingInStore = store.payments.find(
          (p) => p.receipt_number.toUpperCase() === finalReceiptNum.toUpperCase()
        );
        if (existingInStore) {
          return {
            success: false,
            error: `Receipt number '${finalReceiptNum}' is already registered in database.`,
          };
        }
        if (isSupabaseConfigured) {
          const { data: dbExisting } = await supabase
            .from('fee_payments')
            .select('id')
            .eq('receipt_number', finalReceiptNum)
            .maybeSingle();
          if (dbExisting) {
            return {
              success: false,
              error: `Receipt number '${finalReceiptNum}' is already registered in database.`,
            };
          }
        }
      } else {
        finalReceiptNum = await this.generateNextReceiptNumber();
        if (store.payments.some((p) => p.receipt_number.toUpperCase() === finalReceiptNum.toUpperCase())) {
          continue;
        }
      }

      if (isSupabaseConfigured && dbStudent && activeSessionId) {
        const { data: dbExisting } = await supabase
          .from('fee_payments')
          .select('id')
          .eq('receipt_number', finalReceiptNum)
          .maybeSingle();

        if (dbExisting) {
          if (isManualReceipt) {
            return {
              success: false,
              error: `Receipt number '${finalReceiptNum}' is already registered in database.`,
            };
          }
          continue;
        }

        const { data: insertedPayment, error: payError } = await supabase
          .from('fee_payments')
          .insert({
            receipt_number: finalReceiptNum,
            student_id: dbStudent.id,
            session_id: activeSessionId,
            amount: input.amount,
            payment_date: newPaymentDate,
            payment_mode: input.paymentMode,
            transaction_reference: input.transactionReference || null,
            notes: input.notes || null,
            status: 'completed',
          })
          .select('id')
          .single();

        if (payError) {
          const isUniqueViolation =
            payError.code === '23505' ||
            payError.message?.toLowerCase().includes('duplicate') ||
            payError.message?.toLowerCase().includes('unique');

          if (isUniqueViolation && !isManualReceipt && attempt < MAX_ATTEMPTS) {
            console.warn(`[FeeService] Collision on ${finalReceiptNum}, retrying attempt ${attempt}...`);
            continue;
          }
          return { success: false, error: `Database error recording payment: ${payError.message}` };
        }

        dbPaymentId = insertedPayment?.id || null;
        if (dbPaymentId) {
          newPaymentId = dbPaymentId;
          const allocationsToInsert = allocations.map((a) => ({
            payment_id: dbPaymentId,
            session_id: activeSessionId,
            for_month: a.billingMonth || null,
            amount: a.amount,
            allocation_type: a.allocationType === 'monthly_fee' ? 'fee' : a.allocationType,
            notes: a.notes || null,
          }));

          const { error: allocError } = await supabase
            .from('payment_allocations')
            .insert(allocationsToInsert);

          if (allocError) {
            console.error('[FeeService] Supabase allocation insert error:', allocError.message);
            await supabase.from('fee_payments').delete().eq('id', dbPaymentId);
            return {
              success: false,
              error: `Database error recording payment allocations: ${allocError.message}`,
            };
          }
        }
      }

      break;
    }

    if (!finalReceiptNum) {
      return { success: false, error: 'Unable to generate a unique receipt number. Please retry.' };
    }

    // 6. Update in-memory cache to keep read views synchronized
    const newPayment: ExportPayment = {
      payment_id: newPaymentId,
      student_id: student.student_id,
      admission_number: student.admission_number,
      student_name: student.student_name,
      payment_date: newPaymentDate,
      amount_paid: input.amount.toFixed(2),
      old_fee_amount: '0.00',
      admission_fee_amount: '0.00',
      payment_mode: input.paymentMode,
      receipt_number: finalReceiptNum,
      original_receipt_number: finalReceiptNum,
      transaction_reference_no: input.transactionReference || '',
      academic_session_id: '2026-27',
      payment_status: 'completed',
      remarks: input.notes || '',
      created_by: 'admin',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const newAllocations: ExportAllocation[] = allocations.map((a, idx) => ({
      allocation_id: `alloc_${Date.now()}_${idx}`,
      payment_id: newPaymentId,
      student_id: student.student_id,
      billing_month: a.billingMonth ? String(a.billingMonth) : '',
      billing_year: a.billingYear ? String(a.billingYear) : '2026',
      allocated_amount: a.amount.toFixed(2),
      allocation_type: a.allocationType,
      fee_component_id: a.componentId || 'monthly_fee',
      academic_session_id: '2026-27',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    store.payments.push(newPayment);
    store.allocations.push(...newAllocations);

    const sPayments = store.paymentsByStudent.get(student.student_id) || [];
    sPayments.push(newPayment);
    store.paymentsByStudent.set(student.student_id, sPayments);

    store.allocationsByPayment.set(newPaymentId, newAllocations);

    const sAllocations = store.allocationsByStudent.get(student.student_id) || [];
    sAllocations.push(...newAllocations);
    store.allocationsByStudent.set(student.student_id, sAllocations);

    // Emit fee payment & receipt notification (student + admin)
    void NotificationService.notifyFeePaymentSuccess({
      studentId: dbStudent?.id || student.student_id,
      studentName: student.student_name,
      admissionNumber: student.admission_number,
      amount: input.amount,
      receiptNumber: newPayment.receipt_number,
      paymentId: newPaymentId,
    });

    return {
      success: true,
      data: {
        id: newPaymentId,
        receiptNumber: newPayment.receipt_number,
        studentId: student.student_id,
        admissionNumber: student.admission_number,
        studentName: student.student_name,
        amount: input.amount,
        paymentDate: newPaymentDate,
        paymentMode: input.paymentMode,
        transactionReference: input.transactionReference || null,
        status: 'completed',
        notes: input.notes || null,
        allocations: newAllocations.map((a) => ({
          id: a.allocation_id,
          paymentId: a.payment_id,
          componentId: a.fee_component_id,
          componentName:
            a.allocation_type === 'monthly_fee'
              ? 'Monthly Tuition Fee'
              : a.allocation_type === 'old_dues'
              ? 'Old Fee / Previous Dues'
              : a.allocation_type === 'admission_fee'
              ? 'Admission / Composite Fee'
              : 'Advance Credit',
          billingMonth: a.billing_month ? parseInt(a.billing_month, 10) : null,
          billingMonthName: a.billing_month ? MONTH_NAMES_MAP[parseInt(a.billing_month, 10)] : undefined,
          billingYear: a.billing_year ? parseInt(a.billing_year, 10) : null,
          amount: parseFloat(a.allocated_amount) || 0,
          allocationType: a.allocation_type as any,
          notes: null,
        })),
      },
    };
  }
}
