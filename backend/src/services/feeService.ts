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
import crypto from 'node:crypto';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { getIndiaTodayDate, isValidIsoDate, isValidUuid, toPaise } from '../lib/dateAndFilterUtils.js';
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

export function getBillingStartMonthIndex(
  dateOfAdmission?: string,
  sessionStartYear: number = activeSessionStartYearCache
): number {
  if (!dateOfAdmission) return 0;
  try {
    const parts = dateOfAdmission.split('-');
    if (parts.length >= 2) {
      const admYear = parseInt(parts[0], 10);
      const admMonth = parseInt(parts[1], 10);
      if (!isNaN(admYear) && admMonth >= 1 && admMonth <= 12) {
        // Any student admitted prior to the current academic session start (April <sessionStartYear>)
        // is billed for the full 12-month session (starting index 0 = April).
        if (admYear < sessionStartYear || (admYear === sessionStartYear && admMonth < 4)) {
          return 0;
        }
        // Admitted after the current session ended (March <sessionStartYear + 1>)
        if (admYear > sessionStartYear + 1 || (admYear === sessionStartYear + 1 && admMonth > 3)) {
          return 12;
        }
        return getAcademicMonthIndex(admMonth);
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

const CLASS_SORT_ORDER: Record<string, number> = {
  NUR: 0,
  LKG: 1,
  UKG: 2,
  '1': 3,
  '2': 4,
  '3': 5,
  '4': 6,
  '5': 7,
  '6': 8,
  '7': 9,
  '8': 10,
  '9': 11,
  '10': 12,
  '11A': 13,
  '11S': 14,
  '12A': 15,
  '12S': 16,
};

function compareClassNames(a: string, b: string): number {
  const rankA = CLASS_SORT_ORDER[a.toUpperCase()] ?? 999;
  const rankB = CLASS_SORT_ORDER[b.toUpperCase()] ?? 999;
  if (rankA !== rankB) return rankA - rankB;
  return a.localeCompare(b);
}

let lastAllocatedSequence = 0;
let sequenceMutex: Promise<any> = Promise.resolve();
let dbSyncPromise: Promise<void> | null = null;
let lastFullSyncAt = 0;
let activeSessionNameCache = '2027-28';
let activeSessionStartYearCache = 2027;
const FULL_SYNC_TTL_MS = 15_000;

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
   * Invalidates the cached Supabase store so the next read pulls authoritative DB state.
   */
  static invalidateStoreCache(): void {
    lastFullSyncAt = 0;
    dbSyncPromise = null;
  }

  /**
   * Paginates Supabase queries in batches of 1000 rows so large tables never truncate silently.
   */
  private static async fetchAllRows<T = any>(
    queryFactory: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
  ): Promise<T[]> {
    const PAGE_SIZE = 1000;
    const rows: T[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await queryFactory(from, from + PAGE_SIZE - 1);
      if (error) {
        throw new Error(error.message || 'Supabase paginated query failed');
      }
      if (!data || data.length === 0) break;
      rows.push(...data);
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    return rows;
  }

  /**
   * Resolves the active academic session from Supabase (is_current = true, fallback latest).
   */
  private static async resolveActiveSession(): Promise<{ id: string; name: string; startYear: number } | null> {
    const { data: currentSession } = await supabase
      .from('academic_sessions')
      .select('id, name, start_date')
      .eq('is_current', true)
      .maybeSingle();

    let session = currentSession;
    if (!session) {
      const { data: fallbackSession } = await supabase
        .from('academic_sessions')
        .select('id, name, start_date')
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle();
      session = fallbackSession;
    }

    if (!session) return null;

    const yearMatch = (session.name || '').match(/(\d{4})/);
    const startYear = yearMatch
      ? parseInt(yearMatch[1], 10)
      : session.start_date
      ? new Date(session.start_date).getFullYear()
      : 2027;
    return {
      id: session.id,
      name: session.name || `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
      startYear,
    };
  }

  /**
   * Idempotently ensures a student has an active fee assignment for the current academic session
   * without modifying any existing assignment, custom discount, or payment history.
   */
  static async ensureStudentFeeAssignment(
    studentId: string,
    options?: { sessionId?: string; className?: string }
  ): Promise<{
    created: boolean;
    structureId?: string;
    structureName?: string;
    monthlyFee?: number;
  }> {
    if (!isSupabaseConfigured) return { created: false };

    let sessionId = options?.sessionId;
    if (!sessionId) {
      const activeSession = await this.resolveActiveSession();
      sessionId = activeSession?.id;
    }
    if (!sessionId) return { created: false };

    // Check existing assignment first — never overwrite custom discounts or historical assignments
    const { data: existingAssign } = await supabase
      .from('student_fee_assignments')
      .select('id, structure_id, fee_structures (id, name, fee_components (amount, component_type))')
      .eq('student_id', studentId)
      .eq('session_id', sessionId)
      .maybeSingle();

    if (existingAssign) {
      const struct = existingAssign.fee_structures as any;
      const comps = Array.isArray(struct?.fee_components) ? struct.fee_components : [];
      const tuitionComp = comps.find((c: any) => c.component_type === 'monthly');
      return {
        created: false,
        structureId: existingAssign.structure_id,
        structureName: struct?.name,
        monthlyFee: tuitionComp ? parseFloat(tuitionComp.amount) || 0 : 0,
      };
    }

    // Resolve class name from options or student's current enrollment
    let className = options?.className?.trim() || '';
    if (!className) {
      const { data: enrollment } = await supabase
        .from('student_enrollments')
        .select('classes (name)')
        .eq('student_id', studentId)
        .eq('session_id', sessionId)
        .maybeSingle();
      className = (enrollment as any)?.classes?.name || '';
    }

    if (!className) return { created: false };

    const feeStructureName = `Monthly Fee - Class ${className}`;
    const { data: feeStructure } = await supabase
      .from('fee_structures')
      .select('id, name, fee_components (amount, component_type)')
      .eq('session_id', sessionId)
      .eq('name', feeStructureName)
      .maybeSingle();

    if (!feeStructure) return { created: false };

    const comps = Array.isArray(feeStructure.fee_components) ? feeStructure.fee_components : [];
    const tuitionComp = comps.find((c: any) => c.component_type === 'monthly');
    const monthlyFee = tuitionComp ? parseFloat(tuitionComp.amount) || 0 : 0;

    const { error: insertErr } = await supabase.from('student_fee_assignments').insert({
      student_id: studentId,
      structure_id: feeStructure.id,
      session_id: sessionId,
      custom_discount: 0,
    });

    if (insertErr) {
      const isUniqueConflict =
        insertErr.code === '23505' ||
        insertErr.message?.toLowerCase().includes('duplicate') ||
        insertErr.message?.toLowerCase().includes('unique');

      if (!isUniqueConflict) {
        throw new Error(`Failed to initialize fee assignment: ${insertErr.message}`);
      }
      return {
        created: false,
        structureId: feeStructure.id,
        structureName: feeStructure.name,
        monthlyFee,
      };
    }

    return {
      created: true,
      structureId: feeStructure.id,
      structureName: feeStructure.name,
      monthlyFee,
    };
  }

  /**
   * Safely initializes missing fee assignments for any active students who do not yet
   * have a `student_fee_assignments` row in the current academic session.
   * Never modifies existing assignments, custom discounts, balances, or payment history.
   */
  static async reconcileMissingFeeRecords(): Promise<{
    checkedStudents: number;
    reconciledAssignments: number;
    skippedCount: number;
    errors: string[];
  }> {
    if (!isSupabaseConfigured) {
      return { checkedStudents: 0, reconciledAssignments: 0, skippedCount: 0, errors: [] };
    }

    const activeSession = await this.resolveActiveSession();
    if (!activeSession) {
      return {
        checkedStudents: 0,
        reconciledAssignments: 0,
        skippedCount: 0,
        errors: ['No active academic session found.'],
      };
    }

    const [activeStudents, enrollments, assignments, structures] = await Promise.all([
      this.fetchAllRows<any>((from, to) =>
        supabase.from('students').select('id').eq('is_active', true).range(from, to)
      ),
      this.fetchAllRows<any>((from, to) =>
        supabase
          .from('student_enrollments')
          .select('student_id, session_id, classes (name)')
          .eq('session_id', activeSession.id)
          .range(from, to)
      ),
      this.fetchAllRows<any>((from, to) =>
        supabase
          .from('student_fee_assignments')
          .select('student_id')
          .eq('session_id', activeSession.id)
          .range(from, to)
      ),
      this.fetchAllRows<any>((from, to) =>
        supabase
          .from('fee_structures')
          .select('id, name')
          .eq('session_id', activeSession.id)
          .eq('is_active', true)
          .range(from, to)
      ),
    ]);

    const assignedSet = new Set<string>(assignments.map((a) => a.student_id));
    const enrollmentClassByStudent = new Map<string, string>();
    for (const e of enrollments) {
      const cName = (Array.isArray(e.classes) ? e.classes[0]?.name : e.classes?.name) || '';
      if (cName) enrollmentClassByStudent.set(e.student_id, cName);
    }

    const structIdByName = new Map<string, string>();
    for (const st of structures) {
      if (st.name) structIdByName.set(st.name.trim().toLowerCase(), st.id);
    }

    const rowsToInsert: Array<{
      student_id: string;
      structure_id: string;
      session_id: string;
      custom_discount: number;
    }> = [];
    let skippedCount = 0;

    for (const st of activeStudents) {
      if (assignedSet.has(st.id)) continue;
      const className = enrollmentClassByStudent.get(st.id);
      if (!className) {
        skippedCount++;
        continue;
      }
      const structId = structIdByName.get(`monthly fee - class ${className}`.toLowerCase());
      if (!structId) {
        skippedCount++;
        continue;
      }
      rowsToInsert.push({
        student_id: st.id,
        structure_id: structId,
        session_id: activeSession.id,
        custom_discount: 0,
      });
    }

    const errors: string[] = [];
    let reconciledAssignments = 0;

    if (rowsToInsert.length > 0) {
      // Insert safely in batches; fall back row-by-row on unique race
      const BATCH = 100;
      for (let i = 0; i < rowsToInsert.length; i += BATCH) {
        const chunk = rowsToInsert.slice(i, i + BATCH);
        const { error: batchErr } = await supabase.from('student_fee_assignments').insert(chunk);
        if (!batchErr) {
          reconciledAssignments += chunk.length;
        } else {
          for (const row of chunk) {
            const { error: rowErr } = await supabase.from('student_fee_assignments').insert(row);
            if (!rowErr) {
              reconciledAssignments++;
            } else if (rowErr.code !== '23505') {
              errors.push(`Student ${row.student_id}: ${rowErr.message}`);
            }
          }
        }
      }
      this.invalidateStoreCache();
    }

    return {
      checkedStudents: activeStudents.length,
      reconciledAssignments,
      skippedCount,
      errors,
    };
  }

  /**
   * Synchronizes the authoritative Supabase database (students, enrollments,
   * fee structures, fee assignments, payments, and itemized allocations) into
   * the fee engine store. Keeps Supabase as the single source of truth.
   */
  static async syncDatabaseToStore(): Promise<void> {
    if (!isSupabaseConfigured) return;

    try {
      const activeSession = await this.resolveActiveSession();
      const sessionId = activeSession?.id || null;
      const sessionStartYear = activeSession?.startYear || 2027;
      activeSessionStartYearCache = sessionStartYear;
      activeSessionNameCache = activeSession?.name || '2027-28';

      const [dbStudents, dbEnrollments, dbStructures, dbAssignments, dbPayments] = await Promise.all([
        this.fetchAllRows<any>((from, to) =>
          supabase
            .from('students')
            .select('id, admission_number, admission_id, full_name, contact_phone, date_of_admission, user_id, created_at')
            .eq('is_active', true)
            .order('full_name', { ascending: true })
            .range(from, to)
        ),
        this.fetchAllRows<any>((from, to) =>
          supabase
            .from('student_enrollments')
            .select('student_id, session_id, roll_number, enrollment_status, classes (id, name), sections (id, name)')
            .range(from, to)
        ),
        this.fetchAllRows<any>((from, to) =>
          supabase
            .from('fee_structures')
            .select('id, name, session_id, description, is_active, fee_components (id, name, component_type, amount)')
            .eq('is_active', true)
            .range(from, to)
        ),
        this.fetchAllRows<any>((from, to) => {
          let q = supabase
            .from('student_fee_assignments')
            .select('student_id, structure_id, session_id');
          if (sessionId) q = q.eq('session_id', sessionId);
          return q.range(from, to);
        }),
        this.fetchAllRows<any>((from, to) => {
          let q = supabase
            .from('fee_payments')
            .select(`
              id,
              receipt_number,
              student_id,
              session_id,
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
          if (sessionId) q = q.eq('session_id', sessionId);
          return q.range(from, to);
        }),
      ]);

      // Build fee structures & components maps (prefer active session, keep global structures too)
      const structures: ExportFeeStructure[] = [];
      const structureMap = new Map<string, ExportFeeStructure>();
      const structureByClassName = new Map<string, ExportFeeStructure>();
      const components: ExportFeeComponent[] = [];

      const relevantStructures = sessionId
        ? dbStructures.filter((fs) => !fs.session_id || fs.session_id === sessionId)
        : dbStructures;

      for (const fsRow of relevantStructures) {
        const comps = Array.isArray(fsRow.fee_components) ? fsRow.fee_components : [];
        const tuitionComp = comps.find((c: any) => c.component_type === 'monthly');
        const monthlyFeeVal = tuitionComp ? String(parseFloat(tuitionComp.amount) || 0) : '0';

        const expStruct: ExportFeeStructure = {
          fee_structure_id: fsRow.id,
          fee_structure_name: fsRow.name,
          monthly_fee: monthlyFeeVal,
          description: fsRow.description || undefined,
          active: fsRow.is_active === false ? 'f' : 't',
        };
        structures.push(expStruct);
        structureMap.set(expStruct.fee_structure_id, expStruct);

        const matchClass = String(fsRow.name || '').match(/^Monthly Fee - Class\s+(.+)$/i);
        if (matchClass) {
          structureByClassName.set(matchClass[1].trim().toUpperCase(), expStruct);
        }

        const isGlobalStruct = String(fsRow.name || '').toLowerCase().includes('global');
        for (const comp of comps) {
          components.push({
            fee_component_id: comp.id,
            fee_structure_id: isGlobalStruct ? '*' : fsRow.id,
            component_name: comp.name,
            component_type: comp.component_type,
            amount: String(parseFloat(comp.amount) || 0),
          });
        }
      }

      // Build enrollment lookup per student (prefer active session)
      const enrollmentByStudentId = new Map<string, { className: string; sectionName: string; rollNumber: string }>();
      for (const e of dbEnrollments) {
        const isCurrentSession = !sessionId || e.session_id === sessionId;
        if (!isCurrentSession && enrollmentByStudentId.has(e.student_id)) continue;
        const cObj = Array.isArray(e.classes) ? e.classes[0] : e.classes;
        const sObj = Array.isArray(e.sections) ? e.sections[0] : e.sections;
        enrollmentByStudentId.set(e.student_id, {
          className: cObj?.name || '',
          sectionName: sObj?.name || 'A',
          rollNumber: e.roll_number !== null && e.roll_number !== undefined ? String(e.roll_number) : '',
        });
      }

      // Build fee assignment lookup per student (prefer active session)
      const assignmentMap = new Map<string, ExportFeeAssignment>();
      const assignments: ExportFeeAssignment[] = [];
      for (const a of dbAssignments) {
        const isCurrentSession = !sessionId || a.session_id === sessionId;
        if (!isCurrentSession && assignmentMap.has(a.student_id)) continue;
        const expAssign: ExportFeeAssignment = {
          student_id: a.student_id,
          fee_structure_id: a.structure_id,
        };
        assignmentMap.set(a.student_id, expAssign);
        assignments.push(expAssign);
      }

      // Safely reconcile any active student who has an enrollment but is missing a DB fee assignment
      const missingAssignmentRows: Array<{
        student_id: string;
        structure_id: string;
        session_id: string;
        custom_discount: number;
      }> = [];

      const students: ExportStudent[] = [];
      const studentMap = new Map<string, ExportStudent>();
      const studentByAdmMap = new Map<string, ExportStudent>();
      const enrollments: ExportEnrollment[] = [];
      const enrollmentMap = new Map<string, ExportEnrollment>();

      for (const ds of dbStudents) {
        const enr = enrollmentByStudentId.get(ds.id);
        const className = enr?.className || '';
        const sectionName = enr?.sectionName || 'A';
        const rollNumber = enr?.rollNumber || '';

        const expStudent: ExportStudent = {
          student_id: ds.id,
          admission_number: ds.admission_number || '',
          admission_id: ds.admission_id || ds.admission_number || '',
          student_name: ds.full_name || '',
          class: className,
          section: sectionName,
          roll_number: rollNumber,
          mobile_number: ds.contact_phone || '',
          date_of_admission: ds.date_of_admission || undefined,
          user_id: ds.user_id || null,
        };

        students.push(expStudent);
        studentMap.set(expStudent.student_id, expStudent);
        if (expStudent.admission_number) {
          studentByAdmMap.set(expStudent.admission_number.trim().toUpperCase(), expStudent);
        }

        const expEnroll: ExportEnrollment = {
          student_id: ds.id,
          class: className,
          section: sectionName,
        };
        enrollments.push(expEnroll);
        enrollmentMap.set(ds.id, expEnroll);

        // If fee assignment is missing for this active student, auto-bind & queue safe DB reconciliation
        if (!assignmentMap.has(ds.id) && className) {
          const matchedStruct = structureByClassName.get(className.toUpperCase());
          if (matchedStruct) {
            const fallbackAssign: ExportFeeAssignment = {
              student_id: ds.id,
              fee_structure_id: matchedStruct.fee_structure_id,
            };
            assignmentMap.set(ds.id, fallbackAssign);
            assignments.push(fallbackAssign);
            if (sessionId) {
              missingAssignmentRows.push({
                student_id: ds.id,
                structure_id: matchedStruct.fee_structure_id,
                session_id: sessionId,
                custom_discount: 0,
              });
            }
          }
        }
      }

      // Persist reconciled missing assignments idempotently in background
      if (missingAssignmentRows.length > 0) {
        const BATCH = 100;
        for (let i = 0; i < missingAssignmentRows.length; i += BATCH) {
          const chunk = missingAssignmentRows.slice(i, i + BATCH);
          const { error: recErr } = await supabase.from('student_fee_assignments').insert(chunk);
          if (recErr) {
            for (const row of chunk) {
              await supabase.from('student_fee_assignments').insert(row);
            }
          }
        }
      }

      // Map all historical & live payments and itemized allocations
      const payments: ExportPayment[] = [];
      const allocations: ExportAllocation[] = [];
      const paymentsByStudent = new Map<string, ExportPayment[]>();
      const allocationsByPayment = new Map<string, ExportAllocation[]>();
      const allocationsByStudent = new Map<string, ExportAllocation[]>();
      const seenPaymentKeys = new Set<string>();

      for (const dp of dbPayments) {
        if (!dp.receipt_number) continue;
        if (dp.status === 'cancelled' || dp.status === 'void') continue;

        const receiptUpper = dp.receipt_number.toUpperCase();
        if (seenPaymentKeys.has(dp.id) || seenPaymentKeys.has(receiptUpper)) continue;
        seenPaymentKeys.add(dp.id);
        seenPaymentKeys.add(receiptUpper);

        const match = receiptUpper.match(/RCP-(\d+)$/i);
        if (match) {
          const seq = parseInt(match[1], 10);
          if (seq > lastAllocatedSequence) {
            lastAllocatedSequence = seq;
          }
        }

        const studentData = (Array.isArray(dp.students) ? dp.students[0] : dp.students) as any;
        const student =
          studentMap.get(dp.student_id) ||
          (studentData?.admission_number
            ? studentByAdmMap.get(String(studentData.admission_number).trim().toUpperCase())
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
          academic_session_id: activeSessionNameCache,
          payment_status: dp.status || 'completed',
          remarks: dp.notes || '',
          created_by: 'admin',
          created_at: dp.created_at || new Date().toISOString(),
          updated_at: dp.created_at || new Date().toISOString(),
        };

        payments.push(expPayment);
        const sPayList = paymentsByStudent.get(studentId) || [];
        sPayList.push(expPayment);
        paymentsByStudent.set(studentId, sPayList);

        const rawDbAllocs = Array.isArray(dp.payment_allocations) ? dp.payment_allocations : [];
        const expAllocs: ExportAllocation[] = rawDbAllocs.map((da: any, idx: number) => {
          const mNum = da.for_month ? Number(da.for_month) : 0;
          const billingYear =
            mNum >= 1 && mNum <= 3
              ? String(sessionStartYear + 1)
              : mNum >= 4
              ? String(sessionStartYear)
              : '';

          return {
            allocation_id: da.id || `db_alloc_${dp.id}_${idx}`,
            payment_id: dp.id,
            student_id: studentId,
            billing_month: da.for_month ? String(da.for_month) : '',
            billing_year: billingYear,
            allocated_amount: Number(da.amount).toFixed(2),
            allocation_type:
              da.allocation_type === 'fee' ? 'monthly_fee' : da.allocation_type || 'monthly_fee',
            fee_component_id: da.component_id || 'monthly_fee',
            academic_session_id: activeSessionNameCache,
            created_at: da.created_at || new Date().toISOString(),
            updated_at: da.created_at || new Date().toISOString(),
          };
        });

        allocations.push(...expAllocs);
        allocationsByPayment.set(dp.id, expAllocs);
        const sAllocList = allocationsByStudent.get(studentId) || [];
        sAllocList.push(...expAllocs);
        allocationsByStudent.set(studentId, sAllocList);
      }

      // Atomic reference swap so concurrent reads never observe half-synced maps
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
      lastFullSyncAt = Date.now();
    } catch (syncErr) {
      console.warn('[FeeService] Sync from database failed:', syncErr);
      throw syncErr;
    }
  }

  /**
   * Backward-compatible alias for full Supabase synchronization.
   */
  static async syncDatabasePaymentsToStore(): Promise<void> {
    return this.syncDatabaseToStore();
  }

  /**
   * Ensures authoritative Supabase data (students, assignments, payments, receipts)
   * is synchronized into the store before servicing reads or writes.
   */
  static async ensureDatabaseSynced(force = false): Promise<void> {
    if (!isSupabaseConfigured) return;

    const isFresh =
      !force &&
      cachedStore !== null &&
      lastFullSyncAt > 0 &&
      Date.now() - lastFullSyncAt < FULL_SYNC_TTL_MS;

    if (isFresh) return;

    if (!dbSyncPromise) {
      dbSyncPromise = this.syncDatabaseToStore()
        .catch((err) => {
          console.warn('[FeeService] ensureDatabaseSynced error:', err);
          if (process.env.NODE_ENV === 'production' && !cachedStore) {
            throw new Error(`Unable to synchronize fee records from database: ${err?.message || 'Service unavailable'}`);
          }
        })
        .finally(() => {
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
            const activeSess = await this.resolveActiveSession();
            let assignQuery = supabase
              .from('student_fee_assignments')
              .select('structure_id, fee_structures (id, name, fee_components (amount, component_type))')
              .eq('student_id', dbStudent.id);
            if (activeSess?.id) {
              assignQuery = assignQuery.eq('session_id', activeSess.id);
            }
            const { data: assignments } = await assignQuery.limit(1);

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

    // Build Month-wise Ledger for Active Academic Session (April to March)
    // Respects admission month: pre-admission months have expected = 0, due = 0, status = 'PAID'.
    // Admission month and subsequent months charge full monthly tuition.
    const startBillingIdx = getBillingStartMonthIndex(student.date_of_admission, activeSessionStartYearCache);
    const rawAllocations = store.allocationsByStudent.get(student.student_id) || [];
    const baseYear = activeSessionStartYearCache;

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
        activeSessionName: activeSessionNameCache,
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
    const resolvedClassName = data.className?.trim() || existingStudent?.class || '';
    const resolvedSectionName = data.sectionName?.trim() || existingStudent?.section || 'A';
    const exportStudent: ExportStudent = {
      student_id: data.id,
      admission_number: data.admissionNumber.trim(),
      admission_id: data.admissionId || data.admissionNumber.trim(),
      student_name: data.fullName.trim(),
      class: resolvedClassName,
      section: resolvedSectionName,
      roll_number:
        data.rollNumber !== undefined && data.rollNumber !== null
          ? String(data.rollNumber)
          : existingStudent?.roll_number || '',
      mobile_number: data.mobileNumber ?? existingStudent?.mobile_number ?? '',
      date_of_admission: data.dateOfAdmission ?? existingStudent?.date_of_admission,
      user_id: data.userId !== undefined ? data.userId : (existingStudent?.user_id || null),
    };

    if (existingStudent) {
      Object.assign(existingStudent, exportStudent);
    } else {
      store.students.push(exportStudent);
    }

    store.studentMap.set(data.id, existingStudent || exportStudent);
    store.studentByAdmMap.set(adm, existingStudent || exportStudent);

    // Update enrollment map
    store.enrollmentMap.set(data.id, {
      student_id: data.id,
      class: resolvedClassName,
      section: resolvedSectionName,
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
   * Removes an inactive or deleted student from active fee directory/metrics maps
   * while preserving historical payment rows in store.payments.
   */
  static unregisterStudent(studentId: string): void {
    if (cachedStore) {
      const existing = cachedStore.studentMap.get(studentId);
      cachedStore.students = cachedStore.students.filter((s) => s.student_id !== studentId);
      cachedStore.studentMap.delete(studentId);
      if (existing?.admission_number) {
        cachedStore.studentByAdmMap.delete(existing.admission_number.trim().toUpperCase());
      }
      cachedStore.enrollmentMap.delete(studentId);
      cachedStore.assignmentMap.delete(studentId);
    }
    this.invalidateStoreCache();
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
      academicSessionName: p.academic_session_id || activeSessionNameCache,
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

    // Class-wise Summary & Expected Tuition (respecting each student's admission billing start month)
    let totalExpected = 0;
    const classMap = new Map<string, { count: number; expected: number; collected: number; outstanding: number }>();
    const studentStartIdxMap = new Map<string, number>();

    for (const s of students) {
      const rawStudent = store.studentMap.get(s.studentId);
      const startBillingIdx = getBillingStartMonthIndex(rawStudent?.date_of_admission);
      studentStartIdxMap.set(s.studentId, startBillingIdx);
      const activeBillingMonths = 12 - startBillingIdx;
      const exp = s.monthlyTuitionFee * activeBillingMonths;
      totalExpected += exp;

      const c = s.className || 'Unknown';
      const cur = classMap.get(c) || { count: 0, expected: 0, collected: 0, outstanding: 0 };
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
      .sort((a, b) => compareClassNames(a.className, b.className));

    const collectionEfficiency = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0;

    // Month-wise Summary across all active enrolled students (respecting admission month)
    const monthWiseSummary: MonthFeeMetric[] = ACADEMIC_MONTHS.map((m, mIdx) => {
      const monthAllocs = store.allocations.filter(
        (a) => a.allocation_type === 'monthly_fee' && parseInt(a.billing_month, 10) === m.num
      );
      const collected = monthAllocs.reduce((sum, a) => sum + (parseFloat(a.allocated_amount) || 0), 0);
      const mExpected = students.reduce((sum, s) => {
        const startIdx = studentStartIdxMap.get(s.studentId) ?? 0;
        return sum + (mIdx >= startIdx ? s.monthlyTuitionFee : 0);
      }, 0);
      const outstanding = Math.max(0, mExpected - collected);
      const collectionRate = mExpected > 0 ? Math.round((collected / mExpected) * 1000) / 10 : 0;

      return {
        monthNumber: m.num,
        monthName: m.name,
        billingYear: activeSessionStartYearCache + m.yearOffset,
        totalExpected: mExpected,
        totalCollected: collected,
        totalOutstanding: outstanding,
        collectionRate,
      };
    });

    // Current month collection (matches current calendar month or fallback to first available)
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
        totalMonthlyTuitionCollected: totalMonthlyTuition,
        totalOldDuesCollected: totalOldDues,
        totalAdmissionFeesCollected: totalAdmissionFee,
        totalAdvanceCredit: totalAdvance,
        totalPaymentsCount: store.payments.length,
        activeSessionName: activeSessionNameCache,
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
    await this.ensureDatabaseSynced();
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
        const rawStudent = store.studentMap.get(s.studentId);
        const startBillingIdx = getBillingStartMonthIndex(rawStudent?.date_of_admission);

        // Calculate pending months from admission month onwards
        const sAllocs = store.allocationsByStudent.get(s.studentId) || [];
        const pendingMonthsList: string[] = [];

        for (let mIdx = 0; mIdx < ACADEMIC_MONTHS.length; mIdx++) {
          if (mIdx < startBillingIdx) continue;
          const m = ACADEMIC_MONTHS[mIdx];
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

    const startBillingIdx = getBillingStartMonthIndex(student.date_of_admission, activeSessionStartYearCache);
    const rawAllocations = store.allocationsByStudent.get(student.student_id) || [];
    const assignment = store.assignmentMap.get(student.student_id);
    const structure = assignment ? store.structureMap.get(assignment.fee_structure_id) : null;
    const monthlyTuition = structure ? parseFloat(structure.monthly_fee) || 0 : 0;
    const baseYear = activeSessionStartYearCache;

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

    // Strict amount, date, and mode validation before idempotency or DB writes
    if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount <= 0) {
      return { success: false, error: 'Payment amount must be a positive number greater than 0.' };
    }
    const allowedModes = new Set(['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Online', 'Card', 'DD', 'Other']);
    const normalizedMode = String(input.paymentMode || '').trim();
    if (!allowedModes.has(normalizedMode)) {
      return { success: false, error: `Invalid payment mode "${normalizedMode}".` };
    }
    const newPaymentDate = input.paymentDate ? input.paymentDate.trim() : getIndiaTodayDate();
    if (!isValidIsoDate(newPaymentDate)) {
      return { success: false, error: 'Payment date must be a valid YYYY-MM-DD date.' };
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

    // Secondary Idempotency Guard: identical payment within last 15 seconds (IST date aware)
    const recentDuplicate = store.payments.find((p) => {
      if (p.student_id !== student.student_id) return false;
      if (toPaise(parseFloat(p.amount_paid)) !== toPaise(input.amount)) return false;
      if (p.payment_mode !== input.paymentMode) return false;
      if (p.payment_date !== newPaymentDate) return false;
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

    // 3. Validate every individual allocation is strictly positive and integer-paise sum matches
    for (const a of allocations) {
      if (typeof a.amount !== 'number' || !Number.isFinite(a.amount) || a.amount <= 0) {
        return { success: false, error: 'Each fee allocation amount must be a positive number.' };
      }
    }
    const allocSumPaise = allocations.reduce((sum, a) => sum + toPaise(a.amount), 0);
    const inputPaise = toPaise(input.amount);
    if (allocSumPaise !== inputPaise) {
      return {
        success: false,
        error: `Sum of allocations (₹${(allocSumPaise / 100).toFixed(2)}) must exactly equal payment amount (₹${(inputPaise / 100).toFixed(2)}).`,
      };
    }

    const isManualReceipt = Boolean(
      input.receiptNumber && input.receiptNumber.trim() && !input.autoGenerateReceipt
    );

    // 4. Resolve Database Context (Student & Active Session) — fail closed on errors!
    let dbStudent: any = null;
    let activeSessionId: string | null = null;

    if (isSupabaseConfigured) {
      try {
        if (isValidUuid(student.student_id)) {
          const { data: foundById } = await supabase
            .from('students')
            .select('id, admission_number')
            .eq('id', student.student_id)
            .maybeSingle();
          dbStudent = foundById;
        }
        if (!dbStudent && student.admission_number) {
          const { data: foundByAdm } = await supabase
            .from('students')
            .select('id, admission_number')
            .eq('admission_number', student.admission_number)
            .maybeSingle();
          dbStudent = foundByAdm;
        }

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
        return {
          success: false,
          error: 'Database unavailable while verifying student/session. Payment was NOT recorded.',
        };
      }

      // FAIL CLOSED: Never silently skip DB persistence and return HTTP 201!
      if (!dbStudent || !activeSessionId) {
        return {
          success: false,
          error: 'Could not verify authoritative student or active academic session in database. Payment was NOT recorded.',
        };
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
      academic_session_id: activeSessionNameCache,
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
      billing_year: a.billingYear ? String(a.billingYear) : String(activeSessionStartYearCache),
      allocated_amount: a.amount.toFixed(2),
      allocation_type: a.allocationType,
      fee_component_id: a.componentId || 'monthly_fee',
      academic_session_id: activeSessionNameCache,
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
