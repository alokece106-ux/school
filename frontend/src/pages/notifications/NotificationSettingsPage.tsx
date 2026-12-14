// ============================================
// JPID PUBLIC SCHOOL — Notification Settings Page
// ============================================
// Manages:
// 1. Browser Push API permission & multi-device subscription status.
// 2. Category-level notification preferences (separating browser push
//    controls from optional categories, while preserving mandatory
//    security & administrative notifications in in-app history).
// ============================================

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Lock,
  Settings,
  ShieldAlert,
  Smartphone,
  Laptop,
  Send,
  Loader2,
  BellOff,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { Button } from '../../components/common/ui/Button';
import type { NotificationCategory } from '../../types/notification';
import './NotificationsPages.css';

interface CategoryConfigItem {
  key: NotificationCategory;
  title: string;
  description: string;
  mandatory?: boolean;
  roles: Array<'student' | 'teacher' | 'admin'>;
}

const CATEGORY_ITEMS: CategoryConfigItem[] = [
  {
    key: 'announcements',
    title: 'School Announcements',
    description: 'General notices, circulars, and important school updates.',
    roles: ['student', 'teacher', 'admin'],
  },
  {
    key: 'fees',
    title: 'Fees & Receipts',
    description: 'Monthly fee reminders, payment confirmations, and digital receipts.',
    roles: ['student', 'admin'],
  },
  {
    key: 'attendance',
    title: 'Attendance Updates',
    description: 'Student absence alerts, classroom attendance confirmations, and daily status.',
    roles: ['student', 'teacher', 'admin'],
  },
  {
    key: 'examinations',
    title: 'Examinations & Results',
    description: 'Exam schedules, timetables, and published academic results.',
    roles: ['student', 'teacher'],
  },
  {
    key: 'academics',
    title: 'Homework & Academics',
    description: 'Class assignments, study materials, and academic updates.',
    roles: ['student', 'teacher'],
  },
  {
    key: 'events',
    title: 'Holidays & Events',
    description: 'School calendar events, celebrations, and holiday announcements.',
    roles: ['student', 'teacher', 'admin'],
  },
  {
    key: 'admissions',
    title: 'Admissions & Enquiries',
    description: 'New admission enquiries and student admission conversions.',
    roles: ['admin'],
  },
  {
    key: 'complaints',
    title: 'Complaints & Grievances',
    description: 'New complaint submissions requiring administrative review.',
    roles: ['admin'],
  },
  {
    key: 'administrative',
    title: 'Administrative Notices',
    description: 'Staff meetings, timetable changes, salary notices, and official orders.',
    mandatory: true,
    roles: ['student', 'teacher', 'admin'],
  },
  {
    key: 'security',
    title: 'Account Security Updates',
    description: 'Password resets, password changes, and account recovery alerts (always kept in-app).',
    mandatory: true,
    roles: ['student', 'teacher', 'admin'],
  },
  {
    key: 'system',
    title: 'System & Push Delivery Alerts',
    description: 'Critical backend exceptions and Web Push delivery telemetry alerts.',
    mandatory: true,
    roles: ['admin'],
  },
];

