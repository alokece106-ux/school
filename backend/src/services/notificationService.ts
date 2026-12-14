// ============================================
// JPID PUBLIC SCHOOL — Core Notification Service
// ============================================
// Orchestrates in-app notifications, Web Push delivery,
// user preferences, campaign scheduling, deduplication,
// and automatic school workflow notifications.
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { PushService, buildPrivacySafePushPayload } from './pushService.js';
import {
  ALL_NOTIFICATION_CATEGORIES,
  DEFAULT_CATEGORY_PREFERENCES,
  MANDATORY_NOTIFICATION_CATEGORIES,
  type AdminNotificationStats,
  type CampaignStatus,
  type DispatchNotificationInput,
  type NotificationCampaignRecord,
  type NotificationCategory,
  type NotificationPreferences,
  type NotificationPriority,
  type NotificationPushStatus,
  type NotificationRecord,
  type NotificationTargetType,
  type UserRole,
} from '../types/notificationTypes.js';

interface ResolvedRecipient {
  userId: string;
  role: UserRole;
  displayName: string;
}

// Offline/test in-memory stores (used ONLY when !isSupabaseConfigured or NOTIFICATION_OFFLINE_TEST=true)
const isDbEnabled = () => isSupabaseConfigured && process.env.NOTIFICATION_OFFLINE_TEST !== 'true';
const testNotifications: NotificationRecord[] = [];
const testCampaigns: NotificationCampaignRecord[] = [];
const testPreferences = new Map<string, NotificationPreferences>();
const testMockProfiles = new Map<string, ResolvedRecipient>([
  ['dev-admin', { userId: 'dev-admin', role: 'admin', displayName: 'School Administrator' }],
  ['dev-teacher', { userId: 'dev-teacher', role: 'teacher', displayName: 'School Teacher' }],
  ['dev-student', { userId: 'dev-student', role: 'student', displayName: 'Student User' }],
]);

let lastScheduledCheckMs = 0;

function normalizeCategoryPreferences(raw: any): Record<NotificationCategory, boolean> {
  const merged: Record<NotificationCategory, boolean> = { ...DEFAULT_CATEGORY_PREFERENCES };
  if (raw && typeof raw === 'object') {
    for (const cat of ALL_NOTIFICATION_CATEGORIES) {
      if (typeof raw[cat] === 'boolean') {
        merged[cat] = MANDATORY_NOTIFICATION_CATEGORIES.has(cat) ? true : raw[cat];
      }
    }
  }
  return merged;
}

function mapNotificationRow(row: any): NotificationRecord {
  return {
    id: row.id,
    campaignId: row.campaign_id || null,
    recipientUserId: row.recipient_user_id,
    recipientRole: row.recipient_role,
    title: row.title,
    message: row.message,
    category: row.category,
    redirectUrl: row.redirect_url || null,
    targetType: row.target_type || 'individual',
    targetClassId: row.target_class_id || null,
    eventKey: row.event_key || null,
    priority: row.priority || 'normal',
    isRead: Boolean(row.is_read),
    readAt: row.read_at || null,
    isArchived: Boolean(row.is_archived),
    pushStatus: row.push_status || 'pending',
    metadata: row.metadata || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCampaignRow(row: any): NotificationCampaignRecord {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    category: row.category,
    targetType: row.target_type,
    targetClassId: row.target_class_id || null,
    targetClassName: row.classes?.name || null,
    targetSectionId: row.target_section_id || null,
    targetUserId: row.target_user_id || null,
    targetUserName: row.profiles?.display_name || null,
    redirectUrl: row.redirect_url || null,
    priority: row.priority || 'normal',
    status: row.status,
    scheduledFor: row.scheduled_for || null,
    sentAt: row.sent_at || null,
    totalRecipients: Number(row.total_recipients || 0),
    inAppCreatedCount: Number(row.in_app_created_count || 0),
    pushAttemptedCount: Number(row.push_attempted_count || 0),
    pushSentCount: Number(row.push_sent_count || 0),
    pushFailedCount: Number(row.push_failed_count || 0),
    createdBy: row.created_by || null,
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sanitizeRedirectUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  // Allow safe internal routes only to prevent open-redirect phishing
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 300);
  }
  return null;
}

export class NotificationService {
  /**
   * Resolves concrete active recipient profiles based on target specification.
   * Accepts user_ids as well as student.id / teacher.id for individual targets.
   */
  static async resolveRecipients(input: {
    targetType: NotificationTargetType;
    recipientUserIds?: string[];
    targetClassId?: string;
    targetSectionId?: string;
  }): Promise<ResolvedRecipient[]> {
    const { targetType, recipientUserIds, targetClassId, targetSectionId } = input;

    if (!isDbEnabled()) {
      const profiles = Array.from(testMockProfiles.values());
      if (targetType === 'all') return profiles;
      if (targetType === 'all_students') return profiles.filter((p) => p.role === 'student');
      if (targetType === 'all_teachers') return profiles.filter((p) => p.role === 'teacher');
      if (targetType === 'all_admins') return profiles.filter((p) => p.role === 'admin');
      if (targetType === 'class') return profiles.filter((p) => p.role === 'student');
      if (recipientUserIds?.length) {
        return profiles.filter((p) => recipientUserIds.includes(p.userId));
      }
      return [];
    }

    const recipientsMap = new Map<string, ResolvedRecipient>();

    if (
      targetType === 'all' ||
      targetType === 'all_students' ||
      targetType === 'all_teachers' ||
      targetType === 'all_admins'
    ) {
      let query = supabase
        .from('profiles')
        .select('user_id, role, display_name')
        .eq('is_active', true)
        .limit(5000);

      if (targetType === 'all_students') query = query.eq('role', 'student');
      if (targetType === 'all_teachers') query = query.eq('role', 'teacher');
      if (targetType === 'all_admins') query = query.eq('role', 'admin');

      const { data, error } = await query;
      if (error) {
        console.error('[NotificationService.resolveRecipients] profiles query error:', error.message);
      } else if (Array.isArray(data)) {
        for (const p of data) {
          if (p.user_id && (p.role === 'student' || p.role === 'teacher' || p.role === 'admin')) {
            recipientsMap.set(p.user_id, {
              userId: p.user_id,
              role: p.role,
              displayName: p.display_name || 'User',
            });
          }
        }
      }
      return Array.from(recipientsMap.values());
    }

    if (targetType === 'class' && targetClassId) {
      // Find active enrolled students in the class (and optional section) for current session
      const { data: currentSession } = await supabase
        .from('academic_sessions')
        .select('id')
        .eq('is_current', true)
        .maybeSingle();

      let enrollQuery = supabase
        .from('student_enrollments')
        .select(`
          student_id,
          students!inner (
            id,
            user_id,
            full_name,
            is_active
          )
        `)
        .eq('class_id', targetClassId)
        .eq('enrollment_status', 'active');

      if (currentSession?.id) {
        enrollQuery = enrollQuery.eq('session_id', currentSession.id);
      }
      if (targetSectionId) {
        enrollQuery = enrollQuery.eq('section_id', targetSectionId);
      }

      const { data: enrollments, error: enrollErr } = await enrollQuery.limit(5000);
      if (enrollErr) {
        console.error('[NotificationService.resolveRecipients] enrollments query error:', enrollErr.message);
      } else if (Array.isArray(enrollments)) {
        const userIds: string[] = [];
        for (const row of enrollments as any[]) {
          const st = Array.isArray(row.students) ? row.students[0] : row.students;
          if (st?.is_active !== false && st?.user_id) {
            userIds.push(st.user_id);
          }
        }

        for (let i = 0; i < userIds.length; i += 80) {
          const chunk = userIds.slice(i, i + 80);
          const { data: activeProfiles, error: profErr } = await supabase
            .from('profiles')
            .select('user_id, role, display_name')
            .in('user_id', chunk)
            .eq('is_active', true);

          if (profErr) {
            console.error('[NotificationService.resolveRecipients] class profiles error:', profErr.message);
          } else if (Array.isArray(activeProfiles)) {
            for (const p of activeProfiles) {
              recipientsMap.set(p.user_id, {
                userId: p.user_id,
                role: (p.role as UserRole) || 'student',
                displayName: p.display_name || 'Student',
              });
            }
          }
        }
      }
      return Array.from(recipientsMap.values());
    }

    // Individual / student / teacher / admin targets
    const candidateIds = (recipientUserIds || []).map((id) => id?.trim()).filter(Boolean) as string[];
    if (candidateIds.length === 0) return [];

    // Step 1: direct match in profiles.user_id
    const { data: directProfiles } = await supabase
      .from('profiles')
      .select('user_id, role, display_name')
      .in('user_id', candidateIds)
      .eq('is_active', true);

    const matchedIds = new Set<string>();
    if (Array.isArray(directProfiles)) {
      for (const p of directProfiles) {
        matchedIds.add(p.user_id);
        recipientsMap.set(p.user_id, {
          userId: p.user_id,
          role: p.role as UserRole,
          displayName: p.display_name || 'User',
        });
      }
    }

    // Step 2: check unmatched IDs against students.id or teachers.id
    const remainingIds = candidateIds.filter((id) => !matchedIds.has(id));
    if (remainingIds.length > 0) {
      const resolvedUserIds: string[] = [];

      if (targetType !== 'teacher' && targetType !== 'admin') {
        const { data: studentRows } = await supabase
          .from('students')
          .select('user_id')
          .in('id', remainingIds)
          .eq('is_active', true);

        if (Array.isArray(studentRows)) {
          for (const s of studentRows) {
            if (s.user_id) resolvedUserIds.push(s.user_id);
          }
        }
      }

      if (targetType !== 'student' && targetType !== 'admin') {
        const { data: teacherRows } = await supabase
          .from('teachers')
          .select('user_id')
          .in('id', remainingIds)
          .eq('is_active', true);

        if (Array.isArray(teacherRows)) {
          for (const t of teacherRows) {
            if (t.user_id) resolvedUserIds.push(t.user_id);
          }
        }
      }

      if (resolvedUserIds.length > 0) {
        const { data: mappedProfiles } = await supabase
          .from('profiles')
          .select('user_id, role, display_name')
          .in('user_id', resolvedUserIds)
          .eq('is_active', true);

        if (Array.isArray(mappedProfiles)) {
          for (const p of mappedProfiles) {
            recipientsMap.set(p.user_id, {
              userId: p.user_id,
              role: p.role as UserRole,
              displayName: p.display_name || 'User',
            });
          }
        }
      }
    }

    return Array.from(recipientsMap.values());
  }

