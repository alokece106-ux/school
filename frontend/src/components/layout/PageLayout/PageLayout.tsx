import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '../Navbar/Navbar';
import { Footer } from '../Footer/Footer';
import { ScrollToTop } from '../../common/ScrollToTop';
import { LoginModal } from '../../common/auth/LoginModal';
import './PageLayout.css';

export function PageLayout() {
  const location = useLocation();
  const isHomePage = location.pathname === '/';

  return (
    <div className="page-layout">
      <ScrollToTop />
      <Navbar />
      <main className={`page-layout__main ${isHomePage ? 'page-layout__main--flush' : ''}`}>
        <Outlet />
      </main>
      <Footer />
      <LoginModal />
    </div>
  );
}
