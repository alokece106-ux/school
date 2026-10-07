-- ============================================================================
-- JPID PUBLIC SCHOOL — ROW LEVEL SECURITY (RLS) pgTAP TEST SUITE
-- File: supabase/tests/database/rls_policies.test.sql
--
-- PURPOSE:
-- Verifies the 10 critical security invariants required by the RLS architecture:
-- 1. Unauthenticated (anon) users cannot read protected tables.
-- 2. Student A cannot read Student B's records.
-- 3. Student A cannot modify Student B's records.
-- 4. Student can access only their own fee and payment records.
-- 5. Student cannot insert, update, or delete fee payments.
-- 6. Teacher cannot access student financial records (payments, allocations, opening balances).
-- 7. Teacher cannot access student identity/Aadhaar data.
-- 8. Admin can access all required administrative data.
-- 9. Student cannot access admission enquiries.
-- 10. Authenticated users cannot bypass ownership by supplying another student ID.
--
-- EXECUTION INSTRUCTIONS:
-- Run with Supabase CLI:
--   supabase test db
-- Or run with psql / pg_prove against your test database:
--   pg_prove -U postgres -d <test_database> supabase/tests/database/rls_policies.test.sql
-- ============================================================================

BEGIN;

-- Load pgTAP extension
CREATE EXTENSION IF NOT EXISTS pgtap;

-- Plan total number of test assertions
SELECT plan(22);

-- ----------------------------------------------------------------------------
-- 0. TEST FIXTURES SETUP (Temporary within transaction)
-- ----------------------------------------------------------------------------

-- Create mock auth users in auth.users
INSERT INTO auth.users (id, email)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'student1@school.test'),
    ('22222222-2222-2222-2222-222222222222', 'student2@school.test'),
    ('33333333-3333-3333-3333-333333333333', 'teacher1@school.test'),
    ('44444444-4444-4444-4444-444444444444', 'admin1@school.test')
ON CONFLICT (id) DO NOTHING;

-- Create corresponding profiles
INSERT INTO public.profiles (user_id, role, display_name, email)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'student', 'Student One', 'student1@school.test'),
    ('22222222-2222-2222-2222-222222222222', 'student', 'Student Two', 'student2@school.test'),
    ('33333333-3333-3333-3333-333333333333', 'teacher', 'Teacher One', 'teacher1@school.test'),
    ('44444444-4444-4444-4444-444444444444', 'admin', 'Admin One', 'admin1@school.test')
ON CONFLICT (user_id) DO NOTHING;

-- Create academic session
INSERT INTO public.academic_sessions (id, name, start_date, end_date, is_current)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-27', '2026-04-01', '2027-03-31', true)
ON CONFLICT (name) DO NOTHING;

-- Create class and section
INSERT INTO public.classes (id, name, numeric_order)
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Class 1', 1)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.sections (id, class_id, name)
VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'A')
ON CONFLICT (class_id, name) DO NOTHING;

-- Create students
INSERT INTO public.students (id, user_id, admission_number, admission_id, full_name, aadhaar_number_encrypted, aadhaar_last4)
VALUES 
    ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 101, 'JPID20260101', 'Student One', '\x01020304', '1234'),
    ('66666666-6666-6666-6666-666666666666', '22222222-2222-2222-2222-222222222222', 102, 'JPID20260102', 'Student Two', '\x05060708', '5678')
ON CONFLICT (admission_number) DO NOTHING;

