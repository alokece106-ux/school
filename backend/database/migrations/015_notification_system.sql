-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 015: COMPLETE NOTIFICATION SYSTEM
-- ============================================================================
-- Description:
--   Creates tables, constraints, indexes, triggers, Realtime publication, and
--   least-privilege Row-Level Security (RLS) policies for:
--   1. notification_campaigns  (Admin broadcast, scheduling & delivery telemetry)
--   2. notifications           (Per-recipient in-app & push notification ledger)
--   3. push_subscriptions      (Multi-device Web Push API endpoints & keys)
--   4. notification_preferences(User-level category & channel preferences)
--
-- Security Invariants:
--   - Anon users have ZERO access to any notification table.
--   - Students & Teachers can ONLY read/update/delete their own notifications,
--     manage their own push_subscriptions, and manage their own preferences.
--   - Students & Teachers CANNOT insert notifications directly or target others.
--   - Admins have authorized management access via public.is_admin() and backend APIs.
--   - Duplicate event prevention enforced via unique partial index on
--     (recipient_user_id, event_key).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLE: notification_campaigns (Admin broadcasts & scheduled dispatches)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_campaigns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL CHECK (char_length(trim(title)) > 0),
    message text NOT NULL CHECK (char_length(trim(message)) > 0),
    category text NOT NULL CHECK (
        category IN (
            'announcements',
            'fees',
            'attendance',
            'examinations',
            'academics',
            'events',
            'administrative',
            'complaints',
            'admissions',
            'security',
            'system'
        )
    ),
    target_type text NOT NULL CHECK (
        target_type IN (
            'all_students',
            'all_teachers',
            'all_admins',
            'class',
            'student',
            'teacher',
            'admin',
            'all'
        )
    ),
    target_class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
    target_section_id uuid REFERENCES public.sections(id) ON DELETE SET NULL,
    target_user_id uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    redirect_url text,
    priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
    status text NOT NULL DEFAULT 'sent' CHECK (
        status IN ('draft', 'scheduled', 'processing', 'sent', 'failed', 'cancelled', 'archived')
    ),
    scheduled_for timestamptz,
    sent_at timestamptz,
    total_recipients integer NOT NULL DEFAULT 0,
    in_app_created_count integer NOT NULL DEFAULT 0,
    push_attempted_count integer NOT NULL DEFAULT 0,
    push_sent_count integer NOT NULL DEFAULT 0,
    push_failed_count integer NOT NULL DEFAULT 0,
    created_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
    is_archived boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_campaigns_status_sched
    ON public.notification_campaigns(status, scheduled_for)
    WHERE status = 'scheduled';

CREATE INDEX IF NOT EXISTS idx_notification_campaigns_created_at
    ON public.notification_campaigns(created_at DESC);

DROP TRIGGER IF EXISTS trg_notification_campaigns_updated_at ON public.notification_campaigns;
CREATE TRIGGER trg_notification_campaigns_updated_at
    BEFORE UPDATE ON public.notification_campaigns
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE public.notification_campaigns IS 'Administrative manual and scheduled notification campaigns with delivery metrics.';


