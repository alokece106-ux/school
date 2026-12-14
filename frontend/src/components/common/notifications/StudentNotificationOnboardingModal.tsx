// ============================================
// JPID PUBLIC SCHOOL — First-Login Student Notification Popup
// ============================================
// Shown once to authenticated students who haven't enabled Web Push
// or dismissed onboarding. Never auto-requests browser permission.
// ============================================

import { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  CreditCard,
  CalendarCheck,
  BookOpen,
  Megaphone,
  Loader2,
  AlertCircle,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { useNotifications } from '../../../hooks/useNotifications';
import './StudentNotificationOnboardingModal.css';

export function StudentNotificationOnboardingModal() {
  const { isAuthenticated, user } = useAuth();
  const {
    permissionState,
    isPushSupported,
    isIosNeedsInstall,
    isSubscribedOnThisDevice,
    isSubscribing,
    isPromptDismissed,
    isPreferencesLoaded,
    subscriptions,
    enablePushNotifications,
    dismissPrompt,
  } = useNotifications();

  const [isVisible, setIsVisible] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isStudent = Boolean(isAuthenticated && user?.role === 'student');
  const studentKey = user?.userId || user?.id || '';

  useEffect(() => {
    setSuccessMessage(null);
    setErrorMessage(null);
    setIsVisible(false);
  }, [studentKey]);

  useEffect(() => {
    if (!isStudent || !isPreferencesLoaded) {
      if (!successMessage) {
        setIsVisible(false);
      }
      return;
    }

    // Never show if this student already enabled notifications on this device/account,
    // dismissed onboarding, blocked permission, or browser is unsupported (unless iOS Home Screen)
    const hasCompletedOnboarding = isSubscribedOnThisDevice || subscriptions.length > 0;
    if (
      hasCompletedOnboarding ||
      isPromptDismissed ||
      permissionState === 'denied' ||
      (!isPushSupported && !isIosNeedsInstall)
    ) {
      if (!successMessage) {
        setIsVisible(false);
      }
      return;
    }

    // Small delay after login transition so dashboard renders smoothly first
    const timer = setTimeout(() => {
      setIsVisible(true);
    }, 450);

    return () => clearTimeout(timer);
  }, [
    isStudent,
    isPreferencesLoaded,
    isSubscribedOnThisDevice,
    subscriptions.length,
    isPromptDismissed,
    permissionState,
    isPushSupported,
    isIosNeedsInstall,
    successMessage,
  ]);

  if (!isStudent || !isVisible) {
    return null;
  }

  const handleEnable = async () => {
    setErrorMessage(null);
    const result = await enablePushNotifications();
    if (result.success) {
      setSuccessMessage(
        'Notifications enabled successfully! You will now receive important school updates.'
      );
      setTimeout(() => {
        setIsVisible(false);
      }, 2400);
    } else if (result.error) {
      setErrorMessage(result.error);
    }
  };

  const handleMaybeLater = async () => {
    setIsVisible(false);
    await dismissPrompt();
  };

  return (
    <div
      className="student-notif-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-notif-modal-heading"
    >
      <div className="student-notif-modal">
        <button
          type="button"
          className="student-notif-modal__close"
          onClick={() => void handleMaybeLater()}
          aria-label="Close notification prompt"
          disabled={isSubscribing}
        >
          <X size={18} />
        </button>

        {successMessage ? (
          <div className="student-notif-modal__success" role="status">
            <div className="student-notif-modal__success-icon">
              <CheckCircle2 size={32} />
            </div>
            <h2 className="student-notif-modal__heading">All Set!</h2>
            <p className="student-notif-modal__success-text">{successMessage}</p>
          </div>
        ) : (
          <>
            <div className="student-notif-modal__top">
              <div className="student-notif-modal__icon-ring">
                <BellRing size={26} />
              </div>
              <span className="student-notif-modal__badge">STAY CONNECTED</span>
              <h2 id="student-notif-modal-heading" className="student-notif-modal__heading">
                Never Miss Any Update! 🚀
              </h2>
              <p className="student-notif-modal__desc">
                Get instant alerts about everything happening at your school.
              </p>
            </div>

            <ul className="student-notif-modal__benefits">
              <li>
                <CreditCard size={16} />
                <span>Fee reminders</span>
              </li>
              <li>
                <CalendarCheck size={16} />
                <span>Attendance updates</span>
              </li>
              <li>
                <BookOpen size={16} />
                <span>Exams &amp; homework</span>
              </li>
              <li>
                <Megaphone size={16} />
                <span>Latest school announcements</span>
              </li>
            </ul>

            {isIosNeedsInstall && (
              <div className="student-notif-modal__ios-note">
                <Smartphone size={16} />
                <span>
                  On iPhone/iPad, tap Safari <strong>Share</strong> →{' '}
                  <strong>Add to Home Screen</strong>, then open the installed app to enable Web Push.
                </span>
              </div>
            )}

            {errorMessage && (
              <div className="student-notif-modal__error" role="alert">
                <AlertCircle size={15} />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="student-notif-modal__actions">
              {!isIosNeedsInstall && (
                <button
                  type="button"
                  className="student-notif-modal__primary-btn"
                  onClick={() => void handleEnable()}
                  disabled={isSubscribing}
                  id="student-onboarding-enable-btn"
                >
                  {isSubscribing ? (
                    <>
                      <Loader2 size={17} className="notif-spin" />
                      <span>Enabling...</span>
                    </>
                  ) : (
                    <>
                      <BellRing size={17} />
                      <span>Enable Notifications</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                className="student-notif-modal__secondary-btn"
                onClick={() => void handleMaybeLater()}
                disabled={isSubscribing}
                id="student-onboarding-later-btn"
              >
                Maybe Later
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
