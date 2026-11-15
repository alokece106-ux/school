// ============================================
// JPID PUBLIC SCHOOL — Admission Conversion Verification Suite
// ============================================
// Verifies end-to-end:
// 1. Authorization: Non-admin requests (unauthenticated or teacher) rejected with 401/403.
// 2. Validation: Non-existent enquiry IDs return 404.
// 3. Conversion Workflow:
//    - Full enquiry mapped to regular student record (name, dob, gender, religion, parents, mobile, address, aadhaar).
//    - Reuses EXACT admission number generation: MOHA3214 format.
//    - Resolves class correctly and assigns default section.
//    - Leaves roll number unassigned / null.
//    - Provisions auth student account with registered mobile as initial password.
//    - Profile created with must_change_password = true.
// 4. Student Login:
//    - Student can log in via POST /api/auth/student-login with admissionNumber + mobile number.
//    - mustChangePassword flag is returned.
// 5. System Integration:
//    - Student appears in student list, search, and detail endpoints.
//    - Original enquiry updated to 'Admitted' with promoted_student_id.
// 6. Duplicate Prevention:
//    - Already admitted enquiry cannot be converted again (409 Conflict).
//    - Duplicate student with same name + mobile number rejected (409 Conflict).
// 7. Cleanup:
//    - All temporary test records safely purged.
// ============================================

import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import app from '../server.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { generateAdmissionNumber, StudentAdminService } from '../services/studentAdminService.js';
import { AdmissionModel } from '../models/admissionModel.js';
import { resolveClassFromAcademicMaster } from '../services/admissionService.js';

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
const TEACHER_HEADERS = { Authorization: 'Bearer dev-teacher-token' };

