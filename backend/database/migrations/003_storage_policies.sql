-- ============================================================================
-- JPID PUBLIC SCHOOL — SUPABASE STORAGE SECURITY & ACCESS POLICIES
-- Migration: 003_storage_policies.sql
-- Description: Establishes private Storage buckets and least-privilege RLS policies
--              on storage.objects for student profile photos and teacher photos.
--
-- BUCKETS CONFIGURED:
-- 1. student-photos (PRIVATE, 5 MB limit, image/jpeg, image/png, image/webp)
-- 2. teacher-photos (PRIVATE, 5 MB limit, image/jpeg, image/png, image/webp)
--
-- ARCHITECTURAL DECISION ON SCHOOL DOCUMENTS:
-- - The documents bucket is NOT created in this migration because current website
--   and admission workflows do not require file/document uploads.
--   Preserving least-privilege: unused storage attack surfaces are omitted.
--
-- SECURITY & SAFETY RULES:
-- - DO NOT execute this file directly without administrative review.
-- - Buckets are strictly PRIVATE (public = false).
-- - Anonymous (anon) users have ZERO access to storage objects.
-- - Students can read/manage ONLY photos inside their own folder: {student_id}/*
-- - Teachers can read/manage ONLY photos inside their own folder: {teacher_id}/*
-- - Administrators have full management rights across all photo buckets.
-- - Path structure enforces UUID folder isolation and strict file extension validation.
-- ============================================================================


-- ============================================================================
-- 1. HELPER FUNCTIONS: TEACHER IDENTITY RESOLUTION
-- ============================================================================

-- Helper Function: Get current teacher_id resolved via auth.uid() -> profiles -> teachers
-- (Complements public.get_current_student_id() created in 002_rls_policies.sql)
CREATE OR REPLACE FUNCTION public.get_current_teacher_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT t.id 
    FROM public.teachers t
    JOIN public.profiles p ON t.user_id = p.user_id
    WHERE p.user_id = (SELECT auth.uid()) 
      AND p.is_active = true 
      AND t.is_active = true 
    LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_current_teacher_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_teacher_id() TO authenticated;


-- ============================================================================
-- 2. BUCKET CREATION (storage.buckets)
-- ============================================================================

-- Create student-photos bucket (Private, max 5MB, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'student-photos',
    'student-photos',
    false,
    5242880, -- 5 MB in bytes
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Create teacher-photos bucket (Private, max 5MB, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'teacher-photos',
    'teacher-photos',
    false,
    5242880, -- 5 MB in bytes
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];


-- ============================================================================
-- 3. POLICIES: student-photos BUCKET
-- Expected path structure: student-photos/{student_id}/profile.jpg
-- ============================================================================

-- 3.1 SELECT: Student reads own photo only; Admin reads all
DROP POLICY IF EXISTS student_photos_select_own ON storage.objects;
CREATE POLICY student_photos_select_own
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        public.get_current_student_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_student_id())::text
    );

DROP POLICY IF EXISTS student_photos_select_admin ON storage.objects;
CREATE POLICY student_photos_select_admin
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        public.is_admin()
    );

-- 3.2 INSERT: Student uploads to own folder only; Admin uploads anywhere
DROP POLICY IF EXISTS student_photos_insert_own ON storage.objects;
CREATE POLICY student_photos_insert_own
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'student-photos' AND
        public.get_current_student_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_student_id())::text AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

DROP POLICY IF EXISTS student_photos_insert_admin ON storage.objects;
CREATE POLICY student_photos_insert_admin
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'student-photos' AND
        public.is_admin() AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

-- 3.3 UPDATE: Student updates own photo only; Admin updates all
DROP POLICY IF EXISTS student_photos_update_own ON storage.objects;
CREATE POLICY student_photos_update_own
    ON storage.objects FOR UPDATE TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        public.get_current_student_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_student_id())::text
    )
    WITH CHECK (
        bucket_id = 'student-photos' AND
        public.get_current_student_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_student_id())::text AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

DROP POLICY IF EXISTS student_photos_update_admin ON storage.objects;
CREATE POLICY student_photos_update_admin
    ON storage.objects FOR UPDATE TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        public.is_admin()
    )
    WITH CHECK (
        bucket_id = 'student-photos' AND
        public.is_admin() AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

-- 3.4 DELETE: Student deletes own photo only; Admin deletes all
DROP POLICY IF EXISTS student_photos_delete_own ON storage.objects;
CREATE POLICY student_photos_delete_own
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        public.get_current_student_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_student_id())::text
    );

DROP POLICY IF EXISTS student_photos_delete_admin ON storage.objects;
CREATE POLICY student_photos_delete_admin
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'student-photos' AND
        public.is_admin()
    );


-- ============================================================================
-- 4. POLICIES: teacher-photos BUCKET
-- Expected path structure: teacher-photos/{teacher_id}/profile.jpg
-- ============================================================================

-- 4.1 SELECT: Teacher reads own photo only; Admin reads all
DROP POLICY IF EXISTS teacher_photos_select_own ON storage.objects;
CREATE POLICY teacher_photos_select_own
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'teacher-photos' AND
        public.get_current_teacher_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_teacher_id())::text
    );

DROP POLICY IF EXISTS teacher_photos_select_admin ON storage.objects;
CREATE POLICY teacher_photos_select_admin
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'teacher-photos' AND
        public.is_admin()
    );

-- 4.2 INSERT: Teacher uploads to own folder only; Admin uploads anywhere
DROP POLICY IF EXISTS teacher_photos_insert_own ON storage.objects;
CREATE POLICY teacher_photos_insert_own
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'teacher-photos' AND
        public.get_current_teacher_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_teacher_id())::text AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

DROP POLICY IF EXISTS teacher_photos_insert_admin ON storage.objects;
CREATE POLICY teacher_photos_insert_admin
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'teacher-photos' AND
        public.is_admin() AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

-- 4.3 UPDATE: Teacher updates own photo only; Admin updates all
DROP POLICY IF EXISTS teacher_photos_update_own ON storage.objects;
CREATE POLICY teacher_photos_update_own
    ON storage.objects FOR UPDATE TO authenticated
    USING (
        bucket_id = 'teacher-photos' AND
        public.get_current_teacher_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_teacher_id())::text
    )
    WITH CHECK (
        bucket_id = 'teacher-photos' AND
        public.get_current_teacher_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_teacher_id())::text AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

DROP POLICY IF EXISTS teacher_photos_update_admin ON storage.objects;
CREATE POLICY teacher_photos_update_admin
    ON storage.objects FOR UPDATE TO authenticated
    USING (
        bucket_id = 'teacher-photos' AND
        public.is_admin()
    )
    WITH CHECK (
        bucket_id = 'teacher-photos' AND
        public.is_admin() AND
        name ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$'
    );

-- 4.4 DELETE: Teacher deletes own photo only; Admin deletes all
DROP POLICY IF EXISTS teacher_photos_delete_own ON storage.objects;
CREATE POLICY teacher_photos_delete_own
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'teacher-photos' AND
        public.get_current_teacher_id() IS NOT NULL AND
        split_part(name, '/', 1) = (public.get_current_teacher_id())::text
    );

DROP POLICY IF EXISTS teacher_photos_delete_admin ON storage.objects;
CREATE POLICY teacher_photos_delete_admin
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'teacher-photos' AND
        public.is_admin()
    );
