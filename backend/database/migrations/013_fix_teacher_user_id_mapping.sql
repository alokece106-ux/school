-- ============================================================================
-- JPID PUBLIC SCHOOL — Fix Teacher User ID Mapping & Security Invariant
-- Migration: 013_fix_teacher_user_id_mapping.sql
-- ============================================================================
-- Problem:
-- Teacher Miss Bushra ('12a89adc-80e8-492c-a953-580f3c209739') had user_id
-- accidentally mapped to the administrator's Supabase Auth user_id ('207a931f-9bb0-438b-9d11-d6766b5dd8f6').
-- No independent teacher account exists for rihaansari444@gmail.com.
--
-- Remediation:
-- 1. Unlink the administrator user_id from Miss Bushra's record by setting user_id = NULL.
-- 2. Ensure no teacher record in public.teachers references an administrator's user_id.
-- ============================================================================

-- 1. Unlink any teacher pointing to an admin profile
UPDATE public.teachers
SET user_id = NULL
WHERE user_id IN (
    SELECT user_id FROM public.profiles WHERE role = 'admin'
);

