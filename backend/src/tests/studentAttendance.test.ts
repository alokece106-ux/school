// ============================================
// JPID PUBLIC SCHOOL — Student Attendance Feature Verification Suite
// ============================================

import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import app from '../server.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { AttendanceService } from '../services/attendanceService.js';

// HTTP mock request helper for testing Express routes in-memory
function request(appInstance: any, options: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: any;
}): Promise<{ status: number; headers: Record<string, any>; body: any }> {
  return new Promise((resolve) => {
    const req: any = new EventEmitter();
    req.method = options.method.toUpperCase();
    const parsedUrl = new URL(options.url, 'http://localhost');
    req.url = options.url;
    req.headers = {
      host: 'localhost',
      'content-type': 'application/json',
      ...Object.fromEntries(
        Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
      ),
    };
    req.query = Object.fromEntries(parsedUrl.searchParams.entries());
    req.body = options.body;
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = req.connection;

    let resBody = '';
    const resHeaders: Record<string, any> = {};
    const res: any = new EventEmitter();
    res.statusCode = 200;
    res.setHeader = (key: string, value: any) => {
      resHeaders[key.toLowerCase()] = value;
    };
    res.getHeader = (key: string) => resHeaders[key.toLowerCase()];
    res.status = (code: number) => {
      res.statusCode = code;
      return res;
    };
    res.json = (data: any) => {
      res.setHeader('content-type', 'application/json');
      resBody = JSON.stringify(data);
      res.emit('finish');
      resolve({ status: res.statusCode, headers: resHeaders, body: data });
    };
    res.send = (data: any) => {
      if (typeof data === 'object') return res.json(data);
      resBody = String(data);
      res.emit('finish');
      resolve({ status: res.statusCode, headers: resHeaders, body: resBody });
    };
    res.end = (chunk: any) => {
      if (chunk) resBody += chunk;
      res.emit('finish');
      try {
        const parsed = JSON.parse(resBody);
        resolve({ status: res.statusCode, headers: resHeaders, body: parsed });
      } catch {
        resolve({ status: res.statusCode, headers: resHeaders, body: resBody });
      }
    };

    appInstance.handle(req, res);
  });
}

