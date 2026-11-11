// ============================================
// JPID PUBLIC SCHOOL — Optional Student DOB Verification Suite
// ============================================
// Verifies end-to-end (Express route -> Auth middleware -> Controller ->
// StudentAdminService -> Live Supabase PostgreSQL) that:
// 1. Adding a new student WITHOUT DOB (null or "") and WITH address succeeds.
// 2. Editing a student with NO DOB (`date_of_birth: null`) and updating address
//    (including migrated-style null religion / omitted rollNumber) succeeds.
// 3. Editing a student who ALREADY has a DOB without submitting/changing DOB
//    preserves their existing DOB while updating other fields (e.g., address).
// 4. Saving student info with BOTH DOB and address provided persists both.
// 5. Validation rejects invalid/future DOB with 400 and changes persist across
//    fresh reads (GET /api/admin/students/:id & GET /api/admin/students).
//
// NOTE: Uses temporary synthetic student records created and removed purely
// within this test run; existing school student records are NEVER modified.
// ============================================

import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import app from '../server.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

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

const ADMIN_HEADERS = { Authorization: 'Bearer dev-admin-token' };

function extractStudentRecord(detailData: any): any {
  return detailData?.student ?? detailData;
}

async function cleanupTempStudents(createdIds: string[]) {
  if (createdIds.length === 0) return;
  console.log(`\n[Cleanup] Removing ${createdIds.length} temporary test student(s)...`);

  for (const studentId of createdIds) {
    try {
      const { data: stu } = await supabase
        .from('students')
        .select('id, user_id')
        .eq('id', studentId)
        .maybeSingle();

      // Remove dependent child records first to respect FK constraints
      await supabase.from('student_attendance').delete().eq('student_id', studentId);
      await supabase.from('fee_payments').delete().eq('student_id', studentId);
      await supabase.from('student_fee_assignments').delete().eq('student_id', studentId);
      await supabase.from('student_enrollments').delete().eq('student_id', studentId);
      await supabase.from('students').delete().eq('id', studentId);

      if (stu?.user_id) {
        await supabase.from('profiles').delete().eq('user_id', stu.user_id);
        await supabase.auth.admin.deleteUser(stu.user_id);
      }
      console.log(`  ✓ Cleaned up temporary student ${studentId}`);
    } catch (err) {
      console.error(`  ⚠️ Partial cleanup error for ${studentId}:`, err);
    }
  }
}

