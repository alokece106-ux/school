// ============================================
// JPID PUBLIC SCHOOL — Notification Context Provider
// ============================================
// Manages real-time in-app notifications (Supabase Realtime + API),
// unread counters, Web Push subscription state, and preferences.
// ============================================

import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { supabase, isFrontendSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import {
  getBrowserPermissionState,
  isIosNeedsHomeScreenInstall,
  isWebPushSupported,
  notificationService,
} from '../services/notifications/notificationService';
import type {
  BrowserPermissionState,
  NotificationCategory,
  NotificationPreferences,
  NotificationRecord,
  SanitizedPushSubscription,
} from '../types/notification';

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const DISMISS_STORAGE_PREFIX = 'jpid_notif_prompt_dismissed_';

function mapRealtimeRow(row: any): NotificationRecord {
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

export interface NotificationContextValue {
  notifications: NotificationRecord[];
  unreadCount: number;
  totalCount: number;
  isLoading: boolean;
  preferences: NotificationPreferences | null;
  subscriptions: SanitizedPushSubscription[];
  permissionState: BrowserPermissionState;
  isPushSupported: boolean;
  isIosNeedsInstall: boolean;
  isSubscribedOnThisDevice: boolean;
  isSubscribing: boolean;
  isPromptDismissed: boolean;
  isPreferencesLoaded: boolean;
  refreshNotifications: () => Promise<void>;
  refreshPreferences: () => Promise<SanitizedPushSubscription[] | null>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  enablePushNotifications: () => Promise<{ success: boolean; error?: string }>;
  disablePushOnThisDevice: () => Promise<void>;
  dismissPrompt: () => Promise<void>;
  updatePreferences: (updates: {
    pushEnabled?: boolean;
    categoryPreferences?: Partial<Record<NotificationCategory, boolean>>;
  }) => Promise<void>;
  sendTestNotification: () => Promise<void>;
}

const DEFAULT_VALUE: NotificationContextValue = {
  notifications: [],
  unreadCount: 0,
  totalCount: 0,
  isLoading: false,
  preferences: null,
  subscriptions: [],
  permissionState: 'default',
  isPushSupported: false,
  isIosNeedsInstall: false,
  isSubscribedOnThisDevice: false,
  isSubscribing: false,
  isPromptDismissed: false,
  isPreferencesLoaded: false,
  refreshNotifications: async () => {},
  refreshPreferences: async () => null,
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  deleteNotification: async () => {},
  enablePushNotifications: async () => ({ success: false }),
  disablePushOnThisDevice: async () => {},
  dismissPrompt: async () => {},
  updatePreferences: async () => {},
  sendTestNotification: async () => {},
};

export const NotificationContext = createContext<NotificationContextValue>(DEFAULT_VALUE);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const activeUserId = user?.userId || user?.id || '';

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [subscriptions, setSubscriptions] = useState<SanitizedPushSubscription[]>([]);
  const [permissionState, setPermissionState] = useState<BrowserPermissionState>(() =>
    getBrowserPermissionState()
  );
  const [isSubscribedOnThisDevice, setIsSubscribedOnThisDevice] = useState<boolean>(false);
  const [isSubscribing, setIsSubscribing] = useState<boolean>(false);
  const [isPromptDismissed, setIsPromptDismissed] = useState<boolean>(false);
  const [isPreferencesLoaded, setIsPreferencesLoaded] = useState<boolean>(false);

  const isPushSupported = isWebPushSupported();
  const isIosNeedsInstall = isIosNeedsHomeScreenInstall();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const checkLocalDeviceSubscription = useCallback(async (accountSubscriptions: SanitizedPushSubscription[] = []) => {
    setPermissionState(getBrowserPermissionState());
    if (!isWebPushSupported()) {
      setIsSubscribedOnThisDevice(false);
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (!sub || Notification.permission !== 'granted') {
        if (mountedRef.current) setIsSubscribedOnThisDevice(false);
        return;
      }
      // Verify the current browser endpoint actually belongs to THIS authenticated user's account
      const belongsToCurrentUser = accountSubscriptions.some((s) => s.endpoint === sub.endpoint);
      if (mountedRef.current) {
        setIsSubscribedOnThisDevice(belongsToCurrentUser);
      }
    } catch {
      if (mountedRef.current) setIsSubscribedOnThisDevice(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated || !activeUserId) return;
    setIsLoading(true);
    try {
      const data = await notificationService.getMyNotifications({ limit: 30 });
      if (!mountedRef.current) return;
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
      setTotalCount(data.total);
    } catch (err) {
      console.warn('[NotificationContext] Failed to load notifications:', err);
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [isAuthenticated, activeUserId]);

  const refreshPreferences = useCallback(async (): Promise<SanitizedPushSubscription[] | null> => {
    if (!isAuthenticated || !activeUserId) return null;
    try {
      const data = await notificationService.getPreferences();
      if (!mountedRef.current) return null;
      setPreferences(data.preferences);
      setSubscriptions(data.subscriptions);

      const localDismissed =
        localStorage.getItem(`${DISMISS_STORAGE_PREFIX}${activeUserId}`) === 'true';
      const backendDismissed = Boolean(data.preferences?.promptDismissedAt);
      setIsPromptDismissed(localDismissed || backendDismissed);
      setIsPreferencesLoaded(true);
      return data.subscriptions;
    } catch (err) {
      console.warn('[NotificationContext] Failed to load preferences:', err);
      if (mountedRef.current) setIsPreferencesLoaded(true);
      return null;
    }
  }, [isAuthenticated, activeUserId]);

  // Initialize / reset notifications on auth changes
  useEffect(() => {
    if (!isAuthenticated || !activeUserId) {
      setNotifications([]);
      setUnreadCount(0);
      setTotalCount(0);
      setPreferences(null);
      setSubscriptions([]);
      setIsSubscribedOnThisDevice(false);
      setIsPromptDismissed(false);
      setIsPreferencesLoaded(false);
      return;
    }

    setIsSubscribedOnThisDevice(false);
    setIsPreferencesLoaded(false);

    const localDismissed =
      localStorage.getItem(`${DISMISS_STORAGE_PREFIX}${activeUserId}`) === 'true';
    setIsPromptDismissed(localDismissed);

    void refreshNotifications();
    void refreshPreferences().then(async (userSubs) => {
      if (!mountedRef.current) return;
      const subsList = userSubs || [];
      await checkLocalDeviceSubscription(subsList);

      // Only auto-sync browser subscription silently if THIS user already has an active subscription
      // (prevents silently hijacking Student B's onboarding when Student A previously granted permission on this device)
      if (subsList.length > 0 && Notification?.permission === 'granted') {
        const synced = await notificationService.syncExistingSubscriptionIfGranted();
        if (synced && mountedRef.current) {
          setIsSubscribedOnThisDevice(true);
        }
      }
    });
  }, [
    isAuthenticated,
    activeUserId,
    refreshNotifications,
    refreshPreferences,
    checkLocalDeviceSubscription,
  ]);

  // Supabase Realtime subscription for live notifications
  useEffect(() => {
    if (!isAuthenticated || !activeUserId || !isFrontendSupabaseConfigured || !UUID_REGEX.test(activeUserId)) {
      return;
    }

    const channel = supabase
      .channel(`notifications-feed-${activeUserId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_user_id=eq.${activeUserId}`,
        },
        (payload) => {
          if (!mountedRef.current) return;

          if (payload.eventType === 'INSERT' && payload.new) {
            const incoming = mapRealtimeRow(payload.new);
            if (!incoming.isArchived) {
              setNotifications((prev) => {
                if (prev.some((n) => n.id === incoming.id)) return prev;
                return [incoming, ...prev].slice(0, 50);
              });
              if (!incoming.isRead) {
                setUnreadCount((c) => c + 1);
              }
              setTotalCount((c) => c + 1);
            }
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = mapRealtimeRow(payload.new);
            setNotifications((prev) => {
              const idx = prev.findIndex((n) => n.id === updated.id);
              if (idx === -1) return prev;
              const wasUnread = !prev[idx].isRead;
              const nowRead = updated.isRead || updated.isArchived;
              if (wasUnread && nowRead) {
                setUnreadCount((c) => Math.max(0, c - 1));
              }
              if (updated.isArchived) {
                return prev.filter((n) => n.id !== updated.id);
              }
              const clone = [...prev];
              clone[idx] = updated;
              return clone;
            });
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = (payload.old as any).id;
            setNotifications((prev) => {
              const target = prev.find((n) => n.id === deletedId);
              if (target && !target.isRead) {
                setUnreadCount((c) => Math.max(0, c - 1));
              }
              return prev.filter((n) => n.id !== deletedId);
            });
            setTotalCount((c) => Math.max(0, c - 1));
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, activeUserId]);

  // Listen to Service Worker push notifications received while page is open
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'JPID_PUSH_RECEIVED' && isAuthenticated) {
        void refreshNotifications();
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [isAuthenticated, refreshNotifications]);

  // Periodic visibility-aware background sync (resilient fallback every 60s)
  useEffect(() => {
    if (!isAuthenticated || !activeUserId) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications();
      }
    }, 60_000);
    return () => clearInterval(interval);
  }, [isAuthenticated, activeUserId, refreshNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    let wasUnread = false;
    setNotifications((prev) =>
      prev.map((n) => {
        if (n.id === id) {
          if (!n.isRead) wasUnread = true;
          return { ...n, isRead: true, readAt: new Date().toISOString() };
        }
        return n;
      })
    );
    if (wasUnread) {
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    try {
      await notificationService.markAsRead(id);
    } catch (err) {
      console.warn('[NotificationContext.markAsRead]', err);
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const markAllAsRead = useCallback(async () => {
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || now })));
    setUnreadCount(0);

    try {
      await notificationService.markAllAsRead();
    } catch (err) {
      console.warn('[NotificationContext.markAllAsRead]', err);
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const deleteNotification = useCallback(async (id: string) => {
    let wasUnread = false;
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.isRead) wasUnread = true;
      return prev.filter((n) => n.id !== id);
    });
    if (wasUnread) {
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setTotalCount((c) => Math.max(0, c - 1));

    try {
      await notificationService.deleteNotification(id);
    } catch (err) {
      console.warn('[NotificationContext.deleteNotification]', err);
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const enablePushNotifications = useCallback(async () => {
    setIsSubscribing(true);
    try {
      const result = await notificationService.subscribeToWebPush();
      setPermissionState(result.permission);
      if (result.success) {
        setIsSubscribedOnThisDevice(true);
        // Ensure pushEnabled preference is also enabled when user actively enables notifications
        const updatedPref = await notificationService.updatePreferences({ pushEnabled: true });
        setPreferences(updatedPref);
        await refreshPreferences();
        return { success: true };
      }
      return { success: false, error: result.error };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to enable push notifications.' };
    } finally {
      if (mountedRef.current) setIsSubscribing(false);
    }
  }, [refreshPreferences]);

  const disablePushOnThisDevice = useCallback(async () => {
    setIsSubscribing(true);
    try {
      await notificationService.unsubscribeFromWebPush();
      setIsSubscribedOnThisDevice(false);
      await refreshPreferences();
    } finally {
      if (mountedRef.current) setIsSubscribing(false);
    }
  }, [refreshPreferences]);

  const dismissPrompt = useCallback(async () => {
    setIsPromptDismissed(true);
    if (activeUserId) {
      localStorage.setItem(`${DISMISS_STORAGE_PREFIX}${activeUserId}`, 'true');
    }
    try {
      await notificationService.recordPromptDismissal();
    } catch {
      // Non-fatal
    }
  }, [activeUserId]);

  const updatePreferences = useCallback(
    async (updates: {
      pushEnabled?: boolean;
      categoryPreferences?: Partial<Record<NotificationCategory, boolean>>;
    }) => {
      const updated = await notificationService.updatePreferences(updates);
      if (mountedRef.current) {
        setPreferences(updated);
      }
    },
    []
  );

  const sendTestNotification = useCallback(async () => {
    await notificationService.sendSelfTestNotification();
    await refreshNotifications();
  }, [refreshNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        totalCount,
        isLoading,
        preferences,
        subscriptions,
        permissionState,
        isPushSupported,
        isIosNeedsInstall,
        isSubscribedOnThisDevice,
        isSubscribing,
        isPromptDismissed,
        isPreferencesLoaded,
        refreshNotifications,
        refreshPreferences,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        enablePushNotifications,
        disablePushOnThisDevice,
        dismissPrompt,
        updatePreferences,
        sendTestNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
