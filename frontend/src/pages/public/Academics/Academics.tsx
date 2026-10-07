// ============================================
// JPID PUBLIC SCHOOL — Academics Page
// ============================================

import { PageHeader } from '../../../components/common/ui/PageHeader';
import { AcademicSection } from '../Home/components/AcademicSection';

export function Academics() {
  return (
    <>
      <PageHeader titleKey="academics.title" subtitleKey="academics.subtitle" />
      <AcademicSection />
    </>
  );
}
