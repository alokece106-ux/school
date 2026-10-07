// ============================================
// JPID PUBLIC SCHOOL — Facilities Section
// ============================================

import { useTranslation } from 'react-i18next';
import {
  Monitor,
  Shield,
  Droplets,
  Bath,
  Container,
  TreePine,
  Fan,
} from 'lucide-react';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './FacilitiesSection.css';

const FACILITIES = [
  { titleKey: 'home.facilities.computerClasses', descKey: 'home.facilities.computerClassesDesc', Icon: Monitor },
  { titleKey: 'home.facilities.cctv', descKey: 'home.facilities.cctvDesc', Icon: Shield },
  { titleKey: 'home.facilities.waterCoolers', descKey: 'home.facilities.waterCoolersDesc', Icon: Droplets },
  { titleKey: 'home.facilities.washrooms', descKey: 'home.facilities.washroomsDesc', Icon: Bath },
  { titleKey: 'home.facilities.waterTank', descKey: 'home.facilities.waterTankDesc', Icon: Container },
  { titleKey: 'home.facilities.playground', descKey: 'home.facilities.playgroundDesc', Icon: TreePine },
  { titleKey: 'home.facilities.fans', descKey: 'home.facilities.fansDesc', Icon: Fan },
];

export function FacilitiesSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="facilities" aria-label="Facilities" ref={ref}>
      <div className="container">
        <div className={`facilities__header ${isVisible ? 'facilities__header--visible' : ''}`}>
          <div className="facilities__accent-line" />
          <h2 className="facilities__heading">{t('home.facilities.heading')}</h2>
          <p className="facilities__subheading">{t('home.facilities.subheading')}</p>
        </div>

        <div className={`facilities__grid ${isVisible ? 'facilities__grid--visible' : ''}`}>
          {FACILITIES.map(({ titleKey, descKey, Icon }, index) => (
            <div
              key={titleKey}
              className="facilities__card"
              style={{ transitionDelay: `${index * 80}ms` }}
            >
              <div className="facilities__card-icon">
                <Icon size={22} />
              </div>
              <div className="facilities__card-body">
                <h3 className="facilities__card-title">{t(titleKey)}</h3>
                <p className="facilities__card-desc">{t(descKey)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
