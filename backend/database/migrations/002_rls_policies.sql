-- ============================================================================
-- JPID PUBLIC SCHOOL — ROW LEVEL SECURITY (RLS) POLICIES MIGRATION
-- Migration: 002_rls_policies.sql
-- Description: Establishes comprehensive least-privilege Row-Level Security (RLS)
--              and table grants for all 15 public application tables.
--
-- ROLES & ACTORS:
-- 1. anon: Public unauthenticated visitors. Can ONLY submit admission enquiries.
-- 2. student: Authenticated students. Can read ONLY their own records, enrollments,
--             assigned fee structures, payments, allocations, and opening dues.
-- 3. teacher: Authenticated faculty. Can read and update ONLY their own profile.
-- 4. admin: Authenticated administrators. Full CRUD on all school records.
-- 5. service_role: Backend server client. Bypasses RLS for trusted operations.
--
-- SAFETY RULES:
-- - DO NOT execute this file directly without administrative review.
-- - No tables are dropped or recreated.
-- - No real or mock data is inserted.
-- - All helper functions use SECURITY DEFINER with search_path = public, pg_temp.
-- ============================================================================


-- ============================================================================
-- 1. SECURITY DEFINER HELPER FUNCTIONS (ROLE & IDENTITY RESOLUTION)
-- ============================================================================

-- Function 1: Get role of currently authenticated user from profiles
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT role 
    FROM public.profiles 
    WHERE user_id = (SELECT auth.uid()) 
      AND is_active = true 
    LIMIT 1;
$$;

-- Function 2: Is currently authenticated user an admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(public.get_current_user_role() = 'admin', false);
$$;

-- Function 3: Is currently authenticated user a teacher?
CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(public.get_current_user_role() = 'teacher', false);
$$;

-- Function 4: Is currently authenticated user a student?
CREATE OR REPLACE FUNCTION public.is_student()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(public.get_current_user_role() = 'student', false);
$$;

-- Function 5: Get current student_id resolved via auth.uid() -> profiles -> students
-- Guarantees ownership cannot be spoofed by a client-supplied parameter.
CREATE OR REPLACE FUNCTION public.get_current_student_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT s.id 
    FROM public.students s
    JOIN public.profiles p ON s.user_id = p.user_id
    WHERE p.user_id = (SELECT auth.uid()) 
      AND p.is_active = true 
      AND s.is_active = true
    LIMIT 1;
$$;

-- Function access permissions
REVOKE EXECUTE ON FUNCTION public.get_current_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_teacher() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_student() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_current_student_id() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_teacher() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_student() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_student_id() TO authenticated;


-- ============================================================================
-- 2. GLOBAL LEAST-PRIVILEGE TABLE GRANTS
-- ============================================================================

-- Strip all default public/anon access on all 15 public tables
REVOKE ALL ON profiles FROM anon, authenticated, PUBLIC;
REVOKE ALL ON academic_sessions FROM anon, authenticated, PUBLIC;
REVOKE ALL ON classes FROM anon, authenticated, PUBLIC;
REVOKE ALL ON sections FROM anon, authenticated, PUBLIC;
REVOKE ALL ON students FROM anon, authenticated, PUBLIC;
REVOKE ALL ON student_enrollments FROM anon, authenticated, PUBLIC;
REVOKE ALL ON teachers FROM anon, authenticated, PUBLIC;
REVOKE ALL ON admission_enquiries FROM anon, authenticated, PUBLIC;
REVOKE ALL ON student_opening_balances FROM anon, authenticated, PUBLIC;
REVOKE ALL ON fee_structures FROM anon, authenticated, PUBLIC;
REVOKE ALL ON fee_components FROM anon, authenticated, PUBLIC;
REVOKE ALL ON student_fee_assignments FROM anon, authenticated, PUBLIC;
REVOKE ALL ON student_fee_component_overrides FROM anon, authenticated, PUBLIC;
REVOKE ALL ON fee_payments FROM anon, authenticated, PUBLIC;
REVOKE ALL ON payment_allocations FROM anon, authenticated, PUBLIC;

-- Anon Grant: ONLY public admission form submission
GRANT INSERT ON admission_enquiries TO anon;

-- Authenticated Grants: Controlled further by RLS row policies
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON academic_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON classes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON sections TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON students TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON student_enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON teachers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON admission_enquiries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON student_opening_balances TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON fee_structures TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON fee_components TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON student_fee_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON student_fee_component_overrides TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON fee_payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON payment_allocations TO authenticated;

-- Service Role Grants: Unrestricted backend management
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;


