-- ============================================================================
-- JPID PUBLIC SCHOOL — Migration 017: Security & Scalability Hardening
-- ============================================================================
-- IMPORTANT: Review carefully before executing in Supabase SQL Editor.
-- All statements are non-destructive and preserve existing student, teacher,
-- fee, attendance, notification, and Self Test records.
-- Addresses audit findings: H-12, H-13, H-14, H-16, M-15, M-18, M-19, L-6, L-7, L-9
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. H-12: Prevent students from modifying authoritative identity/Aadhaar/fee columns
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_student_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.admission_id IS DISTINCT FROM OLD.admission_id
     OR NEW.admission_number IS DISTINCT FROM OLD.admission_number
     OR NEW.full_name IS DISTINCT FROM OLD.full_name
     OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
     OR NEW.gender IS DISTINCT FROM OLD.gender
     OR NEW.father_guardian_name IS DISTINCT FROM OLD.father_guardian_name
     OR NEW.mother_name IS DISTINCT FROM OLD.mother_name
     OR NEW.contact_phone IS DISTINCT FROM OLD.contact_phone
     OR NEW.address IS DISTINCT FROM OLD.address
     OR NEW.religion IS DISTINCT FROM OLD.religion
     OR NEW.caste IS DISTINCT FROM OLD.caste
     OR NEW.aadhaar_number_encrypted IS DISTINCT FROM OLD.aadhaar_number_encrypted
     OR NEW.aadhaar_last4 IS DISTINCT FROM OLD.aadhaar_last4
     OR NEW.date_of_admission IS DISTINCT FROM OLD.date_of_admission
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Only administrators may modify student identity, contact, Aadhaar, or admission fields.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_student_immutable_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_student_immutable_fields ON public.students;
CREATE TRIGGER trg_protect_student_immutable_fields
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_student_immutable_fields();

-- ----------------------------------------------------------------------------
-- 2. H-13: Prevent teachers from modifying authoritative/public profile columns directly
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_teacher_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.name IS DISTINCT FROM OLD.name
     OR NEW.designation IS DISTINCT FROM OLD.designation
     OR NEW.qualification IS DISTINCT FROM OLD.qualification
     OR NEW.subject IS DISTINCT FROM OLD.subject
     OR NEW.contact_email IS DISTINCT FROM OLD.contact_email
     OR NEW.contact_phone IS DISTINCT FROM OLD.contact_phone
     OR NEW.joined_year IS DISTINCT FROM OLD.joined_year
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Only administrators may modify teacher identity, designation, or contact credentials.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_teacher_immutable_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_teacher_immutable_fields ON public.teachers;
CREATE TRIGGER trg_protect_teacher_immutable_fields
  BEFORE UPDATE ON public.teachers
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_teacher_immutable_fields();

-- ----------------------------------------------------------------------------
-- 3. H-14: Protect profiles.id, email, role, user_id, is_active, created_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Only administrators may modify profile role, email, or account status.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_profile_immutable_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_profile_immutable_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_immutable_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_immutable_fields();

-- ----------------------------------------------------------------------------
-- 4. H-16: Prevent public inserts on admission_enquiries from forging 014 columns
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS enquiries_insert_public ON public.admission_enquiries;
CREATE POLICY enquiries_insert_public
  ON public.admission_enquiries
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'New'
    AND promoted_student_id IS NULL
    AND admin_notes IS NULL
    AND admission_number IS NULL
    AND admitted_at IS NULL
    AND admitted_by IS NULL
  );

-- ----------------------------------------------------------------------------
-- 5. M-15: Enforce role consistency when linking students.user_id / teachers.user_id
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_student_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT role INTO v_role FROM public.profiles WHERE user_id = NEW.user_id;
  IF v_role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'students.user_id must reference a profile with role = student (got %).', COALESCE(v_role, 'NULL');
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_student_user_role() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_student_user_role ON public.students;
CREATE TRIGGER trg_enforce_student_user_role
  BEFORE INSERT OR UPDATE OF user_id ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_student_user_role();

CREATE OR REPLACE FUNCTION public.enforce_teacher_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT role INTO v_role FROM public.profiles WHERE user_id = NEW.user_id;
  IF v_role IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION 'teachers.user_id must reference a profile with role = teacher (got %).', COALESCE(v_role, 'NULL');
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_teacher_user_role() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_teacher_user_role ON public.teachers;
CREATE TRIGGER trg_enforce_teacher_user_role
  BEFORE INSERT OR UPDATE OF user_id ON public.teachers
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_teacher_user_role();

-- ----------------------------------------------------------------------------
-- 6. M-18: Block DELETE on submitted Self Test attempts
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_submitted_self_test_attempt()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'submitted' THEN
      RAISE EXCEPTION 'Submitted self test attempts are immutable and cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'submitted' THEN
    RAISE EXCEPTION 'Submitted self test attempts are immutable and cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_submitted_self_test_attempt ON public.self_test_attempts;
CREATE TRIGGER trg_protect_submitted_self_test_attempt
  BEFORE UPDATE OR DELETE ON public.self_test_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_submitted_self_test_attempt();

-- ----------------------------------------------------------------------------
-- 7. M-19: Defense-in-depth — revoke unnecessary DML on answer-key table
-- ----------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE, SELECT ON public.self_test_attempt_questions FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. L-6: Revoke default EXECUTE on SECURITY DEFINER trigger functions
-- ----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.protect_notification_immutable_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_create_self_test_for_chapter() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. L-9: High-value missing FK & composite indexes (300 -> 5,000+ students)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_attendance_session_class_sec_date
  ON public.student_attendance(session_id, class_id, section_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student_session_date
  ON public.student_attendance(student_id, session_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_fee_payments_session_status_date
  ON public.fee_payments(session_id, status, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment_type
  ON public.payment_allocations(payment_id, allocation_type);
CREATE INDEX IF NOT EXISTS idx_student_fee_assignments_session
  ON public.student_fee_assignments(session_id);
CREATE INDEX IF NOT EXISTS idx_student_enrollments_class_section
  ON public.student_enrollments(class_id, section_id);
CREATE INDEX IF NOT EXISTS idx_admission_enquiries_status_created
  ON public.admission_enquiries(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_st_attempt_questions_question_id
  ON public.self_test_attempt_questions(question_id);
CREATE INDEX IF NOT EXISTS idx_st_attempt_answers_attempt_q_id
  ON public.self_test_attempt_answers(attempt_question_id);
CREATE INDEX IF NOT EXISTS idx_st_attempts_student_chapter_status
  ON public.self_test_attempts(student_id, chapter_id, status);
CREATE INDEX IF NOT EXISTS idx_st_history_chapter_id
  ON public.self_test_student_question_history(chapter_id);

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
