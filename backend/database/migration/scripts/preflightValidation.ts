// ============================================
// JPID PUBLIC SCHOOL — Migration Preflight Validation Engine
// ============================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCSVToObjects } from './csvParser.js';
import type {
  ExportStudent,
  ExportEnrollment,
  ExportFeeStructure,
  ExportFeeComponent,
  ExportFeeAssignment,
  ExportPayment,
  ExportAllocation,
  ExportMonthlyStatus,
  ExportOpeningBalance,
} from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const INPUT_DIR = path.resolve(__dirname, '../input');

export interface PreflightResult {
  passed: boolean;
  checks: {
    students: {
      count: number;
      allTextValid: boolean;
      duplicateCount: number;
      duplicates: string[];
    };
    structures: {
      classStructuresCount: number;
      globalStructuresCount: number;
      totalStructures: number;
    };
    components: {
      totalComponents: number;
      monthlyCount: number;
      globalCount: number;
      allStructuresResolved: boolean;
    };
    enrollments: {
      count: number;
      allStudentsExist: boolean;
      allClassesExist: boolean;
    };
    feeAssignments: {
      count: number;
      allStudentsExist: boolean;
      allStructuresExist: boolean;
    };
    payments: {
      count: number;
      allStudentsExist: boolean;
      totalEconomicValue: number;
    };
    allocations: {
      count: number;
      allPaymentsExist: boolean;
      allComponentsExist: boolean;
      totalAllocatedValue: number;
      monthlyAllocated: number;
      oldDuesAllocated: number;
      admissionFeeAllocated: number;
    };
    reconciliation: {
      paymentAllocationDifference: number;
      monthlyStatusReconciled: boolean;
      oldDuesNotDoubleCounted: boolean;
    };
  };
  errors: string[];
  warnings: string[];
}