-- ============================================================================
-- 3. ROW LEVEL SECURITY ACTIVATION
-- ============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_fee_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_fee_component_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_allocations ENABLE ROW LEVEL SECURITY;


-- ============================================================================
-- 4. POLICIES: 1. profiles
-- ============================================================================

DROP POLICY IF EXISTS profiles_select_own ON profiles;
CREATE POLICY profiles_select_own
    ON profiles FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_select_admin ON profiles;
CREATE POLICY profiles_select_admin
    ON profiles FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS profiles_update_own ON profiles;
CREATE POLICY profiles_update_own
    ON profiles FOR UPDATE TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (
        user_id = (SELECT auth.uid()) AND
        role = (SELECT p.role FROM public.profiles p WHERE p.user_id = (SELECT auth.uid())) AND
        is_active = (SELECT p.is_active FROM public.profiles p WHERE p.user_id = (SELECT auth.uid()))
    );

DROP POLICY IF EXISTS profiles_insert_admin ON profiles;
CREATE POLICY profiles_insert_admin
    ON profiles FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS profiles_update_admin ON profiles;
CREATE POLICY profiles_update_admin
    ON profiles FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS profiles_delete_admin ON profiles;
CREATE POLICY profiles_delete_admin
    ON profiles FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 5. POLICIES: 2. academic_sessions
-- ============================================================================

DROP POLICY IF EXISTS sessions_select_authenticated ON academic_sessions;
CREATE POLICY sessions_select_authenticated
    ON academic_sessions FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS sessions_insert_admin ON academic_sessions;
CREATE POLICY sessions_insert_admin
    ON academic_sessions FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sessions_update_admin ON academic_sessions;
CREATE POLICY sessions_update_admin
    ON academic_sessions FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sessions_delete_admin ON academic_sessions;
CREATE POLICY sessions_delete_admin
    ON academic_sessions FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 6. POLICIES: 3. classes
-- ============================================================================

DROP POLICY IF EXISTS classes_select_authenticated ON classes;
CREATE POLICY classes_select_authenticated
    ON classes FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS classes_insert_admin ON classes;
CREATE POLICY classes_insert_admin
    ON classes FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS classes_update_admin ON classes;
CREATE POLICY classes_update_admin
    ON classes FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS classes_delete_admin ON classes;
CREATE POLICY classes_delete_admin
    ON classes FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 7. POLICIES: 4. sections
-- ============================================================================

DROP POLICY IF EXISTS sections_select_authenticated ON sections;
CREATE POLICY sections_select_authenticated
    ON sections FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS sections_insert_admin ON sections;
CREATE POLICY sections_insert_admin
    ON sections FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sections_update_admin ON sections;
CREATE POLICY sections_update_admin
    ON sections FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sections_delete_admin ON sections;
CREATE POLICY sections_delete_admin
    ON sections FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 8. POLICIES: 5. students
-- ============================================================================

-- Student can only select their own identity record
DROP POLICY IF EXISTS students_select_own ON students;
CREATE POLICY students_select_own
    ON students FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

-- Admin can select all students
DROP POLICY IF EXISTS students_select_admin ON students;
CREATE POLICY students_select_admin
    ON students FOR SELECT TO authenticated
    USING (public.is_admin());

-- Modifications restricted to admin only
DROP POLICY IF EXISTS students_insert_admin ON students;
CREATE POLICY students_insert_admin
    ON students FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS students_update_admin ON students;
CREATE POLICY students_update_admin
    ON students FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS students_delete_admin ON students;
CREATE POLICY students_delete_admin
    ON students FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 9. POLICIES: 6. student_enrollments
-- ============================================================================

-- Student can only view their own enrollment history across sessions
DROP POLICY IF EXISTS enrollments_select_own ON student_enrollments;
CREATE POLICY enrollments_select_own
    ON student_enrollments FOR SELECT TO authenticated
    USING (student_id = public.get_current_student_id());

DROP POLICY IF EXISTS enrollments_select_admin ON student_enrollments;
CREATE POLICY enrollments_select_admin
    ON student_enrollments FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS enrollments_insert_admin ON student_enrollments;
CREATE POLICY enrollments_insert_admin
    ON student_enrollments FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS enrollments_update_admin ON student_enrollments;
CREATE POLICY enrollments_update_admin
    ON student_enrollments FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS enrollments_delete_admin ON student_enrollments;
CREATE POLICY enrollments_delete_admin
    ON student_enrollments FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 10. POLICIES: 7. teachers
-- ============================================================================

-- Teacher can view their own profile
DROP POLICY IF EXISTS teachers_select_own ON teachers;
CREATE POLICY teachers_select_own
    ON teachers FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