async function runStudentAttendanceTests() {
  console.log('====================================================');
  console.log('🎓 JPID PUBLIC SCHOOL — STUDENT ATTENDANCE TEST SUITE');
  console.log('====================================================\n');

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured on backend.');
  }

  // Find a student with known attendance (Rohan Verma)
  const rohanId = '5c545eb1-e572-450e-9a10-e4830651176f';
  const { data: rohanStudent, error: rohanErr } = await supabase
    .from('students')
    .select('id, full_name, user_id, admission_number')
    .eq('id', rohanId)
    .single();

  assert.ifError(rohanErr);
  assert(rohanStudent, 'Rohan Verma student record must exist');
  console.log(`Testing with student: ${rohanStudent.full_name} (${rohanStudent.admission_number})`);

  // 1. Direct AttendanceService calculation tests
  console.log('\n[Test 1] Pure Calculation Logic from actual records:');
  const summary = await AttendanceService.getStudentAttendanceSummary(rohanId);
  console.log('  Calculated summary for Rohan:', summary);
  assert(typeof summary.totalClasses === 'number', 'totalClasses must be a number');
  assert(typeof summary.present === 'number', 'present must be a number');
  assert(typeof summary.absent === 'number', 'absent must be a number');
  assert.strictEqual(summary.totalClasses, summary.present + summary.absent, 'Total Classes must strictly equal Present + Absent');
  const expectedPercentage = summary.totalClasses > 0 ? Math.round((summary.present / summary.totalClasses) * 100) : 0;
  assert.strictEqual(summary.percentage, expectedPercentage, 'Percentage must strictly equal (Present / Total) * 100');
  console.log('  ✓ Calculation rule verified: Total Classes = Present + Absent, % strictly derived from actual records.');

  // 2. Empty State Handling (Student with 0 attendance records)
  console.log('\n[Test 2] Empty State handling for student with 0 records:');
  // Use a random non-existent UUID as studentId
  const emptyStudentId = '00000000-0000-0000-0000-000000000099';
  const emptySummary = await AttendanceService.getStudentAttendanceSummary(emptyStudentId);
  console.log('  Calculated summary for 0-record student:', emptySummary);
  assert.strictEqual(emptySummary.totalClasses, 0, 'Total classes must be 0');
  assert.strictEqual(emptySummary.present, 0, 'Present must be 0');
  assert.strictEqual(emptySummary.absent, 0, 'Absent must be 0 (never mark missing as absent!)');
  assert.strictEqual(emptySummary.percentage, 0, 'Percentage must be 0%');
  console.log('  ✓ Verified: Missing records are NEVER counted as Absent; empty state shows 0%.');

  // 3. Date-wise records ordering (Newest first)
  console.log('\n[Test 3] Date-wise records ordering (newest first):');
  const recordResult = await AttendanceService.getStudentAttendanceRecords({ studentId: rohanId });
  console.log(`  Loaded ${recordResult.records.length} records for ${rohanStudent.full_name}.`);
  assert(recordResult.records.length > 0, 'Should have attendance records');
  for (let i = 0; i < recordResult.records.length - 1; i++) {
    const cur = new Date(recordResult.records[i].date).getTime();
    const next = new Date(recordResult.records[i + 1].date).getTime();
    assert(cur >= next, `Records must be ordered newest first: ${recordResult.records[i].date} vs ${recordResult.records[i + 1].date}`);
  }
  assert(recordResult.records[0].dayOfWeek, 'Record must include dayOfWeek string');
  assert(typeof recordResult.records[0].dayIndex === 'number', 'Record must include dayIndex number');
  console.log('  ✓ Records strictly ordered newest first with valid dayOfWeek and dayIndex.');

  // 4. Month & Year Filtering
  console.log('\n[Test 4] Month and Year filtering:');
  const novResult = await AttendanceService.getStudentAttendanceRecords({
    studentId: rohanId,
    month: 11,
    year: 2026,
  });
  console.log(`  Filtered for Nov 2026: ${novResult.records.length} records found.`);
  for (const r of novResult.records) {
    assert(r.date.startsWith('2026-11'), `Filtered record must be in 2026-11, got ${r.date}`);
  }

  // Filter for month with no attendance (e.g. January 2026)
  const janResult = await AttendanceService.getStudentAttendanceRecords({
    studentId: rohanId,
    month: 1,
    year: 2026,
  });
  assert.strictEqual(janResult.records.length, 0, 'Jan 2026 must have 0 records');
  assert.strictEqual(janResult.summary.totalClasses, 0, 'Jan 2026 summary totalClasses must be 0');
  assert.strictEqual(janResult.summary.absent, 0, 'Unmarked month must not create fake absent records');
  console.log('  ✓ Month/year filter works; unrecorded months yield clean empty state with 0 absent.');

  // 5. API Endpoint Authorization & Isolation
  console.log('\n[Test 5] API Authorization and Route Guarding:');
  // Unauthenticated request must be rejected with 401
  const unauthRes = await request(app, {
    method: 'GET',
    url: '/api/student/attendance/summary',
  });
  assert.strictEqual(unauthRes.status, 401, `Unauthenticated request must return 401, got ${unauthRes.status}`);
  console.log('  ✓ Unauthenticated access blocked (401 Unauthorized).');

  // Teacher token should not be permitted on student attendance routes
  const teacherRes = await request(app, {
    method: 'GET',
    url: '/api/student/attendance/summary',
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(teacherRes.status, 403, `Teacher must be forbidden from student attendance summary, got ${teacherRes.status}`);
  console.log('  ✓ Cross-role protection verified: Teacher blocked (403 Forbidden) from /api/student/attendance.');

  // Simulated authenticated student token
  const studentRes = await request(app, {
    method: 'GET',
    url: '/api/student/attendance/summary',
    headers: { Authorization: 'Bearer dev-student-token' },
  });
  assert.strictEqual(studentRes.status, 200, `Authenticated student must get 200, got ${studentRes.status}: ${JSON.stringify(studentRes.body)}`);
  assert.strictEqual(studentRes.body?.success, true, 'API response must report success: true');
  assert(typeof studentRes.body?.data?.totalClasses === 'number', 'API data must have totalClasses');
  console.log('  ✓ Authenticated student successfully retrieved personal summary via API.');

  const recordsRes = await request(app, {
    method: 'GET',
    url: '/api/student/attendance/records?month=11&year=2026',
    headers: { Authorization: 'Bearer dev-student-token' },
  });
  assert.strictEqual(recordsRes.status, 200, 'Student records API must return 200');
  assert.strictEqual(recordsRes.body?.success, true);
  assert(Array.isArray(recordsRes.body?.data?.records), 'data.records must be an array');
  console.log(`  ✓ Authenticated student successfully retrieved ${recordsRes.body.data.records.length} records via API.`);

  console.log('\n====================================================');
  console.log('🎉 ALL STUDENT ATTENDANCE TESTS PASSED CLEANLY!');
  console.log('====================================================\n');
}

runStudentAttendanceTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  });

