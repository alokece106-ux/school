-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 005: COMPLAINTS PORTAL SCHEMA
-- ============================================================================
-- Description: Establishes complaints management table with status lifecycle
--              (New, In Progress, Resolved), student & profile references,
--              timestamp tracking, and human-readable complaint tracking ID.
-- ============================================================================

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
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_complaints_user_id ON public.complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_admission_number ON public.complaints(admission_number);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
    BEFORE UPDATE ON public.complaints
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE public.complaints IS 'Student and parent complaint submissions managed by school administration.';
COMMENT ON COLUMN public.complaints.status IS 'Lifecycle state: New, In Progress, or Resolved.';
