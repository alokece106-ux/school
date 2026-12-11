// ============================================
// JPID PUBLIC SCHOOL — Notification System Types
// ============================================

export type NotificationCategory =
  | 'announcements'
  | 'fees'
  | 'attendance'
  | 'examinations'
  | 'academics'
  | 'events'
  | 'administrative'
  | 'complaints'
  | 'admissions'
  | 'security'
  | 'system';

export type NotificationTargetType =
  | 'individual'
  | 'all_students'
  | 'all_teachers'
  | 'all_admins'
  | 'class'
  | 'student'
  | 'teacher'
  | 'admin'
  | 'all';

export type NotificationPriority = 'normal' | 'important' | 'urgent';

export type NotificationPushStatus =
  | 'pending'
  | 'sent'
  | 'skipped'
  | 'failed'
  | 'no_subscription';

export type CampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'cancelled'
  | 'archived';

export type UserRole = 'student' | 'teacher' | 'admin';

export const ALL_NOTIFICATION_CATEGORIES: NotificationCategory[] = [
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
  'system',
];

/**
 * Mandatory administrative and security categories always remain available
 * in in-app notification history regardless of optional category toggles.
 */
export const MANDATORY_NOTIFICATION_CATEGORIES: ReadonlySet<NotificationCategory> = new Set([
  'security',
  'administrative',
  'system',
]);

export const DEFAULT_CATEGORY_PREFERENCES: Record<NotificationCategory, boolean> = {
  announcements: true,
  fees: true,
  attendance: true,
  examinations: true,
  academics: true,
  events: true,
  administrative: true,
  complaints: true,
  admissions: true,
  security: true,
  system: true,
};

export interface NotificationRecord {
  id: string;
  campaignId?: string | null;
  recipientUserId: string;
  recipientRole: UserRole;
  title: string;
  message: string;
  category: NotificationCategory;
  redirectUrl?: string | null;
  targetType: string;
  targetClassId?: string | null;
  eventKey?: string | null;
  priority: NotificationPriority;
  isRead: boolean;
  readAt?: string | null;
  isArchived: boolean;
  pushStatus: NotificationPushStatus;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationCampaignRecord {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  targetType: NotificationTargetType;
  targetClassId?: string | null;
  targetClassName?: string | null;
  targetSectionId?: string | null;
  targetUserId?: string | null;
  targetUserName?: string | null;
  redirectUrl?: string | null;
  priority: NotificationPriority;
  status: CampaignStatus;
  scheduledFor?: string | null;
  sentAt?: string | null;
  totalRecipients: number;
  inAppCreatedCount: number;
  pushAttemptedCount: number;
  pushSentCount: number;
  pushFailedCount: number;
  createdBy?: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel?: string;
  platform?: string;
  userAgent?: string;
}

export interface SanitizedPushSubscription {
  id: string;
  endpoint: string;
  deviceLabel: string;
  platform: string;
  isActive: boolean;
  failureCount: number;
  lastUsedAt?: string | null;
  createdAt: string;
}

export interface NotificationPreferences {
  userId: string;
  pushEnabled: boolean;
  categoryPreferences: Record<NotificationCategory, boolean>;
  promptDismissedAt?: string | null;
  promptDismissedCount: number;
  updatedAt: string;
}

export interface DispatchNotificationInput {
  title: string;
  message: string;
  category: NotificationCategory;
  targetType: NotificationTargetType;
  /** Required when targetType is 'individual', 'student', 'teacher', or 'admin' (can be profile user_id, student.id, or teacher.id) */
  recipientUserIds?: string[];
  targetClassId?: string;
  targetSectionId?: string;
  redirectUrl?: string;
  priority?: NotificationPriority;
  eventKey?: string;
  /** Optional ISO timestamp to schedule future dispatch instead of immediate send */
  scheduledFor?: string;
  createdByUserId?: string;
  /** Optional privacy-safe text override for lock-screen OS push notifications */
  lockScreenTitle?: string;
  lockScreenBody?: string;
  /** Prevent recursive system alerts when reporting push/system errors */
  skipAdminErrorAlert?: boolean;
  metadata?: Record<string, any>;
}

export interface AdminNotificationStats {
  totalNotificationsSent: number;
  unreadNotifications: number;
  readRatePercent: number;
  totalCampaigns: number;
  scheduledCampaigns: number;
  activeSubscriptions: number;
  expiredOrInactiveSubscriptions: number;
  uniqueSubscribedUsers: number;
  subscriptionsByRole: {
    student: number;
    teacher: number;
    admin: number;
  };
  subscriptionsByPlatform: Record<string, number>;
  pushDeliverySummary: {
    sent: number;
    failed: number;
    noSubscription: number;
    skipped: number;
  };
}
