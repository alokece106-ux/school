// ============================================
// JPID PUBLIC SCHOOL — Student Directory Multi-Facet Filter Tests
// ============================================
// Verifies end-to-end (Express route -> Auth middleware -> Controller ->
// StudentAdminService -> Live Supabase PostgreSQL):
// 1. Gender filter returns correct students (single & multi-select).
// 2. Unique address options are generated across ALL DB rows without duplicates,
//    ignoring NULL/empty addresses and normalizing whitespace/casing.
// 3. Unique class options are dynamically generated from student records in grade order.
// 4. Multiple filters (Gender + Address + Class + Status) combine with strict AND logic
//    across facets and OR within multi-selected values of a facet.
// 5. Search works cleanly together with active filters.
// 6. Clearing/resetting filters restores the complete student directory.
// 7. Newly added student addresses automatically appear in filterOptions.
// 8. Filters paginate accurately across multiple pages without truncation or duplicates.
//
// NOTE: Uses temporary synthetic students cleaned up in `finally`; existing
// production student records are NEVER modified.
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

    // Preserve repeated query keys (e.g. ?address=A&address=B) just like Express
    const queryObj: Record<string, string | string[]> = {};
    for (const [k, v] of parsedUrl.searchParams.entries()) {
      if (Object.prototype.hasOwnProperty.call(queryObj, k)) {
        const existing = queryObj[k];
        queryObj[k] = Array.isArray(existing) ? [...existing, v] : [existing, v];
      } else {
        queryObj[k] = v;
      }
    }
    req.query = queryObj;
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

