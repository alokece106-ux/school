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
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_complaints_student_name CHECK (length(trim(student_name)) >= 2),
    CONSTRAINT chk_complaints_admission_number CHECK (length(trim(admission_number)) >= 1),
    CONSTRAINT chk_complaints_parent_name CHECK (length(trim(parent_name)) >= 2),
    CONSTRAINT chk_complaints_mobile_number CHECK (length(trim(mobile_number)) >= 10),
    CONSTRAINT chk_complaints_description CHECK (length(trim(description)) >= 5)
);

-- Indexes for efficient queries and foreign key cascades
CREATE INDEX IF NOT EXISTS idx_complaints_user_id ON public.complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_student_id ON public.complaints(student_id);
CREATE INDEX IF NOT EXISTS idx_complaints_admission_number ON public.complaints(admission_number);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
    BEFORE UPDATE ON public.complaints
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Idempotent check constraint additions for existing tables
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

COMMENT ON TABLE public.complaints IS 'Student and parent complaint submissions managed by school administration.';
COMMENT ON COLUMN public.complaints.status IS 'Lifecycle state: New, In Progress, or Resolved.';