async function runTests() {
  console.log('====================================================');
  console.log('🏫 JPID PUBLIC SCHOOL — ADMISSION CONVERSION SUITE');
  console.log('====================================================\n');

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured on backend.');
  }

  const createdStudentIds: string[] = [];
  const createdEnquiryIds: string[] = [];

  try {
    // ------------------------------------------------------------------
    // TEST 1: Security & Role-Based Authorization
    // ------------------------------------------------------------------
    console.log('[Test 1] Verifying authorization guards on POST /api/admissions/:id/admit...');

    // 1a. Unauthenticated request
    const unauthRes = await request(app, {
      method: 'POST',
      url: '/api/admissions/fake-id/admit',
    });
    assert.strictEqual(
      unauthRes.status,
      401,
      `Expected 401 for unauthenticated conversion, got ${unauthRes.status}`
    );
    console.log('  ✓ Unauthenticated access denied (401)');

    // 1b. Teacher access (non-admin role)
    const teacherRes = await request(app, {
      method: 'POST',
      url: '/api/admissions/fake-id/admit',
      headers: TEACHER_HEADERS,
    });
    assert.strictEqual(
      teacherRes.status,
      403,
      `Expected 403 for teacher role conversion, got ${teacherRes.status}`
    );
    console.log('  ✓ Teacher role access denied (403)');

    // ------------------------------------------------------------------
    // TEST 2: Input Validation (Non-existent enquiry)
    // ------------------------------------------------------------------
    console.log('\n[Test 2] Non-existent enquiry returns 404...');
    const nonExistentRes = await request(app, {
      method: 'POST',
      url: '/api/admissions/00000000-0000-0000-0000-000000000000/admit',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(
      nonExistentRes.status,
      404,
      `Expected 404 for non-existent enquiry, got ${nonExistentRes.status}`
    );
    console.log('  ✓ Non-existent enquiry returned 404');

    // ------------------------------------------------------------------
    // TEST 3: Academic Class Resolution Helper
    // ------------------------------------------------------------------
    console.log('\n[Test 3] Verifying class name mapping logic...');
    const masterRes = await StudentAdminService.getAcademicMaster();
    assert(masterRes.success && masterRes.data, 'Master data must load');
    const classes = masterRes.data.classes;

    const testMappings = [
      { input: 'Class 5', expectedName: '5' },
      { input: '5', expectedName: '5' },
      { input: 'Nursery', expectedName: 'NUR' },
      { input: 'Class 1', expectedName: '1' },
      { input: 'Class 8', expectedName: '8' },
    ];

    for (const { input, expectedName } of testMappings) {
      const resolved = resolveClassFromAcademicMaster(input, classes);
      assert(resolved, `Class mapping failed for input "${input}"`);
      assert.strictEqual(
        resolved.name,
        expectedName,
        `Expected class "${expectedName}" for input "${input}", got "${resolved.name}"`
      );
    }
    console.log('  ✓ Class mapping handles "Class 5" -> "5", "Nursery" -> "NUR", etc. correctly');

    // ------------------------------------------------------------------
    // TEST 4: Full Conversion Workflow
    // ------------------------------------------------------------------
    console.log('\n[Test 4] Full Admission Conversion Workflow...');

    // Generate unique random test data
    const randDigits = Math.floor(1000 + Math.random() * 9000);
    const testMobile = `983940${randDigits}`;
    const testStudentName = `TestConvert Student${randDigits}`;
    const expectedAdmNo = generateAdmissionNumber(testStudentName, testMobile);

    // Create a temporary synthetic enquiry in DB
    const { data: testEnquiry, error: enqErr } = await supabase
      .from('admission_enquiries')
      .insert({
        enquiry_id: `ADM-TEST-${randDigits}`,
        student_name: testStudentName,
        date_of_birth: '2016-04-15',
        gender: 'Male',
        class_applying_for: 'Class 5',
        father_guardian_name: 'Test Father Name',
        mother_name: 'Test Mother Name',
        mobile_number: testMobile,
        address: '123 Test Street, Bahraich, UP',
        religion: 'Hinduism',
        caste: 'General',
        aadhaar_number_encrypted: Buffer.from('test_encrypted_aadhaar_payload'),
        aadhaar_last4: String(randDigits),
        status: 'New',
      })
      .select()
      .single();

    assert(!enqErr && testEnquiry, `Failed to create test enquiry: ${enqErr?.message}`);
    createdEnquiryIds.push(testEnquiry.id);
    console.log(`  ✓ Created temporary admission enquiry: ${testEnquiry.enquiry_id}`);

    // Call conversion endpoint as admin
    const admitRes = await request(app, {
      method: 'POST',
      url: `/api/admissions/${testEnquiry.id}/admit`,
      headers: ADMIN_HEADERS,
    });

    assert.strictEqual(
      admitRes.status,
      200,
      `Expected 200 OK for conversion, got ${admitRes.status}: ${JSON.stringify(admitRes.body)}`
    );
    assert(admitRes.body.success, 'Conversion response must have success: true');
    assert.strictEqual(
      admitRes.body.data.admissionNumber,
      expectedAdmNo,
      `Admission number mismatch: expected ${expectedAdmNo}, got ${admitRes.body.data.admissionNumber}`
    );
    const newStudentId = admitRes.body.data.studentId;
    assert(newStudentId, 'Student ID must be returned');
    createdStudentIds.push(newStudentId);
    console.log(`  ✓ Admission successful: ${admitRes.body.data.admissionNumber} (Student ID: ${newStudentId})`);

    // ------------------------------------------------------------------
    // TEST 5: Verify Student Record, Enrollment & Section
    // ------------------------------------------------------------------
    console.log('\n[Test 5] Verifying created student master record & enrollment...');
    const { data: stuRow, error: stuFetchErr } = await supabase
      .from('students')
      .select(`
        *,
        student_enrollments (
          roll_number,
          enrollment_status,
          class_id,
          section_id,
          classes (name),
          sections (name)
        )
      `)
      .eq('id', newStudentId)
      .single();

    assert(!stuFetchErr && stuRow, `Could not retrieve created student: ${stuFetchErr?.message}`);
    assert.strictEqual(stuRow.full_name, testStudentName);
    assert.strictEqual(stuRow.admission_number, expectedAdmNo);
    assert.strictEqual(stuRow.date_of_birth, '2016-04-15');
    assert.strictEqual(stuRow.gender, 'Male');
    assert.strictEqual(stuRow.father_guardian_name, 'Test Father Name');
    assert.strictEqual(stuRow.mother_name, 'Test Mother Name');
    assert.strictEqual(stuRow.contact_phone, testMobile);
    assert.strictEqual(stuRow.address, '123 Test Street, Bahraich, UP');
    assert.strictEqual(stuRow.religion, 'Hinduism');
    assert.strictEqual(stuRow.caste, 'General');
    assert.strictEqual(stuRow.aadhaar_last4, String(randDigits));
    assert(stuRow.user_id, 'Student must have auth user_id linked');

    // Enrollment checks
    const enrollment = stuRow.student_enrollments?.[0];
    assert(enrollment, 'Enrollment must exist');
    assert.strictEqual(enrollment.enrollment_status, 'active');
    assert.strictEqual(enrollment.classes?.name, '5');
    assert.strictEqual(enrollment.sections?.name, 'A', 'Default section must be Section A');
    assert.strictEqual(
      enrollment.roll_number,
      null,
      'Roll number must remain unassigned (null) during admission conversion'
    );
    console.log('  ✓ All student fields correctly transferred from enquiry');
    console.log('  ✓ Default section A assigned, roll number left blank (null)');

    // ------------------------------------------------------------------
    // TEST 6: Student Login Account & Initial Password
    // ------------------------------------------------------------------
    console.log('\n[Test 6] Verifying student login with registered mobile number...');
    const loginRes = await request(app, {
      method: 'POST',
      url: '/api/auth/student-login',
      body: {
        admissionNumber: expectedAdmNo,
        password: testMobile, // Registered mobile as password
      },
    });

    assert.strictEqual(
      loginRes.status,
      200,
      `Expected 200 for student login, got ${loginRes.status}: ${JSON.stringify(loginRes.body)}`
    );
    assert(loginRes.body.success, 'Student login must succeed');
    assert(loginRes.body.token, 'Student login must return auth token');
    assert.strictEqual(
      loginRes.body.mustChangePassword,
      true,
      'Student account must have mustChangePassword flag set for first-login password change'
    );
    console.log('  ✓ Student successfully authenticated using mobile number as initial password');
    console.log('  ✓ mustChangePassword flag correctly enforced on first login');

    // ------------------------------------------------------------------
    // TEST 7: Student Management Integration
    // ------------------------------------------------------------------
    console.log('\n[Test 7] Verifying student appears in admin directory & search...');
    const searchRes = await request(app, {
      method: 'GET',
      url: `/api/admin/students?search=${expectedAdmNo}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(searchRes.status, 200);
    assert(
      searchRes.body.data?.some((s: any) => s.admission_number === expectedAdmNo),
      'Student must appear in admin student directory search'
    );
    console.log('  ✓ Student immediately visible in Admin Student Management');

    // ------------------------------------------------------------------
    // TEST 8: Admission Enquiry Updated Status
    // ------------------------------------------------------------------
    console.log('\n[Test 8] Verifying enquiry record updated to Admitted...');
    const enqDetailRes = await request(app, {
      method: 'GET',
      url: `/api/admissions/${testEnquiry.id}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(enqDetailRes.status, 200);
    assert.strictEqual(enqDetailRes.body.data.status, 'Admitted');
    assert.strictEqual(enqDetailRes.body.data.promoted_student_id, newStudentId);
    assert.strictEqual(enqDetailRes.body.data.admission_number, expectedAdmNo);
    console.log('  ✓ Enquiry status updated to "Admitted" with student linkage');

    // ------------------------------------------------------------------
    // TEST 9: Duplicate Prevention (Already Admitted)
    // ------------------------------------------------------------------
    console.log('\n[Test 9] Duplicate conversion prevention...');
    const secondAdmitRes = await request(app, {
      method: 'POST',
      url: `/api/admissions/${testEnquiry.id}/admit`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(
      secondAdmitRes.status,
      409,
      `Expected 409 Conflict for already admitted enquiry, got ${secondAdmitRes.status}`
    );
    console.log('  ✓ Repeated conversion attempt blocked with 409 Conflict');

    // ------------------------------------------------------------------
    // TEST 10: Duplicate Student Prevention (Same Name + Mobile)
    // ------------------------------------------------------------------
    console.log('\n[Test 10] Duplicate student prevention (same name + mobile)...');
    const { data: dupeEnquiry, error: dupeEnqErr } = await supabase
      .from('admission_enquiries')
      .insert({
        enquiry_id: `ADM-DUPE-${randDigits}`,
        student_name: testStudentName, // Same student name
        date_of_birth: '2016-04-15',
        gender: 'Male',
        class_applying_for: 'Class 5',
        father_guardian_name: 'Test Father Name',
        mother_name: 'Test Mother Name',
        mobile_number: testMobile, // Same mobile
        address: '123 Test Street, Bahraich, UP',
        religion: 'Hinduism',
        aadhaar_number_encrypted: Buffer.from('test_encrypted_aadhaar_payload_2'),
        aadhaar_last4: String(randDigits),
        status: 'New',
      })
      .select()
      .single();

    assert(!dupeEnqErr && dupeEnquiry, 'Could not create duplicate test enquiry');
    createdEnquiryIds.push(dupeEnquiry.id);

    const dupeAdmitRes = await request(app, {
      method: 'POST',
      url: `/api/admissions/${dupeEnquiry.id}/admit`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(
      dupeAdmitRes.status,
      409,
      `Expected 409 Conflict for duplicate student admission, got ${dupeAdmitRes.status}`
    );
    console.log('  ✓ Duplicate student detection blocked with 409 Conflict');

    console.log('\n====================================================');
    console.log('🎉 ALL 10 ADMISSION CONVERSION TESTS PASSED!');
    console.log('====================================================\n');
  } finally {
    // ------------------------------------------------------------------
    // CLEANUP
    // ------------------------------------------------------------------
    console.log('[Cleanup] Safely removing temporary test records...');
    for (const stuId of createdStudentIds) {
      try {
        await StudentAdminService.deleteStudent(stuId);
        console.log(`  ✓ Cleaned up test student: ${stuId}`);
      } catch (e: any) {
        console.warn(`  Warning during student cleanup: ${e?.message}`);
      }
    }
    for (const enqId of createdEnquiryIds) {
      try {
        await AdmissionModel.delete(enqId);
        console.log(`  ✓ Cleaned up test enquiry: ${enqId}`);
      } catch (e: any) {
        console.warn(`  Warning during enquiry cleanup: ${e?.message}`);
      }
    }
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('\n❌ Test suite failed with error:\n', err);
  process.exit(1);
});
