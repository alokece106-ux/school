import assert from 'node:assert';

interface OnboardingDecisionInput {
  isAuthenticated: boolean;
  role: string;
  isPreferencesLoaded: boolean;
  isSubscribedOnThisDevice: boolean;
  userSubscriptionsCount: number;
  isPromptDismissedForUser: boolean;
  permissionState: 'granted' | 'denied' | 'default' | 'unsupported';
  isPushSupported: boolean;
  isIosNeedsInstall: boolean;
}

function shouldShowStudentOnboardingPopup(input: OnboardingDecisionInput): boolean {
  if (!input.isAuthenticated || input.role !== 'student') return false;
  if (!input.isPreferencesLoaded) return false;

  const hasCompletedOnboarding =
    input.isSubscribedOnThisDevice || input.userSubscriptionsCount > 0;

  if (
    hasCompletedOnboarding ||
    input.isPromptDismissedForUser ||
    input.permissionState === 'denied' ||
    (!input.isPushSupported && !input.isIosNeedsInstall)
  ) {
    return false;
  }

  return true;
}

function runOnboardingTests() {
  console.log('====================================================');
  console.log('🔔 STUDENT ONBOARDING POPUP VISIBILITY TESTS');
  console.log('====================================================\n');

  // 1. First login of a new student -> popup appears
  assert.strictEqual(
    shouldShowStudentOnboardingPopup({
      isAuthenticated: true,
      role: 'student',
      isPreferencesLoaded: true,
      isSubscribedOnThisDevice: false,
      userSubscriptionsCount: 0,
      isPromptDismissedForUser: false,
      permissionState: 'default',
      isPushSupported: true,
      isIosNeedsInstall: false,
    }),
    true,
    'First login of new student must show onboarding popup'
  );
  console.log('  ✓ Case 1: First login of new student -> popup appears');

  // 2. Logout from Student A (who granted permission on this browser) & login as Student B
  // Browser permission is 'granted', but Student B has 0 subscriptions in backend & did not dismiss
  assert.strictEqual(
    shouldShowStudentOnboardingPopup({
      isAuthenticated: true,
      role: 'student',
      isPreferencesLoaded: true,
      isSubscribedOnThisDevice: false, // verified per-account endpoint ownership
      userSubscriptionsCount: 0,
      isPromptDismissedForUser: false,
      permissionState: 'granted',
      isPushSupported: true,
      isIosNeedsInstall: false,
    }),
    true,
    'Switching to another new student on same browser must show onboarding popup'
  );
  console.log('  ✓ Case 2: Logout and login with another new student on same browser -> popup appears');

  // 3. Refresh after dismissing -> popup does not reappear
  assert.strictEqual(
    shouldShowStudentOnboardingPopup({
      isAuthenticated: true,
      role: 'student',
      isPreferencesLoaded: true,
      isSubscribedOnThisDevice: false,
      userSubscriptionsCount: 0,
      isPromptDismissedForUser: true,
      permissionState: 'default',
      isPushSupported: true,
      isIosNeedsInstall: false,
    }),
    false,
    'Dismissed student must not see popup again on refresh'
  );
  console.log('  ✓ Case 3: Refresh after dismissing -> popup does not reappear');

  // 4. Previously enabled student -> popup does not reappear
  assert.strictEqual(
    shouldShowStudentOnboardingPopup({
      isAuthenticated: true,
      role: 'student',
      isPreferencesLoaded: true,
      isSubscribedOnThisDevice: true,
      userSubscriptionsCount: 1,
      isPromptDismissedForUser: false,
      permissionState: 'granted',
      isPushSupported: true,
      isIosNeedsInstall: false,
    }),
    false,
    'Previously enabled student must not see popup again'
  );
  console.log('  ✓ Case 4: Previously enabled student -> popup does not reappear');

  // 5. Denied browser permission -> popup does not reappear
  assert.strictEqual(
    shouldShowStudentOnboardingPopup({
      isAuthenticated: true,
      role: 'student',
      isPreferencesLoaded: true,
      isSubscribedOnThisDevice: false,
      userSubscriptionsCount: 0,
      isPromptDismissedForUser: false,
      permissionState: 'denied',
      isPushSupported: true,
      isIosNeedsInstall: false,
    }),
    false,
    'Denied permission must not repeatedly display popup'
  );
  console.log('  ✓ Case 5: Denied browser permission -> popup does not reappear');

  console.log('\n🎉 ALL 5 STUDENT ONBOARDING POPUP TESTS PASSED!\n');
}

runOnboardingTests();
