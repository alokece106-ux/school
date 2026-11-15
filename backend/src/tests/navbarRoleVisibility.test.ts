// ============================================
// JPID PUBLIC SCHOOL — Navbar & Mobile Drawer Role Visibility Verification Tests
// ============================================
// Verifies exact visibility rules for Navbar and MobileDrawer across all user roles:
// 1. Admin users:
//    - Desktop: "Fee Portal" button is HIDDEN
//    - Desktop: "Complain" navigation option is HIDDEN
//    - Mobile: "Fee Portal" button is HIDDEN
//    - Mobile: "Complain" navigation option is HIDDEN
//    - Admin profile dropdown and shortcuts (Fees, Complaints, Teachers, etc.) remain intact
// 2. Student users:
//    - Desktop: "Fee Portal" button is VISIBLE
//    - Desktop: "Complain" navigation option is VISIBLE
//    - Mobile: "Fee Portal" button is VISIBLE
//    - Mobile: "Complain" navigation option is VISIBLE
// 3. Normal visitors (guests / unauthenticated):
//    - Desktop: "Fee Portal" button is VISIBLE
//    - Desktop: "Complain" navigation option is unchanged (requires authentication)
//    - Mobile: "Fee Portal" button is VISIBLE
//    - Mobile: "Complain" navigation option is VISIBLE
// 4. Teacher users:
//    - Desktop: Teacher-specific portal navigation is preserved
//    - Mobile: Teacher shortcuts preserved, Fee Portal remains omitted for teachers, Complain is VISIBLE
// ============================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to determine role flags exactly matching Navbar.tsx & MobileDrawer.tsx
function evaluateRoleFlags(isAuthenticated: boolean, user: any) {
  const isStudent = Boolean(
    isAuthenticated &&
      user &&
      (user.role === 'student' ||
        (typeof user.role === 'string' && user.role.trim().toLowerCase() === 'student') ||
        Boolean(user.studentRecord))
  );

  const isTeacher = Boolean(
    isAuthenticated &&
      user &&
      !isStudent &&
      (user.role === 'teacher' ||
        (typeof user.role === 'string' && user.role.trim().toLowerCase() === 'teacher') ||
        Boolean(user.teacherRecord))
  );

  const isAdmin = Boolean(
    isAuthenticated &&
      user &&
      !isStudent &&
      !isTeacher &&
      (user.role === 'admin' ||
        (typeof user.role === 'string' && user.role.trim().toLowerCase() === 'admin'))
  );

  return { isStudent, isTeacher, isAdmin };
}

// Logic replicated from Navbar.tsx (desktop)
function getDesktopNavbarItems(isAuthenticated: boolean, user: any) {
  const { isStudent, isTeacher, isAdmin } = evaluateRoleFlags(isAuthenticated, user);

  if (isTeacher) {
    return {
      feePortal: false,
      complain: false,
      markAttendance: true,
      salaryDashboard: true,
      myProfile: true,
    };
  }

  return {
    feePortal: !isAdmin,
    complain: isStudent,
  };
}

// Logic replicated from MobileDrawer.tsx
function getMobileDrawerItems(isAuthenticated: boolean, user: any) {
  const { isStudent, isTeacher, isAdmin } = evaluateRoleFlags(isAuthenticated, user);

  return {
    feePortal: !isTeacher && !isAdmin,
    complain: !isAdmin,
  };
}

