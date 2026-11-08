-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 012: STUDENT ATTENDANCE SCHEMA & RLS POLICIES
-- ============================================================================
-- Description: Establishes the authoritative student attendance tracking table.
--              Enforces single record per student per date, strict status
--              ('present' | 'absent'), audit timestamps, relational links
--              to students, classes, sections, sessions, and marking profiles,
--              and least-privilege Row-Level Security (RLS) policies.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.student_attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    session_id uuid REFERENCES public.academic_sessions(id) ON DELETE RESTRICT,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
    section_id uuid REFERENCES public.sections(id) ON DELETE RESTRICT,
    attendance_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('present', 'absent')),
    remarks text,
    marked_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_student_attendance_date UNIQUE (student_id, attendance_date)
);

-- Query performance indexes
CREATE INDEX IF NOT EXISTS idx_student_attendance_date ON public.student_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_class_date ON public.student_attendance(class_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_student_date ON public.student_attendance(student_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_session ON public.student_attendance(session_id);

-- Auto-update updated_at timestamp trigger
DROP TRIGGER IF EXISTS trg_student_attendance_updated_at ON public.student_attendance;
CREATE TRIGGER trg_student_attendance_updated_at
    BEFORE UPDATE ON public.student_attendance
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Documentation comments
COMMENT ON TABLE public.student_attendance IS 'Daily student attendance records marked by teachers or school administrators.';
COMMENT ON COLUMN public.student_attendance.status IS 'Student attendance status: present or absent only.';
COMMENT ON CONSTRAINT uq_student_attendance_date ON public.student_attendance IS 'Guarantees strictly one attendance record per student per date.';

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES & TABLE PERMISSIONS
-- ============================================================================

ALTER TABLE public.student_attendance ENABLE ROW LEVEL SECURITY;

-- 1. Full CRUD for administrators
DROP POLICY IF EXISTS student_attendance_admin_full_access ON public.student_attendance;
CREATE POLICY student_attendance_admin_full_access
    ON public.student_attendance
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- 2. Teachers can view and mark/update attendance
DROP POLICY IF EXISTS student_attendance_teacher_access ON public.student_attendance;
CREATE POLICY student_attendance_teacher_access
    ON public.student_attendance
    FOR ALL
    TO authenticated
    USING (public.is_teacher())
    WITH CHECK (public.is_teacher());

-- 3. Students can view their own attendance records (Read-Only)
DROP POLICY IF EXISTS student_attendance_student_read_own ON public.student_attendance;
CREATE POLICY student_attendance_student_read_own
    ON public.student_attendance
    FOR SELECT
    TO authenticated
    USING (
        public.is_student() AND
        student_id = public.get_current_student_id()
    );

-- Table Grants
REVOKE ALL ON TABLE public.student_attendance FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_attendance TO authenticated;
GRANT ALL ON TABLE public.student_attendance TO service_role;
