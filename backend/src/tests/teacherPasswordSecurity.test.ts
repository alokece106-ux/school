// ============================================
// JPID PUBLIC SCHOOL — Teacher Password Reset Security & Admin Protection Tests
// ============================================

import assert from 'node:assert';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { AccountService } from '../services/accountService.js';
import { TeacherService } from '../services/teacherService.js';

async function runSecurityTests() {
  console.log('========================================================================');
  console.log('STARTING TEACHER PASSWORD RESET & ADMIN ACCOUNT PROTECTION TEST SUITE');
  console.log('========================================================================\n');

  assert(isSupabaseConfigured, 'Supabase must be configured for security tests');

  const adminAuthUserId = '207a931f-9bb0-438b-9d11-d6766b5dd8f6';

  // Spy / intercept updateUserById to ensure no real passwords are altered during testing
  // and to verify exact arguments passed.
  const originalUpdateUserById = supabase.auth.admin.updateUserById;
  const calls: Array<{ userId: string; attributes: any }> = [];

  supabase.auth.admin.updateUserById = (async (userId: string, attributes: any) => {
    calls.push({ userId, attributes });
    return { data: { user: { id: userId } as any }, error: null };
  }) as any;

  try {
    // -------------------------------------------------------------------------
    // Test 1: Teacher with NULL user_id (e.g. Miss Bushra or Sandeep Shukla)
    // -------------------------------------------------------------------------
    console.log('[Test 1] Attempting password reset for teacher with NULL user_id:');
    const bushraId = '12a89adc-80e8-492c-a953-580f3c209739'; // Miss Bushra
    const res1 = await AccountService.resetTeacherPassword(bushraId);

    assert.strictEqual(res1.success, false, 'Reset must fail for unlinked teacher');
    assert(
      res1.error?.includes('does not have a provisioned authentication account'),
      `Expected error about unprovisioned account, got: ${res1.error}`
    );
    assert.strictEqual(calls.length, 0, 'updateUserById must NOT be called when user_id is NULL');
    console.log('  ✓ Correctly rejected with: "' + res1.error + '"');
    console.log('  ✓ Verified updateUserById was NOT called.');

    // -------------------------------------------------------------------------
    // Test 2: Invalid / Non-existent Teacher UUID
    // -------------------------------------------------------------------------
    console.log('\n[Test 2] Attempting password reset for non-existent teacher UUID:');
    const fakeTeacherId = '00000000-0000-0000-0000-000000000000';
    const res2 = await AccountService.resetTeacherPassword(fakeTeacherId);

    assert.strictEqual(res2.success, false, 'Reset must fail for non-existent teacher');
    assert(
      res2.error?.includes('not found'),
      `Expected error about teacher not found, got: ${res2.error}`
    );
    assert.strictEqual(calls.length, 0, 'updateUserById must NOT be called for non-existent teacher');
    console.log('  ✓ Correctly rejected with: "' + res2.error + '"');
    console.log('  ✓ Verified updateUserById was NOT called.');

    // -------------------------------------------------------------------------
    // Test 3: Admin-Linked Account Protection (Security Invariant)
    // -------------------------------------------------------------------------
    console.log('\n[Test 3] Simulating admin-linked teacher record to verify administrator immunity:');
    // We mock supabase.from('teachers').select to simulate a record that has user_id = adminAuthUserId
    const originalFrom = supabase.from.bind(supabase);
    supabase.from = ((table: string) => {
      const queryBuilder = originalFrom(table);
      if (table === 'teachers') {
        const originalSelect = queryBuilder.select.bind(queryBuilder);
        queryBuilder.select = ((columns?: string) => {
          const filterBuilder = originalSelect(columns);
          const originalEq = filterBuilder.eq.bind(filterBuilder);
          filterBuilder.eq = ((col: string, val: any) => {
            if (col === 'id' && val === 'simulated-admin-linked-teacher') {
              return {
                maybeSingle: async () => ({
                  data: {
                    id: 'simulated-admin-linked-teacher',
                    name: 'Malicious / Corrupted Teacher',
                    contact_email: 'corrupted@jpid.school',
                    contact_phone: '9999999999',
                    user_id: adminAuthUserId, // Linked to administrator!
                  },
                  error: null,
                }),
              } as any;
            }
            return originalEq(col, val);
          }) as any;
          return filterBuilder;
        }) as any;
      }
      return queryBuilder;
    }) as any;

    const res3 = await AccountService.resetTeacherPassword('simulated-admin-linked-teacher');
    // Restore supabase.from
    supabase.from = originalFrom;

    assert.strictEqual(res3.success, false, 'Reset must be rejected for admin-linked teacher');
    assert(
      res3.error?.includes('Security Violation') && res3.error?.includes('administrator'),
      `Expected security violation for administrator account, got: ${res3.error}`
    );
    assert.strictEqual(calls.length, 0, 'updateUserById must NEVER be called when target user is an administrator!');
    console.log('  ✓ Security barrier triggered: "' + res3.error + '"');
    console.log('  ✓ Confirmed administrator account was COMPLETELY PROTECTED from password reset.');

    // -------------------------------------------------------------------------
    // Test 4: Correctly Linked Teacher Account
    // -------------------------------------------------------------------------
    console.log('\n[Test 4] Testing password reset verification for a validly linked teacher:');
    // Teacher: Mr. Lavkush Yadav (e3e3cddb-7a50-4064-97ec-5bce5b8925fa, user_id: d070ead7-e82f-4602-9c47-076597cc102d)
    const validTeacherId = 'e3e3cddb-7a50-4064-97ec-5bce5b8925fa';
    const expectedTeacherUserId = 'd070ead7-e82f-4602-9c47-076597cc102d';

    const res4 = await AccountService.resetTeacherPassword(validTeacherId);
    assert.strictEqual(res4.success, true, `Reset should succeed for valid teacher: ${res4.error}`);
    assert.strictEqual(calls.length, 1, 'updateUserById must be called exactly once');
    assert.strictEqual(
      calls[0].userId,
      expectedTeacherUserId,
      `updateUserById must be called for teacher UUID ${expectedTeacherUserId}, got: ${calls[0].userId}`
    );
    assert.notStrictEqual(
      calls[0].userId,
      adminAuthUserId,
      'CRITICAL: updateUserById must NEVER match the administrator user ID!'
    );
    assert.strictEqual(calls[0].attributes.user_metadata?.role, 'teacher');
    assert.strictEqual(calls[0].attributes.user_metadata?.must_change_password, true);
    console.log('  ✓ Successfully verified password reset target:');
    console.log(`    Target Auth UUID: ${calls[0].userId} (Mr. Lavkush Yadav)`);
    console.log(`    Admin Auth UUID:  ${adminAuthUserId} (Untouched)`);
    console.log('    Role in metadata: teacher');
    console.log('    must_change_password: true');

    // -------------------------------------------------------------------------
    // Test 5: TeacherService.getAllTeachersAdmin() verification status
    // -------------------------------------------------------------------------
    console.log('\n[Test 5] Verifying TeacherService.getAllTeachersAdmin() verification flags:');
    const allTeachers = await TeacherService.getAllTeachersAdmin();
    assert(Array.isArray(allTeachers) && allTeachers.length > 0, 'Teachers must be returned');

    const bushra = allTeachers.find(t => t.id === bushraId);
    assert(bushra, 'Miss Bushra must be in teacher list');
    assert.strictEqual(bushra.user_id, null, 'Miss Bushra user_id must now be null in database');
    assert.strictEqual((bushra as any).account_status, 'unprovisioned');
    assert.strictEqual((bushra as any).is_account_verified, false);
    console.log('  ✓ Miss Bushra account status correctly resolved as unprovisioned (user_id is null).');

    const lavkush = allTeachers.find(t => t.id === validTeacherId);
    assert(lavkush, 'Mr. Lavkush Yadav must be in teacher list');
    assert.strictEqual((lavkush as any).account_status, 'active');
    assert.strictEqual((lavkush as any).is_account_verified, true);
    console.log('  ✓ Mr. Lavkush Yadav account status correctly resolved as active & verified.');

    // -------------------------------------------------------------------------
    // Test 6: Verify Admin Profile Remains Intact
    // -------------------------------------------------------------------------
    console.log('\n[Test 6] Verifying admin profile integrity:');
    const { data: adminProf } = await supabase
      .from('profiles')
      .select('id, user_id, role, email, is_active')
      .eq('user_id', adminAuthUserId)
      .single();

    assert(adminProf, 'Admin profile must exist');
    assert.strictEqual(adminProf.role, 'admin', 'Role must remain admin');
    assert.strictEqual(adminProf.is_active, true, 'Admin profile must be active');
    console.log(`  ✓ Administrator profile intact: ${adminProf.email} (Role: ${adminProf.role}, Active: ${adminProf.is_active})`);

    console.log('\n========================================================================');
    console.log('ALL 6 SECURITY & ACCOUNT PROTECTION TESTS PASSED CLEANLY!');
    console.log('========================================================================\n');
  } finally {
    // Restore original functions
    supabase.auth.admin.updateUserById = originalUpdateUserById;
  }

  process.exit(0);
}

runSecurityTests().catch(err => {
  console.error('\nSECURITY TEST FAILED:', err);
  process.exit(1);
});

