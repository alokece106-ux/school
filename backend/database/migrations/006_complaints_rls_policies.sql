-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 006: COMPLAINTS ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
-- Description: Establishes least-privilege Row-Level Security (RLS) policies and
--              table access grants for public.complaints.
--
-- Security Invariants:
-- 1. Table RLS is enabled: public.complaints is guarded against unauthorized access.
-- 2. Authenticated students can:
--    - SELECT: Only complaints matching their own user_id, student_id, or admission_number.
--    - INSERT: Only complaints tagged with their own identity.
-- 3. Authenticated teachers can:
--    - SELECT: View student complaints for academic and pastoral context.
-- 4. Authenticated administrators can:
--    - SELECT, INSERT, UPDATE, DELETE: Full lifecycle management.
-- 5. Public / Anonymous (anon) visitors can:
--    - INSERT: Submit genuine parent/community grievances without login.
--    - Zero SELECT access (anon cannot read complaints).
-- 6. All helper functions check is_admin(), is_teacher(), and is_student() from Migration 002.
-- ============================================================================

-- 1. Enable Row Level Security
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

-- 2. Admin Policy: Full CRUD for administrators
DROP POLICY IF EXISTS complaints_admin_full_access ON public.complaints;
CREATE POLICY complaints_admin_full_access
    ON public.complaints
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- 3. Student Read Policy: Read own complaints only
DROP POLICY IF EXISTS complaints_student_select_own ON public.complaints;
CREATE POLICY complaints_student_select_own
    ON public.complaints
    FOR SELECT
    TO authenticated
    USING (
        public.is_student() AND (
            user_id = (SELECT auth.uid()) OR
            student_id = public.get_current_student_id() OR
            admission_number = (
                SELECT s.admission_number 
                FROM public.students s 
                JOIN public.profiles p ON s.user_id = p.user_id 
                WHERE p.user_id = (SELECT auth.uid()) AND s.is_active = true 
                LIMIT 1
            )
        )
    );

-- 4. Student Insert Policy: Submit complaint linked to own identity
DROP POLICY IF EXISTS complaints_student_insert_own ON public.complaints;
CREATE POLICY complaints_student_insert_own
    ON public.complaints
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_student() AND (
            user_id = (SELECT auth.uid()) OR
            student_id = public.get_current_student_id()
        )
    );

-- 5. Teacher Read Policy: Teachers can view complaints
DROP POLICY IF EXISTS complaints_teacher_select ON public.complaints;
CREATE POLICY complaints_teacher_select
    ON public.complaints
    FOR SELECT
    TO authenticated
    USING (public.is_teacher());

-- 6. Anonymous / Public Policy: Visitors & parents can submit complaints
DROP POLICY IF EXISTS complaints_anon_insert ON public.complaints;
CREATE POLICY complaints_anon_insert
    ON public.complaints
    FOR INSERT
    TO anon
    WITH CHECK (
        user_id IS NULL AND
        length(trim(student_name)) >= 2 AND
        length(trim(parent_name)) >= 2 AND
        length(trim(mobile_number)) >= 10 AND
        length(trim(description)) >= 5
    );

-- 7. Permissions and Table Grants
REVOKE ALL ON TABLE public.complaints FROM PUBLIC;
GRANT SELECT, INSERT ON TABLE public.complaints TO authenticated;
GRANT INSERT ON TABLE public.complaints TO anon;
GRANT ALL ON TABLE public.complaints TO service_role;
