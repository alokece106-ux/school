// ============================================
// JPID PUBLIC SCHOOL — About / Our Story Page
// ============================================

import { useScrollReveal } from '../../../hooks/useScrollReveal';
import { PageHeader } from '../../../components/common/ui/PageHeader';
import {
  ImageIcon,
  TreePine,
  Monitor,
  ChevronRight,
  Sprout,
} from 'lucide-react';
import './About.css';

// ---------------------------------------------------------------------------
// Image Placeholder Component
// ---------------------------------------------------------------------------
// Replace `src` with a real image path when available.
// If `src` is empty / undefined, a tasteful placeholder is rendered.
// ---------------------------------------------------------------------------
interface StoryImageProps {
  src?: string;
  alt: string;
  placeholderLabel?: string;
  caption?: string;
  className?: string;
}

function StoryImage({ src, alt, placeholderLabel, caption, className = '' }: StoryImageProps) {
  const hasImage = src && src.trim().length > 0;

  return (
    <div className={className}>
      {hasImage ? (
        <>
          <img src={src} alt={alt} loading="lazy" />
          {caption && <span className="about-growing__gallery-caption">{caption}</span>}
        </>
      ) : (
        <div className="about-image-placeholder">
          <div className="about-image-placeholder__icon">
            <ImageIcon size={22} />
          </div>
          <span className="about-image-placeholder__label">{placeholderLabel || alt}</span>
          <span className="about-image-placeholder__caption">Photo coming soon</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Scroll-Reveal Wrapper
// ---------------------------------------------------------------------------
function Reveal({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const { ref, isVisible } = useScrollReveal({ threshold: 0.12 });

  return (
    <div
      ref={ref as React.RefObject<HTMLDivElement>}
      className={`about-reveal ${isVisible ? 'about-reveal--visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Image paths — centralised so photos can be swapped in one place.
// Set the value to a real path (e.g. "/images/history/tree-classroom.jpg")
// to replace the placeholder.
// ---------------------------------------------------------------------------
const IMAGES = {
  heroHistory: '',             // HISTORY_HERO — old school / founder photograph
  historyPhoto01: '',          // HISTORY_PHOTO_01
  treeClassroom: '',           // TREE_CLASSROOM_PHOTO
  historyPhoto02: '',          // HISTORY_PHOTO_02
  historyPhoto03: '',          // HISTORY_PHOTO_03
  historyPhoto04: '',          // HISTORY_PHOTO_04
  foundersPhoto: '',           // FOUNDERS_PHOTO
};

// ---------------------------------------------------------------------------
// Timeline data
// ---------------------------------------------------------------------------
const TIMELINE_STEPS = [
  { label: 'टाट-पट्टी' },
  { label: 'छप्पर' },
  { label: 'टिन शेड' },
  { label: 'पक्की छत' },
  { label: 'आज का विद्यालय' },
];

// ---------------------------------------------------------------------------
// Milestone data
// ---------------------------------------------------------------------------
const MILESTONES = [
  { value: '2000+', label: 'Students who have completed their education from the JPID family' },
  { value: '25+', label: 'Years of educational journey' },
  { value: '100%', label: 'Board result achievement' },
  { value: 'Hundreds', label: 'Of students currently learning and growing with JPID' },
];

// ---------------------------------------------------------------------------
// Comparison data
// ---------------------------------------------------------------------------
const EARLY_STAGE = [
  'Tree-shade classroom',
  'टाट-पट्टी (mat seating)',
  'Limited resources',
  'Open-air learning environment',
];

const PRESENT_DAY = [
  'Fan in every classroom',
  'CCTV cameras for safety',
  'Water cooler',
  'Separate toilets for boys and girls',
  'Better classroom infrastructure',
  'Growing learning environment',
];

// =====================================================================
// About Page Component
// =====================================================================
export function About() {
  const milestonesReveal = useScrollReveal({ threshold: 0.15 });

  return (
    <>
      <PageHeader titleKey="about.title" subtitleKey="about.subtitle" />

      {/* ========== 1. SECTION HERO ========== */}
      <section className="about-hero about-story-section" aria-label="Our Story">
        <div className="container">
          <Reveal>
            <div className="about-hero__inner">
              {/* Text Side */}
              <div className="about-hero__content">
                <div className="about-hero__badge">
                  <Sprout size={14} />
                  <span>Our Story</span>
                </div>

                <h2 className="about-hero__title">
                  A Journey That Began With a Vision
                </h2>

                <p className="about-hero__subtitle-hi">
                  एक छोटे से गाँव से शुरू हुआ एक बड़ा सपना
                </p>

                <p className="about-hero__text">
                  एक छोटे से प्रयास से शुरू हुई यह यात्रा आज सैकड़ों बच्चों के सपनों और उज्ज्वल भविष्य की नींव बन चुकी है।
                </p>
              </div>

              {/* Image Side */}
              <StoryImage
                src={IMAGES.heroHistory}
                alt="JPID Public School — Historical Photograph"
                placeholderLabel="School History / Founder Photo"
                className="about-hero__image-wrap"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 2. THE BEGINNING ========== */}
      <section className="about-story-section about-story-section--alt" aria-label="The Beginning">
        <div className="container">
          <Reveal>
            <div className="about-section-header">
              <div className="about-section-header__accent" />
              <h2 className="about-section-header__heading">The Beginning</h2>
            </div>
          </Reveal>

          <Reveal>
            <div className="about-beginning__inner">
              <div className="about-beginning__text">
                <p>
                  लगभग वर्ष 2000 के आसपास, एक गाँव के शिक्षक अपने बच्चों की पढ़ाई के साथ-साथ आसपास के बच्चों को भी ट्यूशन पढ़ाया करते थे। पढ़ाना उनके लिए केवल एक काम नहीं, बल्कि एक जुनून था।
                </p>
                <p>
                  हर बच्चे को उसकी समझ के अनुसार पढ़ाना उनकी विशेषता थी। कठिन से कठिन विषय को भी वे अलग-अलग तरीकों, रोज़मर्रा के उदाहरणों और आसपास की दुनिया से जोड़कर बच्चों को समझाते थे। कभी खेल-खेल में, कभी प्रयोगों के माध्यम से और कभी प्रकृति को देखकर — सीखना बच्चों के लिए एक अनुभव बन जाता था।
                </p>
              </div>

              <StoryImage
                src={IMAGES.historyPhoto01}
                alt="JPID Public School — Early Days"
                placeholderLabel="HISTORY_PHOTO_01"
                className="about-beginning__image-wrap"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 3. THE VISION ========== */}
      <section className="about-story-section about-vision" aria-label="The Vision">
        <div className="container">
          <Reveal>
            <div className="about-vision__inner">
              <div className="about-vision__quote-mark">"</div>
              <blockquote className="about-vision__quote">
                हर बच्चे को समझकर पढ़ाना, और सीखने को उसके लिए आसान एवं आनंददायक बनाना।
              </blockquote>
              <div className="about-vision__divider" />
              <p className="about-vision__text">
                बच्चों के बीच बढ़ते उत्साह और सीखने की इच्छा ने उन्हें एक विद्यालय शुरू करने के लिए प्रेरित किया — एक ऐसा विद्यालय जहाँ गाँव के बच्चों को अच्छी और गुणवत्तापूर्ण शिक्षा मिल सके।
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 4. UNDER THE TREE ========== */}
      <section className="about-story-section about-story-section--alt about-tree" aria-label="Where It All Began">
        <div className="container">
          <Reveal>
            <div className="about-section-header">
              <div className="about-section-header__accent" />
              <h2 className="about-section-header__heading">Where It All Began</h2>
            </div>
          </Reveal>

          <Reveal>
            <p className="about-tree__highlight">
              "न कमरे थे, न पक्की छत — लेकिन एक सपना था।"
            </p>

            <p className="about-tree__text">
              शुरुआत आसान नहीं थी। विद्यालय के लिए न पक्के कमरे थे और न पर्याप्त संसाधन। इसलिए बगीचे में पेड़ की छाँव के नीचे टाट-पट्टी बिछाकर बच्चों को बैठाया गया और वहीं से पढ़ाई शुरू हुई।
            </p>
          </Reveal>

          <Reveal>
            <StoryImage
              src={IMAGES.treeClassroom}
              alt="JPID Public School — Classroom Under the Tree"
              placeholderLabel="TREE_CLASSROOM_PHOTO"
              className="about-tree__image-wrap"
            />
          </Reveal>

          {/* Timeline */}
          <Reveal>
            <div className="about-timeline">
              <div className="about-timeline__track">
                {TIMELINE_STEPS.map((step, i) => (
                  <div key={i} className="about-timeline__step">
                    <div className="about-timeline__dot" />
                    <span className="about-timeline__label">{step.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 5. GROWING WITH TIME ========== */}
      <section className="about-story-section" aria-label="Growing With Time">
        <div className="container">
          <Reveal>
            <div className="about-section-header">
              <div className="about-section-header__accent" />
              <h2 className="about-section-header__heading">From a Small Beginning to a Growing School</h2>
            </div>
          </Reveal>

          <Reveal>
            <p className="about-growing__text">
              समय के साथ वही टाट-पट्टी की कक्षाएँ छप्पर तक पहुँचीं, फिर टिन शेड आया और धीरे-धीरे पक्की छतों वाला विद्यालय आकार लेने लगा।
            </p>
          </Reveal>

          <Reveal>
            <div className="about-growing__gallery">
              <StoryImage
                src={IMAGES.historyPhoto02}
                alt="JPID Public School — Growth Phase"
                placeholderLabel="HISTORY_PHOTO_02"
                caption="Early growth"
                className="about-growing__gallery-item"
              />
              <StoryImage
                src={IMAGES.historyPhoto03}
                alt="JPID Public School — Development"
                placeholderLabel="HISTORY_PHOTO_03"
                caption="Building foundations"
                className="about-growing__gallery-item"
              />
              <StoryImage
                src={IMAGES.historyPhoto04}
                alt="JPID Public School — Present Day"
                placeholderLabel="HISTORY_PHOTO_04"
                caption="JPID today"
                className="about-growing__gallery-item"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 6. A JOURNEY TOGETHER ========== */}
      <section className="about-story-section about-story-section--alt" aria-label="A Journey Built Together">
        <div className="container">
          <Reveal>
            <div className="about-section-header">
              <div className="about-section-header__accent" />
              <h2 className="about-section-header__heading">A Journey Built Together</h2>
            </div>
          </Reveal>

          <Reveal>
            <div className="about-together__inner">
              <div className="about-together__text">
                <p>
                  इस पूरे सफर में उनकी पत्नी ने भी कदम-कदम पर उनका साथ दिया।
                </p>
                <p>
                  विद्यालय की शुरुआत के दिनों में संसाधनों की कमी थी। उद्घाटन के अवसर पर बच्चों के लिए भोजन की व्यवस्था करने के लिए उन्होंने स्वयं खाना बनाया और बच्चों को अपने हाथों से खिलाया।
                </p>
                <p>
                  उस दिन से लेकर आज तक, विद्यालय से जुड़े हर छोटे-बड़े कार्य में उनका सहयोग और साथ इस यात्रा का महत्वपूर्ण हिस्सा रहा।
                </p>

                <div className="about-together__highlight">
                  यह विद्यालय केवल एक व्यक्ति के सपने से नहीं, बल्कि दो लोगों के समर्पण, विश्वास और निरंतर प्रयास से आगे बढ़ा।
                </div>
              </div>

              <StoryImage
                src={IMAGES.foundersPhoto}
                alt="JPID Public School — Founders"
                placeholderLabel="FOUNDERS_PHOTO"
                className="about-together__image-wrap"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 7. FROM THEN TO NOW ========== */}
      <section className="about-story-section" aria-label="From Then to Now">
        <div className="container">
          <Reveal>
            <div className="about-section-header" style={{ textAlign: 'center' }}>
              <div className="about-section-header__accent about-section-header__accent--center" />
              <h2 className="about-section-header__heading">From the Shade of a Tree to Today's Classrooms</h2>
            </div>
          </Reveal>

          <Reveal>
            <div className="about-comparison__grid">
              {/* Early Stage */}
              <div className="about-comparison__column">
                <div className="about-comparison__column-title">
                  <div className="about-comparison__column-icon about-comparison__column-icon--past">
                    <TreePine size={18} />
                  </div>
                  Early Days
                </div>
                <div className="about-comparison__list">
                  {EARLY_STAGE.map((item, i) => (
                    <div key={i} className="about-comparison__item">
                      <ChevronRight size={16} className="about-comparison__item-icon" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Present Day */}
              <div className="about-comparison__column">
                <div className="about-comparison__column-title">
                  <div className="about-comparison__column-icon about-comparison__column-icon--present">
                    <Monitor size={18} />
                  </div>
                  Present Day
                </div>
                <div className="about-comparison__list">
                  {PRESENT_DAY.map((item, i) => (
                    <div key={i} className="about-comparison__item about-comparison__item--present">
                      <ChevronRight size={16} className="about-comparison__item-icon" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ========== 8. JOURNEY IN NUMBERS ========== */}
      <section
        className="about-story-section about-story-section--primary about-milestones"
        aria-label="Our Journey in Numbers"
        ref={milestonesReveal.ref as React.RefObject<HTMLElement>}
      >
        <div className="container">
          <Reveal>
            <div className="about-section-header" style={{ textAlign: 'center' }}>
              <div className="about-section-header__accent about-section-header__accent--center" />
              <h2 className="about-section-header__heading">Our Journey in Numbers</h2>
            </div>
          </Reveal>

          <div className={`about-milestones__grid ${milestonesReveal.isVisible ? 'about-milestones__grid--visible' : ''}`}>
            {MILESTONES.map((m, index) => (
              <div
                key={index}
                className="about-milestones__card"
                style={{ transitionDelay: `${index * 100}ms` }}
              >
                <div className="about-milestones__value">{m.value}</div>
                <div className="about-milestones__label">{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========== 9. THE JOURNEY CONTINUES ========== */}
      <section className="about-story-section about-continues" aria-label="The Journey Continues">
        <div className="container">
          <Reveal>
            <div className="about-continues__inner">
              <div className="about-section-header" style={{ textAlign: 'center' }}>
                <div className="about-section-header__accent about-section-header__accent--center" />
                <h2 className="about-section-header__heading">The Journey Continues</h2>
              </div>

              <p className="about-continues__text">
                आज JPID परिवार से 2,000+ विद्यार्थी अपनी शिक्षा पूरी कर चुके हैं और सैकड़ों बच्चे वर्तमान में यहाँ शिक्षा प्राप्त कर रहे हैं।
              </p>

              <p className="about-continues__text">
                एक छोटे से गाँव में एक शिक्षक के सपने से शुरू हुई यह यात्रा आज भी जारी है।
              </p>

              <p className="about-continues__text">
                हर नया विद्यार्थी इस कहानी का एक नया अध्याय है। हर शिक्षक उस सपने को आगे बढ़ाने वाली एक नई कड़ी है। और हर बच्चे का उज्ज्वल भविष्य इस यात्रा की सबसे बड़ी उपलब्धि है।
              </p>

              <p className="about-continues__final-quote">
                "From a tree's shade to a place of learning."
              </p>

              <div className="about-continues__school-name">JPID PUBLIC SCHOOL</div>
              <div className="about-continues__tagline">Learning today, making a better tomorrow.</div>
              <div className="about-continues__accent" />
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