async function runOptionalDobTests() {
  console.log('====================================================');
  console.log('🏫 JPID PUBLIC SCHOOL — OPTIONAL STUDENT DOB TESTS');
  console.log('====================================================\n');

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured on backend.');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot use dev-admin-token in NODE_ENV=production.');
  }

  const tempStudentIds: string[] = [];

  try {
    // 0. Fetch academic master (class + section) and find unused roll numbers
    const masterRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students/academic-master',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(
      masterRes.status,
      200,
      `Expected 200 for academic-master, got ${masterRes.status}: ${JSON.stringify(masterRes.body)}`
    );
    const master = masterRes.body.data;
    assert(master?.classes?.length > 0, 'At least one class must exist');
    assert(master?.sections?.length > 0, 'At least one section must exist');
    const classId: string = master.classes[0].id;
    const sectionForClass =
      master.sections.find((sec: any) => sec.class_id === classId) || master.sections[0];
    const sectionId: string = sectionForClass.id;

    const { data: existingEnrollments } = await supabase
      .from('student_enrollments')
      .select('roll_number')
      .eq('class_id', classId)
      .eq('section_id', sectionId)
      .not('roll_number', 'is', null)
      .order('roll_number', { ascending: false })
      .limit(1);

    const baseRoll = ((existingEnrollments?.[0]?.roll_number as number) || 100) + 50;

    // ------------------------------------------------------------------
    // TEST 1: Add new student WITHOUT DOB (null and ""), WITH address
    // ------------------------------------------------------------------
    console.log('[Test 1] Add new student WITHOUT DOB (null & ""), WITH address...');
    const createNoDobRes = await request(app, {
      method: 'POST',
      url: '/api/admin/students',
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_NO_DOB_1__',
        dateOfBirth: null,
        gender: 'Male',
        religion: 'Hindu',
        classId,
        sectionId,
        rollNumber: baseRoll + 1,
        fatherGuardianName: 'Temp Guardian 1',
        contactPhone: '9876543210',
        address: '101 Initial Address Without DOB',
      },
    });
    assert.strictEqual(
      createNoDobRes.status,
      201,
      `Test 1 (null DOB) failed with ${createNoDobRes.status}: ${JSON.stringify(createNoDobRes.body)}`
    );
    const studentNoDobId = createNoDobRes.body.data?.id;
    assert(studentNoDobId, 'Created student ID must be returned');
    tempStudentIds.push(studentNoDobId);

    const createEmptyStrDobRes = await request(app, {
      method: 'POST',
      url: '/api/admin/students',
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_EMPTY_DOB_2__',
        dateOfBirth: '',
        gender: 'Female',
        religion: 'Hindu',
        classId,
        sectionId,
        rollNumber: baseRoll + 2,
        fatherGuardianName: 'Temp Guardian 2',
        contactPhone: '9876543211',
        address: '102 Initial Address With Empty DOB',
      },
    });
    assert.strictEqual(
      createEmptyStrDobRes.status,
      201,
      `Test 1 ("" DOB) failed with ${createEmptyStrDobRes.status}: ${JSON.stringify(createEmptyStrDobRes.body)}`
    );
    const studentEmptyDobId = createEmptyStrDobRes.body.data?.id;
    assert(studentEmptyDobId, 'Created student 2 ID must be returned');
    tempStudentIds.push(studentEmptyDobId);

    // Reload via GET /api/admin/students/:id to confirm persistence
    const reload1 = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentNoDobId}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(reload1.status, 200);
    const s1 = extractStudentRecord(reload1.body.data);
    assert.strictEqual(s1.date_of_birth, null, 'Student 1 DOB must be stored as NULL');
    assert.strictEqual(s1.address, '101 Initial Address Without DOB');

    const reload2 = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentEmptyDobId}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(reload2.status, 200);
    const s2 = extractStudentRecord(reload2.body.data);
    assert.strictEqual(s2.date_of_birth, null, 'Student 2 empty-string DOB must be stored as NULL');
    assert.strictEqual(s2.address, '102 Initial Address With Empty DOB');
    console.log('  ✓ Passed: Added new students with null/empty DOB and verified persisted NULL DOB & Address.');

    // ------------------------------------------------------------------
    // TEST 2: Edit existing student with NO DOB (`date_of_birth: null`) & update address
    // ------------------------------------------------------------------
    console.log('\n[Test 2] Edit student with NO DOB and update address...');
    // Simulate a migrated student whose religion and enrollment roll_number are null too
    await supabase.from('students').update({ religion: null, address: null }).eq('id', studentNoDobId);
    await supabase.from('student_enrollments').update({ roll_number: null }).eq('student_id', studentNoDobId);

    const editNoDobRes = await request(app, {
      method: 'PUT',
      url: `/api/admin/students/${studentNoDobId}`,
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_NO_DOB_1__',
        gender: 'Male',
        religion: undefined,
        classId,
        sectionId,
        rollNumber: undefined,
        fatherGuardianName: 'Temp Guardian 1',
        contactPhone: '9876543210',
        address: '202 Updated Migrated Student Address',
      },
    });
    assert.strictEqual(
      editNoDobRes.status,
      200,
      `Test 2 edit failed with ${editNoDobRes.status}: ${JSON.stringify(editNoDobRes.body)}`
    );

    const reloadAfterEdit1 = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentNoDobId}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(reloadAfterEdit1.status, 200);
    const s1AfterEdit = extractStudentRecord(reloadAfterEdit1.body.data);
    assert.strictEqual(
      s1AfterEdit.address,
      '202 Updated Migrated Student Address',
      'Updated address must persist'
    );
    assert.strictEqual(s1AfterEdit.date_of_birth, null, 'DOB must remain NULL');
    assert.strictEqual(s1AfterEdit.religion, null, 'Migrated null religion must remain NULL');

    // Also test PUT with explicit empty string "" DOB & null religion
    const editEmptyDobRes = await request(app, {
      method: 'PUT',
      url: `/api/admin/students/${studentEmptyDobId}`,
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_EMPTY_DOB_2__',
        dateOfBirth: '',
        gender: 'Female',
        religion: null,
        classId,
        sectionId,
        rollNumber: baseRoll + 2,
        fatherGuardianName: 'Temp Guardian 2',
        contactPhone: '9876543211',
        address: '203 Address With Explicit Empty DOB',
      },
    });
    assert.strictEqual(
      editEmptyDobRes.status,
      200,
      `Test 2 ("" DOB on PUT) failed with ${editEmptyDobRes.status}: ${JSON.stringify(editEmptyDobRes.body)}`
    );
    const reloadAfterEdit2 = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentEmptyDobId}`,
      headers: ADMIN_HEADERS,
    });
    const s2AfterEdit = extractStudentRecord(reloadAfterEdit2.body.data);
    assert.strictEqual(s2AfterEdit.date_of_birth, null, 'Empty DOB string on PUT must map cleanly to NULL');
    assert.strictEqual(s2AfterEdit.address, '203 Address With Explicit Empty DOB');
    console.log('  ✓ Passed: Edited student without DOB (and migrated-null fields), updated & persisted address.');

    // ------------------------------------------------------------------
    // TEST 3: Edit student who ALREADY has a DOB without submitting DOB -> preserves DOB
    // ------------------------------------------------------------------
    console.log('\n[Test 3] Edit student with existing DOB without submitting DOB...');
    const createWithDobRes = await request(app, {
      method: 'POST',
      url: '/api/admin/students',
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_WITH_DOB_3__',
        dateOfBirth: '2014-08-15',
        gender: 'Male',
        religion: 'Hindu',
        classId,
        sectionId,
        rollNumber: baseRoll + 3,
        fatherGuardianName: 'Temp Guardian 3',
        contactPhone: '9876543212',
        address: '301 Initial Address With DOB',
      },
    });
    assert.strictEqual(
      createWithDobRes.status,
      201,
      `Test 3 setup failed with ${createWithDobRes.status}: ${JSON.stringify(createWithDobRes.body)}`
    );
    const studentWithDobId = createWithDobRes.body.data?.id;
    assert(studentWithDobId);
    tempStudentIds.push(studentWithDobId);

    // Edit ONLY address, omitting dateOfBirth (same as UI when DOB untouched)
    const editPreserveDobRes = await request(app, {
      method: 'PUT',
      url: `/api/admin/students/${studentWithDobId}`,
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_WITH_DOB_3__',
        gender: 'Male',
        religion: 'Hindu',
        classId,
        sectionId,
        rollNumber: baseRoll + 3,
        fatherGuardianName: 'Temp Guardian 3',
        contactPhone: '9876543212',
        address: '302 Updated Address Preserving DOB',
      },
    });
    assert.strictEqual(
      editPreserveDobRes.status,
      200,
      `Test 3 edit failed with ${editPreserveDobRes.status}: ${JSON.stringify(editPreserveDobRes.body)}`
    );

    const reload3 = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentWithDobId}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(reload3.status, 200);
    const s3 = extractStudentRecord(reload3.body.data);
    assert.strictEqual(s3.address, '302 Updated Address Preserving DOB');
    assert.strictEqual(s3.date_of_birth, '2014-08-15', 'Existing DOB must be preserved when omitted');
    console.log('  ✓ Passed: Existing DOB preserved (2014-08-15) while address updated.');

    // ------------------------------------------------------------------
    // TEST 4: Save student info with BOTH DOB and address provided
    // ------------------------------------------------------------------
    console.log('\n[Test 4] Save student info with BOTH DOB and address provided...');
    const addBothRes = await request(app, {
      method: 'PUT',
      url: `/api/admin/students/${studentNoDobId}`,
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_NO_DOB_1__',
        dateOfBirth: '2015-03-22',
        gender: 'Male',
        religion: 'Hindu',
        classId,
        sectionId,
        rollNumber: baseRoll + 1,
        fatherGuardianName: 'Temp Guardian 1',
        contactPhone: '9876543210',
        address: '404 Address With Added DOB',
      },
    });
    assert.strictEqual(
      addBothRes.status,
      200,
      `Test 4 update failed with ${addBothRes.status}: ${JSON.stringify(addBothRes.body)}`
    );

    const reload4 = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentNoDobId}`,
      headers: ADMIN_HEADERS,
    });
    const s4 = extractStudentRecord(reload4.body.data);
    assert.strictEqual(s4.date_of_birth, '2015-03-22', 'Provided DOB must persist');
    assert.strictEqual(s4.address, '404 Address With Added DOB', 'Provided address must persist');

    // Also verify listing endpoint reflects persisted changes
    const listRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?search=__TEST_TEMP_',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(listRes.status, 200);
    const foundInList = (listRes.body.data || []).find((row: any) => row.id === studentNoDobId);
    assert(foundInList, 'Updated student must appear in GET /api/admin/students list');
    assert.strictEqual(foundInList.date_of_birth, '2015-03-22');
    assert.strictEqual(foundInList.address, '404 Address With Added DOB');
    console.log('  ✓ Passed: Saving both DOB and address persists across detail and directory endpoints.');

    // ------------------------------------------------------------------
    // TEST 5: Invalid/Future DOB rejected (400) without corrupting persisted data
    // ------------------------------------------------------------------
    console.log('\n[Test 5] Reject invalid/future DOB while keeping valid updates persisted...');
    const futureCreateRes = await request(app, {
      method: 'POST',
      url: '/api/admin/students',
      headers: ADMIN_HEADERS,
      body: {
        fullName: '__TEST_TEMP_INVALID_DOB__',
        dateOfBirth: '2099-01-01',
        gender: 'Male',
        religion: 'Hindu',
        classId,
        sectionId,
        rollNumber: baseRoll + 9,
        fatherGuardianName: 'Temp Guardian X',
        contactPhone: '9876543219',
        address: 'Nowhere',
      },
    });
    assert.strictEqual(futureCreateRes.status, 400, 'Future DOB must return HTTP 400 on create');

    const invalidDatePutRes = await request(app, {
      method: 'PUT',
      url: `/api/admin/students/${studentWithDobId}`,
      headers: ADMIN_HEADERS,
      body: {
        dateOfBirth: '2020-02-30',
        address: 'Should Not Persist',
      },
    });
    assert.strictEqual(invalidDatePutRes.status, 400, 'Invalid calendar DOB must return HTTP 400 on update');

    // Confirm studentWithDobId kept valid values
    const reloadAfterInvalid = await request(app, {
      method: 'GET',
      url: `/api/admin/students/${studentWithDobId}`,
      headers: ADMIN_HEADERS,
    });
    const s3AfterInvalid = extractStudentRecord(reloadAfterInvalid.body.data);
    assert.strictEqual(s3AfterInvalid.date_of_birth, '2014-08-15');
    assert.strictEqual(s3AfterInvalid.address, '302 Updated Address Preserving DOB');
    console.log('  ✓ Passed: Invalid/future DOB cleanly rejected with 400 and persisted state intact.');

    console.log('\n====================================================');
    console.log('🎉 ALL 5 OPTIONAL DOB & ADDRESS TESTS PASSED!');
    console.log('====================================================');
  } finally {
    await cleanupTempStudents(tempStudentIds);
  }
}

runOptionalDobTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ TEST SUITE FAILED:', err);
    process.exit(1);
  });