-- Admin can view all teachers
DROP POLICY IF EXISTS teachers_select_admin ON teachers;
CREATE POLICY teachers_select_admin
    ON teachers FOR SELECT TO authenticated
    USING (public.is_admin());

-- Teacher can update their own biographical and contact information
DROP POLICY IF EXISTS teachers_update_own ON teachers;
CREATE POLICY teachers_update_own
    ON teachers FOR UPDATE TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (
        user_id = (SELECT auth.uid()) AND
        is_active = (SELECT t.is_active FROM public.teachers t WHERE t.user_id = (SELECT auth.uid())) AND
        sort_order = (SELECT t.sort_order FROM public.teachers t WHERE t.user_id = (SELECT auth.uid()))
    );

DROP POLICY IF EXISTS teachers_insert_admin ON teachers;
CREATE POLICY teachers_insert_admin
    ON teachers FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS teachers_update_admin ON teachers;
CREATE POLICY teachers_update_admin
    ON teachers FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS teachers_delete_admin ON teachers;
CREATE POLICY teachers_delete_admin
    ON teachers FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 11. POLICIES: 8. admission_enquiries
-- ============================================================================

-- Public/anonymous or authenticated submission of new enquiries only.
-- Enforces initial state: status must be 'New', no admin notes, no promoted student.
DROP POLICY IF EXISTS enquiries_insert_public ON admission_enquiries;
CREATE POLICY enquiries_insert_public
    ON admission_enquiries FOR INSERT TO anon, authenticated
    WITH CHECK (
        status = 'New' AND 
        promoted_student_id IS NULL AND 
        admin_notes IS NULL
    );

-- Enquiries viewable ONLY by administrators. Students and teachers have ZERO access.
DROP POLICY IF EXISTS enquiries_select_admin ON admission_enquiries;
CREATE POLICY enquiries_select_admin
    ON admission_enquiries FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS enquiries_update_admin ON admission_enquiries;
CREATE POLICY enquiries_update_admin
    ON admission_enquiries FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS enquiries_delete_admin ON admission_enquiries;
CREATE POLICY enquiries_delete_admin
    ON admission_enquiries FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 12. POLICIES: 9. student_opening_balances
-- ============================================================================

-- Student can only view their own opening balance (arrears or advances)
DROP POLICY IF EXISTS opening_balances_select_own ON student_opening_balances;
CREATE POLICY opening_balances_select_own
    ON student_opening_balances FOR SELECT TO authenticated
    USING (student_id = public.get_current_student_id());

DROP POLICY IF EXISTS opening_balances_select_admin ON student_opening_balances;
CREATE POLICY opening_balances_select_admin
    ON student_opening_balances FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS opening_balances_insert_admin ON student_opening_balances;
CREATE POLICY opening_balances_insert_admin
    ON student_opening_balances FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS opening_balances_update_admin ON student_opening_balances;
CREATE POLICY opening_balances_update_admin
    ON student_opening_balances FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS opening_balances_delete_admin ON student_opening_balances;
CREATE POLICY opening_balances_delete_admin
    ON student_opening_balances FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 13. POLICIES: 10. fee_structures
-- ============================================================================

-- Students can only see the fee structure assigned to them for an academic session
DROP POLICY IF EXISTS fee_structures_select_student ON fee_structures;
CREATE POLICY fee_structures_select_student
    ON fee_structures FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 
            FROM public.student_fee_assignments a 
            WHERE a.structure_id = fee_structures.id 
              AND a.student_id = public.get_current_student_id()
        )
    );

DROP POLICY IF EXISTS fee_structures_select_admin ON fee_structures;
CREATE POLICY fee_structures_select_admin
    ON fee_structures FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS fee_structures_insert_admin ON fee_structures;
CREATE POLICY fee_structures_insert_admin
    ON fee_structures FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_structures_update_admin ON fee_structures;
CREATE POLICY fee_structures_update_admin
    ON fee_structures FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_structures_delete_admin ON fee_structures;
CREATE POLICY fee_structures_delete_admin
    ON fee_structures FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 14. POLICIES: 11. fee_components
-- ============================================================================

-- Students can only see components belonging to their assigned fee structure
DROP POLICY IF EXISTS fee_components_select_student ON fee_components;
CREATE POLICY fee_components_select_student
    ON fee_components FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 
            FROM public.student_fee_assignments a 
            WHERE a.structure_id = fee_components.structure_id 
              AND a.student_id = public.get_current_student_id()
        )
    );

DROP POLICY IF EXISTS fee_components_select_admin ON fee_components;
CREATE POLICY fee_components_select_admin
    ON fee_components FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS fee_components_insert_admin ON fee_components;
