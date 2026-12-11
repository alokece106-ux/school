// ============================================
// JPID PUBLIC SCHOOL — Frontend Notification Service
// ============================================
// Manages authenticated notification API calls, Web Push API
// registration, VAPID key decoding, Service Worker setup,
// and permission state detection across Chrome/Android/iOS.
// ============================================

import { authenticatedFetch } from '../auth/authService';
import type {
  AdminNotificationStats,
  AdminNotificationTargets,
  BrowserPermissionState,
  NotificationCampaign,
  NotificationCategory,
  NotificationPreferences,
  NotificationPriority,
  NotificationRecord,
  NotificationTargetType,
  SanitizedPushSubscription,
} from '../../types/notification';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isSecureOriginForPush(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.isSecureContext ||
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    isSecureOriginForPush() &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  const isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/.test(ua) || isTouchMac;
}

export function isStandalonePwaMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

export function isIosNeedsHomeScreenInstall(): boolean {
  return isIosDevice() && !isStandalonePwaMode();
}

export function getBrowserPermissionState(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as BrowserPermissionState;
}

async function getVapidPublicKey(): Promise<string> {
  const envKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  if (envKey) return envKey;

  const res = await fetch(`${API_BASE_URL}/notifications/vapid-public-key`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.publicKey) {
    throw new Error(
      'Push notification server key is not configured. Ensure VITE_VAPID_PUBLIC_KEY is set on the frontend or VAPID_PUBLIC_KEY is set on the backend.'
    );
  }
  return String(json.publicKey).trim().replace(/^["']|["']$/g, '');
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Worker is not supported in this browser.');
  }
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  return registration;
}

function serializeSubscription(sub: PushSubscription) {
  const json = sub.toJSON();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = isIosDevice()
    ? 'ios'
    : /android/i.test(ua)
    ? 'android'
    : 'desktop';

  return {
    endpoint: sub.endpoint,
    keys: {
      p256dh: json.keys?.p256dh || '',
      auth: json.keys?.auth || '',
    },
    platform,
    userAgent: ua,
  };
}

export const notificationService = {
  async getMyNotifications(params?: {
    category?: string;
    unreadOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ notifications: NotificationRecord[]; unreadCount: number; total: number }> {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') query.set('category', params.category);
    if (params?.unreadOnly) query.set('unreadOnly', 'true');
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications${qs ? `?${qs}` : ''}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to load notifications.');
    }
    return json.data;
  },

  async markAsRead(notificationId: string): Promise<void> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to mark notification as read.');
    }
  },

  async markAllAsRead(): Promise<number> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/read-all`, {
      method: 'PATCH',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to mark all notifications as read.');
    }
    return json.updatedCount || 0;
  },

  async deleteNotification(notificationId: string): Promise<void> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/${notificationId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json.message || 'Failed to delete notification.');
    }
  },

  async getPreferences(): Promise<{
    preferences: NotificationPreferences;
    subscriptions: SanitizedPushSubscription[];
  }> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/preferences`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to load notification preferences.');
    }
    return json.data;
  },

  async updatePreferences(updates: {
    pushEnabled?: boolean;
    categoryPreferences?: Partial<Record<NotificationCategory, boolean>>;
  }): Promise<NotificationPreferences> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to update notification preferences.');
    }
    return json.data;
  },

  async recordPromptDismissal(): Promise<void> {
    await authenticatedFetch(`${API_BASE_URL}/notifications/prompt-dismissed`, {
      method: 'POST',
    });
  },

  async sendSelfTestNotification(): Promise<void> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/test-self`, {
      method: 'POST',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to send test notification.');
    }
  },

  /**
   * Explicitly requests browser permission and registers a Web Push subscription.
   * MUST ONLY be invoked inside a user-click handler (never automatically on page load).
   */
  async subscribeToWebPush(): Promise<{
    success: boolean;
    permission: BrowserPermissionState;
    subscription?: SanitizedPushSubscription;
    error?: string;
  }> {
    if (!isWebPushSupported()) {
      return {
        success: false,
        permission: 'unsupported',
        error: isIosNeedsHomeScreenInstall()
          ? 'On iPhone/iPad, tap Share → Add to Home Screen first, then open the installed app to enable push notifications.'
          : 'Push notifications are not supported in this browser or context.',
      };
    }

    const permission = (await Notification.requestPermission()) as BrowserPermissionState;
    if (permission !== 'granted') {
      return {
        success: false,
        permission,
        error:
          permission === 'denied'
            ? 'Notification permission is blocked in your browser settings.'
            : 'Notification permission was dismissed.',
      };
    }

    const registration = await registerNotificationServiceWorker();
    const vapidPublicKey = await getVapidPublicKey();
    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

    let existingSub = await registration.pushManager.getSubscription();
    if (!existingSub) {
      existingSub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }

    const payload = serializeSubscription(existingSub);
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/push-subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to save push subscription on server.');
    }

    return {
      success: true,
      permission: 'granted',
      subscription: json.data,
    };
  },

  /**
   * Silently syncs an ALREADY-GRANTED browser push subscription to backend on login/session restore.
   * Never calls Notification.requestPermission().
   */
  async syncExistingSubscriptionIfGranted(): Promise<boolean> {
    if (!isWebPushSupported() || Notification.permission !== 'granted') {
      return false;
    }

    try {
      const registration = await registerNotificationServiceWorker();
      let sub = await registration.pushManager.getSubscription();
      if (!sub) {
        // Permission is already granted; auto-subscribe silently for the active user session
        const vapidPublicKey = await getVapidPublicKey();
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
        });
      }

      const payload = serializeSubscription(sub);
      const res = await authenticatedFetch(`${API_BASE_URL}/notifications/push-subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch (err) {
      console.warn('[NotificationService] Silent push subscription sync warning:', err);
      return false;
    }
  },

  async unsubscribeFromWebPush(): Promise<void> {
    let endpoint: string | undefined;
    if (isWebPushSupported()) {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe();
        }
      } catch (err) {
        console.warn('[NotificationService] Browser unsubscribe error:', err);
      }
    }

    await authenticatedFetch(`${API_BASE_URL}/notifications/push-subscriptions`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    });
  },

  // ============================================
  // ADMIN MANAGEMENT ENDPOINTS
  // ============================================

  async adminSendNotification(input: {
    title: string;
    message: string;
    category: NotificationCategory;
    targetType: NotificationTargetType;
    recipientId?: string;
    targetClassId?: string;
    redirectUrl?: string;
    priority?: NotificationPriority;
    scheduledFor?: string;
  }) {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/admin/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to send notification.');
    }
    return json;
  },

  async adminGetCampaigns(params?: {
    status?: string;
    category?: string;
    includeArchived?: boolean;
    page?: number;
  }): Promise<{ campaigns: NotificationCampaign[]; total: number }> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.category) query.set('category', params.category);
    if (params?.includeArchived) query.set('includeArchived', 'true');
    if (params?.page) query.set('page', String(params.page));

    const res = await authenticatedFetch(
      `${API_BASE_URL}/notifications/admin/campaigns${query.toString() ? `?${query}` : ''}`
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to fetch notification history.');
    }
    return json.data;
  },

  async adminGetStats(): Promise<AdminNotificationStats> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/admin/stats`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to load notification statistics.');
    }
    return json.data;
  },

  async adminGetTargets(): Promise<AdminNotificationTargets> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/admin/targets`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to load recipient options.');
    }
    return json.data;
  },

  async adminArchiveOrCancelCampaign(
    campaignId: string,
    action: 'archive' | 'cancel'
  ): Promise<void> {
    const res = await authenticatedFetch(
      `${API_BASE_URL}/notifications/admin/campaigns/${campaignId}/archive`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to update campaign.');
    }
  },

  async adminDeleteCampaign(campaignId: string): Promise<void> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/admin/campaigns/${campaignId}`, {
      method: 'DELETE',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to delete campaign.');
    }
  },

  async adminProcessScheduled(): Promise<number> {
    const res = await authenticatedFetch(`${API_BASE_URL}/notifications/admin/process-scheduled`, {
      method: 'POST',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to process scheduled notifications.');
    }
    return json.processedCount || 0;
  },
};