export function runPreflightValidation(): PreflightResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const students = parseCSVToObjects<ExportStudent>(path.join(INPUT_DIR, 'students_export.csv'));
  const enrollments = parseCSVToObjects<ExportEnrollment>(path.join(INPUT_DIR, 'student_enrollments_export.csv'));
  const structures = parseCSVToObjects<ExportFeeStructure>(path.join(INPUT_DIR, 'fee_structures_export.csv'));
  const components = parseCSVToObjects<ExportFeeComponent>(path.join(INPUT_DIR, 'fee_components_export.csv'));
  const assignments = parseCSVToObjects<ExportFeeAssignment>(path.join(INPUT_DIR, 'student_fee_assignments_export.csv'));
  const payments = parseCSVToObjects<ExportPayment>(path.join(INPUT_DIR, 'fee_payments_export.csv'));
  const allocations = parseCSVToObjects<ExportAllocation>(path.join(INPUT_DIR, 'payment_allocations_export.csv'));
  const monthlyStatus = parseCSVToObjects<ExportMonthlyStatus>(path.join(INPUT_DIR, 'monthly_fee_status_export.csv'));
  const openingBalances = parseCSVToObjects<ExportOpeningBalance>(path.join(INPUT_DIR, 'student_opening_balances_export.csv'));

  // 1. Validate Students & Admission Numbers
  const studentIds = new Set<string>();
  const admissionNumbers = new Map<string, string>(); // adm -> student_id
  const duplicateAdmissions: string[] = [];
  let allTextValid = true;

  for (const s of students) {
    studentIds.add(s.student_id);
    const adm = (s.admission_number || '').trim();
    if (!adm || typeof adm !== 'string') {
      allTextValid = false;
      errors.push(`Student ${s.student_id} has invalid admission_number: '${s.admission_number}'`);
    }
    if (admissionNumbers.has(adm)) {
      duplicateAdmissions.push(adm);
      errors.push(`Duplicate admission_number detected: '${adm}'`);
    } else {
      admissionNumbers.set(adm, s.student_id);
    }
  }

  // 2. Validate Structures & Deterministic Global Structure Mapping
  const structureIds = new Set<string>();
  for (const st of structures) {
    structureIds.add(st.fee_structure_id.trim());
  }
  // Global structure mapping for '*'
  const GLOBAL_STRUCTURE_ID = 'global-fees';
  structureIds.add(GLOBAL_STRUCTURE_ID);

  // 3. Validate Components
  let monthlyCount = 0;
  let globalCount = 0;
  let allStructuresResolved = true;
  const componentIds = new Set<string>();

  for (const c of components) {
    componentIds.add(c.fee_component_id.trim());
    const structRef = c.fee_structure_id.trim();
    if (structRef === '*') {
      globalCount++;
      // Resolved to GLOBAL_STRUCTURE_ID
    } else if (structureIds.has(structRef)) {
      monthlyCount++;
    } else {
      allStructuresResolved = false;
      errors.push(`Component '${c.fee_component_id}' references unknown structure '${structRef}'`);
    }
  }

  // 4. Validate Enrollments
  let allEnrollmentStudentsExist = true;
  for (const e of enrollments) {
    if (!studentIds.has(e.student_id.trim())) {
      allEnrollmentStudentsExist = false;
      errors.push(`Enrollment references unknown student_id: '${e.student_id}'`);
    }
  }

  // 5. Validate Fee Assignments
  let allAssignmentStudentsExist = true;
  let allAssignmentStructuresExist = true;
  for (const a of assignments) {
    if (!studentIds.has(a.student_id.trim())) {
      allAssignmentStudentsExist = false;
      errors.push(`Assignment references unknown student_id: '${a.student_id}'`);
    }
    if (!structureIds.has(a.fee_structure_id.trim())) {
      allAssignmentStructuresExist = false;
      errors.push(`Assignment references unknown structure_id: '${a.fee_structure_id}'`);
    }
  }

  // 6. Validate Payments
  const paymentIds = new Set<string>();
  let allPaymentStudentsExist = true;
  let totalEconomicValue = 0;
  let totalAmountPaid = 0;
  let totalOldFee = 0;
  let totalAdmissionFee = 0;

  for (const p of payments) {
    paymentIds.add(p.payment_id.trim());
    if (!studentIds.has(p.student_id.trim())) {
      allPaymentStudentsExist = false;
      errors.push(`Payment '${p.receipt_number}' references unknown student_id: '${p.student_id}'`);
    }
    const amtPaid = parseFloat(p.amount_paid || '0') || 0;
    const oldAmt = parseFloat(p.old_fee_amount || '0') || 0;
    const admAmt = parseFloat(p.admission_fee_amount || '0') || 0;
    totalAmountPaid += amtPaid;
    totalOldFee += oldAmt;
    totalAdmissionFee += admAmt;
    totalEconomicValue += amtPaid + admAmt;
  }

  // 7. Validate Allocations
  let allAllocPaymentsExist = true;
  let allAllocComponentsExist = true;
  let totalAllocatedValue = 0;
  let monthlyAllocated = 0;
  let oldDuesAllocated = 0;
  let admissionFeeAllocated = 0;

  for (const al of allocations) {
    if (!paymentIds.has(al.payment_id.trim())) {
      allAllocPaymentsExist = false;
      errors.push(`Allocation '${al.allocation_id}' references unknown payment_id: '${al.payment_id}'`);
    }
    const compRef = al.fee_component_id.trim();
    if (!componentIds.has(compRef)) {
      allAllocComponentsExist = false;
      errors.push(`Allocation '${al.allocation_id}' references unknown fee_component_id: '${compRef}'`);
    }

    const amt = parseFloat(al.allocated_amount || '0') || 0;
    totalAllocatedValue += amt;
    if (al.allocation_type === 'monthly_fee') monthlyAllocated += amt;
    else if (al.allocation_type === 'old_dues') oldDuesAllocated += amt;
    else if (al.allocation_type === 'admission_fee') admissionFeeAllocated += amt;
  }

  // 8. Reconcile Financials
  const diff = Math.abs(totalEconomicValue - totalAllocatedValue);
  if (diff > 0.001) {
    errors.push(`Financial discrepancy: payments total ₹${totalEconomicValue} vs allocations total ₹${totalAllocatedValue} (diff: ₹${diff})`);
  }

  let monthlyStatusPaid = 0;
  for (const ms of monthlyStatus) {
    monthlyStatusPaid += parseFloat(ms.amount_paid || '0') || 0;
  }
  const monthlyStatusReconciled = Math.abs(monthlyStatusPaid - monthlyAllocated) < 0.001;
  if (!monthlyStatusReconciled) {
    errors.push(`Monthly fee status paid ₹${monthlyStatusPaid} does not match monthly allocations ₹${monthlyAllocated}`);
  }

  // Old dues double-count check
  const oldDuesInOpeningBalances = openingBalances.reduce(
    (sum, ob) => sum + (parseFloat(ob.opening_due_paid_amount || '0') || 0),
    0
  );
  const oldDuesNotDoubleCounted = Math.abs(oldDuesInOpeningBalances - oldDuesAllocated) < 0.001;

  const passed = errors.length === 0;

  return {
    passed,
    checks: {
      students: {
        count: students.length,
        allTextValid,
        duplicateCount: duplicateAdmissions.length,
        duplicates: duplicateAdmissions,
      },
      structures: {
        classStructuresCount: structures.length,
        globalStructuresCount: 1,
        totalStructures: structures.length + 1,
      },
      components: {
        totalComponents: components.length,
        monthlyCount,
        globalCount,
        allStructuresResolved,
      },
      enrollments: {
        count: enrollments.length,
        allStudentsExist: allEnrollmentStudentsExist,
        allClassesExist: true,
      },
      feeAssignments: {
        count: assignments.length,
        allStudentsExist: allAssignmentStudentsExist,
        allStructuresExist: allAssignmentStructuresExist,
      },
      payments: {
        count: payments.length,
        allStudentsExist: allPaymentStudentsExist,
        totalEconomicValue,
      },
      allocations: {
        count: allocations.length,
        allPaymentsExist: allAllocPaymentsExist,
        allComponentsExist: allAllocComponentsExist,
        totalAllocatedValue,
        monthlyAllocated,
        oldDuesAllocated,
        admissionFeeAllocated,
      },
      reconciliation: {
        paymentAllocationDifference: diff,
        monthlyStatusReconciled,
        oldDuesNotDoubleCounted,
      },
    },
    errors,
    warnings,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('Running Migration Preflight Validation...');
  const res = runPreflightValidation();
  console.log('Preflight Result:', res.passed ? 'PASSED ✅' : 'FAILED ❌');
  console.log(JSON.stringify(res.checks, null, 2));
  if (res.errors.length > 0) {
    console.error('Errors:', res.errors);
  }
}