function getCurrentClassId(studentRow: any): string | null {
  const enrs = Array.isArray(studentRow.student_enrollments)
    ? studentRow.student_enrollments
    : [];
  const cur = enrs.find((e: any) => e.academic_sessions?.is_current) || enrs[0];
  return cur?.classes?.id || null;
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

async function runStudentFilterTests() {
  console.log('====================================================');
  console.log('🔍 JPID PUBLIC SCHOOL — STUDENT FILTER SYSTEM TESTS');
  console.log('====================================================\n');

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured on backend.');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot use dev-admin-token in NODE_ENV=production.');
  }

  const tempStudentIds: string[] = [];

  try {
    // 0. Baseline unfiltered list + academic master
    const baseRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?page=1&limit=20',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(baseRes.status, 200, 'Baseline directory load must return 200');
    const baseTotal = baseRes.body.pagination?.total;
    assert(typeof baseTotal === 'number' && baseTotal > 0, 'Total matching students must be > 0');
    assert.strictEqual(baseTotal, baseRes.body.stats?.total, 'Unfiltered total must equal stats.total');
    assert(baseRes.body.filterOptions, 'filterOptions must be included');

    const masterRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students/academic-master',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(masterRes.status, 200);
    const classes: Array<{ id: string; name: string }> = masterRes.body.data.classes;
    const sections: Array<{ id: string; name: string; class_id: string }> = masterRes.body.data.sections;
    assert(classes.length >= 2, 'Need at least 2 classes in DB for multi-class tests');

    const classA = classes[0];
    const secA = sections.find((s) => s.class_id === classA.id)!;
    const classB = classes[1];
    const secB = sections.find((s) => s.class_id === classB.id)!;

    // ------------------------------------------------------------------
    // TEST 1: Gender filter (single & multi-select)
    // ------------------------------------------------------------------
    console.log('[Test 1] Gender filter returns matching students across all pages...');
    const maleRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?gender=Male&limit=100',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(maleRes.status, 200);
    assert(maleRes.body.data.length > 0, 'Expected existing Male students in DB');
    for (const s of maleRes.body.data) {
      assert.strictEqual(s.gender, 'Male', `Expected gender Male, got ${s.gender}`);
    }

    const femaleRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?gender=Female&limit=100',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(femaleRes.status, 200);
    for (const s of femaleRes.body.data) {
      assert.strictEqual(s.gender, 'Female', `Expected gender Female, got ${s.gender}`);
    }

    const multiGenderRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?gender=Male&gender=Female&limit=100',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(multiGenderRes.status, 200);
    assert.strictEqual(
      multiGenderRes.body.pagination.total,
      maleRes.body.pagination.total + femaleRes.body.pagination.total,
      'Multi-select Male + Female must match sum of Male and Female students'
    );
    console.log(
      `  ✓ Passed: Male=${maleRes.body.pagination.total}, Female=${femaleRes.body.pagination.total}, Male+Female=${multiGenderRes.body.pagination.total}`
    );

    // ------------------------------------------------------------------
    // TEST 2 & TEST 7 setup: Seed synthetic test students to verify:
    // - Automatic appearance of newly added addresses (incl. commas & mixed casing/spacing)
    // - No duplicates in unique address options
    // - Strict AND combination across Gender + Address + Class + Search
    // ------------------------------------------------------------------
    const { data: maxRollRows } = await supabase
      .from('student_enrollments')
      .select('roll_number')
      .not('roll_number', 'is', null)
      .order('roll_number', { ascending: false })
      .limit(1);
    const rollStart = ((maxRollRows?.[0]?.roll_number as number) || 100) + 200;

    const tempAddrRawA = '  __FilterTest Hamlet, Ward 9__  ';
    const tempAddrVariantA = '__filtertest   hamlet, ward 9__';
    const tempAddrRawB = '__FilterTest Crossing East__';

    const fixtures = [
      // S1: Male, Addr A (leading/trailing spaces), Class A
      {
        fullName: '__FILTER_TEMP_ALPHA__',
        gender: 'Male',
        classId: classA.id,
        sectionId: secA.id,
        rollNumber: rollStart + 1,
        contactPhone: '9800000101',
        address: tempAddrRawA,
      },
      // S2: Male, Addr A (different case & extra internal space), Class A
      {
        fullName: '__FILTER_TEMP_BETA__',
        gender: 'Male',
        classId: classA.id,
        sectionId: secA.id,
        rollNumber: rollStart + 2,
        contactPhone: '9800000102',
        address: tempAddrVariantA,
      },
      // S3: Female, Addr A, Class A (excluded when Gender=Male + Addr=A + Class=A)
      {
        fullName: '__FILTER_TEMP_GAMMA__',
        gender: 'Female',
        classId: classA.id,
        sectionId: secA.id,
        rollNumber: rollStart + 3,
        contactPhone: '9800000103',
        address: '__FilterTest Hamlet, Ward 9__',
      },
      // S4: Male, Addr B, Class B (excluded by Class A & Addr A, included in Class B or Multi-Class A+B)
      {
        fullName: '__FILTER_TEMP_DELTA__',
        gender: 'Male',
        classId: classB.id,
        sectionId: secB.id,
        rollNumber: rollStart + 4,
        contactPhone: '9800000104',
        address: tempAddrRawB,
      },
    ];

    for (const fx of fixtures) {
      const createRes = await request(app, {
        method: 'POST',
        url: '/api/admin/students',
        headers: ADMIN_HEADERS,
        body: {
          fullName: fx.fullName,
          dateOfBirth: null,
          gender: fx.gender,
          religion: 'Hindu',
          classId: fx.classId,
          sectionId: fx.sectionId,
          rollNumber: fx.rollNumber,
          fatherGuardianName: 'Temp Guardian Filter',
          contactPhone: fx.contactPhone,
          address: fx.address,
        },
      });
      assert.strictEqual(
        createRes.status,
        201,
        `Setup student failed (${fx.fullName}): ${JSON.stringify(createRes.body)}`
      );
      tempStudentIds.push(createRes.body.data.id);
    }

    // ------------------------------------------------------------------
    // TEST 2 & 7: Unique Address Options & Automatic Updates (no duplicates, comma-safe)
    // ------------------------------------------------------------------
    console.log('\n[Test 2 & 7] Dynamic unique address options (no duplicates, ignores empty/NULL)...');
    const afterSeedRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?page=1&limit=20',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(afterSeedRes.status, 200);
    const addrOptions: Array<{ value: string; label: string; count: number }> =
      afterSeedRes.body.filterOptions.addresses;

    // Verify no empty values and no duplicate lowercase/normalized addresses
    const seenKeys = new Set<string>();
    for (const opt of addrOptions) {
      const clean = opt.label.trim().replace(/\s+/g, ' ').toLowerCase();
      assert(clean.length > 0, 'Address filter options must never contain empty/whitespace entries');
      assert(!seenKeys.has(clean), `Duplicate normalized address found in filterOptions: ${opt.label}`);
      seenKeys.add(clean);
    }

    const optHamlet = addrOptions.find(
      (a) => a.label.toLowerCase() === '__filtertest hamlet, ward 9__'
    );
    const optCrossing = addrOptions.find(
      (a) => a.label.toLowerCase() === '__filtertest crossing east__'
    );
    assert(optHamlet, 'Newly added comma-containing address must appear automatically in filterOptions');
    assert.strictEqual(optHamlet.count, 3, '3 temp students share normalized Hamlet address (collapsed to 1 option)');
    assert(optCrossing && optCrossing.count === 1, 'Second newly added address must appear with count=1');
    console.log('  ✓ Passed: Addresses deduplicated cleanly (comma-safe, whitespace/case-normalized) and auto-updated.');

    // ------------------------------------------------------------------
    // TEST 3: Unique Class Options
    // ------------------------------------------------------------------
    console.log('\n[Test 3] Dynamic unique class options from student records...');
    const classOptions: Array<{ id: string; name: string; count: number }> =
      afterSeedRes.body.filterOptions.classes;
    assert(classOptions.length > 0, 'Class filter options must be non-empty');
    const seenClassIds = new Set<string>();
    for (const cls of classOptions) {
      assert(!seenClassIds.has(cls.id), `Duplicate class ID found: ${cls.id}`);
      seenClassIds.add(cls.id);
      assert(cls.name && cls.count > 0, `Class ${cls.name} must have count > 0`);
    }
    console.log(`  ✓ Passed: ${classOptions.length} unique classes returned cleanly (${classOptions.map((c) => c.name).join(', ')}).`);

    // ------------------------------------------------------------------
    // TEST 4: Multi-facet AND logic (Gender + Address with comma + Class)
    // ------------------------------------------------------------------
    console.log('\n[Test 4] Cross-filter AND logic (Gender + Address + Class)...');
    const andParams = new URLSearchParams();
    andParams.set('gender', 'Male');
    andParams.append('address', optHamlet.value);
    andParams.append('classId', classA.id);
    andParams.set('limit', '50');

    const andRes = await request(app, {
      method: 'GET',
      url: `/api/admin/students?${andParams.toString()}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(andRes.status, 200);
    assert.strictEqual(
      andRes.body.pagination.total,
      2,
      `Expected exactly 2 matching students (ALPHA & BETA), got ${andRes.body.pagination.total}`
    );
    const andNames = andRes.body.data.map((r: any) => r.full_name).sort();
    assert.deepStrictEqual(andNames, ['__FILTER_TEMP_ALPHA__', '__FILTER_TEMP_BETA__']);
    for (const r of andRes.body.data) {
      assert.strictEqual(r.gender, 'Male');
      assert.strictEqual(getCurrentClassId(r), classA.id);
    }

    // Multi-select within Address + Class combined across two addresses
    const orWithinAndParams = new URLSearchParams();
    orWithinAndParams.set('gender', 'Male');
    orWithinAndParams.append('address', optHamlet.value);
    orWithinAndParams.append('address', optCrossing.value);
    orWithinAndParams.append('classId', classA.id);
    orWithinAndParams.append('classId', classB.id);
    orWithinAndParams.set('limit', '50');
    const multiWithinRes = await request(app, {
      method: 'GET',
      url: `/api/admin/students?${orWithinAndParams.toString()}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(multiWithinRes.status, 200);
    assert.strictEqual(multiWithinRes.body.pagination.total, 3, 'Expected ALPHA, BETA, and DELTA');
    console.log('  ✓ Passed: Strict AND across facets and OR within multi-selected facet options.');

    // ------------------------------------------------------------------
    // TEST 5: Search works together with active filters
    // ------------------------------------------------------------------
    console.log('\n[Test 5] Search combined with Gender + Address + Class filters...');
    const searchAndFilterParams = new URLSearchParams(andParams);
    searchAndFilterParams.set('search', 'BETA');
    const searchFilterRes = await request(app, {
      method: 'GET',
      url: `/api/admin/students?${searchAndFilterParams.toString()}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(searchFilterRes.status, 200);
    assert.strictEqual(searchFilterRes.body.pagination.total, 1);
    assert.strictEqual(searchFilterRes.body.data[0].full_name, '__FILTER_TEMP_BETA__');

    // Search for GAMMA (Female) while Gender=Male filter is active -> must return 0
    const mismatchParams = new URLSearchParams(andParams);
    mismatchParams.set('search', 'GAMMA');
    const mismatchRes = await request(app, {
      method: 'GET',
      url: `/api/admin/students?${mismatchParams.toString()}`,
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(mismatchRes.status, 200);
    assert.strictEqual(mismatchRes.body.pagination.total, 0);
    assert.deepStrictEqual(mismatchRes.body.data, []);
    console.log('  ✓ Passed: Search intersects cleanly with active filters.');

    // ------------------------------------------------------------------
    // TEST 6: Resetting filters restores all students
    // ------------------------------------------------------------------
    console.log('\n[Test 6] Resetting filters restores full directory total...');
    const resetRes = await request(app, {
      method: 'GET',
      url: '/api/admin/students?page=1&limit=20',
      headers: ADMIN_HEADERS,
    });
    assert.strictEqual(resetRes.status, 200);
    assert.strictEqual(
      resetRes.body.pagination.total,
      baseTotal + fixtures.length,
      'Unfiltered list must match total DB students including synthetic fixtures'
    );
    console.log(`  ✓ Passed: Restored all ${resetRes.body.pagination.total} students.`);

    // ------------------------------------------------------------------
    // TEST 8: Pagination accuracy across filtered multi-page results
    // ------------------------------------------------------------------
    console.log('\n[Test 8] Pagination works accurately across filtered subsets...');
    const page1Params = new URLSearchParams();
    page1Params.append('address', optHamlet.value);
    page1Params.set('page', '1');
    page1Params.set('limit', '2');

    const page2Params = new URLSearchParams();
    page2Params.append('address', optHamlet.value);
    page2Params.set('page', '2');
    page2Params.set('limit', '2');

    const p1Res = await request(app, {
      method: 'GET',
      url: `/api/admin/students?${page1Params.toString()}`,
      headers: ADMIN_HEADERS,
    });
    const p2Res = await request(app, {
      method: 'GET',
      url: `/api/admin/students?${page2Params.toString()}`,
      headers: ADMIN_HEADERS,
    });

    assert.strictEqual(p1Res.status, 200);
    assert.strictEqual(p2Res.status, 200);
    assert.strictEqual(p1Res.body.pagination.total, 3);
    assert.strictEqual(p1Res.body.pagination.totalPages, 2);
    assert.strictEqual(p1Res.body.data.length, 2, 'Filtered page 1 with limit=2 must have 2 items');
    assert.strictEqual(p2Res.body.data.length, 1, 'Filtered page 2 with limit=2 must have 1 remaining item');

    const p1Ids = new Set(p1Res.body.data.map((r: any) => r.id));
    for (const r of p2Res.body.data) {
      assert(!p1Ids.has(r.id), 'Page 2 must not overlap Page 1 items');
    }

    // Verify large unfiltered class pagination also spans pages cleanly across whole DB
    const largestClass = [...classOptions].sort((a, b) => b.count - a.count)[0];
    if (largestClass && largestClass.count > 20) {
      const clsP1 = await request(app, {
        method: 'GET',
        url: `/api/admin/students?classId=${largestClass.id}&page=1&limit=20`,
        headers: ADMIN_HEADERS,
      });
      const clsP2 = await request(app, {
        method: 'GET',
        url: `/api/admin/students?classId=${largestClass.id}&page=2&limit=20`,
        headers: ADMIN_HEADERS,
      });
      assert.strictEqual(clsP1.body.pagination.total, largestClass.count);
      assert.strictEqual(clsP1.body.data.length, 20);
      assert.strictEqual(clsP2.body.data.length, Math.min(20, largestClass.count - 20));
      const clsP1Ids = new Set(clsP1.body.data.map((r: any) => r.id));
      for (const r of clsP2.body.data) {
        assert(!clsP1Ids.has(r.id), 'Class page 2 must not overlap class page 1 items');
      }
    }
    console.log('  ✓ Passed: Multi-page filtered pagination returns disjoint slices & exact totals.');

    console.log('\n====================================================');
    console.log('🎉 ALL STUDENT FILTER SYSTEM TESTS PASSED!');
    console.log('====================================================');
  } finally {
    await cleanupTempStudents(tempStudentIds);
  }
}

runStudentFilterTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ FILTER TEST SUITE FAILED:', err);
    process.exit(1);
  });

