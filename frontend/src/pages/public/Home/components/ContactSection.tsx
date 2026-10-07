// ============================================
// JPID PUBLIC SCHOOL — Contact Section
// ============================================

import { useTranslation } from 'react-i18next';
import { MapPin, Phone, Mail, Navigation, MapIcon } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './ContactSection.css';

export function ContactSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="contact-home" aria-label="Contact Information" ref={ref}>
      <div className={`container contact-home__inner ${isVisible ? 'contact-home__inner--visible' : ''}`}>
        <div className="contact-home__info">
          <div className="contact-home__accent-line" />
          <h2 className="contact-home__heading">{t('home.contact.heading')}</h2>

          <div className="contact-home__details">
            <div className="contact-home__detail">
              <div className="contact-home__detail-icon">
                <MapPin size={20} />
              </div>
              <div>
                <p>{t('home.contact.addressLine1')}</p>
                <p>{t('home.contact.addressLine2')}</p>
                <p>{t('home.contact.addressLine3')}</p>
              </div>
            </div>

            <div className="contact-home__detail">
              <div className="contact-home__detail-icon">
                <Phone size={20} />
              </div>
              <p>{t('home.contact.phone')}</p>
            </div>

            <div className="contact-home__detail">
              <div className="contact-home__detail-icon">
                <Mail size={20} />
              </div>
              <p>{t('home.contact.email')}</p>
            </div>
          </div>

          <div className="contact-home__actions">
            <Button
              as="a"
              href="tel:+919839428705"
              variant="accent"
              size="sm"
            >
              <Phone size={14} />
              {t('home.contact.callBtn')}
            </Button>
            <Button
              as="a"
              href="mailto:jpidpschool@gmail.com"
              variant="outline"
              size="sm"
            >
              <Mail size={14} />
              {t('home.contact.emailBtn')}
            </Button>
            <Button
              as="a"
              href="https://www.google.com/maps/search/?api=1&query=Metukaha+Chauraha+Tarapur+Khurd+Bahraich+Uttar+Pradesh+India"
              variant="outline"
              size="sm"
            >
              <Navigation size={14} />
              {t('home.contact.directionsBtn')}
            </Button>
          </div>
        </div>

        <div className="contact-home__map">
          <div className="contact-home__map-placeholder">
            <MapIcon size={40} />
            <span>{t('home.contact.mapPlaceholder')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
