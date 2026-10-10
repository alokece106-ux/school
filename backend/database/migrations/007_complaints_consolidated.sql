-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 007: CONSOLIDATED COMPLAINTS PORTAL & RLS
-- ============================================================================
-- Description: Establishes complaints table, constraints, indexes, updated_at
--              trigger, least-privilege table grants, and hardened Row-Level
--              Security policies in a single atomic, idempotent transaction.
--              Binds directly to existing public.update_updated_at_column().
--
-- Security Invariants:
-- 1. Table RLS is enabled: public.complaints is guarded against unauthorized access.
-- 2. Anonymous users can submit complaints (INSERT) but have ZERO SELECT access.
-- 3. Anonymous submissions cannot claim user_id or student_id, preventing impersonation.
-- 4. Authenticated students can access only their own complaints and cannot spoof IDs.
-- 5. Authenticated teachers have strictly read-only (SELECT) access for pastoral context.
-- 6. Authenticated admins have full CRUD (SELECT, INSERT, UPDATE, DELETE).
-- 7. Fully idempotent: safe to execute in a single atomic transaction.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. TABLE DDL: public.complaints
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.complaints (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id text NOT NULL UNIQUE,
    user_id uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
    student_name text NOT NULL,
    admission_number text NOT NULL,
    parent_name text NOT NULL,
    mobile_number text NOT NULL,
    description text NOT NULL,
    status text NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'In Progress', 'Resolved')),
    admin_notes text,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_complaints_student_name CHECK (length(trim(student_name)) >= 2),
    CONSTRAINT chk_complaints_admission_number CHECK (length(trim(admission_number)) >= 1),
    CONSTRAINT chk_complaints_parent_name CHECK (length(trim(parent_name)) >= 2),
    CONSTRAINT chk_complaints_mobile_number CHECK (length(trim(mobile_number)) >= 10),
    CONSTRAINT chk_complaints_description CHECK (length(trim(description)) >= 5)
);

-- Idempotent check constraints for pre-existing tables
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_complaints_student_name') THEN
        ALTER TABLE public.complaints ADD CONSTRAINT chk_complaints_student_name CHECK (length(trim(student_name)) >= 2);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_complaints_admission_number') THEN
        ALTER TABLE public.complaints ADD CONSTRAINT chk_complaints_admission_number CHECK (length(trim(admission_number)) >= 1);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_complaints_parent_name') THEN
        ALTER TABLE public.complaints ADD CONSTRAINT chk_complaints_parent_name CHECK (length(trim(parent_name)) >= 2);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_complaints_mobile_number') THEN
        ALTER TABLE public.complaints ADD CONSTRAINT chk_complaints_mobile_number CHECK (length(trim(mobile_number)) >= 10);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_complaints_description') THEN
        ALTER TABLE public.complaints ADD CONSTRAINT chk_complaints_description CHECK (length(trim(description)) >= 5);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. INDEXES FOR LOOKUPS & FOREIGN KEY CASCADES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_complaints_user_id ON public.complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_student_id ON public.complaints(student_id);
CREATE INDEX IF NOT EXISTS idx_complaints_admission_number ON public.complaints(admission_number);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. UPDATED_AT TRIGGER (USES PRE-EXISTING FUNCTION FROM MIGRATION 001)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
    BEFORE UPDATE ON public.complaints
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Documentation Comments
COMMENT ON TABLE public.complaints IS 'Student, parent, and community complaints managed securely by school administration.';
COMMENT ON COLUMN public.complaints.status IS 'Lifecycle state: New, In Progress, or Resolved.';

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) ACTIVATION
-- ----------------------------------------------------------------------------
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. POLICIES: LEAST-PRIVILEGE ROLE-BASED ACCESS CONTROL
-- ----------------------------------------------------------------------------

-- Policy 1: Admin Full CRUD (SELECT, INSERT, UPDATE, DELETE)
DROP POLICY IF EXISTS complaints_admin_full_access ON public.complaints;
CREATE POLICY complaints_admin_full_access
    ON public.complaints
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policy 2: Student SELECT Own
-- Authenticated students can view only records matching their user_id,
-- their verified student_id, or their verified admission number.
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

-- Policy 3: Student INSERT Own
-- Enforces strict identity binding and prevents identity spoofing or lifecycle tampering.
DROP POLICY IF EXISTS complaints_student_insert_own ON public.complaints;
CREATE POLICY complaints_student_insert_own
    ON public.complaints
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_student() AND
        -- Must bind to authenticated student's own auth.uid()
        user_id = (SELECT auth.uid()) AND
        -- Student ID must match authoritative student record (or NULL if unlinked)
        (
            (public.get_current_student_id() IS NOT NULL AND student_id = public.get_current_student_id())
            OR (public.get_current_student_id() IS NULL AND student_id IS NULL)
        ) AND
        -- If student is enrolled, admission_number must match their authoritative record
        (
            public.get_current_student_id() IS NULL OR
            admission_number = (
                SELECT s.admission_number::text 
                FROM public.students s 
                WHERE s.id = public.get_current_student_id()
            )
        ) AND
        -- Lifecycle invariants: Student cannot insert pre-resolved complaints or fake admin notes
        status = 'New' AND
        admin_notes IS NULL AND
        resolved_at IS NULL AND
        -- Field validation
        length(trim(student_name)) >= 2 AND
        length(trim(admission_number)) >= 1 AND
        length(trim(parent_name)) >= 2 AND
        length(trim(mobile_number)) >= 10 AND
        length(trim(description)) >= 5
    );

-- Policy 4: Teacher SELECT (Read-Only)
-- Teachers can review student complaints for academic and pastoral context.
DROP POLICY IF EXISTS complaints_teacher_select ON public.complaints;
CREATE POLICY complaints_teacher_select
    ON public.complaints
    FOR SELECT
    TO authenticated
    USING (public.is_teacher());

-- Policy 5: Anonymous INSERT (Public / Parent Submissions)
-- Public visitors can submit grievances without login; strictly zero read access.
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
        -- Validation constraints
        length(trim(student_name)) >= 2 AND
        length(trim(admission_number)) >= 1 AND
        length(trim(parent_name)) >= 2 AND
        length(trim(mobile_number)) >= 10 AND
        length(trim(description)) >= 5
    );

-- ----------------------------------------------------------------------------
-- 6. TABLE PERMISSIONS & GRANTS
-- ----------------------------------------------------------------------------
-- Revoke all default table permissions from public, anon, and authenticated
REVOKE ALL ON TABLE public.complaints FROM PUBLIC, anon, authenticated;

-- Authenticated users (admin, teacher, student): full DML granted at table level,
-- securely gated by RLS row policies above (resolves admin UPDATE/DELETE permission gap).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.complaints TO authenticated;

-- Anonymous users (anon): INSERT only (zero SELECT, UPDATE, DELETE access).
GRANT INSERT ON TABLE public.complaints TO anon;

-- Service role: Full access for server-side backend operations.
GRANT ALL ON TABLE public.complaints TO service_role;

COMMIT;
