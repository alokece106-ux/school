// ============================================
// JPID PUBLIC SCHOOL — Gallery Page
// ============================================

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, X, ChevronLeft, ChevronRight, PartyPopper, Palette, Sparkles, Calendar } from 'lucide-react';
import { PageHeader } from '../../../components/common/ui/PageHeader';
import { GALLERY_ITEMS, type GalleryItem } from '../../../lib/galleryData';
import './Gallery.css';

type FilterCategory = 'all' | 'celebrations' | 'cultural' | 'activities';

export function Gallery() {
  const { i18n } = useTranslation();
  const [activeCategory, setActiveCategory] = useState<FilterCategory>('all');
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);

  const isHindi = i18n.language === 'hi';

  const filteredItems = useMemo(() => {
    if (activeCategory === 'all') return GALLERY_ITEMS;
    return GALLERY_ITEMS.filter((item) => item.category === activeCategory);
  }, [activeCategory]);

  const closeLightbox = useCallback(() => {
    setActivePhotoIndex(null);
  }, []);

  const showNext = useCallback(() => {
    setActivePhotoIndex((prev) =>
      prev !== null ? (prev + 1) % filteredItems.length : null
    );
  }, [filteredItems.length]);

  const showPrev = useCallback(() => {
    setActivePhotoIndex((prev) =>
      prev !== null ? (prev - 1 + filteredItems.length) % filteredItems.length : null
    );
  }, [filteredItems.length]);

  // Keyboard navigation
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
    activePhotoIndex !== null ? filteredItems[activePhotoIndex] : null;

  return (
    <>
      <PageHeader titleKey="gallery.title" subtitleKey="gallery.subtitle" />

      <section className="gallery-page">
        <div className="container">
          {/* Filter Tabs */}
          <div className="gallery-page__filters" role="tablist" aria-label="Gallery categories">
            <button
              className={`gallery-page__filter-btn ${activeCategory === 'all' ? 'gallery-page__filter-btn--active' : ''}`}
              onClick={() => {
                setActiveCategory('all');
                setActivePhotoIndex(null);
              }}
              role="tab"
              aria-selected={activeCategory === 'all'}
            >
              <Sparkles size={16} />
              <span>{isHindi ? 'सभी तस्वीरें' : 'All Photos'}</span>
              <span className="gallery-page__filter-count">{GALLERY_ITEMS.length}</span>
            </button>

            <button
              className={`gallery-page__filter-btn ${activeCategory === 'celebrations' ? 'gallery-page__filter-btn--active' : ''}`}
              onClick={() => {
                setActiveCategory('celebrations');
                setActivePhotoIndex(null);
              }}
              role="tab"
              aria-selected={activeCategory === 'celebrations'}
            >
              <PartyPopper size={16} />
              <span>{isHindi ? 'राष्ट्रीय पर्व एवं उत्सव' : 'National Celebrations'}</span>
              <span className="gallery-page__filter-count">
                {GALLERY_ITEMS.filter((i) => i.category === 'celebrations').length}
              </span>
            </button>

            <button
              className={`gallery-page__filter-btn ${activeCategory === 'cultural' ? 'gallery-page__filter-btn--active' : ''}`}
              onClick={() => {
                setActiveCategory('cultural');
                setActivePhotoIndex(null);
              }}
              role="tab"
              aria-selected={activeCategory === 'cultural'}
            >
              <Palette size={16} />
              <span>{isHindi ? 'सांस्कृतिक कार्यक्रम' : 'Cultural Events'}</span>
              <span className="gallery-page__filter-count">
                {GALLERY_ITEMS.filter((i) => i.category === 'cultural').length}
              </span>
            </button>

            <button
              className={`gallery-page__filter-btn ${activeCategory === 'activities' ? 'gallery-page__filter-btn--active' : ''}`}
              onClick={() => {
                setActiveCategory('activities');
                setActivePhotoIndex(null);
              }}
              role="tab"
              aria-selected={activeCategory === 'activities'}
            >
              <Calendar size={16} />
              <span>{isHindi ? 'विशेष सभा एवं कार्यक्रम' : 'Assemblies & Events'}</span>
              <span className="gallery-page__filter-count">
                {GALLERY_ITEMS.filter((i) => i.category === 'activities').length}
              </span>
            </button>
          </div>

          {/* Gallery Grid */}
          <div className="gallery-page__grid">
            {filteredItems.map((item, index) => {
              const title = isHindi ? item.titleHi : item.titleEn;
              const categoryLabel = isHindi ? item.categoryLabelHi : item.categoryLabelEn;

              return (
                <div
                  key={item.id}
                  className="gallery-page__card"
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
                  <div className="gallery-page__img-wrap">
                    <img
                      src={item.src}
                      alt={title}
                      className="gallery-page__img"
                      loading="lazy"
                    />

                    <div className="gallery-page__badge">
                      <PartyPopper size={13} />
                      <span>{categoryLabel}</span>
                    </div>

                    <div className="gallery-page__overlay">
                      <div className="gallery-page__overlay-content">
                        <h3 className="gallery-page__card-title">{title}</h3>
                      </div>
                      <span className="gallery-page__zoom-icon" aria-hidden="true">
                        <Maximize2 size={18} />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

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
    </>
  );
}
