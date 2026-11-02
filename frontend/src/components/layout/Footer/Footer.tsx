// ============================================
// JPID PUBLIC SCHOOL — Footer Component
// ============================================

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Phone, Mail, MapPin } from 'lucide-react';
import './Footer.css';

const QUICK_LINKS = [
  { labelKey: 'nav.home', path: '/' },
  { labelKey: 'nav.about', path: '/about' },
  { labelKey: 'nav.academics', path: '/academics' },
  { labelKey: 'nav.gallery', path: '/gallery' },
];

const ACADEMIC_LINKS = [
  { labelKey: 'nav.admission', path: '/admission' },
  { labelKey: 'nav.feePortal', path: '/fee-portal' },
  { labelKey: 'nav.games', path: '/games' },
  { labelKey: 'nav.contact', path: '/contact' },
];

export function Footer() {
  const { t } = useTranslation();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer" role="contentinfo">
      <div className="container">
        {/* Main Grid */}
        <div className="footer__grid">
          {/* Brand Column */}
          <div className="footer__brand">
            <div className="footer__brand-logo">
              <div className="footer__brand-icon">JPID</div>
              <span className="footer__brand-name">{t('common.schoolName')}</span>
            </div>
            <p className="footer__brand-tagline">"{t('common.tagline')}"</p>
            <a
              href="https://www.google.com/maps/place/J.+P.+I.+D.+Public+School/@27.5612355,81.5594319,12.22z/data=!4m6!3m5!1s0x3999a9bd6f836b63:0x87af5b918bcfa45b!8m2!3d27.572396!4d81.5441161!16s%2Fg%2F11rv5bm4lx?authuser=1&entry=ttu&g_ep=EgoyMDI2MTAxNC4wIKXMDSoASAFQAw%3D%3D"
              target="_blank"
              rel="noopener noreferrer"
              className="footer__brand-address footer__address-link"
              title="Open JPID Public School location on Google Maps"
            >
              <MapPin size={14} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '4px' }} />
              {t('footer.address')}
            </a>
            <div className="footer__brand-contact">
              <a href="tel:+917800760855" className="footer__contact-link">
                <Phone size={14} />
                {t('footer.phone')}
              </a>
              <a href="mailto:jpidpschool@gmail.com" className="footer__contact-link">
                <Mail size={14} />
                {t('footer.email')}
              </a>
            </div>
            <span className="footer__brand-established">{t('common.established')}</span>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="footer__section-title">{t('footer.quickLinks')}</h3>
            <ul className="footer__links">
              {QUICK_LINKS.map((link) => (
                <li key={link.labelKey}>
                  <Link to={link.path} className="footer__link">
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Academics & More */}
          <div>
            <h3 className="footer__section-title">{t('footer.academics')}</h3>
            <ul className="footer__links">
              {ACADEMIC_LINKS.map((link) => (
                <li key={link.labelKey}>
                  <Link to={link.path} className="footer__link">
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Connect */}
          <div>
            <h3 className="footer__section-title">{t('footer.connect')}</h3>
            <ul className="footer__links">
              <li>
                <a href="tel:+917800760855" className="footer__link">
                  <Phone size={14} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '4px' }} />
                  {t('footer.phone')}
                </a>
              </li>
              <li>
                <a href="mailto:jpidpschool@gmail.com" className="footer__link">
                  <Mail size={14} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '4px' }} />
                  {t('footer.email')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="footer__bottom">
          <p className="footer__copyright">
            {t('footer.copyright', { year: currentYear })}
          </p>
          <div className="footer__legal">
            <Link to="#" className="footer__legal-link">{t('footer.privacyPolicy')}</Link>
            <Link to="#" className="footer__legal-link">{t('footer.termsConditions')}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
