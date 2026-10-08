// ============================================
// JPID PUBLIC SCHOOL — In Loving Memory / विनम्र श्रद्धांजलि
// Dedicated memorial tribute section at the bottom of the Home Page
// ============================================

import { useState } from 'react';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './MemorialSection.css';

/**
 * ─────────────────────────────────────────────────────────────
 * PHOTOGRAPH CONFIGURATION:
 * To display the actual photograph of स्व. इन्द्राणी देवी:
 * 1. Place her photograph inside the `frontend/public/images/` directory
 *    (e.g., `frontend/public/images/indrani-devi.jpg`).
 * 2. Update MEMORIAL_PHOTO_URL below with the path:
 *    export const MEMORIAL_PHOTO_URL = '/images/indrani-devi.jpg';
 *
 * NOTE: By default, this is left empty ('') to strictly adhere to
 * the requirement: "Do not use any stock image; keep a replaceable
 * image placeholder for the actual photograph."
 * ─────────────────────────────────────────────────────────────
 */
export const MEMORIAL_PHOTO_URL = '/images/indrani-devi.jpg';

interface MemorialSectionProps {
  /** Optional custom image URL to override MEMORIAL_PHOTO_URL */
  photoSrc?: string;
}

export function MemorialSection({ photoSrc = MEMORIAL_PHOTO_URL }: MemorialSectionProps) {
  const { ref, isVisible } = useScrollReveal({ threshold: 0.15 });
  const [imgError, setImgError] = useState(false);

  const hasPhoto = Boolean(photoSrc && photoSrc.trim().length > 0) && !imgError;

  return (
    <section
      className="memorial-section"
      id="in-loving-memory"
      aria-label="In Loving Memory — विनम्र श्रद्धांजलि"
      ref={ref}
    >
      {/* Peaceful ambient aura */}
      <div className="memorial-section__backdrop" aria-hidden="true" />

      <div
        className={`container memorial-section__container ${
          isVisible ? 'memorial-section__container--visible' : ''
        }`}
      >
        {/* Subtle peaceful Diya (lamp) motif */}
        <div className="memorial-section__ornament" aria-hidden="true">
          <span className="memorial-section__ornament-line" />
          <div className="memorial-section__diya-wrapper">
            <svg
              className="memorial-section__diya-svg"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* Diya Flame */}
              <path
                d="M12 2C12 2 9.5 5.8 9.5 8.5C9.5 9.9 10.6 11 12 11C13.4 11 14.5 9.9 14.5 8.5C14.5 5.8 12 2 12 2Z"
                fill="currentColor"
              />
              {/* Diya Oil Vessel */}
              <path
                d="M3 13.5C3 17.5 7 19.5 12 19.5C17 19.5 21 17.5 21 13.5C21 13.5 19 16 12 16C5 16 3 13.5 3 13.5Z"
                fill="currentColor"
              />
              {/* Diya Stand */}
              <path
                d="M8.5 19.5H15.5V21C15.5 21.4 15.1 21.7 14.7 21.7H9.3C8.9 21.7 8.5 21.4 8.5 21V19.5Z"
                fill="currentColor"
                opacity="0.8"
              />
            </svg>
          </div>
          <span className="memorial-section__ornament-line" />
        </div>

        {/* Section Headings */}
        <div className="memorial-section__header">
          <p className="memorial-section__pretitle">In Loving Memory</p>
          <h2 className="memorial-section__title">विनम्र श्रद्धांजलि</h2>
        </div>

        {/* Dignified Cameo Photograph Frame */}
        <div className="memorial-section__photo-wrapper">
          <div className="memorial-section__frame">
            {hasPhoto ? (
              <img
                src={photoSrc}
                alt="स्व. इन्द्राणी देवी — विनम्र श्रद्धांजलि"
                className="memorial-section__photo"
                onError={() => setImgError(true)}
              />
            ) : (
              <div
                className="memorial-section__placeholder"
                role="img"
                aria-label="स्मृति चित्र स्थान (Photograph Placeholder)"
              >
                {/* Respectful Cameo Silhouette */}
                <div className="memorial-section__placeholder-cameo">
                  <svg
                    className="memorial-section__placeholder-icon"
                    viewBox="0 0 64 64"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    {/* Portrait head */}
                    <circle
                      cx="32"
                      cy="22"
                      r="10.5"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeOpacity="0.75"
                    />
                    {/* Traditional drape / shoulders outline */}
                    <path
                      d="M16 50C16 41 23 34.5 32 34.5C41 34.5 48 41 48 50"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeOpacity="0.75"
                    />
                    {/* Subtle garland / respectful accent */}
                    <path
                      d="M23 41C27 44.5 37 44.5 41 41"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinecap="round"
                      strokeDasharray="2 3"
                      strokeOpacity="0.6"
                    />
                  </svg>
                </div>
                <span className="memorial-section__placeholder-label">
                  स्मृति चित्र
                </span>
                <span className="memorial-section__placeholder-sublabel">
                  (यहाँ फ़ोटो लगाएं)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Prominently Displayed Name */}
        <div className="memorial-section__name-block">
          <h3 className="memorial-section__name">स्व. इन्द्राणी देवी</h3>
          <div className="memorial-section__name-divider" aria-hidden="true">
            <span className="memorial-section__divider-dot" />
          </div>
        </div>

        {/* Tribute Line */}
        <div className="memorial-section__tribute-block">
          <blockquote className="memorial-section__tribute">
            <p className="memorial-section__tribute-text">
              “जिनके स्नेह, संस्कार और आशीर्वाद ने हमारे जीवन को समृद्ध बनाया,
              उनकी स्मृतियाँ सदैव हमारे हृदय में जीवित रहेंगी।”
            </p>
          </blockquote>
        </div>

        {/* Closing Reverence Line */}
        <div className="memorial-section__closing">
          <p className="memorial-section__reverence-text">
            सादर नमन एवं विनम्र श्रद्धांजलि{' '}
            <span
              className="memorial-section__namaste"
              role="img"
              aria-label="हाथ जोड़कर विनम्र प्रणाम"
            >
              🙏
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
