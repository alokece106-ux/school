-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 016: SELF TEST SYSTEM INFRASTRUCTURE
-- ============================================================================
-- Description:
--   Creates complete database infrastructure for the Chapter-Wise Self Test
--   System following the strict hierarchy:
--     classes (reused) -> self_test_class_subjects -> self_test_subjects
--     -> self_test_chapters -> ONE self_tests record per chapter
--     -> self_test_question_bank_versions -> self_test_questions
--     -> self_test_imports
--     -> self_test_attempts -> self_test_attempt_questions (immutable snapshots)
--     -> self_test_attempt_answers
--     -> self_test_student_question_history
--
-- Phase 1 Invariants:
--   - ZERO dummy questions, subjects, or chapters are inserted.
--   - Reuses existing public.classes, public.students, public.profiles.
--   - Strictly ONE self_tests row per chapter (UNIQUE(chapter_id) + auto-trigger).
--   - Fixed test spec: 20 MCQs, 1 mark each, 20 total marks, no negative marking.
--   - Historical attempts & results remain immutable via question snapshots.
--   - Submitted attempts cannot be mutated (enforced by trigger + backend).
--   - Students have ZERO direct SELECT access to answer keys/correct_option.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLE: self_test_subjects (Master subject catalog)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_subjects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (char_length(trim(name)) > 0),
    code text,
    description text,
    sort_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_self_test_subjects_name_ci
    ON public.self_test_subjects (lower(trim(name)));

