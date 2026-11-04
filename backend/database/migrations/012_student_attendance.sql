-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 012: STUDENT ATTENDANCE SCHEMA
-- ============================================================================
-- Description: Establishes the authoritative student attendance tracking table.
--              Enforces single record per student per date, strict status
--              ('present' | 'absent'), audit timestamps, and relational links
--              to students, classes, sections, sessions, and marking profiles.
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

COMMENT ON TABLE public.student_attendance IS 'Daily student attendance records marked by teachers or school administrators.';
COMMENT ON COLUMN public.student_attendance.status IS 'Student attendance status: present or absent only.';
COMMENT ON CONSTRAINT uq_student_attendance_date ON public.student_attendance IS 'Guarantees strictly one attendance record per student per date.';

