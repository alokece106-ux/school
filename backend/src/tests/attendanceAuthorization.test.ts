// ============================================
// JPID PUBLIC SCHOOL — Teacher Attendance Authorization & Flow Test
// ============================================

import assert from 'node:assert';
import app from '../server.js';
import { EventEmitter } from 'node:events';

// Helper to simulate HTTP requests against Express app in-memory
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
      resolve({
        status: res.statusCode,
        headers: resHeaders,
        body: data,
      });
    };
    res.send = (data: any) => {
      if (typeof data === 'object') {
        return res.json(data);
      }
      resBody = String(data);
      res.emit('finish');
      resolve({
        status: res.statusCode,
        headers: resHeaders,
        body: resBody,
      });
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

async function runTeacherAttendanceTests() {
  console.log('--- STARTING TEACHER ATTENDANCE AUTHORIZATION VERIFICATION ---');

  // Test Class ID for Class 1
  const testClassId = '74e83e48-2514-4685-b9f9-419e83edde44';
  const testDate = '2026-11-05';

  // 1. Verify Teacher cannot access Admin-Only Attendance Overview endpoints
  console.log('[Test 1] Guarding admin-only endpoints from teachers:');
  const summaryRes = await request(app, {
    method: 'GET',
    url: `/api/admin/attendance/summary?date=${testDate}`,
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(summaryRes.status, 403, `Teacher must be forbidden from /admin/attendance/summary, got ${summaryRes.status}`);
  assert(
    summaryRes.body?.message?.includes('admin'),
    `Error message must require admin role, got: ${summaryRes.body?.message}`
  );
  console.log('  ✓ Teacher correctly blocked (403) from Admin Attendance Summary.');

  const classesRes = await request(app, {
    method: 'GET',
    url: `/api/admin/attendance/classes?date=${testDate}`,
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(classesRes.status, 403, `Teacher must be forbidden from /admin/attendance/classes, got ${classesRes.status}`);
  assert(
    classesRes.body?.message?.includes('admin'),
    `Error message must require admin role, got: ${classesRes.body?.message}`
  );
  console.log('  ✓ Teacher correctly blocked (403) from Admin Attendance Classes overview.');

  // 2. Verify Teacher CAN load students via /api/teacher/attendance/class/:classId
  console.log('[Test 2] Teacher authorized student roster retrieval (/api/teacher/attendance/class/:classId):');
  const teacherRosterRes = await request(app, {
    method: 'GET',
    url: `/api/teacher/attendance/class/${testClassId}?date=${testDate}`,
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(teacherRosterRes.status, 200, `Teacher should successfully load students, got ${teacherRosterRes.status}: ${JSON.stringify(teacherRosterRes.body)}`);
  assert.strictEqual(teacherRosterRes.body?.success, true, 'Response must be success: true');
  assert(Array.isArray(teacherRosterRes.body?.data?.students), 'Response data must include students array');
  console.log(`  ✓ Teacher successfully retrieved class roster: ${teacherRosterRes.body.data.students.length} students loaded.`);

  // 3. Verify Teacher CAN also access /api/admin/attendance/class/:classId (no longer shadowed by adminAccountRoutes)
  console.log('[Test 3] Verifying /api/admin/attendance/class/:classId is not shadowed by adminAccountRoutes:');
  const adminRosterRes = await request(app, {
    method: 'GET',
    url: `/api/admin/attendance/class/${testClassId}?date=${testDate}`,
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(adminRosterRes.status, 200, `Teacher should successfully load /admin/attendance/class, got ${adminRosterRes.status}: ${JSON.stringify(adminRosterRes.body)}`);
  assert.strictEqual(adminRosterRes.body?.success, true, 'Response must be success: true');
  console.log('  ✓ Teacher successfully accessed /api/admin/attendance/class without being shadowed by admin router.');

  // 4. Verify Teacher can mark and save attendance
  console.log('[Test 4] Teacher saves attendance via /api/teacher/attendance/save:');
  const testStudentId = teacherRosterRes.body.data.students[0]?.studentId || '781218dd-2e84-49f1-a4f7-7b6c51c5d8f4';
  const saveRes = await request(app, {
    method: 'POST',
    url: '/api/teacher/attendance/save',
    headers: { Authorization: 'Bearer dev-teacher-token' },
    body: {
      date: testDate,
      classId: testClassId,
      records: [
        { studentId: testStudentId, status: 'present', remarks: 'Marked by teacher test' },
      ],
    },
  });
  assert.strictEqual(saveRes.status, 200, `Teacher save must succeed with 200, got ${saveRes.status}: ${JSON.stringify(saveRes.body)}`);
  assert.strictEqual(saveRes.body?.success, true, 'Save response must have success: true');
  console.log('  ✓ Teacher successfully saved attendance records.');

  // 5. Verify the saved attendance is reflected when Admin inspects the class
  console.log('[Test 5] Verify saved attendance record appears for Admin:');
  const adminCheckRes = await request(app, {
    method: 'GET',
    url: `/api/admin/attendance/class/${testClassId}?date=${testDate}`,
    headers: { Authorization: 'Bearer dev-admin-token' },
  });
  assert.strictEqual(adminCheckRes.status, 200, 'Admin check must return 200');
  const foundStudent = adminCheckRes.body?.data?.students?.find((s: any) => s.studentId === testStudentId);
  assert(foundStudent, 'Saved student must be present in admin roster');
  assert.strictEqual(foundStudent.status, 'present', `Student status must be 'present', got ${foundStudent.status}`);
  console.log('  ✓ Teacher attendance record verified in Admin Attendance view.');

  // 6. Verify Teacher STILL cannot access unrelated admin endpoints (e.g., Teacher Management Admin CRUD)
  console.log('[Test 6] Verify teacher cannot access other admin endpoints:');
  const teacherAdminRes = await request(app, {
    method: 'GET',
    url: '/api/teachers/admin/all',
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(teacherAdminRes.status, 403, `Teacher must be forbidden from /api/teachers/admin/all, got ${teacherAdminRes.status}`);
  console.log('  ✓ Admin teacher management remains protected (403 Forbidden).');

  console.log('\n======================================================');
  console.log('ALL TEACHER ATTENDANCE AUTHORIZATION TESTS PASSED CLEANLY!');
  console.log('======================================================');
  process.exit(0);
}

runTeacherAttendanceTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