CREATE POLICY fee_components_insert_admin
    ON fee_components FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_components_update_admin ON fee_components;
CREATE POLICY fee_components_update_admin
    ON fee_components FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_components_delete_admin ON fee_components;
CREATE POLICY fee_components_delete_admin
    ON fee_components FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 15. POLICIES: 12. student_fee_assignments
-- ============================================================================

-- Student can only see their own fee assignment
DROP POLICY IF EXISTS fee_assignments_select_own ON student_fee_assignments;
CREATE POLICY fee_assignments_select_own
    ON student_fee_assignments FOR SELECT TO authenticated
    USING (student_id = public.get_current_student_id());

DROP POLICY IF EXISTS fee_assignments_select_admin ON student_fee_assignments;
CREATE POLICY fee_assignments_select_admin
    ON student_fee_assignments FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS fee_assignments_insert_admin ON student_fee_assignments;
CREATE POLICY fee_assignments_insert_admin
    ON student_fee_assignments FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_assignments_update_admin ON student_fee_assignments;
CREATE POLICY fee_assignments_update_admin
    ON student_fee_assignments FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_assignments_delete_admin ON student_fee_assignments;
CREATE POLICY fee_assignments_delete_admin
    ON student_fee_assignments FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 16. POLICIES: 13. student_fee_component_overrides
-- ============================================================================

-- Student can only see overrides belonging to their own fee assignment
DROP POLICY IF EXISTS fee_overrides_select_own ON student_fee_component_overrides;
CREATE POLICY fee_overrides_select_own
    ON student_fee_component_overrides FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 
            FROM public.student_fee_assignments a 
            WHERE a.id = student_fee_component_overrides.assignment_id 
              AND a.student_id = public.get_current_student_id()
        )
    );

DROP POLICY IF EXISTS fee_overrides_select_admin ON student_fee_component_overrides;
CREATE POLICY fee_overrides_select_admin
    ON student_fee_component_overrides FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS fee_overrides_insert_admin ON student_fee_component_overrides;
CREATE POLICY fee_overrides_insert_admin
    ON student_fee_component_overrides FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_overrides_update_admin ON student_fee_component_overrides;
CREATE POLICY fee_overrides_update_admin
    ON student_fee_component_overrides FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_overrides_delete_admin ON student_fee_component_overrides;
CREATE POLICY fee_overrides_delete_admin
    ON student_fee_component_overrides FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 17. POLICIES: 14. fee_payments
-- ============================================================================

-- Student can only select their own payments/receipts
DROP POLICY IF EXISTS fee_payments_select_own ON fee_payments;
CREATE POLICY fee_payments_select_own
    ON fee_payments FOR SELECT TO authenticated
    USING (student_id = public.get_current_student_id());

DROP POLICY IF EXISTS fee_payments_select_admin ON fee_payments;
CREATE POLICY fee_payments_select_admin
    ON fee_payments FOR SELECT TO authenticated
    USING (public.is_admin());

-- Students have ZERO insert/update/delete permissions on payments
DROP POLICY IF EXISTS fee_payments_insert_admin ON fee_payments;
CREATE POLICY fee_payments_insert_admin
    ON fee_payments FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_payments_update_admin ON fee_payments;
CREATE POLICY fee_payments_update_admin
    ON fee_payments FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS fee_payments_delete_admin ON fee_payments;
CREATE POLICY fee_payments_delete_admin
    ON fee_payments FOR DELETE TO authenticated
    USING (public.is_admin());


-- ============================================================================
-- 18. POLICIES: 15. payment_allocations
-- ============================================================================

-- Student can only select allocations belonging to their own payments
DROP POLICY IF EXISTS allocations_select_own ON payment_allocations;
CREATE POLICY allocations_select_own
    ON payment_allocations FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 
            FROM public.fee_payments p 
            WHERE p.id = payment_allocations.payment_id 
              AND p.student_id = public.get_current_student_id()
        )
    );

DROP POLICY IF EXISTS allocations_select_admin ON payment_allocations;
CREATE POLICY allocations_select_admin
    ON payment_allocations FOR SELECT TO authenticated
    USING (public.is_admin());

-- Students have ZERO insert/update/delete permissions on allocations
DROP POLICY IF EXISTS allocations_insert_admin ON payment_allocations;
CREATE POLICY allocations_insert_admin
    ON payment_allocations FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS allocations_update_admin ON payment_allocations;
CREATE POLICY allocations_update_admin
    ON payment_allocations FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS allocations_delete_admin ON payment_allocations;
CREATE POLICY allocations_delete_admin
    ON payment_allocations FOR DELETE TO authenticated
    USING (public.is_admin());
