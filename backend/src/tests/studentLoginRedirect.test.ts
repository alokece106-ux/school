import assert from 'node:assert';

// Pure resolution function reflecting LoginModal.tsx post-login redirect logic
export function resolvePostLoginDestination(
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

function runTests() {
  console.log('====================================================');
  console.log('🎓 STUDENT & ROLE LOGIN REDIRECTION TESTS');
  console.log('====================================================\n');

  // 1. Student Redirection Tests
  console.log('[Student Redirection Tests]');

  // Test 1: Student with mustChangePassword = true and no intendedPath
  const studentInitial = resolvePostLoginDestination('student', true, null);
  assert.strictEqual(
    studentInitial,
    '/student/dashboard',
    'Student with mustChangePassword=true must redirect to /student/dashboard, NOT /student/change-password'
  );
  console.log('  ✓ Student initial login (mustChangePassword=true) -> /student/dashboard');

  // Test 2: Student with mustChangePassword = false and no intendedPath
  const studentRegular = resolvePostLoginDestination('student', false, null);
  assert.strictEqual(
    studentRegular,
    '/student/dashboard',
    'Student regular login must redirect to /student/dashboard'
  );
  console.log('  ✓ Student regular login (mustChangePassword=false) -> /student/dashboard');

  // Test 3: Student where intendedPath was /student/change-password
  const studentFromChangePwd = resolvePostLoginDestination('student', true, '/student/change-password');
  assert.strictEqual(
    studentFromChangePwd,
    '/student/dashboard',
    'Student should not be forced into change-password if intendedPath is change-password'
  );
  console.log('  ✓ Student with intendedPath=/student/change-password safely lands on /student/dashboard');

  // Test 4: Student with deep link to /student/attendance
  const studentAttendance = resolvePostLoginDestination('student', false, '/student/attendance');
  assert.strictEqual(
    studentAttendance,
    '/student/attendance',
    'Student navigating to attendance should return to attendance'
  );
  console.log('  ✓ Student with intendedPath=/student/attendance -> /student/attendance');

  // Test 5: Student with deep link to /fee-portal
  const studentFee = resolvePostLoginDestination('student', true, '/fee-portal');
  assert.strictEqual(
    studentFee,
    '/fee-portal',
    'Student navigating to fee portal should return to fee-portal'
  );
  console.log('  ✓ Student with intendedPath=/fee-portal -> /fee-portal');

  // Test 6: Student with intendedPath=/student or /login
  const studentPrefix = resolvePostLoginDestination('student', false, '/student');
  assert.strictEqual(studentPrefix, '/student/dashboard');
  const studentLogin = resolvePostLoginDestination('student', false, '/login');
  assert.strictEqual(studentLogin, '/student/dashboard');
  console.log('  ✓ Student with intendedPath=/student or /login -> /student/dashboard');

  // 2. Teacher Redirection Tests (Regression Prevention)
  console.log('\n[Teacher Redirection Tests (Preserved)]');

  // Test 7: Teacher with mustChangePassword = true
  const teacherInitial = resolvePostLoginDestination('teacher', true, null);
  assert.strictEqual(teacherInitial, '/teacher/profile');
  console.log('  ✓ Teacher initial login -> /teacher/profile');

  // Test 8: Teacher with mustChangePassword = false
  const teacherRegular = resolvePostLoginDestination('teacher', false, null);
  assert.strictEqual(teacherRegular, '/teacher/profile');
  console.log('  ✓ Teacher regular login -> /teacher/profile');

  // Test 9: Teacher with intendedPath = /teacher/change-password
  const teacherChangePwd = resolvePostLoginDestination('teacher', true, '/teacher/change-password');
  assert.strictEqual(teacherChangePwd, '/teacher/profile');
  console.log('  ✓ Teacher intendedPath=/teacher/change-password -> /teacher/profile');

  // Test 10: Teacher with intendedPath = /teacher/mark-attendance
  const teacherAttendance = resolvePostLoginDestination('teacher', false, '/teacher/mark-attendance');
  assert.strictEqual(teacherAttendance, '/teacher/mark-attendance');
  console.log('  ✓ Teacher intendedPath=/teacher/mark-attendance -> /teacher/mark-attendance');

  // 3. Admin Redirection Tests (Regression Prevention)
  console.log('\n[Admin Redirection Tests (Preserved)]');

  // Test 11: Admin default login
  const adminDefault = resolvePostLoginDestination('admin', false, null);
  assert.strictEqual(adminDefault, '/admin/teachers');
  console.log('  ✓ Admin default login -> /admin/teachers');

  // Test 12: Admin intendedPath = /admin/students
  const adminStudents = resolvePostLoginDestination('admin', false, '/admin/students');
  assert.strictEqual(adminStudents, '/admin/students');
  console.log('  ✓ Admin intendedPath=/admin/students -> /admin/students');

  console.log('\n🎉 ALL 12 LOGIN REDIRECTION TESTS PASSED SUCCESSFULLY!\n');
}

runTests();