-- ----------------------------------------------------------------------------
-- 2. TABLE: notifications (Per-recipient notifications)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid REFERENCES public.notification_campaigns(id) ON DELETE SET NULL,
    recipient_user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
    recipient_role text NOT NULL CHECK (recipient_role IN ('student', 'teacher', 'admin')),
    title text NOT NULL CHECK (char_length(trim(title)) > 0),
    message text NOT NULL CHECK (char_length(trim(message)) > 0),
    category text NOT NULL CHECK (
        category IN (
            'announcements',
            'fees',
            'attendance',
            'examinations',
            'academics',
            'events',
            'administrative',
            'complaints',
            'admissions',
            'security',
            'system'
        )
    ),
    redirect_url text,
    target_type text NOT NULL DEFAULT 'individual' CHECK (
        target_type IN ('individual', 'all_students', 'all_teachers', 'all_admins', 'class', 'all')
    ),
    target_class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
    event_key text,
    priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
    is_read boolean NOT NULL DEFAULT false,
    read_at timestamptz,
    is_archived boolean NOT NULL DEFAULT false,
    push_status text NOT NULL DEFAULT 'pending' CHECK (
        push_status IN ('pending', 'sent', 'skipped', 'failed', 'no_subscription')
    ),
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Deduplication guarantee: prevents identical event from creating duplicate notifications for the same recipient
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_unique_recipient_event
    ON public.notifications(recipient_user_id, event_key)
    WHERE event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_feed
    ON public.notifications(recipient_user_id, is_archived, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
    ON public.notifications(recipient_user_id, is_read)
    WHERE is_read = false AND is_archived = false;

CREATE INDEX IF NOT EXISTS idx_notifications_category
    ON public.notifications(category);

CREATE INDEX IF NOT EXISTS idx_notifications_campaign_id
    ON public.notifications(campaign_id);

DROP TRIGGER IF EXISTS trg_notifications_updated_at ON public.notifications;
CREATE TRIGGER trg_notifications_updated_at
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Integrity trigger: prevent non-admin authenticated users from tampering with immutable notification fields.
-- Ordinary recipients may ONLY update: is_read, read_at, is_archived, updated_at.
CREATE OR REPLACE FUNCTION public.protect_notification_immutable_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF current_setting('role', true) IN ('service_role', 'postgres') OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
       OR NEW.recipient_user_id IS DISTINCT FROM OLD.recipient_user_id
       OR NEW.recipient_role IS DISTINCT FROM OLD.recipient_role
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.category IS DISTINCT FROM OLD.category
       OR NEW.redirect_url IS DISTINCT FROM OLD.redirect_url
       OR NEW.target_type IS DISTINCT FROM OLD.target_type
       OR NEW.target_class_id IS DISTINCT FROM OLD.target_class_id
       OR NEW.event_key IS DISTINCT FROM OLD.event_key
       OR NEW.priority IS DISTINCT FROM OLD.priority
       OR NEW.push_status IS DISTINCT FROM OLD.push_status
       OR NEW.metadata IS DISTINCT FROM OLD.metadata
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION 'Forbidden: Recipients may only update is_read, read_at, is_archived, and updated_at.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_notification_immutable_fields ON public.notifications;
CREATE TRIGGER trg_protect_notification_immutable_fields
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_notification_immutable_fields();

COMMENT ON TABLE public.notifications IS 'In-app and push notification records per user recipient.';


-- ----------------------------------------------------------------------------
-- 3. TABLE: push_subscriptions (Multi-device Web Push subscriptions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
    endpoint text NOT NULL UNIQUE,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_agent text,
    device_label text,
    platform text NOT NULL DEFAULT 'unknown',
    is_active boolean NOT NULL DEFAULT true,
    failure_count integer NOT NULL DEFAULT 0,
    last_error text,
    last_used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_active
    ON public.push_subscriptions(user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active
    ON public.push_subscriptions(is_active)
    WHERE is_active = true;

DROP TRIGGER IF EXISTS trg_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER trg_push_subscriptions_updated_at
    BEFORE UPDATE ON public.push_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE public.push_subscriptions IS 'Web Push API device subscriptions mapped to authenticated users (supports multiple devices per user).';


-- ----------------------------------------------------------------------------
-- 4. TABLE: notification_preferences (Category & channel preferences)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_preferences (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(user_id) ON DELETE CASCADE,
    push_enabled boolean NOT NULL DEFAULT true,
    category_preferences jsonb NOT NULL DEFAULT '{
        "announcements": true,
        "fees": true,
        "attendance": true,
        "examinations": true,
        "academics": true,
        "events": true,
        "administrative": true,
        "complaints": true,
        "admissions": true,
        "security": true,
        "system": true
    }'::jsonb,
    prompt_dismissed_at timestamptz,
    prompt_dismissed_count integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_user_id
    ON public.notification_preferences(user_id);

DROP TRIGGER IF EXISTS trg_notification_preferences_updated_at ON public.notification_preferences;
CREATE TRIGGER trg_notification_preferences_updated_at
    BEFORE UPDATE ON public.notification_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE public.notification_preferences IS 'Per-user category toggles and Web Push enablement preferences.';


-- ----------------------------------------------------------------------------
-- 5. SUPABASE REALTIME ENABLEMENT
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
END $$;


-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) & LEAST-PRIVILEGE GRANTS
-- ----------------------------------------------------------------------------

ALTER TABLE public.notification_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- Strip default access
REVOKE ALL ON public.notification_campaigns FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.push_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.notification_preferences FROM PUBLIC, anon, authenticated;

-- Authenticated baseline grants (enforced further by RLS policies below)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_campaigns TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_preferences TO authenticated;

-- Service role unrestricted access
GRANT ALL ON public.notification_campaigns TO service_role;
GRANT ALL ON public.notifications TO service_role;
GRANT ALL ON public.push_subscriptions TO service_role;
GRANT ALL ON public.notification_preferences TO service_role;

-- Policy Set 1: notification_campaigns (Admin only)
DROP POLICY IF EXISTS notification_campaigns_admin_all ON public.notification_campaigns;
CREATE POLICY notification_campaigns_admin_all
    ON public.notification_campaigns
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policy Set 2: notifications (Recipient read/mark-read/delete + Admin full management)
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (recipient_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_select_admin ON public.notifications;
CREATE POLICY notifications_select_admin
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS notifications_insert_admin ON public.notifications;
CREATE POLICY notifications_insert_admin
    ON public.notifications
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (recipient_user_id = (SELECT auth.uid()))
    WITH CHECK (recipient_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_update_admin ON public.notifications;
CREATE POLICY notifications_update_admin
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;
CREATE POLICY notifications_delete_own
    ON public.notifications
    FOR DELETE
    TO authenticated
    USING (recipient_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_delete_admin ON public.notifications;
CREATE POLICY notifications_delete_admin
    ON public.notifications
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- Policy Set 3: push_subscriptions (Strictly owner-only via auth.uid())
DROP POLICY IF EXISTS push_subscriptions_select_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_select_own
    ON public.push_subscriptions
    FOR SELECT
    TO authenticated
    USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS push_subscriptions_insert_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_insert_own
    ON public.push_subscriptions
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS push_subscriptions_update_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_update_own
    ON public.push_subscriptions
    FOR UPDATE
    TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS push_subscriptions_delete_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_delete_own
    ON public.push_subscriptions
    FOR DELETE
    TO authenticated
    USING (user_id = (SELECT auth.uid()));

-- Policy Set 4: notification_preferences (Strictly owner-only via auth.uid())
DROP POLICY IF EXISTS notification_preferences_select_own ON public.notification_preferences;
CREATE POLICY notification_preferences_select_own
    ON public.notification_preferences
    FOR SELECT
    TO authenticated
    USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notification_preferences_insert_own ON public.notification_preferences;
CREATE POLICY notification_preferences_insert_own
    ON public.notification_preferences
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notification_preferences_update_own ON public.notification_preferences;
CREATE POLICY notification_preferences_update_own
    ON public.notification_preferences
    FOR UPDATE
    TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));
