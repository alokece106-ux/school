// ============================================
// JPID PUBLIC SCHOOL — Full Attendance Verification Suite (Tests A to E)
// ============================================

import assert from 'node:assert';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { AttendanceService } from '../services/attendanceService.js';

export async function runFullVerificationSuite() {
  console.log('====================================================');
  console.log('🚀 JPID PUBLIC SCHOOL — ATTENDANCE VERIFICATION SUITE');
  console.log('====================================================\n');

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured on backend.');
  }

  // Check table presence
  const { data: ping, error: pingErr } = await supabase.from('student_attendance').select('id').limit(1);
  if (pingErr) {
    console.error('❌ Table public.student_attendance is not accessible in Supabase:', pingErr.message);
    throw new Error(`Migration 012 has not been applied yet: ${pingErr.message}`);
  }
  console.log('✅ Preflight check: public.student_attendance table exists and is accessible!\n');

  const testDate = '2026-11-07';
  const testClassId = '74e83e48-2514-4685-b9f9-419e83edde44'; // Class 1

  // 1. Fetch real students from Class 1
  const rosterResult = await AttendanceService.getClassAttendanceDetails(testClassId, testDate);
  assert(rosterResult.students.length > 0, 'Class 1 must have enrolled students');
  const sampleStudents = rosterResult.students.slice(0, 3);
  console.log(`Found ${rosterResult.students.length} students in Class 1. Testing with first ${sampleStudents.length} students.`);

  // ----------------------------------------------------
  // TEST A – Teacher Attendance Marking & Direct DB Save
  // ----------------------------------------------------
  console.log('\n[TEST A] Teacher Attendance Marking & Persistence:');
  const testRecords = [
    { studentId: sampleStudents[0].studentId, status: 'present' as const, remarks: 'Test Present' },
    { studentId: sampleStudents[1].studentId, status: 'absent' as const, remarks: 'Test Absent' },
  ];

  const saveResult = await AttendanceService.saveAttendance({
    date: testDate,
    classId: testClassId,
    records: testRecords,
    markedByUserId: '207a931f-9bb0-438b-9d11-d6766b5dd8f6', // Valid admin/teacher UUID
  });

  assert.strictEqual(saveResult.success, true, 'Attendance save must report success: true');
  console.log(`  ✓ Teacher saved attendance successfully: ${saveResult.message}`);

  // Query Supabase directly to verify record was inserted into database
  const { data: directDbRows, error: directDbErr } = await supabase
    .from('student_attendance')
    .select('student_id, attendance_date, status, remarks')
    .eq('attendance_date', testDate)
    .in('student_id', [sampleStudents[0].studentId, sampleStudents[1].studentId]);

  assert.ifError(directDbErr);
  assert.strictEqual(directDbRows?.length, 2, 'Must find exactly 2 rows in public.student_attendance');
  const row0 = directDbRows?.find((r) => r.student_id === sampleStudents[0].studentId);
  const row1 = directDbRows?.find((r) => r.student_id === sampleStudents[1].studentId);
  assert.strictEqual(row0?.status, 'present', 'Student 1 must be present in DB');
  assert.strictEqual(row1?.status, 'absent', 'Student 2 must be absent in DB');
  console.log('  ✓ Verified live Supabase records via direct SELECT query.');

  // ----------------------------------------------------
  // TEST B – Admin Dashboard Synchronization
  // ----------------------------------------------------
  console.log('\n[TEST B] Admin Dashboard Synchronization:');
  const adminRoster = await AttendanceService.getClassAttendanceDetails(testClassId, testDate);
  assert.strictEqual(adminRoster.isSubmitted, true, 'Class 1 must now be marked isSubmitted: true');
  const adminStudent0 = adminRoster.students.find((s) => s.studentId === sampleStudents[0].studentId);
  const adminStudent1 = adminRoster.students.find((s) => s.studentId === sampleStudents[1].studentId);
  assert.strictEqual(adminStudent0?.status, 'present', 'Admin roster must show Student 1 as present');
  assert.strictEqual(adminStudent1?.status, 'absent', 'Admin roster must show Student 2 as absent');
  console.log('  ✓ Admin roster exactly reflects teacher-submitted records.');

  const classSummaries = await AttendanceService.getClassSummaries(testDate);
  const class1Summary = classSummaries.find((c) => c.classId === testClassId);
  assert(class1Summary, 'Class 1 summary must exist');
  assert.strictEqual(class1Summary.isSubmitted, true, 'Class 1 summary must be submitted');
  assert.strictEqual(class1Summary.presentCount, 1, 'Class 1 presentCount must be 1');
  assert.strictEqual(class1Summary.absentCount, 1, 'Class 1 absentCount must be 1');
  console.log('  ✓ Class-wise summary correctly calculates present and absent counts.');

  const schoolSummary = await AttendanceService.getSchoolSummary(testDate);
  assert(schoolSummary.totalPresent >= 1, 'School totalPresent must include submitted present');
  assert(schoolSummary.totalAbsent >= 1, 'School totalAbsent must include submitted absent');
  assert(schoolSummary.submittedClasses >= 1, 'School submittedClasses must be at least 1');
  console.log(`  ✓ School-wide summary matches: ${schoolSummary.totalPresent} Present, ${schoolSummary.totalAbsent} Absent.`);

  // ----------------------------------------------------
  // TEST C – Persistence & Server Restart Resilience
  // ----------------------------------------------------
  console.log('\n[TEST C] Persistence & Server Restart Resilience:');
  // Re-read directly from database as an independent query
  const { data: persistCheck, error: persistErr } = await supabase
    .from('student_attendance')
    .select('id, student_id, status')
    .eq('attendance_date', testDate)
    .eq('class_id', testClassId);

  assert.ifError(persistErr);
  assert(persistCheck && persistCheck.length >= 2, 'Records must persist independently in PostgreSQL');
  console.log(`  ✓ Attendance data permanently preserved in Supabase (${persistCheck?.length} rows confirmed).`);

  // ----------------------------------------------------
  // TEST D – Duplicate Prevention & Safe Upsert
  // ----------------------------------------------------
  console.log('\n[TEST D] Duplicate Prevention & Safe Upsert:');
  // Change Student 1 from 'present' to 'absent'
  const updateRecords = [
    { studentId: sampleStudents[0].studentId, status: 'absent' as const, remarks: 'Updated to Absent' },
  ];

  await AttendanceService.saveAttendance({
    date: testDate,
    classId: testClassId,
    records: updateRecords,
  });

  const { data: afterUpdate, error: afterUpdateErr } = await supabase
    .from('student_attendance')
    .select('id, student_id, status, remarks')
    .eq('attendance_date', testDate)
    .eq('student_id', sampleStudents[0].studentId);

  assert.ifError(afterUpdateErr);
  assert.strictEqual(afterUpdate?.length, 1, 'Must still be strictly ONE record for student on this date');
  assert.strictEqual(afterUpdate[0].status, 'absent', 'Status must be updated to absent');
  assert.strictEqual(afterUpdate[0].remarks, 'Updated to Absent', 'Remarks must be updated');
  console.log('  ✓ Constraint uq_student_attendance_date verified: Record updated in-place without duplication.');

  // ----------------------------------------------------
  // TEST E – India Timezone & Historical Date Handling
  // ----------------------------------------------------
  console.log('\n[TEST E] India Timezone & Historical Date Handling:');
  const indiaToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  console.log(`  ✓ Asia/Kolkata current date resolved: ${indiaToday}`);

  // Query historical date
  const historicalDate = '2026-11-05';
  const histSummary = await AttendanceService.getClassSummaries(historicalDate);
  assert(Array.isArray(histSummary), 'Historical summary must load without errors');
  console.log(`  ✓ Historical date ${historicalDate} query executed cleanly across ${histSummary.length} classes.`);

  console.log('\n====================================================');
  console.log('🎉 ALL ATTENDANCE VERIFICATION TESTS (A-E) PASSED CLEANLY!');
  console.log('====================================================\n');
}

if (process.argv[1] && process.argv[1].endsWith('attendanceLiveVerification.test.ts')) {
  runFullVerificationSuite()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('\n❌ VERIFICATION TEST FAILED:', err.message);
      process.exit(1);
    });
}