  /**
   * Dispatches (or schedules) a notification to individual or bulk recipients.
   * Creates campaign telemetry when initiated as a broadcast/admin campaign,
   * writes deduplicated in-app notification rows, and delivers Web Push payloads.
   */
  static async dispatchNotification(
    input: DispatchNotificationInput,
    options?: { createCampaignRecord?: boolean; existingCampaignId?: string }
  ): Promise<{
    success: boolean;
    scheduled?: boolean;
    campaignId?: string | null;
    totalRecipients: number;
    inAppCreated: number;
    pushAttempted: number;
    pushSent: number;
    pushFailed: number;
    duplicateSkipped: number;
    error?: string;
  }> {
    const cleanTitle = (input.title || '').trim();
    const cleanMessage = (input.message || '').trim();
    const cleanRedirect = sanitizeRedirectUrl(input.redirectUrl);
    const priority: NotificationPriority = input.priority || 'normal';

    if (!cleanTitle || !cleanMessage) {
      return {
        success: false,
        totalRecipients: 0,
        inAppCreated: 0,
        pushAttempted: 0,
        pushSent: 0,
        pushFailed: 0,
        duplicateSkipped: 0,
        error: 'Notification title and message are required.',
      };
    }

    if (!ALL_NOTIFICATION_CATEGORIES.includes(input.category)) {
      return {
        success: false,
        totalRecipients: 0,
        inAppCreated: 0,
        pushAttempted: 0,
        pushSent: 0,
        pushFailed: 0,
        duplicateSkipped: 0,
        error: `Unsupported notification category: ${input.category}`,
      };
    }

    // Handle scheduled future delivery
    if (input.scheduledFor && !options?.existingCampaignId) {
      const scheduledDate = new Date(input.scheduledFor);
      if (isNaN(scheduledDate.getTime())) {
        return {
          success: false,
          totalRecipients: 0,
          inAppCreated: 0,
          pushAttempted: 0,
          pushSent: 0,
          pushFailed: 0,
          duplicateSkipped: 0,
          error: 'Invalid scheduledFor date/time format.',
        };
      }

      if (scheduledDate.getTime() > Date.now() + 5000) {
        const campaignId = await this.createCampaignRow({
          title: cleanTitle,
          message: cleanMessage,
          category: input.category,
          targetType: input.targetType,
          targetClassId: input.targetClassId || null,
          targetSectionId: input.targetSectionId || null,
          targetUserId: input.recipientUserIds?.[0] || null,
          redirectUrl: cleanRedirect,
          priority,
          status: 'scheduled',
          scheduledFor: scheduledDate.toISOString(),
          createdBy: input.createdByUserId || null,
        });

        return {
          success: true,
          scheduled: true,
          campaignId,
          totalRecipients: 0,
          inAppCreated: 0,
          pushAttempted: 0,
          pushSent: 0,
          pushFailed: 0,
          duplicateSkipped: 0,
        };
      }
    }

    // 1. Resolve target recipients
    const recipients = await this.resolveRecipients({
      targetType: input.targetType,
      recipientUserIds: input.recipientUserIds,
      targetClassId: input.targetClassId,
      targetSectionId: input.targetSectionId,
    });

    const roleDistribution = recipients.reduce<Record<string, number>>((acc, r) => {
      acc[r.role] = (acc[r.role] || 0) + 1;
      return acc;
    }, {});
    console.info(
      `[NotificationService] Dispatching "${cleanTitle}" | target=${input.targetType} | resolved=${recipients.length} | roles=${JSON.stringify(roleDistribution)}`
    );

    // Optionally create campaign audit record (always for admin manual broadcasts)
    let campaignId: string | null = options?.existingCampaignId || null;
    if (!campaignId && options?.createCampaignRecord) {
      campaignId = await this.createCampaignRow({
        title: cleanTitle,
        message: cleanMessage,
        category: input.category,
        targetType: input.targetType,
        targetClassId: input.targetClassId || null,
        targetSectionId: input.targetSectionId || null,
        targetUserId:
          ['student', 'teacher', 'admin', 'individual'].includes(input.targetType)
            ? recipients[0]?.userId || input.recipientUserIds?.[0] || null
            : null,
        redirectUrl: cleanRedirect,
        priority,
        status: 'processing',
        scheduledFor: null,
        createdBy: input.createdByUserId || null,
      });
    }

    if (recipients.length === 0) {
      if (campaignId) {
        await this.updateCampaignMetrics(campaignId, {
          status: 'sent',
          sentAt: new Date().toISOString(),
          totalRecipients: 0,
          inAppCreatedCount: 0,
          pushAttemptedCount: 0,
          pushSentCount: 0,
          pushFailedCount: 0,
        });
      }
      return {
        success: true,
        campaignId,
        totalRecipients: 0,
        inAppCreated: 0,
        pushAttempted: 0,
        pushSent: 0,
        pushFailed: 0,
        duplicateSkipped: 0,
      };
    }

    // 2. Load notification preferences for recipients in bulk
    const prefsByUser = await this.getPreferencesForUsers(recipients.map((r) => r.userId));
    const isMandatoryCategory = MANDATORY_NOTIFICATION_CATEGORIES.has(input.category);

    let inAppCreated = 0;
    let pushAttempted = 0;
    let pushSent = 0;
    let pushFailed = 0;
    let duplicateSkipped = 0;
    let lastDbError: string | undefined;

    const normalizedTargetType = ['student', 'teacher', 'admin'].includes(input.targetType)
      ? 'individual'
      : input.targetType;

    // 3. Prepare eligible notification rows (decoupled from browser push availability)
    const eligibleRows: Array<{
      recipient: ResolvedRecipient;
      pushAllowed: boolean;
      payload: {
        campaignId: string | null;
        recipientUserId: string;
        recipientRole: UserRole;
        title: string;
        message: string;
        category: NotificationCategory;
        redirectUrl: string | null;
        targetType: string;
        targetClassId: string | null;
        eventKey: string | null;
        priority: NotificationPriority;
        pushStatus: NotificationPushStatus;
        metadata: Record<string, any>;
      };
    }> = [];

    for (const recipient of recipients) {
      const pref = prefsByUser.get(recipient.userId);
      const categoryAllowed =
        isMandatoryCategory ||
        !pref ||
        pref.categoryPreferences[input.category] !== false;

      if (!categoryAllowed) {
        continue;
      }

      const pushAllowed = !pref || pref.pushEnabled !== false;
      eligibleRows.push({
        recipient,
        pushAllowed,
        payload: {
          campaignId,
          recipientUserId: recipient.userId,
          recipientRole: recipient.role,
          title: cleanTitle,
          message: cleanMessage,
          category: input.category,
          redirectUrl: cleanRedirect,
          targetType: normalizedTargetType,
          targetClassId: input.targetClassId || null,
          eventKey: input.eventKey || null,
          priority,
          pushStatus: pushAllowed ? 'pending' : 'skipped',
          metadata: input.metadata || {},
        },
      });
    }

    // 4. Batch insert in-app notifications (chunks of 50) so all recipients receive in-app alerts
    const createdEntries: Array<{ record: NotificationRecord; pushAllowed: boolean }> = [];
    for (let i = 0; i < eligibleRows.length; i += 50) {
      const chunk = eligibleRows.slice(i, i + 50);
      const batchResult = await this.insertNotificationBatch(chunk.map((c) => c.payload));
      duplicateSkipped += batchResult.duplicates;
      if (batchResult.error) {
        lastDbError = batchResult.error;
      }
      for (const rec of batchResult.records) {
        const match = chunk.find((c) => c.payload.recipientUserId === rec.recipientUserId);
        createdEntries.push({
          record: rec,
          pushAllowed: match ? match.pushAllowed : true,
        });
      }
    }

    inAppCreated = createdEntries.length;

    // 5. Deliver Web Push independently for recipients with push enabled (never blocks in-app storage)
    // Pre-fetch which recipients actually have active subscriptions to avoid N+1 queries on bulk broadcasts
    const subscribedUserIdSet = new Set<string>();
    const eligiblePushEntries = createdEntries.filter((e) => e.pushAllowed);
    if (eligiblePushEntries.length > 0) {
      if (!isDbEnabled()) {
        for (const sub of PushService._getTestStore().values()) {
          if (sub.is_active) subscribedUserIdSet.add(sub.user_id);
        }
      } else {
        const pushUserIds = eligiblePushEntries.map((e) => e.record.recipientUserId);
        for (let i = 0; i < pushUserIds.length; i += 80) {
          const chunk = pushUserIds.slice(i, i + 80);
          const { data: activeSubRows } = await supabase
            .from('push_subscriptions')
            .select('user_id')
            .in('user_id', chunk)
            .eq('is_active', true);
          if (Array.isArray(activeSubRows)) {
            for (const row of activeSubRows) {
              if (row.user_id) subscribedUserIdSet.add(row.user_id);
            }
          }
        }
      }
    }

    const noSubNotifIds: string[] = [];
    const pushTargetEntries: typeof eligiblePushEntries = [];
    for (const entry of eligiblePushEntries) {
      if (subscribedUserIdSet.has(entry.record.recipientUserId)) {
        pushTargetEntries.push(entry);
      } else {
        noSubNotifIds.push(entry.record.id);
      }
    }

    // Batch-mark notifications with no active subscription
    if (noSubNotifIds.length > 0) {
      if (!isDbEnabled()) {
        for (const nid of noSubNotifIds) {
          await this.updateNotificationPushStatus(nid, 'no_subscription');
        }
      } else {
        const nowIso = new Date().toISOString();
        for (let i = 0; i < noSubNotifIds.length; i += 80) {
          const chunk = noSubNotifIds.slice(i, i + 80);
          await supabase
            .from('notifications')
            .update({ push_status: 'no_subscription', updated_at: nowIso })
            .in('id', chunk);
        }
      }
    }

    await Promise.all(
      pushTargetEntries.map(async ({ record }) => {
        const pushPayload = buildPrivacySafePushPayload({
          notificationId: record.id,
          title: cleanTitle,
          message: cleanMessage,
          category: input.category,
          redirectUrl: cleanRedirect,
          lockScreenTitle: input.lockScreenTitle,
          lockScreenBody: input.lockScreenBody,
        });

        const pushRes = await PushService.sendPushToUser(record.recipientUserId, pushPayload, {
          urgency: priority === 'urgent' ? 'high' : 'normal',
          onDeliveryFailure: !input.skipAdminErrorAlert
            ? (details) => {
                const hourKey = new Date().toISOString().slice(0, 13);
                void NotificationService.dispatchNotification({
                  title: 'Push Delivery Warning',
                  message: `Web Push delivery failed (${details.statusCode || 'network'}): ${details.error}`,
                  category: 'system',
                  targetType: 'all_admins',
                  redirectUrl: '/admin/notifications',
                  priority: 'important',
                  eventKey: `push_failure:${hourKey}`,
                  skipAdminErrorAlert: true,
                });
              }
            : undefined,
        });

        pushAttempted += pushRes.attempted;
        pushSent += pushRes.sent;
        pushFailed += pushRes.failed;

        let nextPushStatus: NotificationPushStatus = 'no_subscription';
        if (pushRes.sent > 0) {
          nextPushStatus = 'sent';
        } else if (pushRes.failed > 0) {
          nextPushStatus = 'failed';
        } else if (pushRes.attempted > 0 && pushRes.expiredCleaned === pushRes.attempted) {
          nextPushStatus = 'no_subscription';
        }

        await this.updateNotificationPushStatus(record.id, nextPushStatus);
      })
    );

    if (inAppCreated === 0 && duplicateSkipped === 0 && lastDbError) {
      if (campaignId) {
        await this.updateCampaignMetrics(campaignId, {
          status: 'failed',
          sentAt: new Date().toISOString(),
          totalRecipients: recipients.length,
          inAppCreatedCount: 0,
          pushAttemptedCount: 0,
          pushSentCount: 0,
          pushFailedCount: 0,
        });
      }
      return {
        success: false,
        campaignId,
        totalRecipients: recipients.length,
        inAppCreated: 0,
        pushAttempted: 0,
        pushSent: 0,
        pushFailed: 0,
        duplicateSkipped: 0,
        error: `Database error saving notifications: ${lastDbError}`,
      };
    }

    if (campaignId) {
      await this.updateCampaignMetrics(campaignId, {
        status: 'sent',
        sentAt: new Date().toISOString(),
        totalRecipients: recipients.length,
        inAppCreatedCount: inAppCreated,
        pushAttemptedCount: pushAttempted,
        pushSentCount: pushSent,
        pushFailedCount: pushFailed,
      });
    }

    return {
      success: true,
      campaignId,
      totalRecipients: recipients.length,
      inAppCreated,
      pushAttempted,
      pushSent,
      pushFailed,
      duplicateSkipped,
    };
  }