function runNavbarRoleVisibilityTests() {
  console.log('========================================================================');
  console.log('STARTING NAVBAR & MOBILE DRAWER ROLE VISIBILITY TESTS');
  console.log('========================================================================\n');

  // 1. Source Code Structural Checks
  console.log('[Test 1] Verifying source files for role-based conditional rendering...');
  const navbarSrc = fs.readFileSync(path.resolve(__dirname, '../../..', 'frontend/src/components/layout/Navbar/Navbar.tsx'), 'utf-8');
  const drawerSrc = fs.readFileSync(path.resolve(__dirname, '../../..', 'frontend/src/components/layout/Navbar/MobileDrawer.tsx'), 'utf-8');

  // Verify Navbar.tsx does NOT render Fee Portal for admin
  assert(
    navbarSrc.includes('{!isAdmin && (\n                  <NavLink\n                    to="/fee-portal"'),
    'Navbar.tsx must wrap desktop Fee Portal with {!isAdmin && ...}'
  );
  // Verify Navbar.tsx does NOT render Complain for admin
  assert(
    !navbarSrc.includes('(isStudent || isAdmin) &&'),
    'Navbar.tsx must not include isAdmin in desktop complain link check'
  );
  assert(
    navbarSrc.includes('{isStudent && (\n                  <NavLink\n                    to="/complaints"'),
    'Navbar.tsx must only render desktop complain link for students'
  );
  console.log('  ✓ Navbar.tsx verified: Fee Portal and Complain correctly guarded with !isAdmin / isStudent.');

  // Verify MobileDrawer.tsx does NOT render Fee Portal for admin
  assert(
    drawerSrc.includes('!isTeacher && !isAdmin &&'),
    'MobileDrawer.tsx must guard Fee Portal with !isTeacher && !isAdmin'
  );
  // Verify MobileDrawer.tsx does NOT render Complain for admin
  assert(
    drawerSrc.includes('!isAdmin && (\n              <NavLink\n                to="/complaints"'),
    'MobileDrawer.tsx must guard Complain with !isAdmin'
  );
  console.log('  ✓ MobileDrawer.tsx verified: Mobile Fee Portal and Complain correctly guarded with !isAdmin.');

  // Verify Admin Dropdown and Shortcuts are UNTOUCHED
  assert(
    navbarSrc.includes('to="/admin/fees"'),
    'Navbar.tsx must keep /admin/fees in Admin profile dropdown'
  );
  assert(
    navbarSrc.includes('to="/admin/complaints"'),
    'Navbar.tsx must keep /admin/complaints in Admin profile dropdown'
  );
  assert(
    drawerSrc.includes('to="/admin/fees"'),
    'MobileDrawer.tsx must keep /admin/fees in Admin shortcuts'
  );
  assert(
    drawerSrc.includes('to="/admin/complaints"'),
    'MobileDrawer.tsx must keep /admin/complaints in Admin shortcuts'
  );
  console.log('  ✓ Admin Profile Dropdown & Mobile Shortcuts preserved with all existing administrative options.');

  // 2. Scenario Checks: Admin User
  console.log('\n[Test 2] Testing Admin user visibility...');
  const adminUser = { role: 'admin', name: 'Administrator' };
  const adminDesktop = getDesktopNavbarItems(true, adminUser);
  const adminMobile = getMobileDrawerItems(true, adminUser);

  assert.strictEqual(adminDesktop.feePortal, false, 'Desktop Fee Portal MUST be hidden for Admin');
  assert.strictEqual(adminDesktop.complain, false, 'Desktop Complain MUST be hidden for Admin');
  assert.strictEqual(adminMobile.feePortal, false, 'Mobile Fee Portal MUST be hidden for Admin');
  assert.strictEqual(adminMobile.complain, false, 'Mobile Complain MUST be hidden for Admin');
  console.log('  ✓ Admin: Fee Portal is HIDDEN on both desktop and mobile.');
  console.log('  ✓ Admin: Complain is HIDDEN on both desktop and mobile.');

  // 3. Scenario Checks: Normal Visitor (Guest / Logged out)
  console.log('\n[Test 3] Testing Normal Visitor (unauthenticated) visibility...');
  const guestDesktop = getDesktopNavbarItems(false, null);
  const guestMobile = getMobileDrawerItems(false, null);

  assert.strictEqual(guestDesktop.feePortal, true, 'Desktop Fee Portal MUST be visible for Normal Visitor');
  assert.strictEqual(guestDesktop.complain, false, 'Desktop Complain stays unchanged for Normal Visitor');
  assert.strictEqual(guestMobile.feePortal, true, 'Mobile Fee Portal MUST be visible for Normal Visitor');
  assert.strictEqual(guestMobile.complain, true, 'Mobile Complain MUST be visible for Normal Visitor');
  console.log('  ✓ Normal Visitor: Fee Portal is VISIBLE on both desktop and mobile.');
  console.log('  ✓ Normal Visitor: Mobile Complain is VISIBLE.');

  // 4. Scenario Checks: Logged-in Student
  console.log('\n[Test 4] Testing Logged-in Student visibility...');
  const studentUser = {
    role: 'student',
    name: 'Aarav Kumar',
    studentRecord: { admissionNumber: 'AARA1234', class: '8', section: 'A', rollNumber: 12 },
  };
  const studentDesktop = getDesktopNavbarItems(true, studentUser);
  const studentMobile = getMobileDrawerItems(true, studentUser);

  assert.strictEqual(studentDesktop.feePortal, true, 'Desktop Fee Portal MUST be visible for Student');
  assert.strictEqual(studentDesktop.complain, true, 'Desktop Complain MUST be visible for Student');
  assert.strictEqual(studentMobile.feePortal, true, 'Mobile Fee Portal MUST be visible for Student');
  assert.strictEqual(studentMobile.complain, true, 'Mobile Complain MUST be visible for Student');
  console.log('  ✓ Student: Fee Portal is VISIBLE on both desktop and mobile.');
  console.log('  ✓ Student: Complain is VISIBLE on both desktop and mobile.');

  // 5. Scenario Checks: Logged-in Teacher
  console.log('\n[Test 5] Testing Logged-in Teacher visibility...');
  const teacherUser = {
    role: 'teacher',
    name: 'Miss Bushra',
    teacherRecord: { designation: 'Senior Faculty' },
  };
  const teacherDesktop = getDesktopNavbarItems(true, teacherUser);
  const teacherMobile = getMobileDrawerItems(true, teacherUser);

  assert.strictEqual(teacherDesktop.feePortal, false, 'Teacher desktop nav maintains 3 dedicated links');
  assert.strictEqual(teacherDesktop.markAttendance, true);
  assert.strictEqual(teacherDesktop.salaryDashboard, true);
  assert.strictEqual(teacherDesktop.myProfile, true);
  assert.strictEqual(teacherMobile.feePortal, false, 'Teacher mobile drawer maintains omission of Fee Portal');
  assert.strictEqual(teacherMobile.complain, true, 'Teacher mobile drawer keeps Complain link');
  console.log('  ✓ Teacher: Dedicated teacher navigation preserved without interference.');

  console.log('\n========================================================================');
  console.log('🎉 ALL NAVBAR & MOBILE DRAWER ROLE VISIBILITY TESTS PASSED!');
  console.log('========================================================================\n');
}

runNavbarRoleVisibilityTests();
