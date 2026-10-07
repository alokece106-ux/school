// ============================================
// JPID PUBLIC SCHOOL — Login Page
// ============================================
// Dedicated /login route. Shows the public
// homepage with the login modal auto-opened.
// This allows direct URL access to login
// (e.g., bookmarking /login) without replacing
// the homepage as the default landing page.
// ============================================

import { useEffect } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import { Home } from '../Home/Home';

export function LoginPage() {
  const { openLoginModal, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      openLoginModal();
    }
  }, [isAuthenticated, openLoginModal]);

  // Render the homepage underneath the modal
  return <Home />;
}
