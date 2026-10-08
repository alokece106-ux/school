// ============================================
// JPID PUBLIC SCHOOL — Home Page
// ============================================

import { HeroSection } from './components/HeroSection';
import { StatsSection } from './components/StatsSection';
import { AboutSection } from './components/AboutSection';
import { ValuesSection } from './components/ValuesSection';
import { PrincipalSection } from './components/PrincipalSection';
import { FacilitiesSection } from './components/FacilitiesSection';
import { AcademicSection } from './components/AcademicSection';
import { AdmissionsSection } from './components/AdmissionsSection';
import { GamesSection } from './components/GamesSection';
import { GalleryPreviewSection } from './components/GalleryPreviewSection';
import { ContactSection } from './components/ContactSection';
import { FinalCTASection } from './components/FinalCTASection';
import { MemorialSection } from './components/MemorialSection';

export function Home() {
  return (
    <>
      <HeroSection />
      <StatsSection />
      <AboutSection />
      <ValuesSection />
      <PrincipalSection />
      <FacilitiesSection />
      <AcademicSection />
      <AdmissionsSection />
      <GamesSection />
      <GalleryPreviewSection />
      <ContactSection />
      <FinalCTASection />
      <MemorialSection />
    </>
  );
}