  /**
   * Lists notifications belonging STRICTLY to the given authenticated user.
   */
  static async getUserNotifications(
    userId: string,
    filters?: {
      category?: string;
      unreadOnly?: boolean;
      includeArchived?: boolean;
      page?: number;
      limit?: number;
    }
  ): Promise<{
    notifications: NotificationRecord[];
    unreadCount: number;
    total: number;
  }> {
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(100, Math.max(1, filters?.limit || 30));
    const offset = (page - 1) * limit;

    if (!isDbEnabled()) {
      const own = testNotifications.filter(
        (n) =>
          n.recipientUserId === userId &&
          (filters?.includeArchived ? true : !n.isArchived)
      );
      const unreadCount = own.filter((n) => !n.isRead).length;
      const filtered = own.filter((n) => {
        if (filters?.unreadOnly && n.isRead) return false;
        if (filters?.category && filters.category !== 'all' && n.category !== filters.category) return false;
        return true;
      });
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return {
        notifications: filtered.slice(offset, offset + limit),
        unreadCount,
        total: filtered.length,
      };
    }

    let query = supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('recipient_user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (!filters?.includeArchived) {
      query = query.eq('is_archived', false);
    }
    if (filters?.unreadOnly) {
      query = query.eq('is_read', false);
    }
    if (filters?.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }

    const [{ data, count, error }, unreadCount] = await Promise.all([
      query,
      this.getUnreadCount(userId),
    ]);

    if (error) {
      console.error('[NotificationService.getUserNotifications]', error.message);
      return { notifications: [], unreadCount, total: 0 };
    }

    return {
      notifications: (data || []).map(mapNotificationRow),
      unreadCount,
      total: count || 0,
    };
  }

