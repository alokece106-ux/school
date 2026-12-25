-- ============================================================================
-- JPID PUBLIC SCHOOL — Migration 018: Phase 6 Atomic RPCs, Teacher ACL & Scale
-- ============================================================================
-- IMPORTANT: Review carefully before executing in Supabase SQL Editor.
-- Non-destructive & idempotent. Does NOT modify existing passwords, fees,
-- attendance records, or published Self Test versions.
-- Covers: Batch A (C-4), Batch C (H-1/H-15), Batch D (H-9), Batch E (M-6/M-22)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Batch A (C-4): Atomic Fee Payment Transaction RPC
--    Inserts fee_payments + all payment_allocations in ONE ACID transaction.
--    Includes idempotency check by (student_id, transaction_reference),
--    positive-amount checks, and exact numeric equality check.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_fee_payment(
  p_receipt_number text,
  p_student_id uuid,
  p_session_id uuid,
  p_amount numeric,
  p_payment_date date,
  p_payment_mode text,
  p_transaction_reference text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_received_by uuid DEFAULT NULL,
  p_allocations jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing_id uuid;
  v_payment_id uuid;
  v_alloc_sum numeric := 0;
  v_alloc jsonb;
  v_alloc_amount numeric;
  v_alloc_type text;
  v_for_month text;
  v_alloc_notes text;
  v_component_id uuid;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  IF p_receipt_number IS NULL OR char_length(trim(p_receipt_number)) = 0 THEN
    RAISE EXCEPTION 'Receipt number is required.';
  END IF;

  IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'At least one fee allocation is required.';
  END IF;

  -- Idempotency guard on transaction reference
  IF p_transaction_reference IS NOT NULL AND char_length(trim(p_transaction_reference)) > 0 THEN
    SELECT id INTO v_existing_id
      FROM public.fee_payments
     WHERE student_id = p_student_id
       AND transaction_reference = trim(p_transaction_reference)
     LIMIT 1;
    IF v_existing_id IS NOT NULL THEN
      RETURN jsonb_build_object('payment_id', v_existing_id, 'idempotent_replay', true);
    END IF;
  END IF;

  -- Validate every allocation > 0 and exact sum equality
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    v_alloc_amount := COALESCE((v_alloc->>'amount')::numeric, 0);
    IF v_alloc_amount <= 0 THEN
      RAISE EXCEPTION 'Every allocation amount must be greater than zero.';
    END IF;
    v_alloc_sum := v_alloc_sum + v_alloc_amount;
  END LOOP;

  IF round(v_alloc_sum, 2) <> round(p_amount, 2) THEN
    RAISE EXCEPTION 'Allocation sum (%) must exactly equal payment amount (%).', v_alloc_sum, p_amount;
  END IF;

  -- Atomic insert of payment header
  INSERT INTO public.fee_payments (
    receipt_number,
    student_id,
    session_id,
    amount,
    payment_date,
    payment_mode,
    transaction_reference,
    notes,
    received_by,
    status
  )
  VALUES (
    trim(p_receipt_number),
    p_student_id,
    p_session_id,
    round(p_amount, 2),
    p_payment_date,
    p_payment_mode,
    NULLIF(trim(COALESCE(p_transaction_reference, '')), ''),
    p_notes,
    p_received_by,
    'completed'
  )
  RETURNING id INTO v_payment_id;

  -- Atomic insert of all allocations
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    v_alloc_amount := round((v_alloc->>'amount')::numeric, 2);
    v_alloc_type := COALESCE(NULLIF(v_alloc->>'allocation_type', ''), 'fee');
    IF v_alloc_type = 'monthly_fee' THEN
      v_alloc_type := 'fee';
    END IF;
    v_for_month := NULLIF(v_alloc->>'for_month', '');
    v_alloc_notes := NULLIF(v_alloc->>'notes', '');
    v_component_id := NULLIF(v_alloc->>'component_id', '')::uuid;

    INSERT INTO public.payment_allocations (
      payment_id,
      session_id,
      component_id,
      for_month,
      amount,
      allocation_type,
      notes
    )
    VALUES (
      v_payment_id,
      p_session_id,
      v_component_id,
      v_for_month,
      v_alloc_amount,
      v_alloc_type,
      v_alloc_notes
    );
  END LOOP;

  RETURN jsonb_build_object('payment_id', v_payment_id, 'idempotent_replay', false);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_fee_payment(text, uuid, uuid, numeric, date, text, text, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_fee_payment(text, uuid, uuid, numeric, date, text, text, text, uuid, jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Batch E (M-6): Transactional safe_delete_student RPC
--    Locks student row, blocks deletion if ANY fee_payments exist, and removes
--    dependent records atomically (never leaves partially deleted students).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.safe_delete_student(p_student_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_payment_count integer;
  v_attempt_count integer;
BEGIN
  SELECT user_id INTO v_user_id
    FROM public.students
   WHERE id = p_student_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student not found.';
  END IF;

  SELECT COUNT(*) INTO v_payment_count
    FROM public.fee_payments
   WHERE student_id = p_student_id;

  IF v_payment_count > 0 THEN
    RAISE EXCEPTION 'Cannot permanently delete student: % fee payment record(s) exist. Deactivate the student instead to preserve financial audit history.', v_payment_count;
  END IF;

  SELECT COUNT(*) INTO v_attempt_count
    FROM public.self_test_attempts
   WHERE student_id = p_student_id AND status = 'submitted';

  IF v_attempt_count > 0 THEN
    RAISE EXCEPTION 'Cannot permanently delete student: % submitted Self Test attempt(s) exist. Deactivate the student instead.', v_attempt_count;
  END IF;

  -- Clean up non-financial dependent records atomically
  DELETE FROM public.self_test_student_question_history WHERE student_id = p_student_id;
  DELETE FROM public.self_test_attempts WHERE student_id = p_student_id AND status <> 'submitted';
  DELETE FROM public.student_attendance WHERE student_id = p_student_id;
  DELETE FROM public.student_fee_assignments WHERE student_id = p_student_id;
  DELETE FROM public.student_opening_balances WHERE student_id = p_student_id;
  DELETE FROM public.student_enrollments WHERE student_id = p_student_id;

  IF v_user_id IS NOT NULL THEN
    DELETE FROM public.push_subscriptions WHERE user_id = v_user_id;
    DELETE FROM public.notifications WHERE recipient_user_id = v_user_id;
  END IF;

  DELETE FROM public.students WHERE id = p_student_id;

  RETURN jsonb_build_object('deleted', true, 'student_id', p_student_id, 'linked_user_id', v_user_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.safe_delete_student(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.safe_delete_student(uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Batch C (H-1 / H-15): teacher_class_assignments Table (No Fabricated Backfill)
--    Populate real assignments via Admin UI/SQL BEFORE replacing the legacy
--    broad teacher attendance policy so no teacher loses legitimate access.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teacher_class_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.academic_sessions(id) ON DELETE RESTRICT,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  section_id uuid REFERENCES public.sections(id) ON DELETE RESTRICT,
  is_class_teacher boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_teacher_class_assignment UNIQUE NULLS NOT DISTINCT (teacher_id, session_id, class_id, section_id)
);

CREATE INDEX IF NOT EXISTS idx_tca_teacher_session
  ON public.teacher_class_assignments(teacher_id, session_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_tca_class_section
  ON public.teacher_class_assignments(class_id, section_id, session_id);

ALTER TABLE public.teacher_class_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tca_admin_all ON public.teacher_class_assignments;
CREATE POLICY tca_admin_all
  ON public.teacher_class_assignments
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS tca_teacher_select_own ON public.teacher_class_assignments;
CREATE POLICY tca_teacher_select_own
  ON public.teacher_class_assignments
  FOR SELECT
  TO authenticated
  USING (teacher_id = (SELECT public.get_current_teacher_id()));

/*
  OPTIONAL STEP (run ONLY AFTER populating real rows in teacher_class_assignments):

  DROP POLICY IF EXISTS student_attendance_teacher_access ON public.student_attendance;
  CREATE POLICY student_attendance_teacher_select_assigned
    ON public.student_attendance FOR SELECT TO authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.teacher_class_assignments tca
        WHERE tca.teacher_id = (SELECT public.get_current_teacher_id())
          AND tca.is_active = true
          AND tca.session_id = student_attendance.session_id
          AND tca.class_id = student_attendance.class_id
          AND (tca.section_id IS NULL OR tca.section_id = student_attendance.section_id)
      )
    );
*/

-- ----------------------------------------------------------------------------
-- 4. Batch D (H-9): SQL Aggregate RPC for Self Test Admin Analytics
--    Eliminates 1,000-row PostgREST truncation and Node RAM aggregation.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_self_test_admin_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'totalChapters', (SELECT COUNT(*) FROM public.self_test_chapters),
    'publishedTests', (SELECT COUNT(*) FROM public.self_tests WHERE is_published = true),
    'totalCompletedAttempts', (SELECT COUNT(*) FROM public.self_test_attempts WHERE status = 'submitted'),
    'averageScore', COALESCE((SELECT round(AVG(score)::numeric, 2) FROM public.self_test_attempts WHERE status = 'submitted'), 0),
    'highestScore', COALESCE((SELECT MAX(score) FROM public.self_test_attempts WHERE status = 'submitted'), 0)
  );
$$;

REVOKE EXECUTE ON FUNCTION public.get_self_test_admin_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_self_test_admin_stats() TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Batch D / E: Remaining Scale Indexes & Case-Insensitive Uniqueness Check
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read_created
  ON public.notifications(recipient_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_campaigns_target_class
  ON public.notification_campaigns(target_class_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_received_by
  ON public.fee_payments(received_by);
CREATE INDEX IF NOT EXISTS idx_admission_enquiries_admitted_by
  ON public.admission_enquiries(admitted_by);

-- Note: Run this verification query first before enforcing case-insensitive uniqueness:
--   SELECT lower(trim(admission_number)), COUNT(*) FROM public.students GROUP BY 1 HAVING COUNT(*) > 1;
-- If zero rows returned, you may uncomment:
--   CREATE UNIQUE INDEX IF NOT EXISTS uq_students_admission_number_lower ON public.students (lower(trim(admission_number)));

NOTIFY pgrst, 'reload schema';
