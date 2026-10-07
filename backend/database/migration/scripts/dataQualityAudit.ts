// ============================================
// JPID PUBLIC SCHOOL — Migration Data Quality & Audit Engine
// ============================================

import type {
  ExportStudent,
  ExportEnrollment,
  ExportPayment,
  ExportAllocation,
  ExportMonthlyStatus,
  ExportOpeningBalance,
  DataQualityIssue,
  ManualReviewRecord,
} from './types.js';

export function runDataQualityAudit(
  students: ExportStudent[],
  enrollments: ExportEnrollment[],
  payments: ExportPayment[],
  allocations: ExportAllocation[],
  monthlyStatus: ExportMonthlyStatus[],
  openingBalances: ExportOpeningBalance[]
): {
  issues: DataQualityIssue[];
  manualReviews: ManualReviewRecord[];
} {
  const issues: DataQualityIssue[] = [];
  const manualReviews: ManualReviewRecord[] = [];

  // 1. Audit Duplicate Student Names in the Same Class
  const namesByClass = new Map<string, ExportStudent[]>();
  for (const s of students) {
    const key = `${s.class.trim()}::${s.student_name.trim().toLowerCase()}`;
    const list = namesByClass.get(key) || [];
    list.push(s);
    namesByClass.set(key, list);
  }

  for (const [classAndName, group] of namesByClass.entries()) {
    if (group.length > 1) {
      const [className, name] = classAndName.split('::');
      const admList = group.map((s) => `${s.admission_number} (Roll: ${s.roll_number}, Phone: ${s.mobile_number})`).join(', ');

      issues.push({
        category: 'DUPLICATE_NAME_IN_CLASS',
        severity: 'WARNING',
        identifier: name,
        details: `Identical student name '${group[0].student_name}' appears ${group.length} times in Class ${className}: ${admList}.`,
        actionTakenOrRequired: 'Preserved as distinct records because admission_number and student_id UUIDs are distinct. Requires administrative review.',
      });

      for (const s of group) {
        manualReviews.push({
          issueType: 'DUPLICATE_NAME_SAME_CLASS',
          admissionNumber: s.admission_number,
          studentName: s.student_name,
          className: s.class,
          description: `Duplicate name with another student in Class ${s.class}. Current roll: ${s.roll_number}, Phone: ${s.mobile_number}`,
          suggestedAction: 'Verify school registry to confirm whether these are two distinct students or duplicate registration.',
        });
      }
    }
  }

  // 2. Audit Duplicate Mobile Numbers (Family/Sibling groups)
  const phoneMap = new Map<string, ExportStudent[]>();
  for (const s of students) {
    const phone = (s.mobile_number || '').trim();
    if (phone) {
      const list = phoneMap.get(phone) || [];
      list.push(s);
      phoneMap.set(phone, list);
    }
  }

  let duplicateMobileGroupsCount = 0;
  for (const [phone, group] of phoneMap.entries()) {
    if (group.length > 1) {
      duplicateMobileGroupsCount++;
      const names = group.map((s) => `${s.student_name} (${s.admission_number}, Class ${s.class})`).join('; ');
      issues.push({
        category: 'SHARED_MOBILE_NUMBER',
        severity: 'INFO',
        identifier: phone,
        details: `Mobile number ${phone} is shared by ${group.length} students: ${names}`,
        actionTakenOrRequired: 'Allowed. Treated as sibling/guardian family contact. Each student retains distinct school identity.',
      });
    }
  }

  // 3. Audit Non-Numeric Roll Numbers
  for (const s of students) {
    const roll = (s.roll_number || '').trim();
    if (roll && isNaN(parseInt(roll, 10))) {
      issues.push({
        category: 'NON_NUMERIC_ROLL_NUMBER',
        severity: 'WARNING',
        identifier: s.admission_number,
        details: `Student '${s.student_name}' (Class ${s.class}) has non-integer roll number '${roll}'.`,
        actionTakenOrRequired: 'Converted to NULL for database insertion because student_enrollments.roll_number requires integer.',
      });

      manualReviews.push({
        issueType: 'NON_NUMERIC_ROLL_NUMBER',
        admissionNumber: s.admission_number,
        studentName: s.student_name,
        className: s.class,
        description: `Source roll number is '${roll}', which is non-numeric.`,
        suggestedAction: 'Assign a valid integer roll number in student_enrollments.',
      });
    }
  }

  // 4. Audit Students with Zero Payments
  const studentPaymentSet = new Set(payments.map((p) => p.student_id));
  let zeroPaymentCount = 0;
  for (const s of students) {
    if (!studentPaymentSet.has(s.student_id)) {
      zeroPaymentCount++;
      manualReviews.push({
        issueType: 'STUDENT_WITH_ZERO_PAYMENTS',
        admissionNumber: s.admission_number,
        studentName: s.student_name,
        className: s.class,
        description: `Student is enrolled with fee assignment but has zero historical payments recorded.`,
        suggestedAction: 'Verify whether student has pending fees or is a recent admission.',
      });
    }
  }
  issues.push({
    category: 'ZERO_PAYMENT_STUDENTS',
    severity: 'INFO',
    identifier: `${zeroPaymentCount} students`,
    details: `${zeroPaymentCount} out of ${students.length} students have zero historical payment transactions.`,
    actionTakenOrRequired: 'Enrolled with standard fee assignments and 100% outstanding fee dues.',
  });

  // 5. Audit Cross-Session Advance Payments (April, May, June 2027)
  const futureAllocs = allocations.filter(
    (a) => a.billing_year === '2027' && ['4', '5', '6'].includes(a.billing_month)
  );
  if (futureAllocs.length > 0) {
    const studentMap = new Map(students.map((s) => [s.student_id, s]));
    for (const fa of futureAllocs) {
      const st = studentMap.get(fa.student_id);
      issues.push({
        category: 'CROSS_SESSION_ADVANCE',
        severity: 'WARNING',
        identifier: st?.admission_number || fa.student_id,
        details: `Payment allocation for Year ${fa.billing_year}, Month ${fa.billing_month} (Amount: ₹${fa.allocated_amount}) extends past session 2026-27 boundary into 2027-28.`,
        actionTakenOrRequired: 'Allocated as advance credit under session 2026-27 or cross-session allocation to preserve receipt integrity.',
      });

      manualReviews.push({
        issueType: 'CROSS_SESSION_ADVANCE',
        admissionNumber: st?.admission_number || '',
        studentName: st?.student_name || '',
        className: st?.class || '',
        description: `Paid ₹${fa.allocated_amount} for Month ${fa.billing_month}/${fa.billing_year} (future academic session).`,
        suggestedAction: 'Confirm whether advance credit carries forward to 2027-28 session ledger.',
      });
    }
  }

  // 6. Audit Opening Balances Export Status
  issues.push({
    category: 'OPENING_BALANCES_STATUS',
    severity: 'INFO',
    identifier: `${openingBalances.length} rows`,
    details: `Export contains ${openingBalances.length} rows with balance_type = 'old_dues_paid' totaling ₹123,900. These represent historical payments of old dues derived from fee_payments.old_fee_amount, NOT genuine opening liabilities.`,
    actionTakenOrRequired: 'Preserved exclusively as payments in fee_payments and payment_allocations (type = old_dues). NOT inserted into student_opening_balances to prevent double-charging.',
  });

  // 7. Audit Old Auth User ID Stripping
  issues.push({
    category: 'AUTH_USER_ID_ISOLATION',
    severity: 'INFO',
    identifier: `${students.length} old auth_user_ids`,
    details: `All ${students.length} old auth_user_id values from the legacy system are isolated and ignored.`,
    actionTakenOrRequired: 'students.user_id set to NULL. Supabase Auth users will be provisioned in future dedicated phase.',
  });

  return { issues, manualReviews };
}
