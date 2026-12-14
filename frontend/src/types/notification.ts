// ============================================
// JPID PUBLIC SCHOOL — Frontend Notification Types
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

export type CampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'cancelled'
  | 'archived';

export interface NotificationRecord {
  id: string;
  campaignId?: string | null;
  recipientUserId: string;
  recipientRole: 'student' | 'teacher' | 'admin';
  title: string;
  message: string;
  category: NotificationCategory;
  redirectUrl?: string | null;
  targetType: string;
  targetClassId?: string | null;
  priority: NotificationPriority;
  isRead: boolean;
  readAt?: string | null;
  isArchived: boolean;
  pushStatus: 'pending' | 'sent' | 'skipped' | 'failed' | 'no_subscription';
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationCampaign {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  targetType: NotificationTargetType;
  targetClassId?: string | null;
  targetClassName?: string | null;
  targetUserId?: string | null;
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
  isArchived: boolean;
  createdAt: string;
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

export interface AdminNotificationTargets {
  classes: Array<{ id: string; name: string }>;
  students: Array<{
    id: string;
    userId: string;
    name: string;
    admissionNumber: string;
    className: string;
    hasPushSubscription?: boolean;
  }>;
  teachers: Array<{
    id: string;
    userId: string;
    name: string;
    designation: string;
    hasPushSubscription?: boolean;
  }>;
}

export type BrowserPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';
