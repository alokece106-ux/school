-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 006: COMPLAINTS ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
-- Description: Establishes least-privilege Row-Level Security (RLS) policies and
--              table access grants for public.complaints.
--
-- Security Invariants:
-- 1. Table RLS is enabled: public.complaints is guarded against unauthorized access.
-- 2. Authenticated students can:
--    - SELECT: Only complaints matching their own user_id, student_id, or verified admission_number.
--    - INSERT: Only complaints bound strictly to their own user_id, verified student_id/admission_number,
--              initial status 'New', with null admin_notes and null resolved_at.
-- 3. Authenticated teachers can:
--    - SELECT: View student complaints for academic and pastoral context (strictly read-only).
-- 4. Authenticated administrators can:
--    - SELECT, INSERT, UPDATE, DELETE: Full secure lifecycle management.
-- 5. Public / Anonymous (anon) visitors can:
--    - INSERT: Submit genuine parent/community grievances without login.
--              Bound to user_id IS NULL, student_id IS NULL, status 'New',
--              with null admin_notes and null resolved_at.
--    - Zero SELECT access (anon cannot read complaints under any circumstances).
-- 6. Helper functions public.is_admin(), public.is_teacher(), public.is_student(),
--    and public.get_current_student_id() from Migration 002 are utilized with SECURITY DEFINER.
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
            (user_id IS NOT NULL AND user_id = (SELECT auth.uid())) OR
            (student_id IS NOT NULL AND student_id = public.get_current_student_id()) OR
            (
                public.get_current_student_id() IS NOT NULL AND
                admission_number = (
                    SELECT s.admission_number::text 
                    FROM public.students s 
                    WHERE s.id = public.get_current_student_id()
                )
            )
        )
    );

-- 4. Student Insert Policy: Submit complaint linked strictly to own identity
DROP POLICY IF EXISTS complaints_student_insert_own ON public.complaints;
CREATE POLICY complaints_student_insert_own
    ON public.complaints
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_student() AND
        -- Identity binding: Must link to authenticated student's own user_id
        user_id = (SELECT auth.uid()) AND
        -- Student ID integrity: Must match verified student ID (or NULL if student profile unlinked)
        (
            (public.get_current_student_id() IS NOT NULL AND student_id = public.get_current_student_id())
            OR (public.get_current_student_id() IS NULL AND student_id IS NULL)
        ) AND
        -- Admission number verification: If student is enrolled, must match their authoritative record
        (
            public.get_current_student_id() IS NULL OR
            admission_number = (
                SELECT s.admission_number::text 
                FROM public.students s 
                WHERE s.id = public.get_current_student_id()
            )
        ) AND
        -- Lifecycle invariants: Submissions must begin in 'New' state without administrative data
        status = 'New' AND
        admin_notes IS NULL AND
        resolved_at IS NULL AND
        -- Required field length validation
        length(trim(student_name)) >= 2 AND
        length(trim(admission_number)) >= 1 AND
        length(trim(parent_name)) >= 2 AND
        length(trim(mobile_number)) >= 10 AND
        length(trim(description)) >= 5
    );

-- 5. Teacher Read Policy: Teachers can view complaints for pastoral & academic review (Read-Only)
DROP POLICY IF EXISTS complaints_teacher_select ON public.complaints;
CREATE POLICY complaints_teacher_select
    ON public.complaints
    FOR SELECT
    TO authenticated
    USING (public.is_teacher());

-- 6. Anonymous / Public Policy: Visitors & parents can submit complaints without login
DROP POLICY IF EXISTS complaints_anon_insert ON public.complaints;
CREATE POLICY complaints_anon_insert
    ON public.complaints
    FOR INSERT
    TO anon
    WITH CHECK (
        -- Identity constraints: Anonymous submissions cannot attach user_id or student_id
        user_id IS NULL AND
        student_id IS NULL AND
        -- Lifecycle invariants: Must start in 'New' state without administrative data
        status = 'New' AND
        admin_notes IS NULL AND
        resolved_at IS NULL AND
        -- Required field length validation
        length(trim(student_name)) >= 2 AND
        length(trim(admission_number)) >= 1 AND
        length(trim(parent_name)) >= 2 AND
        length(trim(mobile_number)) >= 10 AND
        length(trim(description)) >= 5
    );

-- 7. Permissions and Table Grants
-- Revoke all default table permissions from public, anon, and authenticated
REVOKE ALL ON TABLE public.complaints FROM PUBLIC, anon, authenticated;

-- Authenticated users (admin, teacher, student): Full DML granted at table level,
-- securely gated by RLS row policies above (resolves admin UPDATE/DELETE permission gap).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.complaints TO authenticated;

-- Anonymous users (anon): INSERT only (zero SELECT, UPDATE, DELETE access).
GRANT INSERT ON TABLE public.complaints TO anon;

-- Service role: Full access for server-side backend operations.
GRANT ALL ON TABLE public.complaints TO service_role;