export function NotificationSettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    preferences,
    subscriptions,
    permissionState,
    isPushSupported,
    isIosNeedsInstall,
    isSubscribedOnThisDevice,
    isSubscribing,
    enablePushNotifications,
    disablePushOnThisDevice,
    updatePreferences,
    sendTestNotification,
  } = useNotifications();

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);

  const role = user?.role || 'student';
  const backPath =
    role === 'admin'
      ? '/admin/notifications'
      : role === 'teacher'
      ? '/teacher/profile'
      : '/student/dashboard';

  const visibleCategories = CATEGORY_ITEMS.filter((c) => c.roles.includes(role));

  const handleEnableDevicePush = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    const res = await enablePushNotifications();
    if (res.success) {
      setStatusMsg('Push notifications enabled and subscribed for this device.');
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleDisableDevicePush = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    await disablePushOnThisDevice();
    setStatusMsg('Push notifications disabled for this device. In-app notification history remains active.');
  };

  const handleToggleMasterPush = async (checked: boolean) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await updatePreferences({ pushEnabled: checked });
      setStatusMsg(
        checked
          ? 'Web Push delivery enabled across your subscribed devices.'
          : 'Web Push delivery paused. You will still see all notifications in your in-app bell inbox.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update preference.');
    }
  };

  const handleToggleCategory = async (category: NotificationCategory, checked: boolean) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await updatePreferences({
        categoryPreferences: {
          [category]: checked,
        },
      });
      setStatusMsg('Category preferences updated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update category preference.');
    }
  };

  const handleSendTest = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    setIsSendingTest(true);
    try {
      await sendTestNotification();
      setStatusMsg('Test notification dispatched! Check your notification bell and OS notification tray.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send test notification.');
    } finally {
      setIsSendingTest(false);
    }
  };

  const permissionLabel =
    permissionState === 'granted'
      ? 'Browser Permission: Allowed'
      : permissionState === 'denied'
      ? 'Browser Permission: Blocked'
      : permissionState === 'default'
      ? 'Browser Permission: Not Requested'
      : 'Browser Push: Unsupported';

  return (
    <div className="notif-page page-container">
      <header className="notif-page__header">
        <div>
          <div className="notif-page__badge">
            <Settings size={14} />
            <span>Notification Preferences</span>
          </div>
          <h1 className="notif-page__title">Notification Settings</h1>
          <p className="notif-page__subtitle">
            Manage Web Push subscriptions for your devices and customize optional notification categories.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => navigate(backPath)}>
          <ArrowLeft size={15} />
          <span>Back</span>
        </Button>
      </header>

      {statusMsg && (
        <div className="notif-alert notif-alert--success" role="status">
          <CheckCircle2 size={16} />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="notif-alert notif-alert--error" role="alert">
          <ShieldAlert size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="notif-settings-grid">
        {/* Card 1: Browser Push Permission & Devices (Teacher & Admin only) */}
        {role !== 'student' && (
          <section className="notif-settings-card">
          <div className="notif-settings-card__header">
            <div>
              <h2 className="notif-settings-card__title">Device Push Notifications (Web Push)</h2>
              <p className="notif-settings-card__subtitle">
                Receive real-time notifications on desktop and mobile even when the website is closed.
              </p>
            </div>
            <span className={`notif-status-pill notif-status-pill--${permissionState}`}>
              {permissionLabel}
            </span>
          </div>

          {isIosNeedsInstall && (
            <div className="notif-prompt-banner notif-prompt-banner--ios" style={{ marginBottom: 16 }}>
              <div className="notif-prompt-banner__left">
                <Smartphone size={18} />
                <div className="notif-prompt-banner__desc">
                  <strong>iPhone / iPad Instructions:</strong> Safari requires installing JPID School as a Home Screen app before push notifications can be enabled. Tap <strong>Share</strong> → <strong>Add to Home Screen</strong>, then open from the Home Screen icon.
                </div>
              </div>
            </div>
          )}

          {permissionState === 'denied' && (
            <div className="notif-prompt-banner notif-prompt-banner--blocked" style={{ marginBottom: 16 }}>
              <div className="notif-prompt-banner__left">
                <ShieldAlert size={18} />
                <div className="notif-prompt-banner__desc">
                  <strong>Notifications are currently blocked by your browser.</strong> To unblock: click the lock/tune icon next to the website URL → <strong>Site settings</strong> → set <strong>Notifications</strong> to <strong>Allow</strong>, then refresh this page.
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {isPushSupported && permissionState !== 'denied' && (
              isSubscribedOnThisDevice ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleDisableDevicePush()}
                  disabled={isSubscribing}
                >
                  <BellOff size={15} />
                  <span>Disable Push on This Device</span>
                </Button>
              ) : (
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => void handleEnableDevicePush()}
                  disabled={isSubscribing}
                >
                  {isSubscribing ? (
                    <Loader2 size={15} className="notif-spin" />
                  ) : (
                    <BellRing size={15} />
                  )}
                  <span>Enable Push on This Device</span>
                </Button>
              )
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleSendTest()}
              disabled={isSendingTest}
            >
              {isSendingTest ? <Loader2 size={15} className="notif-spin" /> : <Send size={15} />}
              <span>Send Test Notification</span>
            </Button>
          </div>

          {subscriptions.length > 0 && (
            <div className="notif-device-list">
              <strong style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                Active Registered Devices ({subscriptions.length})
              </strong>
              {subscriptions.map((sub) => (
                <div key={sub.id} className="notif-device-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {sub.platform === 'desktop' ? <Laptop size={16} /> : <Smartphone size={16} />}
                    <span>{sub.deviceLabel}</span>
                  </div>
                  <span style={{ fontSize: '0.76rem', color: '#16a34a', fontWeight: 700 }}>
                    Active
                  </span>
                </div>
              ))}
            </div>
          )}
          </section>
        )}

        {/* Card 2: Global Push Delivery Channel Switch */}
        <section className="notif-settings-card">
          <div className="notif-category-row" style={{ border: 'none', padding: 0 }}>
            <div className="notif-category-row__info">
              <div className="notif-category-row__title">
                <span>Receive Browser Push Alerts</span>
              </div>
              <p className="notif-category-row__desc">
                Pause or resume browser push alerts across all your devices. Your in-app notification history is always preserved even when push is paused.
              </p>
            </div>
            <label className="notif-toggle" aria-label="Receive Browser Push Alerts">
              <input
                type="checkbox"
                checked={preferences?.pushEnabled !== false}
                onChange={(e) => void handleToggleMasterPush(e.target.checked)}
              />
              <span className="notif-toggle__slider" />
            </label>
          </div>
        </section>

        {/* Card 3: Category Preferences */}
        <section className="notif-settings-card">
          <div className="notif-settings-card__header">
            <div>
              <h2 className="notif-settings-card__title">Notification Categories</h2>
              <p className="notif-settings-card__subtitle">
                Disable optional topics anytime. Mandatory security and administrative alerts always remain available in-app.
              </p>
            </div>
          </div>

          <div className="notif-category-list">
            {visibleCategories.map((cat) => {
              const isEnabled = cat.mandatory
                ? true
                : preferences?.categoryPreferences?.[cat.key] !== false;

              return (
                <div key={cat.key} className="notif-category-row">
                  <div className="notif-category-row__info">
                    <div className="notif-category-row__title">
                      <span>{cat.title}</span>
                      {cat.mandatory && (
                        <span className="notif-category-row__mandatory-badge">
                          <Lock size={11} />
                          <span>Always On (In-App)</span>
                        </span>
                      )}
                    </div>
                    <p className="notif-category-row__desc">{cat.description}</p>
                  </div>

                  <label className="notif-toggle" aria-label={cat.title}>
                    <input
                      type="checkbox"
                      checked={isEnabled}
                      disabled={Boolean(cat.mandatory)}
                      onChange={(e) => void handleToggleCategory(cat.key, e.target.checked)}
                    />
                    <span className="notif-toggle__slider" />
                  </label>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
