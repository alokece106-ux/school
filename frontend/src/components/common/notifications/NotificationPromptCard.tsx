// ============================================
// JPID PUBLIC SCHOOL — Notification Permission Prompt UI
// ============================================
// Placed on Student and Teacher dashboards.
// Strict compliance:
// - NEVER requests browser permission automatically on page load.
// - Permission prompt ONLY triggers on explicit "Enable Notifications" click.
// - Respects "Maybe Later" dismissal cleanly.
// - Shows enabled state, blocked instructions, iOS Home Screen guidance,
//   and quick navigation to Notification Settings.
// ============================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CheckCircle2,
  ShieldAlert,
  Settings,
  Smartphone,
  Loader2,
  X,
} from 'lucide-react';
import { useNotifications } from '../../../hooks/useNotifications';
import { Button } from '../ui/Button';
import './NotificationPromptCard.css';

interface NotificationPromptCardProps {
  audience: 'student' | 'teacher';
}

export function NotificationPromptCard({ audience }: NotificationPromptCardProps) {
  const {
    permissionState,
    isPushSupported,
    isIosNeedsInstall,
    isSubscribedOnThisDevice,
    isSubscribing,
    isPromptDismissed,
    enablePushNotifications,
    dismissPrompt,
  } = useNotifications();

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [justEnabled, setJustEnabled] = useState<boolean>(false);
  const [showBlockedHelp, setShowBlockedHelp] = useState<boolean>(false);

  const handleEnableClick = async () => {
    setFeedbackError(null);
    const result = await enablePushNotifications();
    if (result.success) {
      setJustEnabled(true);
    } else if (result.error) {
      setFeedbackError(result.error);
    }
  };

  // State 1: Already granted and subscribed on this device -> Compact active status pill
  if (permissionState === 'granted' && isSubscribedOnThisDevice) {
    return (
      <div className="notif-prompt-banner notif-prompt-banner--active" role="status">
        <div className="notif-prompt-banner__left">
          <div className="notif-prompt-banner__icon notif-prompt-banner__icon--success">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="notif-prompt-banner__title">
              {justEnabled ? 'Notifications enabled successfully!' : 'Push Notifications Enabled'}
            </div>
            <div className="notif-prompt-banner__desc">
              {audience === 'student'
                ? 'You will receive fee receipts, attendance alerts, and exam updates on this device.'
                : 'You will receive attendance confirmations, timetable changes, and administrative notices on this device.'}
            </div>
          </div>
        </div>
        <Link to="/notifications/settings" className="notif-prompt-banner__settings-link">
          <Settings size={15} />
          <span>Notification Settings</span>
        </Link>
      </div>
    );
  }

  // State 2: iOS Safari not yet added to Home Screen
  if (isIosNeedsInstall && !isPromptDismissed) {
    return (
      <div className="notif-prompt-banner notif-prompt-banner--ios">
        <div className="notif-prompt-banner__left">
          <div className="notif-prompt-banner__icon notif-prompt-banner__icon--info">
            <Smartphone size={18} />
          </div>
          <div>
            <div className="notif-prompt-banner__title">
              Enable iPhone / iPad Push Notifications
            </div>
            <div className="notif-prompt-banner__desc">
              Tap the Safari <strong>Share</strong> icon and choose{' '}
              <strong>Add to Home Screen</strong>, then open JPID School from your Home Screen to enable push alerts.
            </div>
          </div>
        </div>
        <div className="notif-prompt-banner__actions">
          <Link to="/notifications/settings" className="notif-prompt-banner__settings-link">
            <Settings size={15} />
            <span>Settings</span>
          </Link>
          <button
            type="button"
            className="notif-prompt-banner__dismiss-icon"
            onClick={() => void dismissPrompt()}
            aria-label="Dismiss notification prompt"
            title="Maybe Later"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    );
  }

  // State 3: Browser blocked notifications -> Show instructions
  if (permissionState === 'denied') {
    return (
      <div className="notif-prompt-banner notif-prompt-banner--blocked">
        <div className="notif-prompt-banner__left">
          <div className="notif-prompt-banner__icon notif-prompt-banner__icon--warn">
            <ShieldAlert size={18} />
          </div>
          <div>
            <div className="notif-prompt-banner__title">
              Browser Push Notifications Are Blocked
            </div>
            <div className="notif-prompt-banner__desc">
              In-app notifications still work in the bell menu, but browser alerts are blocked.
              {showBlockedHelp && (
                <div className="notif-prompt-banner__blocked-steps">
                  <strong>How to re-enable in Chrome / Mobile:</strong>
                  <ul>
                    <li>Click the lock/tune icon next to the website address bar.</li>
                    <li>Select <strong>Site settings</strong> (or Permissions) → <strong>Notifications</strong>.</li>
                    <li>Change from Block to <strong>Allow</strong>, then reload this page.</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="notif-prompt-banner__actions">
          <button
            type="button"
            className="notif-prompt-banner__help-btn"
            onClick={() => setShowBlockedHelp((v) => !v)}
          >
            {showBlockedHelp ? 'Hide Steps' : 'How to Unblock'}
          </button>
          <Link to="/notifications/settings" className="notif-prompt-banner__settings-link">
            <Settings size={15} />
            <span>Settings</span>
          </Link>
        </div>
      </div>
    );
  }

  // State 4: If user clicked Maybe Later previously or browser unsupported, do NOT nag repeatedly
  if (!isPushSupported || (isPromptDismissed && permissionState === 'default')) {
    return null;
  }

  // State 5: Default or granted-without-subscription -> Explicit Opt-in Prompt
  return (
    <div className="notif-prompt-banner notif-prompt-banner--default" id="notification-permission-prompt">
      <div className="notif-prompt-banner__left">
        <div className="notif-prompt-banner__icon notif-prompt-banner__icon--gold">
          <BellRing size={20} />
        </div>
        <div>
          <div className="notif-prompt-banner__title">
            {audience === 'student'
              ? 'Stay Updated with Real-Time School Notifications'
              : 'Enable Faculty Instant Notifications'}
          </div>
          <div className="notif-prompt-banner__desc">
            {audience === 'student'
              ? 'Get instant alerts for fee receipts, attendance updates, exam schedules, homework, and school notices—even when the browser is closed.'
              : 'Receive instant updates for attendance confirmations, staff meetings, timetable changes, and administrative circulars.'}
          </div>
          {feedbackError && (
            <div className="notif-prompt-banner__error" role="alert">
              {feedbackError}
            </div>
          )}
        </div>
      </div>

      <div className="notif-prompt-banner__actions">
        <Button
          variant="accent"
          size="sm"
          onClick={() => void handleEnableClick()}
          disabled={isSubscribing}
          id="btn-enable-notifications"
        >
          {isSubscribing ? (
            <>
              <Loader2 size={15} className="notif-spin" />
              <span>Enabling...</span>
            </>
          ) : (
            <>
              <BellRing size={15} />
              <span>Enable Notifications</span>
            </>
          )}
        </Button>

        {permissionState === 'default' && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void dismissPrompt()}
            disabled={isSubscribing}
            id="btn-maybe-later-notifications"
          >
            Maybe Later
          </Button>
        )}

        <Link to="/notifications/settings" className="notif-prompt-banner__settings-link">
          <Settings size={15} />
          <span>Settings</span>
        </Link>
      </div>
    </div>
  );
}