  static async getUnreadCount(userId: string): Promise<number> {
    if (!isDbEnabled()) {
      return testNotifications.filter(
        (n) => n.recipientUserId === userId && !n.isRead && !n.isArchived
      ).length;
    }

    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_user_id', userId)
      .eq('is_read', false)
      .eq('is_archived', false);

    if (error) return 0;
    return count || 0;
  }

  static async markAsRead(userId: string, notificationId: string): Promise<boolean> {
    const now = new Date().toISOString();
    if (!isDbEnabled()) {
      const target = testNotifications.find(
        (n) => n.id === notificationId && n.recipientUserId === userId
      );
      if (!target) return false;
      target.isRead = true;
      target.readAt = now;
      target.updatedAt = now;
      return true;
    }

    const { data, error } = await supabase
      .from('notifications')
      .update({
        is_read: true,
        read_at: now,
        updated_at: now,
      })
      .eq('id', notificationId)
      .eq('recipient_user_id', userId)
      .select('id');

    return !error && Array.isArray(data) && data.length > 0;
  }

  static async markAllAsRead(userId: string): Promise<number> {
    const now = new Date().toISOString();
    if (!isDbEnabled()) {
      let count = 0;
      for (const n of testNotifications) {
        if (n.recipientUserId === userId && !n.isRead) {
          n.isRead = true;
          n.readAt = now;
          n.updatedAt = now;
          count++;
        }
      }
      return count;
    }

    const { data, error } = await supabase
      .from('notifications')
      .update({
        is_read: true,
        read_at: now,
        updated_at: now,
      })
      .eq('recipient_user_id', userId)
      .eq('is_read', false)
      .select('id');

    if (error || !data) return 0;
    return data.length;
  }

  static async deleteNotification(userId: string, notificationId: string): Promise<boolean> {
    if (!isDbEnabled()) {
      const idx = testNotifications.findIndex(
        (n) => n.id === notificationId && n.recipientUserId === userId
      );
      if (idx === -1) return false;
      testNotifications.splice(idx, 1);
      return true;
    }

    const { data, error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('recipient_user_id', userId)
      .select('id');

    return !error && Array.isArray(data) && data.length > 0;
  }

  /**
   * Retrieves or creates user notification preferences.
   */
  static async getPreferences(userId: string): Promise<NotificationPreferences> {
    const defaultPref: NotificationPreferences = {
      userId,
      pushEnabled: true,
      categoryPreferences: { ...DEFAULT_CATEGORY_PREFERENCES },
      promptDismissedAt: null,
      promptDismissedCount: 0,
      updatedAt: new Date().toISOString(),
    };

    if (!isDbEnabled()) {
      return testPreferences.get(userId) || defaultPref;
    }

    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data) {
      return defaultPref;
    }

    return {
      userId: data.user_id,
      pushEnabled: data.push_enabled !== false,
      categoryPreferences: normalizeCategoryPreferences(data.category_preferences),
      promptDismissedAt: data.prompt_dismissed_at || null,
      promptDismissedCount: Number(data.prompt_dismissed_count || 0),
      updatedAt: data.updated_at,
    };
  }

  static async updatePreferences(
    userId: string,
    updates: {
      pushEnabled?: boolean;
      categoryPreferences?: Partial<Record<NotificationCategory, boolean>>;
    }
  ): Promise<NotificationPreferences> {
    const current = await this.getPreferences(userId);
    const nextPushEnabled =
      typeof updates.pushEnabled === 'boolean' ? updates.pushEnabled : current.pushEnabled;

    const nextCategories: Record<NotificationCategory, boolean> = {
      ...current.categoryPreferences,
    };
    if (updates.categoryPreferences && typeof updates.categoryPreferences === 'object') {
      for (const cat of ALL_NOTIFICATION_CATEGORIES) {
        if (typeof updates.categoryPreferences[cat] === 'boolean') {
          // Mandatory categories always stay enabled in-app
          nextCategories[cat] = MANDATORY_NOTIFICATION_CATEGORIES.has(cat)
            ? true
            : Boolean(updates.categoryPreferences[cat]);
        }
      }
    }

    const now = new Date().toISOString();
    const updatedPref: NotificationPreferences = {
      ...current,
      pushEnabled: nextPushEnabled,
      categoryPreferences: nextCategories,
      updatedAt: now,
    };

    if (!isDbEnabled()) {
      testPreferences.set(userId, updatedPref);
      return updatedPref;
    }

    await supabase
      .from('notification_preferences')
      .upsert(
        {
          user_id: userId,
          push_enabled: nextPushEnabled,
          category_preferences: nextCategories,
          prompt_dismissed_at: current.promptDismissedAt,
          prompt_dismissed_count: current.promptDismissedCount,
          updated_at: now,
        },
        { onConflict: 'user_id' }
      );

    return updatedPref;
  }

  static async recordPromptDismissal(userId: string): Promise<NotificationPreferences> {
    const current = await this.getPreferences(userId);
    const now = new Date().toISOString();
    const nextCount = (current.promptDismissedCount || 0) + 1;

    const updated: NotificationPreferences = {
      ...current,
      promptDismissedAt: now,
      promptDismissedCount: nextCount,
      updatedAt: now,
    };

    if (!isDbEnabled()) {
      testPreferences.set(userId, updated);
      return updated;
    }

    await supabase
      .from('notification_preferences')
      .upsert(
        {
          user_id: userId,
          push_enabled: current.pushEnabled,
          category_preferences: current.categoryPreferences,
          prompt_dismissed_at: now,
          prompt_dismissed_count: nextCount,
          updated_at: now,
        },
        { onConflict: 'user_id' }
      );

    return updated;
  }

  // ============================================
  // ADMIN MANAGEMENT & SCHEDULED CAMPAIGNS
  // ============================================

  static async processDueScheduledCampaigns(): Promise<number> {
    const nowMs = Date.now();
    // Avoid checking more than once every 10s unless forced
    if (nowMs - lastScheduledCheckMs < 10000 && process.env.NODE_ENV !== 'test') {
      return 0;
    }
    lastScheduledCheckMs = nowMs;

    const nowIso = new Date().toISOString();
    let processed = 0;

    if (!isDbEnabled()) {
      const due = testCampaigns.filter(
        (c) => c.status === 'scheduled' && c.scheduledFor && new Date(c.scheduledFor).getTime() <= nowMs
      );
      for (const campaign of due) {
        campaign.status = 'processing';
        await this.dispatchNotification(
          {
            title: campaign.title,
            message: campaign.message,
            category: campaign.category,
            targetType: campaign.targetType,
            targetClassId: campaign.targetClassId || undefined,
            targetSectionId: campaign.targetSectionId || undefined,
            recipientUserIds: campaign.targetUserId ? [campaign.targetUserId] : undefined,
            redirectUrl: campaign.redirectUrl || undefined,
            priority: campaign.priority,
            createdByUserId: campaign.createdBy || undefined,
          },
          { existingCampaignId: campaign.id }
        );
        processed++;
      }
      return processed;
    }

    const { data: dueCampaigns, error } = await supabase
      .from('notification_campaigns')
      .select('*')
      .eq('status', 'scheduled')
      .lte('scheduled_for', nowIso)
      .limit(20);

    if (error || !Array.isArray(dueCampaigns) || dueCampaigns.length === 0) {
      return 0;
    }

    for (const c of dueCampaigns) {
      // Atomically claim campaign to avoid duplicate sends across instances
      const { data: claimed } = await supabase
        .from('notification_campaigns')
        .update({ status: 'processing', updated_at: new Date().toISOString() })
        .eq('id', c.id)
        .eq('status', 'scheduled')
        .select('id')
        .maybeSingle();

      if (!claimed) continue;

      await this.dispatchNotification(
        {
          title: c.title,
          message: c.message,
          category: c.category,
          targetType: c.target_type,
          targetClassId: c.target_class_id || undefined,
          targetSectionId: c.target_section_id || undefined,
          recipientUserIds: c.target_user_id ? [c.target_user_id] : undefined,
          redirectUrl: c.redirect_url || undefined,
          priority: c.priority || 'normal',
          createdByUserId: c.created_by || undefined,
        },
        { existingCampaignId: c.id }
      );
      processed++;
    }

    return processed;
  }

