// ============================================
// JPID PUBLIC SCHOOL — Gallery Preview Section
// ============================================

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Maximize2, X, ChevronLeft, ChevronRight, PartyPopper } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import { GALLERY_ITEMS, type GalleryItem } from '../../../../lib/galleryData';
import './GalleryPreviewSection.css';

export function GalleryPreviewSection() {
  const { t, i18n } = useTranslation();
  const { ref, isVisible } = useScrollReveal();
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);

  const isHindi = i18n.language === 'hi';

  const closeLightbox = useCallback(() => {
    setActivePhotoIndex(null);
  }, []);

  const showNext = useCallback(() => {
    setActivePhotoIndex((prev) =>
      prev !== null ? (prev + 1) % GALLERY_ITEMS.length : null
    );
  }, []);

  const showPrev = useCallback(() => {
    setActivePhotoIndex((prev) =>
      prev !== null ? (prev - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length : null
    );
  }, []);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (activePhotoIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') showNext();
      if (e.key === 'ArrowLeft') showPrev();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePhotoIndex, closeLightbox, showNext, showPrev]);

  const activePhoto: GalleryItem | null =
    activePhotoIndex !== null ? GALLERY_ITEMS[activePhotoIndex] : null;

  return (
    <section className="gallery-preview" aria-label="School Life" ref={ref}>
      <div className="container">
        {/* Header */}
        <div className={`gallery-preview__header ${isVisible ? 'gallery-preview__header--visible' : ''}`}>
          <div className="gallery-preview__accent-line" />
          <h2 className="gallery-preview__heading">{t('home.gallery.heading')}</h2>
          <p className="gallery-preview__subheading">
            {isHindi
              ? 'राष्ट्रीय पर्व, वार्षिकोत्सव एवं सांस्कृतिक गतिविधियों के अविस्मरणीय पल'
              : 'Glimpses of national celebrations, cultural performances and campus life'}
          </p>
        </div>

        {/* Dynamic Bento Photo Grid */}
        <div className={`gallery-preview__grid ${isVisible ? 'gallery-preview__grid--visible' : ''}`}>
          {GALLERY_ITEMS.map((item, index) => {
            const isFeatured = index === 0 || index === 6;
            const title = isHindi ? item.titleHi : item.titleEn;
            const categoryLabel = isHindi ? item.categoryLabelHi : item.categoryLabelEn;

            return (
              <div
                key={item.id}
                className={`gallery-preview__card ${
                  isFeatured ? 'gallery-preview__card--featured' : ''
                }`}
                style={{ transitionDelay: `${index * 80}ms` }}
                onClick={() => setActivePhotoIndex(index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActivePhotoIndex(index);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`${title} - Click to enlarge`}
              >
                <div className="gallery-preview__img-container">
                  <img
                    src={item.src}
                    alt={title}
                    className="gallery-preview__image"
                    loading="lazy"
                  />

                  {/* Top Badge */}
                  <div className="gallery-preview__badge">
                    <PartyPopper size={13} />
                    <span>{categoryLabel}</span>
                  </div>

                  {/* Gradient Overlay & Caption */}
                  <div className="gallery-preview__overlay">
                    <div className="gallery-preview__overlay-content">
                      <h3 className="gallery-preview__photo-title">{title}</h3>
                    </div>
                    <span className="gallery-preview__zoom-icon" aria-hidden="true">
                      <Maximize2 size={18} />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* View All CTA */}
        <div className={`gallery-preview__cta-wrap ${isVisible ? 'gallery-preview__cta-wrap--visible' : ''}`}>
          <Button as="link" to="/gallery" variant="primary" size="md">
            {t('home.gallery.cta')}
            <ArrowRight size={16} />
          </Button>
        </div>
      </div>

      {/* Lightbox Modal */}
      {activePhoto && (
        <div
          className="gallery-preview__lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={isHindi ? activePhoto.titleHi : activePhoto.titleEn}
          onClick={closeLightbox}
        >
          <div
            className="gallery-preview__lightbox-content"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="gallery-preview__lightbox-close"
              onClick={closeLightbox}
              aria-label="Close photo preview"
            >
              <X size={24} />
            </button>

            <button
              className="gallery-preview__lightbox-nav gallery-preview__lightbox-nav--prev"
              onClick={showPrev}
              aria-label="Previous photo"
            >
              <ChevronLeft size={28} />
            </button>

            <button
              className="gallery-preview__lightbox-nav gallery-preview__lightbox-nav--next"
              onClick={showNext}
              aria-label="Next photo"
            >
              <ChevronRight size={28} />
            </button>

            <div className="gallery-preview__lightbox-img-wrap">
              <img
                src={activePhoto.src}
                alt={isHindi ? activePhoto.titleHi : activePhoto.titleEn}
                className="gallery-preview__lightbox-img"
              />
            </div>

            <div className="gallery-preview__lightbox-caption">
              <span className="gallery-preview__lightbox-category">
                {isHindi ? activePhoto.categoryLabelHi : activePhoto.categoryLabelEn}
              </span>
              <h3 className="gallery-preview__lightbox-title">
                {isHindi ? activePhoto.titleHi : activePhoto.titleEn}
              </h3>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
