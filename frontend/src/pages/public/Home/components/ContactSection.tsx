// ============================================
// JPID PUBLIC SCHOOL — Contact Section
// ============================================

import { useTranslation } from 'react-i18next';
import { MapPin, Phone, Mail, Navigation } from 'lucide-react';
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
              href="tel:+917800760855"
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
          <iframe
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14197.886071447094!2d81.5441161!3d27.572396!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3999a9bd6f836b63%3A0x87af5b918bcfa45b!2sJ.%20P.%20I.%20D.%20Public%20School!5e0!3m2!1sen!2sin!4v1729234567890!5m2!1sen!2sin"
            width="100%"
            height="100%"
            style={{ border: 0 }}
            allowFullScreen={false}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            title={t('home.contact.mapTitle', 'JPID Public School Location')}
            className="contact-home__map-iframe"
          />
        </div>
      </div>
    </section>
  );
}
