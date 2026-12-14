import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Navbar } from '../Navbar/Navbar';
import { Footer } from '../Footer/Footer';
import { ScrollToTop } from '../../common/ScrollToTop';
import { LoginModal } from '../../common/auth/LoginModal';
import { StudentNotificationOnboardingModal } from '../../common/notifications/StudentNotificationOnboardingModal';
import './PageLayout.css';

export function PageLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isHomePage = location.pathname === '/';

  // Handle Service Worker notification click navigation when tab is already open
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      if (
        event.data?.type === 'JPID_NAVIGATE' &&
        typeof event.data.url === 'string' &&
        event.data.url.startsWith('/')
      ) {
        navigate(event.data.url);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [navigate]);

  return (
    <div className="page-layout">
      <ScrollToTop />
      <Navbar />
      <main className={`page-layout__main ${isHomePage ? 'page-layout__main--flush' : ''}`}>
        <Outlet />
      </main>
      <Footer />
      <LoginModal />
      <StudentNotificationOnboardingModal />
    </div>
  );
}
