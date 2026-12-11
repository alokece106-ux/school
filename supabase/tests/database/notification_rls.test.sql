-- ============================================================================
-- JPID PUBLIC SCHOOL — NOTIFICATION SYSTEM RLS pgTAP TEST SUITE
-- File: supabase/tests/database/notification_rls.test.sql
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(14);

-- ----------------------------------------------------------------------------
-- 0. FIXTURES
-- ----------------------------------------------------------------------------
INSERT INTO auth.users (id, email)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'student1@school.test'),
    ('22222222-2222-2222-2222-222222222222', 'student2@school.test'),
    ('33333333-3333-3333-3333-333333333333', 'teacher1@school.test'),
    ('44444444-4444-4444-4444-444444444444', 'admin1@school.test')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (user_id, role, display_name, email)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'student', 'Student One', 'student1@school.test'),
    ('22222222-2222-2222-2222-222222222222', 'student', 'Student Two', 'student2@school.test'),
    ('33333333-3333-3333-3333-333333333333', 'teacher', 'Teacher One', 'teacher1@school.test'),
    ('44444444-4444-4444-4444-444444444444', 'admin', 'Admin One', 'admin1@school.test')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.notifications (id, recipient_user_id, recipient_role, title, message, category)
VALUES
    ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'student', 'Fee Receipt', 'Student 1 fee paid', 'fees'),
    ('aaaaaaaa-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'student', 'Absent Notice', 'Student 2 absent', 'attendance'),
    ('aaaaaaaa-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333', 'teacher', 'Staff Meeting', 'Meeting at 2 PM', 'administrative')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.push_subscriptions (id, user_id, endpoint, p256dh, auth, platform)
VALUES
    ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'https://push.test/sub1', 'key1', 'auth1', 'desktop'),
    ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'https://push.test/sub2', 'key2', 'auth2', 'android')
ON CONFLICT (endpoint) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 1. ANON ACCESS DENIED
-- ----------------------------------------------------------------------------
SET ROLE anon;
SET request.jwt.claims TO '{"role": "anon"}';

SELECT is_empty('SELECT * FROM public.notifications', 'TEST 1A: Anon cannot read notifications');
SELECT is_empty('SELECT * FROM public.push_subscriptions', 'TEST 1B: Anon cannot read push_subscriptions');
SELECT is_empty('SELECT * FROM public.notification_preferences', 'TEST 1C: Anon cannot read notification_preferences');

-- ----------------------------------------------------------------------------
-- 2. STUDENT 1 ISOLATION & ANTI-SPOOFING
-- ----------------------------------------------------------------------------
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

SELECT results_eq(
    'SELECT id FROM public.notifications',
    ARRAY['aaaaaaaa-0000-0000-0000-000000000001'::uuid],
    'TEST 2A: Student 1 can only read their own notifications'
);

SELECT is_empty(
    'SELECT * FROM public.notifications WHERE recipient_user_id = ''22222222-2222-2222-2222-222222222222''',
    'TEST 2B: Student 1 cannot read Student 2 notifications'
);

-- Student 1 CANNOT insert notifications for Student 2
SELECT throws_ok(
    $$ INSERT INTO public.notifications (recipient_user_id, recipient_role, title, message, category)
       VALUES ('22222222-2222-2222-2222-222222222222', 'student', 'Spoof', 'Fake msg', 'announcements') $$,
    '42501',
    NULL,
    'TEST 2C: Student 1 cannot insert notifications for other students'
);

-- Student 1 CANNOT alter notification title/message when marking read
SELECT throws_ok(
    $$ UPDATE public.notifications SET title = 'Hacked Title' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
    '42501',
    NULL,
    'TEST 2D: Student 1 cannot tamper with immutable notification content'
);

-- Student 1 CAN mark own notification read
SELECT lives_ok(
    $$ UPDATE public.notifications SET is_read = true WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
    'TEST 2E: Student 1 can mark their own notification as read'
);

-- Student 1 can ONLY see their own push subscriptions
SELECT results_eq(
    'SELECT id FROM public.push_subscriptions',
    ARRAY['bbbbbbbb-0000-0000-0000-000000000001'::uuid],
    'TEST 2F: Student 1 can only access their own push subscriptions'
);

-- Student 1 cannot access notification_campaigns
SELECT is_empty('SELECT * FROM public.notification_campaigns', 'TEST 2G: Student 1 cannot read admin campaigns');

-- ----------------------------------------------------------------------------
-- 3. TEACHER ISOLATION
-- ----------------------------------------------------------------------------
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

SELECT results_eq(
    'SELECT id FROM public.notifications',
    ARRAY['aaaaaaaa-0000-0000-0000-000000000003'::uuid],
    'TEST 3A: Teacher can only read notifications intended for them'
);

SELECT is_empty('SELECT * FROM public.push_subscriptions', 'TEST 3B: Teacher cannot read student push subscriptions');

-- ----------------------------------------------------------------------------
-- 4. ADMIN MANAGEMENT ACCESS
-- ----------------------------------------------------------------------------
SET ROLE authenticated;
SET request.jwt.claims TO '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}';

SELECT results_eq(
    'SELECT count(*)::integer FROM public.notifications',
    ARRAY[3],
    'TEST 4A: Admin can read all notifications for management'
);

SELECT lives_ok(
    $$ INSERT INTO public.notification_campaigns (title, message, category, target_type, status)
       VALUES ('Exam Schedule', 'Mid-term timetable released.', 'examinations', 'all_students', 'sent') $$,
    'TEST 4B: Admin can insert notification campaigns'
);

SELECT * FROM finish();
ROLLBACK;