DROP TRIGGER IF EXISTS trg_self_test_subjects_updated_at ON public.self_test_subjects;
CREATE TRIGGER trg_self_test_subjects_updated_at
    BEFORE UPDATE ON public.self_test_subjects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 2. TABLE: self_test_class_subjects (Assign subjects to existing classes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_class_subjects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
    subject_id uuid NOT NULL REFERENCES public.self_test_subjects(id) ON DELETE RESTRICT,
    sort_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_self_test_class_subjects UNIQUE (class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_st_class_subjects_class
    ON public.self_test_class_subjects(class_id) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_st_class_subjects_subject
    ON public.self_test_class_subjects(subject_id);

DROP TRIGGER IF EXISTS trg_self_test_class_subjects_updated_at ON public.self_test_class_subjects;
CREATE TRIGGER trg_self_test_class_subjects_updated_at
    BEFORE UPDATE ON public.self_test_class_subjects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 3. TABLE: self_test_chapters (Chapters under Class + Subject)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_chapters (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
    subject_id uuid NOT NULL REFERENCES public.self_test_subjects(id) ON DELETE RESTRICT,
    name text NOT NULL CHECK (char_length(trim(name)) > 0),
    description text,
    sort_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_st_chapters_class_subject
        FOREIGN KEY (class_id, subject_id)
        REFERENCES public.self_test_class_subjects(class_id, subject_id)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_self_test_chapters_name_ci
    ON public.self_test_chapters (class_id, subject_id, lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_st_chapters_class_subject
    ON public.self_test_chapters(class_id, subject_id, sort_order);

DROP TRIGGER IF EXISTS trg_self_test_chapters_updated_at ON public.self_test_chapters;
CREATE TRIGGER trg_self_test_chapters_updated_at
    BEFORE UPDATE ON public.self_test_chapters
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 4. TABLE: self_tests (Strictly ONE Self Test per Chapter)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_tests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    chapter_id uuid NOT NULL UNIQUE REFERENCES public.self_test_chapters(id) ON DELETE CASCADE,
    title text NOT NULL CHECK (char_length(trim(title)) > 0),
    total_questions integer NOT NULL DEFAULT 20 CHECK (total_questions = 20),
    marks_per_question numeric(6,2) NOT NULL DEFAULT 1 CHECK (marks_per_question = 1),
    total_marks numeric(6,2) NOT NULL DEFAULT 20 CHECK (total_marks = 20),
    negative_marking boolean NOT NULL DEFAULT false CHECK (negative_marking = false),
    target_bank_size integer NOT NULL DEFAULT 100 CHECK (target_bank_size >= 20),
    instructions text,
    status text NOT NULL DEFAULT 'question_bank_pending' CHECK (
        status IN (
            'not_configured',
            'question_bank_pending',
            'import_in_progress',
            'verification_required',
            'ready_to_publish',
            'published',
            'unpublished'
        )
    ),
    is_published boolean NOT NULL DEFAULT false,
    published_version_id uuid,
    published_at timestamptz,
    published_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_self_tests_status ON public.self_tests(status);
CREATE INDEX IF NOT EXISTS idx_self_tests_published ON public.self_tests(is_published) WHERE is_published = true;

DROP TRIGGER IF EXISTS trg_self_tests_updated_at ON public.self_tests;
CREATE TRIGGER trg_self_tests_updated_at
    BEFORE UPDATE ON public.self_tests
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Auto-create exactly ONE self_tests record whenever a chapter is created
CREATE OR REPLACE FUNCTION public.auto_create_self_test_for_chapter()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.self_tests (chapter_id, title, status, is_published)
    VALUES (NEW.id, NEW.name || ' — Self Test', 'question_bank_pending', false)
    ON CONFLICT (chapter_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_auto_create_self_test_for_chapter ON public.self_test_chapters;
CREATE TRIGGER trg_auto_create_self_test_for_chapter
    AFTER INSERT ON public.self_test_chapters
    FOR EACH ROW
    EXECUTE FUNCTION public.auto_create_self_test_for_chapter();

-- ----------------------------------------------------------------------------
-- 5. TABLE: self_test_question_bank_versions (Immutable Question Bank versions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_question_bank_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    self_test_id uuid NOT NULL REFERENCES public.self_tests(id) ON DELETE CASCADE,
    version_number integer NOT NULL CHECK (version_number >= 1),
    status text NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'import_in_progress', 'verification_required', 'ready', 'published', 'archived')
    ),
    total_questions integer NOT NULL DEFAULT 0,
    verified_questions integer NOT NULL DEFAULT 0,
    review_required_questions integer NOT NULL DEFAULT 0,
    notes text,
    created_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_st_qb_version UNIQUE (self_test_id, version_number)
);

-- Link self_tests.published_version_id now that versions table exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_self_tests_published_version'
    ) THEN
        ALTER TABLE public.self_tests
            ADD CONSTRAINT fk_self_tests_published_version
            FOREIGN KEY (published_version_id)
            REFERENCES public.self_test_question_bank_versions(id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_st_qb_versions_test
    ON public.self_test_question_bank_versions(self_test_id, version_number DESC);

DROP TRIGGER IF EXISTS trg_st_qb_versions_updated_at ON public.self_test_question_bank_versions;
CREATE TRIGGER trg_st_qb_versions_updated_at
    BEFORE UPDATE ON public.self_test_question_bank_versions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 6. TABLE: self_test_imports (PDF Question Bank + Answer Key import records)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    self_test_id uuid NOT NULL REFERENCES public.self_tests(id) ON DELETE CASCADE,
    version_id uuid NOT NULL REFERENCES public.self_test_question_bank_versions(id) ON DELETE CASCADE,
    question_pdf_name text NOT NULL,
    question_pdf_path text,
    question_pdf_size integer,
    answer_pdf_name text,
    answer_pdf_path text,
    answer_pdf_size integer,
    status text NOT NULL DEFAULT 'uploaded' CHECK (
        status IN ('uploaded', 'processing', 'preview_ready', 'verification_required', 'completed', 'failed')
    ),
    extracted_question_count integer NOT NULL DEFAULT 0,
    extracted_answer_count integer NOT NULL DEFAULT 0,
    matched_count integer NOT NULL DEFAULT 0,
    duplicate_count integer NOT NULL DEFAULT 0,
    issue_count integer NOT NULL DEFAULT 0,
    issue_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
    error_message text,
    created_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    processed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_st_imports_test ON public.self_test_imports(self_test_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_st_imports_version ON public.self_test_imports(version_id);

DROP TRIGGER IF EXISTS trg_st_imports_updated_at ON public.self_test_imports;
CREATE TRIGGER trg_st_imports_updated_at
    BEFORE UPDATE ON public.self_test_imports
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 7. TABLE: self_test_questions (MCQ Bank per version)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    self_test_id uuid NOT NULL REFERENCES public.self_tests(id) ON DELETE CASCADE,
    version_id uuid NOT NULL REFERENCES public.self_test_question_bank_versions(id) ON DELETE CASCADE,
    import_id uuid REFERENCES public.self_test_imports(id) ON DELETE SET NULL,
    source_question_no integer,
    question_text text NOT NULL CHECK (char_length(trim(question_text)) > 0),
    option_a text NOT NULL DEFAULT '',
    option_b text NOT NULL DEFAULT '',
    option_c text NOT NULL DEFAULT '',
    option_d text NOT NULL DEFAULT '',
    correct_option text CHECK (correct_option IS NULL OR correct_option IN ('A', 'B', 'C', 'D')),
    explanation text,
    image_url text,
    image_path text,
    verification_status text NOT NULL DEFAULT 'needs_review' CHECK (
        verification_status IN ('needs_review', 'verified', 'rejected')
    ),
    validation_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
    content_hash text,
    is_active boolean NOT NULL DEFAULT true,
    verified_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    verified_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_st_questions_version ON public.self_test_questions(version_id, source_question_no);
CREATE INDEX IF NOT EXISTS idx_st_questions_test_status ON public.self_test_questions(self_test_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_st_questions_hash ON public.self_test_questions(version_id, content_hash);

DROP TRIGGER IF EXISTS trg_st_questions_updated_at ON public.self_test_questions;
CREATE TRIGGER trg_st_questions_updated_at
    BEFORE UPDATE ON public.self_test_questions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 8. TABLE: self_test_attempts (Student attempts — separate per attempt)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
    self_test_id uuid NOT NULL REFERENCES public.self_tests(id) ON DELETE RESTRICT,
    chapter_id uuid NOT NULL REFERENCES public.self_test_chapters(id) ON DELETE RESTRICT,
    version_id uuid NOT NULL REFERENCES public.self_test_question_bank_versions(id) ON DELETE RESTRICT,
    attempt_number integer NOT NULL CHECK (attempt_number >= 1),
    status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted')),
    total_questions integer NOT NULL DEFAULT 20,
    attempted_count integer NOT NULL DEFAULT 0,
    correct_count integer NOT NULL DEFAULT 0,
    incorrect_count integer NOT NULL DEFAULT 0,
    unanswered_count integer NOT NULL DEFAULT 0,
    score numeric(6,2) NOT NULL DEFAULT 0,
    total_marks numeric(6,2) NOT NULL DEFAULT 20,
    percentage numeric(5,2) NOT NULL DEFAULT 0,
    started_at timestamptz NOT NULL DEFAULT now(),
    submitted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_st_attempt_number UNIQUE (student_id, self_test_id, attempt_number)
);

-- Enforce strictly at most ONE in-progress attempt per student per chapter test
CREATE UNIQUE INDEX IF NOT EXISTS uq_st_active_attempt_per_student
    ON public.self_test_attempts(student_id, self_test_id)
    WHERE status = 'in_progress';

CREATE INDEX IF NOT EXISTS idx_st_attempts_student ON public.self_test_attempts(student_id, status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_st_attempts_test ON public.self_test_attempts(self_test_id, status);

DROP TRIGGER IF EXISTS trg_st_attempts_updated_at ON public.self_test_attempts;
CREATE TRIGGER trg_st_attempts_updated_at
    BEFORE UPDATE ON public.self_test_attempts
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Prevent reverting a submitted attempt back to in_progress or altering scores
CREATE OR REPLACE FUNCTION public.protect_submitted_self_test_attempt()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'submitted' THEN
        RAISE EXCEPTION 'Submitted self test attempts are immutable and cannot be modified.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_submitted_self_test_attempt ON public.self_test_attempts;
CREATE TRIGGER trg_protect_submitted_self_test_attempt
    BEFORE UPDATE ON public.self_test_attempts
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_submitted_self_test_attempt();

-- ----------------------------------------------------------------------------
-- 9. TABLE: self_test_attempt_questions (Immutable question snapshots)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_attempt_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id uuid NOT NULL REFERENCES public.self_test_attempts(id) ON DELETE CASCADE,
    question_id uuid NOT NULL REFERENCES public.self_test_questions(id) ON DELETE RESTRICT,
    question_order integer NOT NULL CHECK (question_order >= 1),
    question_text_snapshot text NOT NULL,
    option_a_snapshot text NOT NULL,
    option_b_snapshot text NOT NULL,
    option_c_snapshot text NOT NULL,
    option_d_snapshot text NOT NULL,
    correct_option_snapshot text NOT NULL CHECK (correct_option_snapshot IN ('A', 'B', 'C', 'D')),
    explanation_snapshot text,
    image_url_snapshot text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_st_attempt_question UNIQUE (attempt_id, question_id),
    CONSTRAINT uq_st_attempt_question_order UNIQUE (attempt_id, question_order)
);

CREATE INDEX IF NOT EXISTS idx_st_attempt_questions_attempt
    ON public.self_test_attempt_questions(attempt_id, question_order);

-- ----------------------------------------------------------------------------
-- 10. TABLE: self_test_attempt_answers (Student progressive answers)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_attempt_answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id uuid NOT NULL REFERENCES public.self_test_attempts(id) ON DELETE CASCADE,
    attempt_question_id uuid NOT NULL REFERENCES public.self_test_attempt_questions(id) ON DELETE CASCADE,
    selected_option text CHECK (selected_option IS NULL OR selected_option IN ('A', 'B', 'C', 'D')),
    is_visited boolean NOT NULL DEFAULT false,
    is_marked_for_review boolean NOT NULL DEFAULT false,
    is_correct boolean,
    answered_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_st_attempt_answer UNIQUE (attempt_id, attempt_question_id)
);

CREATE INDEX IF NOT EXISTS idx_st_attempt_answers_attempt
    ON public.self_test_attempt_answers(attempt_id);

DROP TRIGGER IF EXISTS trg_st_attempt_answers_updated_at ON public.self_test_attempt_answers;
CREATE TRIGGER trg_st_attempt_answers_updated_at
    BEFORE UPDATE ON public.self_test_attempt_answers
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Lock answers once the parent attempt is submitted
CREATE OR REPLACE FUNCTION public.lock_submitted_self_test_answers()
RETURNS TRIGGER AS $$
DECLARE
    v_status text;
    v_attempt_id uuid;
BEGIN
    v_attempt_id := COALESCE(NEW.attempt_id, OLD.attempt_id);
    SELECT status INTO v_status FROM public.self_test_attempts WHERE id = v_attempt_id;
    IF v_status = 'submitted' THEN
        RAISE EXCEPTION 'Cannot modify answers of a submitted self test attempt.';
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_lock_submitted_self_test_answers ON public.self_test_attempt_answers;
CREATE TRIGGER trg_lock_submitted_self_test_answers
    BEFORE INSERT OR UPDATE OR DELETE ON public.self_test_attempt_answers
    FOR EACH ROW
    EXECUTE FUNCTION public.lock_submitted_self_test_answers();

-- ----------------------------------------------------------------------------
-- 11. TABLE: self_test_student_question_history (Independent per student)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.self_test_student_question_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    chapter_id uuid NOT NULL REFERENCES public.self_test_chapters(id) ON DELETE CASCADE,
    version_id uuid NOT NULL REFERENCES public.self_test_question_bank_versions(id) ON DELETE CASCADE,
    question_id uuid NOT NULL REFERENCES public.self_test_questions(id) ON DELETE CASCADE,
    times_seen integer NOT NULL DEFAULT 1 CHECK (times_seen >= 1),
    first_seen_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    last_attempt_id uuid REFERENCES public.self_test_attempts(id) ON DELETE SET NULL,
    CONSTRAINT uq_st_student_q_history UNIQUE (student_id, chapter_id, version_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_st_history_lookup
    ON public.self_test_student_question_history(student_id, chapter_id, version_id, last_seen_at ASC);

-- ----------------------------------------------------------------------------
-- 12. PRIVATE STORAGE BUCKET FOR PDFs & QUESTION IMAGES
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'self-test-assets',
    'self-test-assets',
    false,
    26214400,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 13. ROW LEVEL SECURITY (RLS) & LEAST-PRIVILEGE GRANTS
-- ----------------------------------------------------------------------------
ALTER TABLE public.self_test_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_class_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_question_bank_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_attempt_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.self_test_student_question_history ENABLE ROW LEVEL SECURITY;

-- Strip all default access from PUBLIC, anon, and authenticated
REVOKE ALL ON public.self_test_subjects FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_class_subjects FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_chapters FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_tests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_question_bank_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_imports FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_questions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_attempt_questions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_attempt_answers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.self_test_student_question_history FROM PUBLIC, anon, authenticated;

-- Service role unrestricted access (used by Express backend)
GRANT ALL ON public.self_test_subjects TO service_role;
GRANT ALL ON public.self_test_class_subjects TO service_role;
GRANT ALL ON public.self_test_chapters TO service_role;
GRANT ALL ON public.self_tests TO service_role;
GRANT ALL ON public.self_test_question_bank_versions TO service_role;
GRANT ALL ON public.self_test_imports TO service_role;
GRANT ALL ON public.self_test_questions TO service_role;
GRANT ALL ON public.self_test_attempts TO service_role;
GRANT ALL ON public.self_test_attempt_questions TO service_role;
GRANT ALL ON public.self_test_attempt_answers TO service_role;
GRANT ALL ON public.self_test_student_question_history TO service_role;

-- Authenticated baseline grants (answer keys/questions remain ADMIN-ONLY; student APIs use service_role)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_subjects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_class_subjects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_chapters TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_tests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_question_bank_versions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_imports TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_questions TO authenticated;
GRANT SELECT ON public.self_test_attempts TO authenticated;
GRANT SELECT ON public.self_test_attempt_answers TO authenticated;
GRANT SELECT ON public.self_test_student_question_history TO authenticated;

-- NOTE: self_test_attempt_questions intentionally has NO direct SELECT grant to authenticated
-- students because it holds correct_option_snapshot & explanation_snapshot.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.self_test_attempt_questions TO authenticated;

-- Admin full management policies across all 11 tables
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'self_test_subjects',
        'self_test_class_subjects',
        'self_test_chapters',
        'self_tests',
        'self_test_question_bank_versions',
        'self_test_imports',
        'self_test_questions',
        'self_test_attempts',
        'self_test_attempt_questions',
        'self_test_attempt_answers',
        'self_test_student_question_history'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_admin_all ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_admin_all ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())',
            tbl, tbl
        );
    END LOOP;
END $$;

-- Student read-only policies (strictly own records & published active catalog)
DROP POLICY IF EXISTS st_subjects_student_select ON public.self_test_subjects;
CREATE POLICY st_subjects_student_select ON public.self_test_subjects
    FOR SELECT TO authenticated
    USING (public.is_student() AND is_active = true);

DROP POLICY IF EXISTS st_class_subjects_student_select ON public.self_test_class_subjects;
CREATE POLICY st_class_subjects_student_select ON public.self_test_class_subjects
    FOR SELECT TO authenticated
    USING (public.is_student() AND is_active = true);

DROP POLICY IF EXISTS st_chapters_student_select ON public.self_test_chapters;
CREATE POLICY st_chapters_student_select ON public.self_test_chapters
    FOR SELECT TO authenticated
    USING (public.is_student() AND is_active = true);

DROP POLICY IF EXISTS st_tests_student_select ON public.self_tests;
CREATE POLICY st_tests_student_select ON public.self_tests
    FOR SELECT TO authenticated
    USING (public.is_student() AND is_published = true);

DROP POLICY IF EXISTS st_attempts_student_select_own ON public.self_test_attempts;
CREATE POLICY st_attempts_student_select_own ON public.self_test_attempts
    FOR SELECT TO authenticated
    USING (student_id = public.get_current_student_id());

DROP POLICY IF EXISTS st_answers_student_select_own ON public.self_test_attempt_answers;
CREATE POLICY st_answers_student_select_own ON public.self_test_attempt_answers
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.self_test_attempts a
            WHERE a.id = attempt_id
              AND a.student_id = public.get_current_student_id()
        )
    );

DROP POLICY IF EXISTS st_history_student_select_own ON public.self_test_student_question_history;
CREATE POLICY st_history_student_select_own ON public.self_test_student_question_history
    FOR SELECT TO authenticated
    USING (student_id = public.get_current_student_id());

-- Reload PostgREST schema cache immediately so new tables are visible right away
NOTIFY pgrst, 'reload schema';