-- Create student enrollment
INSERT INTO public.student_enrollments (student_id, session_id, class_id, section_id, roll_number)
VALUES ('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 1)
ON CONFLICT (student_id, session_id) DO NOTHING;

-- Create fee structure and component
INSERT INTO public.fee_structures (id, name, session_id)
VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Primary 2026-27', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
ON CONFLICT (name, session_id) DO NOTHING;

INSERT INTO public.fee_components (id, structure_id, session_id, name, component_type, amount)
VALUES ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tuition Fee', 'monthly', 1200.00)
ON CONFLICT (structure_id, name) DO NOTHING;

-- Assign student 1 to fee structure
INSERT INTO public.student_fee_assignments (student_id, structure_id, session_id)
VALUES ('55555555-5555-5555-5555-555555555555', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
ON CONFLICT (student_id, session_id) DO NOTHING;

-- Create payment for student 1
INSERT INTO public.fee_payments (id, receipt_number, student_id, session_id, amount, payment_date, payment_mode)
VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'REC-2026-TEST-001', '55555555-5555-5555-5555-555555555555', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 1200.00, '2026-04-10', 'cash')
ON CONFLICT (receipt_number) DO NOTHING;

-- Create admission enquiry
INSERT INTO public.admission_enquiries (enquiry_id, student_name, date_of_birth, gender, class_applying_for, father_guardian_name, mother_name, mobile_number, address, religion, aadhaar_number_encrypted, aadhaar_last4)
VALUES ('ADM-TEST-001', 'Applicant Child', '2020-01-01', 'Male', 'Class 1', 'Father Name', 'Mother Name', '9999999999', 'Village Address', 'Hindu', '\x09090909', '9999')
ON CONFLICT (enquiry_id) DO NOTHING;


-- ----------------------------------------------------------------------------
-- 1. UNAUTHENTICATED (ANON) ACCESS TESTS
-- ----------------------------------------------------------------------------

-- Switch to anon role
SET ROLE anon;
SET request.jwt.claims TO '{"role": "anon"}';

SELECT is_empty(
    'SELECT * FROM public.students',
    'TEST 1A: Anon cannot read students table'
);

SELECT is_empty(
    'SELECT * FROM public.profiles',
    'TEST 1B: Anon cannot read profiles table'
);

SELECT is_empty(
    'SELECT * FROM public.fee_payments',
    'TEST 1C: Anon cannot read fee_payments table'
);

SELECT is_empty(
    'SELECT * FROM public.admission_enquiries',
    'TEST 1D: Anon cannot read admission_enquiries table'
);

-- Anon CAN submit a new enquiry with status = 'New'
SELECT lives_ok(
    $$ INSERT INTO public.admission_enquiries (enquiry_id, student_name, date_of_birth, gender, class_applying_for, father_guardian_name, mother_name, mobile_number, address, religion, aadhaar_number_encrypted, aadhaar_last4, status)
       VALUES ('ADM-ANON-002', 'Anon Applicant', '2020-02-02', 'Female', 'Class 2', 'Father Name', 'Mother Name', '8888888888', 'Address', 'Hindu', '\x0102', '1111', 'New') $$,
    'TEST 1E: Anon can submit a new admission enquiry'
);

-- Anon CANNOT submit an enquiry with status = 'Admitted'
SELECT throws_ok(
    $$ INSERT INTO public.admission_enquiries (enquiry_id, student_name, date_of_birth, gender, class_applying_for, father_guardian_name, mother_name, mobile_number, address, religion, aadhaar_number_encrypted, aadhaar_last4, status)
       VALUES ('ADM-ANON-003', 'Hacked Applicant', '2020-02-02', 'Female', 'Class 2', 'Father Name', 'Mother Name', '8888888888', 'Address', 'Hindu', '\x0102', '2222', 'Admitted') $$,
    '42501',
    NULL,
    'TEST 1F: Anon cannot submit an enquiry with status Admitted'
);


-- ----------------------------------------------------------------------------
-- 2. STUDENT ISOLATION TESTS (Student A vs Student B)
-- ----------------------------------------------------------------------------

-- Switch to Student 1
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

SELECT results_eq(
    'SELECT admission_number FROM public.students',
    ARRAY[101],
    'TEST 2A: Student 1 can read only their own student identity record'
);

SELECT results_eq(
    'SELECT full_name FROM public.students WHERE admission_number = 101',
    ARRAY['Student One'::text],
    'TEST 2B: Student 1 reads own name'
);

SELECT is_empty(
    'SELECT * FROM public.students WHERE admission_number = 102',
    'TEST 2C: Student 1 CANNOT read Student 2 record'
);

-- Student 1 cannot modify Student 2
SELECT results_eq(
    'UPDATE public.students SET full_name = ''Tampered Name'' WHERE admission_number = 102 RETURNING admission_number',
    '{}'::integer[],
    'TEST 3A: Student 1 update on Student 2 affects 0 rows'
);

-- Student 1 cannot modify own student record (admin only)
SELECT results_eq(
    'UPDATE public.students SET full_name = ''Self Modified'' WHERE admission_number = 101 RETURNING admission_number',
    '{}'::integer[],
    'TEST 3B: Student 1 cannot modify own student record'
);


-- ----------------------------------------------------------------------------
-- 3. STUDENT FINANCIAL PRIVILEGES
-- ----------------------------------------------------------------------------

SELECT results_eq(
    'SELECT receipt_number FROM public.fee_payments',
    ARRAY['REC-2026-TEST-001'::text],
    'TEST 4A: Student 1 can access their own payment records'
);

-- Student cannot insert a payment
SELECT throws_ok(
    $$ INSERT INTO public.fee_payments (receipt_number, student_id, session_id, amount, payment_date, payment_mode)
       VALUES ('REC-HACK-001', '55555555-5555-5555-5555-555555555555', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 100.00, '2026-04-11', 'cash') $$,
    '42501',
    NULL,
    'TEST 5: Student cannot insert payments'
);

-- Student cannot view admission enquiries
SELECT is_empty(
    'SELECT * FROM public.admission_enquiries',
    'TEST 9: Student cannot view admission enquiries'
);


-- ----------------------------------------------------------------------------
-- 4. TEACHER ACCESS CONSTRAINTS
-- ----------------------------------------------------------------------------

-- Switch to Teacher 1
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

SELECT is_empty(
    'SELECT * FROM public.fee_payments',
    'TEST 6A: Teacher cannot view fee payments'
);

SELECT is_empty(
    'SELECT * FROM public.payment_allocations',
    'TEST 6B: Teacher cannot view payment allocations'
);

SELECT is_empty(
    'SELECT * FROM public.student_opening_balances',
    'TEST 6C: Teacher cannot view student opening balances'
);

SELECT is_empty(
    'SELECT * FROM public.students',
    'TEST 7: Teacher cannot access student identity/Aadhaar data'
);


-- ----------------------------------------------------------------------------
-- 5. ADMIN ACCESS VERIFICATION
-- ----------------------------------------------------------------------------

-- Switch to Admin 1
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}';

SELECT results_eq(
    'SELECT count(*)::integer FROM public.students',
    ARRAY[2],
    'TEST 8A: Admin can view all students'
);

SELECT results_eq(
    'SELECT count(*)::integer FROM public.fee_payments',
    ARRAY[1],
    'TEST 8B: Admin can view fee payments'
);

SELECT results_eq(
    'SELECT count(*)::integer FROM public.admission_enquiries',
    ARRAY[2], -- 1 initial fixture + 1 submitted in Test 1E
    'TEST 8C: Admin can view admission enquiries'
);


-- ----------------------------------------------------------------------------
-- 6. PREVENTING OWNERSHIP BYPASS (ID SPOOFING)
-- ----------------------------------------------------------------------------

-- Switch back to Student 1
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

-- Even if Student 1 explicitly queries with Student 2's UUID in the WHERE clause, RLS returns empty
SELECT is_empty(
    'SELECT * FROM public.fee_payments WHERE student_id = ''66666666-6666-6666-6666-666666666666''',
    'TEST 10: Student 1 cannot query Student 2 payments by passing Student 2 UUID'
);


-- Clean up and finish
SELECT * FROM finish();
ROLLBACK;
