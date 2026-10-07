// ============================================
// JPID PUBLIC SCHOOL — Gallery Preview Section
// ============================================

import { useTranslation } from 'react-i18next';
import { ArrowRight, Calendar, PartyPopper, Trophy, Palette, ImageIcon } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './GalleryPreviewSection.css';

const GALLERY_CATEGORIES = [
  { labelKey: 'home.gallery.events', Icon: Calendar },
  { labelKey: 'home.gallery.celebrations', Icon: PartyPopper },
  { labelKey: 'home.gallery.sports', Icon: Trophy },
  { labelKey: 'home.gallery.activities', Icon: Palette },
];

export function GalleryPreviewSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="gallery-preview" aria-label="School Life" ref={ref}>
      <div className="container">
        <div className={`gallery-preview__header ${isVisible ? 'gallery-preview__header--visible' : ''}`}>
          <div className="gallery-preview__accent-line" />
          <h2 className="gallery-preview__heading">{t('home.gallery.heading')}</h2>
        </div>

        <div className={`gallery-preview__grid ${isVisible ? 'gallery-preview__grid--visible' : ''}`}>
          {GALLERY_CATEGORIES.map(({ labelKey, Icon }, index) => (
            <div
              key={labelKey}
              className="gallery-preview__card"
              style={{ transitionDelay: `${index * 100}ms` }}
            >
              <div className="gallery-preview__card-visual">
                <ImageIcon size={32} className="gallery-preview__placeholder-icon" />
                <span className="gallery-preview__placeholder-text">
                  {t('home.gallery.placeholder')}
                </span>
              </div>
              <div className="gallery-preview__card-footer">
                <Icon size={16} />
                <span>{t(labelKey)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className={`gallery-preview__cta-wrap ${isVisible ? 'gallery-preview__cta-wrap--visible' : ''}`}>
          <Button as="link" to="/gallery" variant="outline" size="md">
            {t('home.gallery.cta')}
            <ArrowRight size={16} />
          </Button>
        </div>
      </div>
    </section>
  );
}
