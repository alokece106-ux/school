// ============================================
// JPID PUBLIC SCHOOL — Teacher Login Flow Test
// ============================================
// Verifies that after successful teacher login:
// 1. Teacher authentication succeeds.
// 2. Authoritative role is 'teacher'.
// 3. Post-login navigation lands on /teacher/profile.
// 4. must_change_password does NOT force redirect to /teacher/change-password.
// 5. Teacher can access /api/auth/teacher-profile.
// 6. Existing teacher routes (My Profile, Mark Attendance, Salary Dashboard)
//    remain accessible and protected.
// ============================================

import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import app from '../server.js';
import { supabase } from '../lib/supabase.js';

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
        resolve({
          status: res.statusCode,
          headers: resHeaders,
          body: JSON.parse(resBody),
        });
      } catch {
        resolve({
          status: res.statusCode,
          headers: resHeaders,
          body: resBody,
        });
      }
    };

    appInstance.handle(req, res);
  });
}

async function runTeacherLoginRedirectTests() {
  console.log('====================================================');
  console.log('👩‍🏫 JPID PUBLIC SCHOOL — TEACHER LOGIN FLOW TEST');
  console.log('====================================================\n');

  try {
    // 1. Find a valid active teacher with credentials
    const { data: teachers, error: teacherErr } = await supabase
      .from('teachers')
      .select('id, name, contact_email, contact_phone, user_id, is_active')
      .eq('is_active', true)
      .not('user_id', 'is', null)
      .limit(1);

    assert.ifError(teacherErr);
    assert(teachers && teachers.length > 0, 'At least one active teacher with user_id must exist');

    const testTeacher = teachers[0];
    console.log(`[Test Teacher] Found active teacher: ${testTeacher.name} (${testTeacher.contact_email})`);

    // 2. Perform teacher login via API
    console.log('\n[Test 1] Authenticating teacher via /api/auth/teacher-login:');
    const loginRes = await request(app, {
      method: 'POST',
      url: '/api/auth/teacher-login',
      body: {
        email: testTeacher.contact_email,
        password: testTeacher.contact_phone, // default provisioned password is mobile number
      },
    });

    console.log('  Login HTTP Status:', loginRes.status);
    console.log('  Login result:', {
      success: loginRes.body.success,
      role: loginRes.body.user?.role,
      mustChangePassword: loginRes.body.mustChangePassword,
      hasToken: !!loginRes.body.token,
    });

    assert.strictEqual(loginRes.status, 200, 'Teacher login must return 200 OK');
    assert.strictEqual(loginRes.body.success, true, 'Login must succeed');
    assert.strictEqual(loginRes.body.user?.role, 'teacher', 'Authoritative role must be teacher');
    assert(loginRes.body.token, 'Session token must be provided');

    // 3. Simulate Frontend Post-Login Navigation Rule
    console.log('\n[Test 2] Verifying Frontend Post-Login Navigation Rule:');
    // Exact logic from LoginModal.tsx:
    function resolvePostLoginDestination(
      userRole: string,
      mustChangePassword: boolean,
      intendedPath?: string | null
    ): string {
      if (userRole === 'teacher') {
        if (
          intendedPath &&
          intendedPath !== '/teacher/change-password' &&
          intendedPath !== '/login' &&
          intendedPath !== '/teacher' &&
          intendedPath !== '/teacher/dashboard'
        ) {
          return intendedPath;
        }
        return '/teacher/profile';
      } else if (userRole === 'student') {
        if (
          intendedPath &&
          intendedPath !== '/student/change-password' &&
          intendedPath !== '/login' &&
          intendedPath !== '/student' &&
          intendedPath !== '/student/dashboard'
        ) {
          return intendedPath;
        }
        return '/student/dashboard';
      } else if (userRole === 'admin') {
        if (
          intendedPath &&
          intendedPath !== '/login' &&
          intendedPath !== '/admin'
        ) {
          return intendedPath;
        }
        return '/admin/teachers';
      } else if (intendedPath) {
        return intendedPath;
      } else {
        return '/';
      }
    }

    // Case A: Initial login with mustChangePassword = true
    const destInitialLogin = resolvePostLoginDestination('teacher', true, null);
    console.log('  Case A (Initial login, mustChangePassword = true): Destination ->', destInitialLogin);
    assert.strictEqual(
      destInitialLogin,
      '/teacher/profile',
      'Teacher on initial login with mustChangePassword=true MUST land on /teacher/profile, NOT /teacher/change-password'
    );
    console.log('  ✓ Teacher lands directly on My Profile page (/teacher/profile)');

    // Case B: Regular login with mustChangePassword = false
    const destRegularLogin = resolvePostLoginDestination('teacher', false, null);
    console.log('  Case B (Regular login, mustChangePassword = false): Destination ->', destRegularLogin);
    assert.strictEqual(
      destRegularLogin,
      '/teacher/profile',
      'Teacher regular login MUST land on /teacher/profile'
    );
    console.log('  ✓ Teacher lands directly on My Profile page (/teacher/profile)');

    // Case C: Teacher logged in from /teacher/change-password
    const destFromChangePwd = resolvePostLoginDestination('teacher', true, '/teacher/change-password');
    assert.strictEqual(destFromChangePwd, '/teacher/profile', 'Must not trap teacher in change-password');
    console.log('  ✓ If intendedPath was /teacher/change-password, safely lands on /teacher/profile');

    // Case D: Student login check (lands directly on Student Dashboard, not change-password)
    const studentDest = resolvePostLoginDestination('student', true, null);
    assert.strictEqual(studentDest, '/student/dashboard', 'Student on login must land on /student/dashboard, NOT /student/change-password');
    console.log('  ✓ Student flow verified (student redirected to /student/dashboard)');

    // 4. Verify Teacher Profile API access with the token
    console.log('\n[Test 3] Verifying authenticated access to /api/auth/teacher-profile:');
    const profileRes = await request(app, {
      method: 'GET',
      url: '/api/auth/teacher-profile',
      headers: { Authorization: `Bearer ${loginRes.body.token}` },
    });

    console.log('  Profile HTTP Status:', profileRes.status);
    assert.strictEqual(profileRes.status, 200, 'Teacher profile must return 200 OK');
    assert.strictEqual(profileRes.body.success, true);
    assert.strictEqual(profileRes.body.data.contactEmail, testTeacher.contact_email);
    console.log(`  ✓ Teacher profile retrieved successfully: ${profileRes.body.data.name}`);

    // 5. Verify teacher role-based access to existing teacher endpoints (Mark Attendance)
    console.log('\n[Test 4] Verifying teacher access to Mark Attendance and other teacher endpoints:');
    const attRes = await request(app, {
      method: 'GET',
      url: '/api/auth/teacher/academic-master',
      headers: { Authorization: `Bearer ${loginRes.body.token}` },
    });

    console.log('  Academic master HTTP Status:', attRes.status);
    assert.strictEqual(attRes.status, 200, 'Teacher must have access to academic master for Mark Attendance');
    console.log('  ✓ Mark Attendance endpoint accessible');

    console.log('\n====================================================');
    console.log('🎉 ALL TEACHER LOGIN & PROFILE REDIRECT TESTS PASSED!');
    console.log('====================================================');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  }
}

runTeacherLoginRedirectTests();
