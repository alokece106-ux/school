-- ============================================================================
-- JPID PUBLIC SCHOOL — STUDENT PROFILE PHOTO RLS & STORAGE ACCESS
-- Migration: 010_student_profile_photo_rls.sql
-- Description: 
--   1. Adds least-privilege RLS update policy on public.students allowing
--      authenticated students to update their own profile_photo_path.
--   2. Updates storage.objects RLS policies on student-photos bucket to
--      accept both student table ID and auth user ID folder isolation paths,
--      preventing "new row violates row-level security policy" errors.
--
-- INVARIANTS ENFORCED:
-- - Students can upload/read/update/delete ONLY in their own isolated folder.
-- - Other fields in public.students (user_id, admission_number, is_active)
--   remain immutable by the student.
-- - Non-image files and files larger than 5 MB remain strictly blocked.
-- ============================================================================

-- ============================================================================
-- 1. PUBLIC.STUDENTS TABLE RLS UPDATE POLICY
-- ============================================================================

DROP POLICY IF EXISTS students_update_own_photo ON public.students;
CREATE POLICY students_update_own_photo
    ON public.students FOR UPDATE TO authenticated
    USING (
        id = public.get_current_student_id()
    )
    WITH CHECK (
        id = public.get_current_student_id() AND
        user_id = (SELECT s.user_id FROM public.students s WHERE s.id = public.get_current_student_id()) AND
        admission_number = (SELECT s.admission_number FROM public.students s WHERE s.id = public.get_current_student_id()) AND
        admission_id = (SELECT s.admission_id FROM public.students s WHERE s.id = public.get_current_student_id()) AND
        is_active = (SELECT s.is_active FROM public.students s WHERE s.id = public.get_current_student_id())
    );

-- ============================================================================
-- 2. STORAGE.OBJECTS RLS POLICIES FOR student-photos BUCKET
-- ============================================================================

-- 2.1 SELECT: Student reads own photo only
DROP POLICY IF EXISTS student_photos_select_own ON storage.objects;
CREATE POLICY student_photos_select_own
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        (
            (public.get_current_student_id() IS NOT NULL AND split_part(name, '/', 1) = (public.get_current_student_id())::text)
            OR
            (split_part(name, '/', 1) = (SELECT auth.uid())::text AND public.is_student())
        )
    );

-- 2.2 INSERT: Student uploads to own folder only
DROP POLICY IF EXISTS student_photos_insert_own ON storage.objects;
CREATE POLICY student_photos_insert_own
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'student-photos' AND
        (
            (public.get_current_student_id() IS NOT NULL AND split_part(name, '/', 1) = (public.get_current_student_id())::text)
            OR
            (split_part(name, '/', 1) = (SELECT auth.uid())::text AND public.is_student())
        ) AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

-- 2.3 UPDATE: Student updates own photo only
DROP POLICY IF EXISTS student_photos_update_own ON storage.objects;
CREATE POLICY student_photos_update_own
    ON storage.objects FOR UPDATE TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        (
            (public.get_current_student_id() IS NOT NULL AND split_part(name, '/', 1) = (public.get_current_student_id())::text)
            OR
            (split_part(name, '/', 1) = (SELECT auth.uid())::text AND public.is_student())
        )
    )
    WITH CHECK (
        bucket_id = 'student-photos' AND
        (
            (public.get_current_student_id() IS NOT NULL AND split_part(name, '/', 1) = (public.get_current_student_id())::text)
            OR
            (split_part(name, '/', 1) = (SELECT auth.uid())::text AND public.is_student())
        ) AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

-- 2.4 DELETE: Student deletes own photo only
DROP POLICY IF EXISTS student_photos_delete_own ON storage.objects;
CREATE POLICY student_photos_delete_own
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        (
            (public.get_current_student_id() IS NOT NULL AND split_part(name, '/', 1) = (public.get_current_student_id())::text)
            OR
            (split_part(name, '/', 1) = (SELECT auth.uid())::text AND public.is_student())
        )
    );
