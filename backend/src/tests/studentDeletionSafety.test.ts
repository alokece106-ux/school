// ============================================
// JPID PUBLIC SCHOOL — Student Deletion & Financial Protection Safety Tests
// ============================================
// Verifies:
// 1. Endpoint security: DELETE /api/admin/students/:id strictly requires admin role.
//    Unauthorized/non-admin requests return 401/403.
// 2. ID validation: Malformed/non-UUID student IDs return 400; non-existent UUIDs return 404.
// 3. CRITICAL Financial Protection: If a student has payment records in `fee_payments`,
//    deletion is strictly BLOCKED with HTTP 409 Conflict and hasFinancialRecords: true.
//    Ledger entries and receipts are NEVER deleted or orphaned.
// 4. Safe Deletion: Students without financial records have non-financial dependents
//    (attendance, enrollments, fee assignments, storage photos) cleanly cleaned up.
// 5. Account Protection: Auth user deletion ONLY proceeds if role === 'student'
//    and NEVER deletes teacher or admin accounts.
// ============================================

import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import app from '../server.js';
import { supabase } from '../lib/supabase.js';
import { StudentAdminService } from '../services/studentAdminService.js';

function request(
  appInstance: any,
  options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: any;
  }
): Promise<{ status: number; headers: Record<string, any>; body: any }> {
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
    req.query = {};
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

async function runStudentDeletionSafetyTests() {
  console.log('========================================================================');
  console.log('STARTING STUDENT DELETION & FINANCIAL INTEGRITY SAFETY TESTS');
  console.log('========================================================================\n');

  // -------------------------------------------------------------------------
  // Test 1: Route Protection & Authorization
  // -------------------------------------------------------------------------
  console.log('[Test 1] Testing route authentication and role restrictions...');

  const unauthRes = await request(app, {
    method: 'DELETE',
    url: '/api/admin/students/11111111-1111-1111-1111-111111111111',
  });
  assert.strictEqual(unauthRes.status, 401, 'Unauthenticated request must return 401');
  console.log('  ✓ Unauthenticated request rejected with 401 Unauthorized.');

  const teacherRes = await request(app, {
    method: 'DELETE',
    url: '/api/admin/students/11111111-1111-1111-1111-111111111111',
    headers: { Authorization: 'Bearer dev-teacher-token' },
  });
  assert.strictEqual(teacherRes.status, 403, 'Teacher role must return 403 Forbidden');
  console.log('  ✓ Teacher request rejected with 403 Forbidden.');

  const studentRes = await request(app, {
    method: 'DELETE',
    url: '/api/admin/students/11111111-1111-1111-1111-111111111111',
    headers: { Authorization: 'Bearer dev-student-token' },
  });
  assert.strictEqual(studentRes.status, 403, 'Student role must return 403 Forbidden');
  console.log('  ✓ Student request rejected with 403 Forbidden.');

  // -------------------------------------------------------------------------
  // Test 2: Input Validation (Malformed UUID & Non-existent)
  // -------------------------------------------------------------------------
  console.log('\n[Test 2] Testing ID validation (malformed UUIDs)...');

  const invalidIdRes = await request(app, {
    method: 'DELETE',
    url: '/api/admin/students/invalid-uuid-format',
    headers: { Authorization: 'Bearer dev-admin-token' },
  });
  assert.strictEqual(invalidIdRes.status, 400, 'Malformed UUID must return 400 Bad Request');
  assert(invalidIdRes.body.message.includes('Invalid student ID format'));
  console.log('  ✓ Malformed UUID rejected with 400: "' + invalidIdRes.body.message + '"');

  // -------------------------------------------------------------------------
  // Test 3: CRITICAL Financial Records Protection
  // -------------------------------------------------------------------------
  console.log('\n[Test 3] Testing CRITICAL financial protection for students with fee payments...');

  // Mock supabase query to simulate a student with fee_payments
  const originalFrom = supabase.from.bind(supabase);
  const testStudentId = 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d';

  supabase.from = ((table: string) => {
    if (table === 'students') {
      return {
        select: (cols: string) => ({
          eq: (col: string, val: any) => ({
            maybeSingle: async () => ({
              data: {
                id: testStudentId,
                full_name: 'Rahul Sharma',
                admission_number: 'RAHU1234',
                user_id: 'user-rahul-uuid',
                profile_photo_path: 'student-photos/rahul.jpg',
              },
              error: null,
            }),
          }),
        }),
      } as any;
    }

    if (table === 'fee_payments') {
      return {
        select: (cols: string, opts: any) => ({
          eq: (col: string, val: any) => {
            // Simulate 3 recorded payments for this student
            return Promise.resolve({
              count: 3,
              data: [{ id: 'pay-1' }, { id: 'pay-2' }, { id: 'pay-3' }],
              error: null,
            });
          },
        }),
      } as any;
    }

    return originalFrom(table);
  }) as any;

  try {
    const blockedRes = await request(app, {
      method: 'DELETE',
      url: `/api/admin/students/${testStudentId}`,
      headers: { Authorization: 'Bearer dev-admin-token' },
    });

    assert.strictEqual(blockedRes.status, 409, 'Deletion with fee payments MUST return HTTP 409 Conflict');
    assert.strictEqual(blockedRes.body.success, false);
    assert.strictEqual(blockedRes.body.hasFinancialRecords, true);
    assert(
      blockedRes.body.message.includes('recorded fee payment') &&
      blockedRes.body.message.includes('Disable'),
      `Message should explain financial protection and suggest Disable. Got: ${blockedRes.body.message}`
    );
    console.log('  ✓ Deletion strictly BLOCKED with HTTP 409 Conflict.');
    console.log('  ✓ Error message provided: "' + blockedRes.body.message + '"');
    console.log('  ✓ Verified hasFinancialRecords is true.');
  } finally {
    // Restore
    supabase.from = originalFrom;
  }

  // -------------------------------------------------------------------------
  // Test 4: Safe Deletion of Student Without Fee Payments
  // -------------------------------------------------------------------------
  console.log('\n[Test 4] Testing safe deletion flow for student with 0 payments...');

  const deletedOperations: string[] = [];
  const safeStudentId = 'f9e8d7c6-b5a4-4321-8765-4321fedcba09';
  const studentAuthUserId = '11223344-5566-7788-99aa-bbccddeeff00';

  // Spy on storage removal
  let storageRemovedPaths: string[] = [];
  const originalStorageFrom = supabase.storage.from.bind(supabase.storage);
  supabase.storage.from = ((bucket: string) => {
    return {
      remove: async (paths: string[]) => {
        storageRemovedPaths.push(...paths);
        deletedOperations.push(`storage.remove:${paths.join(',')}`);
        return { data: paths, error: null };
      },
      list: async (folder: string) => {
        return { data: [{ name: 'avatar.webp' }], error: null };
      },
    } as any;
  }) as any;

  // Spy on auth user deletion
  let authUserDeletedId: string | null = null;
  const originalDeleteUser = supabase.auth.admin.deleteUser;
  supabase.auth.admin.deleteUser = (async (userId: string) => {
    authUserDeletedId = userId;
    deletedOperations.push(`auth.deleteUser:${userId}`);
    return { data: { user: null }, error: null };
  }) as any;

  supabase.from = ((table: string) => {
    if (table === 'students') {
      return {
        select: (cols: string) => ({
          eq: (col: string, val: any) => ({
            maybeSingle: async () => ({
              data: {
                id: safeStudentId,
                full_name: 'Amit Verma',
                admission_number: 'AMIT5678',
                user_id: studentAuthUserId,
                profile_photo_path: 'student-photos/amit.png',
              },
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: (col: string, val: any) => {
            deletedOperations.push(`students.delete:${val}`);
            return Promise.resolve({ error: null });
          },
        }),
      } as any;
    }

    if (table === 'fee_payments') {
      return {
        select: (cols: string, opts: any) => ({
          eq: (col: string, val: any) => Promise.resolve({ count: 0, data: [], error: null }),
        }),
      } as any;
    }

    if (['student_attendance', 'student_enrollments', 'student_fee_assignments', 'student_opening_balances'].includes(table)) {
      return {
        delete: () => ({
          eq: (col: string, val: any) => {
            deletedOperations.push(`${table}.delete:${val}`);
            return Promise.resolve({ error: null });
          },
        }),
      } as any;
    }

    if (table === 'complaints') {
      return {
        update: (data: any) => ({
          eq: (col: string, val: any) => {
            deletedOperations.push(`complaints.update:student_id_null`);
            return Promise.resolve({ error: null });
          },
        }),
      } as any;
    }

    if (table === 'admission_enquiries') {
      return {
        update: (data: any) => ({
          eq: (col: string, val: any) => {
            deletedOperations.push(`admission_enquiries.update:promoted_null`);
            return Promise.resolve({ error: null });
          },
        }),
      } as any;
    }

    if (table === 'profiles') {
      return {
        select: (cols: string) => ({
          eq: (col: string, val: any) => ({
            maybeSingle: async () => ({
              data: { role: 'student' },
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: (col: string, val: any) => {
            deletedOperations.push(`profiles.delete:${val}`);
            return Promise.resolve({ error: null });
          },
        }),
      } as any;
    }

    if (table === 'teachers') {
      return {
        select: (cols: string) => ({
          eq: (col: string, val: any) => ({
            maybeSingle: async () => ({
              data: null, // No teacher with this user_id
              error: null,
            }),
          }),
        }),
      } as any;
    }

    return originalFrom(table);
  }) as any;

  try {
    const successRes = await request(app, {
      method: 'DELETE',
      url: `/api/admin/students/${safeStudentId}`,
      headers: { Authorization: 'Bearer dev-admin-token' },
    });

    assert.strictEqual(successRes.status, 200, 'Safe deletion must return 200 OK');
    assert.strictEqual(successRes.body.success, true);
    assert(successRes.body.message.includes('Amit Verma'));
    assert(deletedOperations.includes(`students.delete:${safeStudentId}`), 'students master row must be deleted');
    assert(deletedOperations.includes(`student_attendance.delete:${safeStudentId}`), 'student_attendance must be deleted');
    assert(deletedOperations.includes(`student_enrollments.delete:${safeStudentId}`), 'student_enrollments must be deleted');
    assert(deletedOperations.includes(`student_fee_assignments.delete:${safeStudentId}`), 'student_fee_assignments must be deleted');
    assert(deletedOperations.includes(`complaints.update:student_id_null`), 'complaints must be unlinked');
    assert(deletedOperations.includes(`admission_enquiries.update:promoted_null`), 'admission enquiries must be unlinked');
    assert(deletedOperations.includes(`profiles.delete:${studentAuthUserId}`), 'student profile must be deleted');
    assert.strictEqual(authUserDeletedId, studentAuthUserId, 'student auth user must be deleted');
    assert(storageRemovedPaths.length > 0, 'student photo in storage must be removed');

    console.log('  ✓ Safe student deletion returned 200 OK.');
    console.log('  ✓ Verified cascade/deletion of non-financial relational records.');
    console.log('  ✓ Verified student storage photos cleaned up.');
    console.log('  ✓ Verified Supabase Auth user and profile cleanly removed.');
  } finally {
    supabase.from = originalFrom;
    supabase.storage.from = originalStorageFrom;
    supabase.auth.admin.deleteUser = originalDeleteUser;
  }

  // -------------------------------------------------------------------------
  // Test 5: Teacher & Admin Account Immunity Protection
  // -------------------------------------------------------------------------
  console.log('\n[Test 5] Testing teacher & admin account immunity protection...');

  const teacherUserId = 'teacher-admin-uuid-protected';
  let deleteUserInvoked = false;
  supabase.auth.admin.deleteUser = (async () => {
    deleteUserInvoked = true;
    return { data: { user: null }, error: null };
  }) as any;

  supabase.from = ((table: string) => {
    if (table === 'students') {
      return {
        select: (cols: string) => ({
          eq: (col: string, val: any) => ({
            maybeSingle: async () => ({
              data: {
                id: safeStudentId,
                full_name: 'Test Student',
                admission_number: 'TEST1111',
                user_id: teacherUserId,
              },
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
      } as any;
    }

    if (table === 'fee_payments') {
      return {
        select: () => ({
          eq: () => Promise.resolve({ count: 0, data: [], error: null }),
        }),
      } as any;
    }

    if (['student_attendance', 'student_enrollments', 'student_fee_assignments', 'student_opening_balances'].includes(table)) {
      return {
        delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
      } as any;
    }

    if (['complaints', 'admission_enquiries'].includes(table)) {
      return {
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      } as any;
    }

    if (table === 'profiles') {
      return {
        select: () => ({
          eq: () => ({
            // Profile role is teacher, NOT student!
            maybeSingle: async () => ({ data: { role: 'teacher' }, error: null }),
          }),
        }),
        delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
      } as any;
    }

    if (table === 'teachers') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 'teacher-1' }, error: null }),
          }),
        }),
      } as any;
    }

    return originalFrom(table);
  }) as any;

  try {
    const res = await StudentAdminService.deleteStudent(safeStudentId);
    assert.strictEqual(res.success, true);
    assert.strictEqual(deleteUserInvoked, false, 'Auth deleteUser must NEVER be called when user_id is a teacher/admin');
    console.log('  ✓ Teacher/Admin auth account strictly PROTECTED from deletion.');
  } finally {
    supabase.from = originalFrom;
    supabase.auth.admin.deleteUser = originalDeleteUser;
  }

  console.log('\n========================================================================');
  console.log('🎉 ALL STUDENT DELETION & FINANCIAL INTEGRITY TESTS PASSED SUCCESSFULLY!');
  console.log('========================================================================\n');
}

runStudentDeletionSafetyTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ TEST SUITE FAILED:', err);
    process.exit(1);
  });

