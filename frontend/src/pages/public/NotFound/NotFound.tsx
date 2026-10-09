// ============================================
// JPID PUBLIC SCHOOL — 404 Not Found Page
// ============================================

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Home, Compass, GraduationCap, Phone, BookOpen } from 'lucide-react';
import './NotFound.css';

export function NotFound() {
  const { t, i18n } = useTranslation();
  const isHindi = i18n.language === 'hi';

  return (
    <section className="not-found-page" aria-labelledby="not-found-title">
      <div className="not-found-card">
        <div className="not-found-badge">
          <Compass size={16} aria-hidden="true" />
          <span>{isHindi ? 'त्रुटि ४०४ • मार्ग उपलब्ध नहीं' : 'Error 404 • Page Not Found'}</span>
        </div>

        <div className="not-found-code">404</div>

        <h1 id="not-found-title" className="not-found-title">
          {isHindi ? 'यह पृष्ठ उपलब्ध नहीं है' : 'Lost Your Way?'}
        </h1>

        <p className="not-found-desc">
          {isHindi
            ? 'क्षमा करें, जिस पृष्ठ की आप तलाश कर रहे हैं वह मौजूद नहीं है या स्थानांतरित कर दिया गया है।'
            : 'The page you are looking for might have been moved, renamed, or is temporarily unavailable.'}
        </p>

        <div className="not-found-actions">
          <Link to="/" className="not-found-btn not-found-btn--primary">
            <Home size={18} aria-hidden="true" />
            <span>{t('common.backToHome', 'Back to Home')}</span>
          </Link>
          <Link to="/admission" className="not-found-btn not-found-btn--secondary">
            <GraduationCap size={18} aria-hidden="true" />
            <span>{isHindi ? 'प्रवेश जानकारी' : 'Admissions'}</span>
          </Link>
        </div>

        <div>
          <div className="not-found-links-title">
            {isHindi ? 'महत्वपूर्ण लिंक्स' : 'Helpful Quick Links'}
          </div>
          <div className="not-found-quick-links">
            <Link to="/academics" className="not-found-quick-link">
              <BookOpen size={15} aria-hidden="true" />
              <span>{isHindi ? 'शैक्षणिक पाठ्यक्रम' : 'Academics'}</span>
            </Link>
            <Link to="/contact" className="not-found-quick-link">
              <Phone size={15} aria-hidden="true" />
              <span>{isHindi ? 'संपर्क करें' : 'Contact Us'}</span>
            </Link>
            <Link to="/gallery" className="not-found-quick-link">
              <Compass size={15} aria-hidden="true" />
              <span>{isHindi ? 'विद्यालय गैलरी' : 'Campus Gallery'}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default NotFound;