  static async getAdminCampaigns(filters?: {
    status?: string;
    category?: string;
    includeArchived?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ campaigns: NotificationCampaignRecord[]; total: number }> {
    await this.processDueScheduledCampaigns();

    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(100, Math.max(1, filters?.limit || 25));
    const offset = (page - 1) * limit;

    if (!isDbEnabled()) {
      const filtered = testCampaigns.filter((c) => {
        if (!filters?.includeArchived && c.isArchived) return false;
        if (filters?.status && filters.status !== 'all' && c.status !== filters.status) return false;
        if (filters?.category && filters.category !== 'all' && c.category !== filters.category) return false;
        return true;
      });
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return {
        campaigns: filtered.slice(offset, offset + limit),
        total: filtered.length,
      };
    }

    let query = supabase
      .from('notification_campaigns')
      .select(
        `
        *,
        classes (name)
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (!filters?.includeArchived) {
      query = query.eq('is_archived', false);
    }
    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters?.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }

    const { data, count, error } = await query;
    if (error || !data) {
      console.error('[NotificationService.getAdminCampaigns]', error?.message);
      return { campaigns: [], total: 0 };
    }

    return {
      campaigns: data.map(mapCampaignRow),
      total: count || 0,
    };
  }

  static async getAdminStats(): Promise<AdminNotificationStats> {
    await this.processDueScheduledCampaigns();

    if (!isDbEnabled()) {
      const subs = Array.from(PushService._getTestStore().values());
      const activeSubs = subs.filter((s) => s.is_active);
      const totalSent = testNotifications.length;
      const unread = testNotifications.filter((n) => !n.isRead).length;
      return {
        totalNotificationsSent: totalSent,
        unreadNotifications: unread,
        readRatePercent: totalSent > 0 ? Math.round(((totalSent - unread) / totalSent) * 100) : 0,
        totalCampaigns: testCampaigns.length,
        scheduledCampaigns: testCampaigns.filter((c) => c.status === 'scheduled').length,
        activeSubscriptions: activeSubs.length,
        expiredOrInactiveSubscriptions: subs.length - activeSubs.length,
        uniqueSubscribedUsers: new Set(activeSubs.map((s) => s.user_id)).size,
        subscriptionsByRole: { student: 0, teacher: 0, admin: 0 },
        subscriptionsByPlatform: {},
        pushDeliverySummary: {
          sent: testNotifications.filter((n) => n.pushStatus === 'sent').length,
          failed: testNotifications.filter((n) => n.pushStatus === 'failed').length,
          noSubscription: testNotifications.filter((n) => n.pushStatus === 'no_subscription').length,
          skipped: testNotifications.filter((n) => n.pushStatus === 'skipped').length,
        },
      };
    }

    const [
      { count: totalNotifs },
      { count: unreadNotifs },
      { count: totalCampaigns },
      { count: scheduledCampaigns },
      { data: subsData },
      { data: pushStatusRows },
    ] = await Promise.all([
      supabase.from('notifications').select('id', { count: 'exact', head: true }),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false),
      supabase.from('notification_campaigns').select('id', { count: 'exact', head: true }),
      supabase
        .from('notification_campaigns')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'scheduled'),
      supabase.from('push_subscriptions').select('user_id, platform, is_active'),
      supabase.from('notifications').select('push_status').order('created_at', { ascending: false }).limit(1000),
    ]);

    const subs = Array.isArray(subsData) ? subsData : [];
    const activeSubs = subs.filter((s: any) => s.is_active);
    const uniqueUsers = Array.from(new Set(activeSubs.map((s: any) => s.user_id)));

    const subscriptionsByRole = { student: 0, teacher: 0, admin: 0 };
    if (uniqueUsers.length > 0) {
      const { data: roleProfiles } = await supabase
        .from('profiles')
        .select('user_id, role')
        .in('user_id', uniqueUsers);

      if (Array.isArray(roleProfiles)) {
        const userRoleMap = new Map<string, string>();
        for (const p of roleProfiles) {
          userRoleMap.set(p.user_id, p.role);
        }
        for (const s of activeSubs as any[]) {
          const r = userRoleMap.get(s.user_id);
          if (r === 'student') subscriptionsByRole.student++;
          else if (r === 'teacher') subscriptionsByRole.teacher++;
          else if (r === 'admin') subscriptionsByRole.admin++;
        }
      }
    }

    const subscriptionsByPlatform: Record<string, number> = {};
    for (const s of activeSubs as any[]) {
      const plat = s.platform || 'unknown';
      subscriptionsByPlatform[plat] = (subscriptionsByPlatform[plat] || 0) + 1;
    }

    const pushDeliverySummary = { sent: 0, failed: 0, noSubscription: 0, skipped: 0 };
    if (Array.isArray(pushStatusRows)) {
      for (const row of pushStatusRows as any[]) {
        if (row.push_status === 'sent') pushDeliverySummary.sent++;
        else if (row.push_status === 'failed') pushDeliverySummary.failed++;
        else if (row.push_status === 'no_subscription') pushDeliverySummary.noSubscription++;
        else if (row.push_status === 'skipped') pushDeliverySummary.skipped++;
      }
    }

    const total = totalNotifs || 0;
    const unread = unreadNotifs || 0;
    const readRatePercent = total > 0 ? Math.round(((total - unread) / total) * 100) : 0;

    return {
      totalNotificationsSent: total,
      unreadNotifications: unread,
      readRatePercent,
      totalCampaigns: totalCampaigns || 0,
      scheduledCampaigns: scheduledCampaigns || 0,
      activeSubscriptions: activeSubs.length,
      expiredOrInactiveSubscriptions: subs.length - activeSubs.length,
      uniqueSubscribedUsers: uniqueUsers.length,
      subscriptionsByRole,
      subscriptionsByPlatform,
      pushDeliverySummary,
    };
  }

  static async updateCampaignStatus(
    campaignId: string,
    action: 'archive' | 'cancel' | 'delete'
  ): Promise<{ success: boolean; error?: string }> {
    if (!isDbEnabled()) {
      const idx = testCampaigns.findIndex((c) => c.id === campaignId);
      if (idx === -1) return { success: false, error: 'Campaign not found.' };
      if (action === 'delete') {
        testCampaigns.splice(idx, 1);
      } else if (action === 'cancel') {
        testCampaigns[idx].status = 'cancelled';
      } else {
        testCampaigns[idx].isArchived = true;
        testCampaigns[idx].status = 'archived';
      }
      return { success: true };
    }

    if (action === 'delete') {
      // Remove recipient notifications tied to this campaign as well
      await supabase.from('notifications').delete().eq('campaign_id', campaignId);
      const { error } = await supabase.from('notification_campaigns').delete().eq('id', campaignId);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }

    if (action === 'cancel') {
      const { error } = await supabase
        .from('notification_campaigns')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', campaignId)
        .eq('status', 'scheduled');
      if (error) return { success: false, error: error.message };
      return { success: true };
    }

    // archive
    const { error } = await supabase
      .from('notification_campaigns')
      .update({
        is_archived: true,
        status: 'archived',
        updated_at: new Date().toISOString(),
      })
      .eq('id', campaignId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  static async getAdminTargetOptions(): Promise<{
    classes: Array<{ id: string; name: string }>;
    students: Array<{ id: string; userId: string; name: string; admissionNumber: string; className: string; hasPushSubscription: boolean }>;
    teachers: Array<{ id: string; userId: string; name: string; designation: string; hasPushSubscription: boolean }>;
  }> {
    if (!isDbEnabled()) {
      return {
        classes: [{ id: 'cls-1', name: 'Class 1' }],
        students: [
          {
            id: 'dev-student',
            userId: 'dev-student',
            name: 'Student User',
            admissionNumber: 'JPID001',
            className: '10',
            hasPushSubscription: false,
          },
        ],
        teachers: [
          {
            id: 'dev-teacher',
            userId: 'dev-teacher',
            name: 'School Teacher',
            designation: 'Senior Teacher',
            hasPushSubscription: false,
          },
        ],
      };
    }

    const [{ data: classesData }, { data: studentsData }, { data: teachersData }, { data: activeSubs }] =
      await Promise.all([
        supabase.from('classes').select('id, name, numeric_order').order('numeric_order'),
        supabase
          .from('students')
          .select(`
            id,
            user_id,
            full_name,
            admission_number,
            student_enrollments (
              classes (name),
              academic_sessions (is_current)
            )
          `)
          .eq('is_active', true)
          .not('user_id', 'is', null)
          .order('full_name')
          .limit(5000),
        supabase
          .from('teachers')
          .select('id, user_id, name, designation')
          .eq('is_active', true)
          .not('user_id', 'is', null)
          .order('name')
          .limit(500),
        supabase.from('push_subscriptions').select('user_id').eq('is_active', true),
      ]);

    const pushUserSet = new Set<string>(
      (activeSubs || []).map((s: any) => s.user_id).filter(Boolean)
    );

    const students = (studentsData || []).map((s: any) => {
      const enrollments = Array.isArray(s.student_enrollments) ? s.student_enrollments : [];
      const current = enrollments.find((e: any) => e.academic_sessions?.is_current) || enrollments[0];
      const clsName = Array.isArray(current?.classes)
        ? current.classes[0]?.name
        : current?.classes?.name;
      return {
        id: s.id,
        userId: s.user_id,
        name: s.full_name,
        admissionNumber: s.admission_number || '',
        className: clsName || '',
        hasPushSubscription: pushUserSet.has(s.user_id),
      };
    });

    const teachers = (teachersData || []).map((t: any) => ({
      id: t.id,
      userId: t.user_id,
      name: t.name,
      designation: t.designation || 'Teacher',
      hasPushSubscription: pushUserSet.has(t.user_id),
    }));

    return {
      classes: (classesData || []).map((c: any) => ({ id: c.id, name: c.name })),
      students,
      teachers,
    };
  }

  // ============================================
  // AUTOMATIC SCHOOL WORKFLOW NOTIFICATIONS
  // ============================================

  /**
   * Called after FeeService.recordPayment succeeds.
   * Notifies both the student (payment + receipt) and admins.
   */
  static async notifyFeePaymentSuccess(params: {
    studentId: string;
    studentName: string;
    admissionNumber: string;
    amount: number;
    receiptNumber: string;
    paymentId: string;
  }): Promise<void> {
    try {
      const formattedAmt = `₹${params.amount.toLocaleString('en-IN')}`;
      // 1. Student notification (Payment success & receipt available)
      await this.dispatchNotification({
        title: 'Fee Payment Recorded & Receipt Ready',
        message: `Payment of ${formattedAmt} received. Receipt #${params.receiptNumber} has been generated for your account.`,
        category: 'fees',
        targetType: 'student',
        recipientUserIds: [params.studentId],
        redirectUrl: '/fee-portal',
        priority: 'important',
        eventKey: `fee_payment_student:${params.paymentId}`,
        lockScreenTitle: 'Fee Payment Confirmed',
        lockScreenBody: `Receipt #${params.receiptNumber} is ready in your Student Fee Portal.`,
      });

      // 2. Admin notification
      await this.dispatchNotification({
        title: 'New Fee Payment Submitted',
        message: `${params.studentName} (${params.admissionNumber}) fee payment of ${formattedAmt} recorded (Receipt #${params.receiptNumber}).`,
        category: 'fees',
        targetType: 'all_admins',
        redirectUrl: '/admin/fees',
        priority: 'normal',
        eventKey: `fee_payment_admin:${params.paymentId}`,
        lockScreenBody: `Fee payment received. Tap to view Fee Management.`,
      });
    } catch (err) {
      console.warn('[NotificationService.notifyFeePaymentSuccess] Non-fatal error:', err);
    }
  }

  /**
   * Called after AttendanceService.saveAttendance completes.
   * - Notifies students marked 'absent' on that date (deduplicated per student per date).
   * - Sends attendance submission confirmation to marking teacher.
   * - Sends attendance status notification to administrators.
   */
  static async notifyAttendanceSaved(params: {
    classId: string;
    sectionId?: string | null;
    date: string;
    records: Array<{ studentId: string; status: 'present' | 'absent' }>;
    markedByUserId?: string;
  }): Promise<void> {
    try {
      let className = 'Class';
      let sectionName = '';

      if (isDbEnabled()) {
        const { data: cls } = await supabase
          .from('classes')
          .select('name')
          .eq('id', params.classId)
          .maybeSingle();
        if (cls?.name) className = cls.name;

        if (params.sectionId) {
          const { data: sec } = await supabase
            .from('sections')
            .select('name')
            .eq('id', params.sectionId)
            .maybeSingle();
          if (sec?.name) sectionName = `-${sec.name}`;
        }
      }

      const classLabel = className.toLowerCase().startsWith('class')
        ? `${className}${sectionName}`
        : `Class ${className}${sectionName}`;

      const absentStudentIds = params.records
        .filter((r) => r.status === 'absent')
        .map((r) => r.studentId);
      const presentCount = params.records.length - absentStudentIds.length;

      // 1. Notify absent students
      if (absentStudentIds.length > 0) {
        await Promise.all(
          absentStudentIds.map((studentId) =>
            this.dispatchNotification({
              title: 'Attendance Alert: Marked Absent',
              message: `You were marked absent on ${params.date} (${classLabel}). Please check your attendance log or inform the class teacher if this is an error.`,
              category: 'attendance',
              targetType: 'student',
              recipientUserIds: [studentId],
              redirectUrl: '/student/attendance',
              priority: 'important',
              eventKey: `attendance_absent:${studentId}:${params.date}`,
              lockScreenTitle: 'Attendance Update',
              lockScreenBody: `Daily attendance for ${params.date} has been updated. Tap to review.`,
            })
          )
        );
      }

      // 2. Teacher submission confirmation (if submitted by teacher)
      if (params.markedByUserId && isDbEnabled()) {
        const { data: markerProfile } = await supabase
          .from('profiles')
          .select('role, display_name')
          .eq('user_id', params.markedByUserId)
          .maybeSingle();

        if (markerProfile?.role === 'teacher') {
          await this.dispatchNotification({
            title: 'Attendance Submission Confirmed',
            message: `${classLabel} attendance for ${params.date} saved successfully (${presentCount} Present, ${absentStudentIds.length} Absent).`,
            category: 'attendance',
            targetType: 'teacher',
            recipientUserIds: [params.markedByUserId],
            redirectUrl: '/teacher/attendance',
            priority: 'normal',
            eventKey: `attendance_teacher_confirm:${params.classId}:${params.sectionId || 'all'}:${params.date}:${params.records.length}:${absentStudentIds.length}`,
            lockScreenBody: `Attendance for ${classLabel} saved.`,
          });
        }
      }

      // 3. Admin attendance submission notification
      await this.dispatchNotification({
        title: `Attendance Submitted: ${classLabel}`,
        message: `Attendance for ${classLabel} on ${params.date} recorded: ${presentCount} Present, ${absentStudentIds.length} Absent (Total ${params.records.length}).`,
        category: 'attendance',
        targetType: 'all_admins',
        redirectUrl: '/admin/attendance',
        priority: 'normal',
        eventKey: `attendance_admin:${params.classId}:${params.sectionId || 'all'}:${params.date}:${presentCount}:${absentStudentIds.length}`,
        lockScreenBody: `${classLabel} attendance submitted for ${params.date}.`,
      });
    } catch (err) {
      console.warn('[NotificationService.notifyAttendanceSaved] Non-fatal error:', err);
    }
  }

  /**
   * Notifies Admins when a new admission enquiry is submitted or a student is admitted.
   */
  static async notifyAdmissionEnquiry(params: {
    enquiryId: string;
    publicEnquiryCode: string;
    studentName: string;
    classApplyingFor: string;
  }): Promise<void> {
    try {
      await this.dispatchNotification({
        title: 'New Admission Enquiry Submitted',
        message: `Enquiry ${params.publicEnquiryCode} received for ${params.studentName} (Class ${params.classApplyingFor}).`,
        category: 'admissions',
        targetType: 'all_admins',
        redirectUrl: '/admin/admissions',
        priority: 'important',
        eventKey: `admission_enquiry:${params.enquiryId}`,
        lockScreenBody: 'New admission enquiry received in JPID Admin Portal.',
      });
    } catch (err) {
      console.warn('[NotificationService.notifyAdmissionEnquiry] Non-fatal error:', err);
    }
  }

  static async notifyStudentAdmitted(params: {
    studentId: string;
    studentName: string;
    admissionNumber: string;
    className: string;
    sectionName: string;
    enquiryId: string;
  }): Promise<void> {
    try {
      await this.dispatchNotification({
        title: 'New Student Admitted',
        message: `${params.studentName} has been admitted to Class ${params.className}-${params.sectionName} (Admission No: ${params.admissionNumber}).`,
        category: 'admissions',
        targetType: 'all_admins',
        redirectUrl: '/admin/students',
        priority: 'normal',
        eventKey: `student_admitted_admin:${params.studentId}`,
        lockScreenBody: 'Student admission completed.',
      });

      await this.dispatchNotification({
        title: 'Welcome to JPID Public School!',
        message: `Your admission is confirmed for Class ${params.className}-${params.sectionName} (Admission No: ${params.admissionNumber}).`,
        category: 'security',
        targetType: 'student',
        recipientUserIds: [params.studentId],
        redirectUrl: '/student/dashboard',
        priority: 'important',
        eventKey: `student_welcome:${params.studentId}`,
        lockScreenBody: 'Your JPID Public School Student Portal account is active.',
      });
    } catch (err) {
      console.warn('[NotificationService.notifyStudentAdmitted] Non-fatal error:', err);
    }
  }

  /**
   * Notifies Admins when a new complaint is submitted and Students when status updates.
   */
  static async notifyNewComplaint(params: {
    complaintDbId: string;
    complaintCode: string;
    studentName: string;
    admissionNumber: string;
  }): Promise<void> {
    try {
      await this.dispatchNotification({
        title: 'New Student Complaint Submitted',
        message: `Complaint ${params.complaintCode} submitted by ${params.studentName} (${params.admissionNumber}).`,
        category: 'complaints',
        targetType: 'all_admins',
        redirectUrl: '/admin/complaints',
        priority: 'important',
        eventKey: `complaint_new:${params.complaintDbId}`,
        lockScreenBody: 'A new student complaint requires administrative review.',
      });
    } catch (err) {
      console.warn('[NotificationService.notifyNewComplaint] Non-fatal error:', err);
    }
  }

  static async notifyComplaintStatusUpdated(params: {
    complaintDbId: string;
    complaintCode: string;
    status: string;
    userId?: string | null;
    studentId?: string | null;
  }): Promise<void> {
    try {
      const targetId = params.userId || params.studentId;
      if (!targetId) return;

      await this.dispatchNotification({
        title: `Complaint ${params.complaintCode} Updated`,
        message: `Your complaint status has been updated to "${params.status}". Check the Complaints portal for details.`,
        category: 'administrative',
        targetType: 'individual',
        recipientUserIds: [targetId],
        redirectUrl: '/complaints',
        priority: 'normal',
        eventKey: `complaint_status:${params.complaintDbId}:${params.status}`,
        lockScreenBody: 'There is an update on your submitted complaint.',
      });
    } catch (err) {
      console.warn('[NotificationService.notifyComplaintStatusUpdated] Non-fatal error:', err);
    }
  }

  /**
   * Notifies Admins about teacher account recovery requests and notifies users about security updates.
   */
  static async notifyTeacherRecoveryRequest(params: {
    teacherId?: string;
    teacherName: string;
    identifier: string;
  }): Promise<void> {
    try {
      const dateHourKey = new Date().toISOString().slice(0, 13);
      await this.dispatchNotification({
        title: 'Teacher Account Recovery Request',
        message: `${params.teacherName} (${params.identifier}) requested a teacher portal password reset / account recovery.`,
        category: 'security',
        targetType: 'all_admins',
        redirectUrl: '/admin/teachers',
        priority: 'urgent',
        eventKey: `teacher_recovery:${params.identifier.toLowerCase()}:${dateHourKey}`,
        lockScreenBody: 'A teacher portal account recovery request needs attention.',
      });
    } catch (err) {
      console.warn('[NotificationService.notifyTeacherRecoveryRequest] Non-fatal error:', err);
    }
  }

  static async notifyAccountSecurityUpdate(params: {
    userId: string;
    role: 'student' | 'teacher';
    title: string;
    message: string;
    eventKey?: string;
  }): Promise<void> {
    try {
      await this.dispatchNotification({
        title: params.title,
        message: params.message,
        category: 'security',
        targetType: params.role,
        recipientUserIds: [params.userId],
        redirectUrl: params.role === 'student' ? '/student/change-password' : '/teacher/change-password',
        priority: 'important',
        eventKey: params.eventKey,
        lockScreenTitle: 'Account Security Notice',
        lockScreenBody: 'An important security update occurred on your school portal account.',
      });
    } catch (err) {
      console.warn('[NotificationService.notifyAccountSecurityUpdate] Non-fatal error:', err);
    }
  }

  // ============================================
  // PRIVATE PERSISTENCE HELPERS
  // ============================================

  private static async getPreferencesForUsers(
    userIds: string[]
  ): Promise<Map<string, NotificationPreferences>> {
    const map = new Map<string, NotificationPreferences>();
    if (userIds.length === 0) return map;

    if (!isDbEnabled()) {
      for (const uid of userIds) {
        const pref = testPreferences.get(uid);
        if (pref) map.set(uid, pref);
      }
      return map;
    }

    for (let i = 0; i < userIds.length; i += 80) {
      const chunk = userIds.slice(i, i + 80);
      const { data, error } = await supabase
        .from('notification_preferences')
        .select('*')
        .in('user_id', chunk);

      if (error) {
        console.warn('[NotificationService.getPreferencesForUsers] query warning:', error.message);
        continue;
      }

      if (Array.isArray(data)) {
        for (const row of data) {
          map.set(row.user_id, {
            userId: row.user_id,
            pushEnabled: row.push_enabled !== false,
            categoryPreferences: normalizeCategoryPreferences(row.category_preferences),
            promptDismissedAt: row.prompt_dismissed_at || null,
            promptDismissedCount: Number(row.prompt_dismissed_count || 0),
            updatedAt: row.updated_at,
          });
        }
      }
    }

    return map;
  }

  private static async createCampaignRow(params: {
    title: string;
    message: string;
    category: NotificationCategory;
    targetType: NotificationTargetType;
    targetClassId: string | null;
    targetSectionId: string | null;
    targetUserId: string | null;
    redirectUrl: string | null;
    priority: NotificationPriority;
    status: CampaignStatus;
    scheduledFor: string | null;
    createdBy: string | null;
  }): Promise<string | null> {
    const now = new Date().toISOString();

    if (!isDbEnabled()) {
      const id = `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      testCampaigns.push({
        id,
        title: params.title,
        message: params.message,
        category: params.category,
        targetType: params.targetType,
        targetClassId: params.targetClassId,
        targetSectionId: params.targetSectionId,
        targetUserId: params.targetUserId,
        redirectUrl: params.redirectUrl,
        priority: params.priority,
        status: params.status,
        scheduledFor: params.scheduledFor,
        sentAt: null,
        totalRecipients: 0,
        inAppCreatedCount: 0,
        pushAttemptedCount: 0,
        pushSentCount: 0,
        pushFailedCount: 0,
        createdBy: params.createdBy,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      });
      return id;
    }

    const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
    const safeCreatedBy = params.createdBy && UUID_REGEX.test(params.createdBy) ? params.createdBy : null;
    const safeTargetUser = params.targetUserId && UUID_REGEX.test(params.targetUserId) ? params.targetUserId : null;

    const { data, error } = await supabase
      .from('notification_campaigns')
      .insert({
        title: params.title,
        message: params.message,
        category: params.category,
        target_type: params.targetType,
        target_class_id: params.targetClassId,
        target_section_id: params.targetSectionId,
        target_user_id: safeTargetUser,
        redirect_url: params.redirectUrl,
        priority: params.priority,
        status: params.status,
        scheduled_for: params.scheduledFor,
        created_by: safeCreatedBy,
      })
      .select('id')
      .single();

    if (error || !data) {
      console.error('[NotificationService.createCampaignRow]', error?.message);
      return null;
    }

    return data.id;
  }

  private static async updateCampaignMetrics(
    campaignId: string,
    metrics: {
      status: CampaignStatus;
      sentAt: string;
      totalRecipients: number;
      inAppCreatedCount: number;
      pushAttemptedCount: number;
      pushSentCount: number;
      pushFailedCount: number;
    }
  ): Promise<void> {
    if (!isDbEnabled()) {
      const target = testCampaigns.find((c) => c.id === campaignId);
      if (target) {
        target.status = metrics.status;
        target.sentAt = metrics.sentAt;
        target.totalRecipients = metrics.totalRecipients;
        target.inAppCreatedCount = metrics.inAppCreatedCount;
        target.pushAttemptedCount = metrics.pushAttemptedCount;
        target.pushSentCount = metrics.pushSentCount;
        target.pushFailedCount = metrics.pushFailedCount;
        target.updatedAt = metrics.sentAt;
      }
      return;
    }

    await supabase
      .from('notification_campaigns')
      .update({
        status: metrics.status,
        sent_at: metrics.sentAt,
        total_recipients: metrics.totalRecipients,
        in_app_created_count: metrics.inAppCreatedCount,
        push_attempted_count: metrics.pushAttemptedCount,
        push_sent_count: metrics.pushSentCount,
        push_failed_count: metrics.pushFailedCount,
        updated_at: metrics.sentAt,
      })
      .eq('id', campaignId);
  }

  private static async insertNotificationBatch(
    rows: Array<{
      campaignId: string | null;
      recipientUserId: string;
      recipientRole: UserRole;
      title: string;
      message: string;
      category: NotificationCategory;
      redirectUrl: string | null;
      targetType: string;
      targetClassId: string | null;
      eventKey: string | null;
      priority: NotificationPriority;
      pushStatus: NotificationPushStatus;
      metadata: Record<string, any>;
    }>
  ): Promise<{ records: NotificationRecord[]; duplicates: number; error?: string }> {
    const records: NotificationRecord[] = [];
    let duplicates = 0;

    if (!isDbEnabled()) {
      for (const item of rows) {
        const res = await this.insertNotificationRow(item);
        if (res.duplicate) duplicates++;
        else if (res.record) records.push(res.record);
      }
      return { records, duplicates };
    }

    const dbPayload = rows.map((p) => ({
      campaign_id: p.campaignId,
      recipient_user_id: p.recipientUserId,
      recipient_role: p.recipientRole,
      title: p.title,
      message: p.message,
      category: p.category,
      redirect_url: p.redirectUrl,
      target_type: p.targetType,
      target_class_id: p.targetClassId,
      event_key: p.eventKey,
      priority: p.priority,
      push_status: p.pushStatus,
      metadata: p.metadata,
    }));

    const { data, error } = await supabase
      .from('notifications')
      .insert(dbPayload)
      .select('*');

    if (!error && Array.isArray(data)) {
      return { records: data.map(mapNotificationRow), duplicates: 0 };
    }

    // If a batch collided on event_key uniqueness (23505), fall back row-by-row so non-duplicates still insert
    if (error?.code === '23505') {
      let lastErr: string | undefined;
      for (const item of rows) {
        const res = await this.insertNotificationRow(item);
        if (res.duplicate) duplicates++;
        else if (res.record) records.push(res.record);
        else if (res.error) lastErr = res.error;
      }
      return { records, duplicates, error: lastErr };
    }

    console.error('[NotificationService.insertNotificationBatch]', error?.message);
    return { records: [], duplicates: 0, error: error?.message || 'Batch insert failed' };
  }

  private static async insertNotificationRow(params: {
    campaignId: string | null;
    recipientUserId: string;
    recipientRole: UserRole;
    title: string;
    message: string;
    category: NotificationCategory;
    redirectUrl: string | null;
    targetType: string;
    targetClassId: string | null;
    eventKey: string | null;
    priority: NotificationPriority;
    pushStatus: NotificationPushStatus;
    metadata: Record<string, any>;
  }): Promise<{ record?: NotificationRecord; duplicate?: boolean; error?: string }> {
    const now = new Date().toISOString();

    if (!isDbEnabled()) {
      if (params.eventKey) {
        const exists = testNotifications.some(
          (n) => n.recipientUserId === params.recipientUserId && n.eventKey === params.eventKey
        );
        if (exists) return { duplicate: true };
      }

      const record: NotificationRecord = {
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        campaignId: params.campaignId,
        recipientUserId: params.recipientUserId,
        recipientRole: params.recipientRole,
        title: params.title,
        message: params.message,
        category: params.category,
        redirectUrl: params.redirectUrl,
        targetType: params.targetType,
        targetClassId: params.targetClassId,
        eventKey: params.eventKey,
        priority: params.priority,
        isRead: false,
        readAt: null,
        isArchived: false,
        pushStatus: params.pushStatus,
        metadata: params.metadata,
        createdAt: now,
        updatedAt: now,
      };
      testNotifications.push(record);
      return { record };
    }

    const { data, error } = await supabase
      .from('notifications')
      .insert({
        campaign_id: params.campaignId,
        recipient_user_id: params.recipientUserId,
        recipient_role: params.recipientRole,
        title: params.title,
        message: params.message,
        category: params.category,
        redirect_url: params.redirectUrl,
        target_type: params.targetType,
        target_class_id: params.targetClassId,
        event_key: params.eventKey,
        priority: params.priority,
        push_status: params.pushStatus,
        metadata: params.metadata,
      })
      .select('*')
      .single();

    if (error) {
      // Unique constraint violation on (recipient_user_id, event_key) -> expected deduplication
      if (error.code === '23505') {
        return { duplicate: true };
      }
      console.error('[NotificationService.insertNotificationRow]', error.message);
      return { error: error.message };
    }

    return { record: mapNotificationRow(data) };
  }

  private static async updateNotificationPushStatus(
    notificationId: string,
    status: NotificationPushStatus
  ): Promise<void> {
    if (!isDbEnabled()) {
      const target = testNotifications.find((n) => n.id === notificationId);
      if (target) {
        target.pushStatus = status;
        target.updatedAt = new Date().toISOString();
      }
      return;
    }

    await supabase
      .from('notifications')
      .update({ push_status: status, updated_at: new Date().toISOString() })
      .eq('id', notificationId);
  }

  /**
   * Test helpers for offline unit tests.
   */
  static _resetTestState(): void {
    testNotifications.length = 0;
    testCampaigns.length = 0;
    testPreferences.clear();
  }

  static _getTestNotifications(): NotificationRecord[] {
    return testNotifications;
  }
}
