// ============================================
// JPID PUBLIC SCHOOL — Page Layout
// ============================================

import { Outlet } from 'react-router-dom';
import { Navbar } from '../Navbar/Navbar';
import { Footer } from '../Footer/Footer';
import { ScrollToTop } from '../../common/ScrollToTop';
import { LoginModal } from '../../common/auth/LoginModal';
import './PageLayout.css';

export function PageLayout() {
  return (
    <div className="page-layout">
      <ScrollToTop />
      <Navbar />
      <main className="page-layout__main">
        <Outlet />
      </main>
      <Footer />
      <LoginModal />
    </div>
  );
}
