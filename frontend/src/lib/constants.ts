// ============================================
// JPID PUBLIC SCHOOL — Constants
// ============================================

import type { NavLink, SchoolInfo, FooterSection, SectionBlock, GameCategory } from '../types';

export const SCHOOL_INFO: SchoolInfo = {
  name: 'JPID PUBLIC SCHOOL',
  tagline: 'Learning today, making a better tomorrow.',
  coreValues: ['Knowledge', 'Wisdom', 'Excellence'],
  established: 2000,
  address: {
    line1: 'Metukaha Chauraha, Tarapur Khurd',
    line2: '',
    city: 'Bahraich',
    state: 'Uttar Pradesh',
    country: 'India',
  },
};

export const NAV_LINKS: NavLink[] = [
  { labelKey: 'nav.home', path: '/' },
  { labelKey: 'nav.about', path: '/about' },
  { labelKey: 'nav.academics', path: '/academics' },
  { labelKey: 'nav.admission', path: '/admission' },
  { labelKey: 'nav.teachers', path: '/teachers' },
  { labelKey: 'nav.gallery', path: '/gallery' },
  { labelKey: 'nav.games', path: '/games' },
];

export const PORTAL_LOGIN_LINK: NavLink = {
  labelKey: 'auth.portalLogin',
  path: '/login',
  isCTA: true,
};

// Keep for backward compat — still used in footer links
export const FEE_PORTAL_LINK: NavLink = {
  labelKey: 'nav.feePortal',
  path: '/fee-portal',
  isCTA: true,
};

export const FOOTER_SECTIONS: FooterSection[] = [
  {
    titleKey: 'footer.quickLinks',
    links: [
      { labelKey: 'nav.home', path: '/' },
      { labelKey: 'nav.about', path: '/about' },
      { labelKey: 'nav.academics', path: '/academics' },
      { labelKey: 'nav.gallery', path: '/gallery' },
    ],
  },
  {
    titleKey: 'footer.academics',
    links: [
      { labelKey: 'nav.admission', path: '/admission' },
      { labelKey: 'nav.feePortal', path: '/fee-portal' },
      { labelKey: 'nav.games', path: '/games' },
      { labelKey: 'nav.contact', path: '/contact' },
    ],
  },
  {
    titleKey: 'footer.connect',
    links: [
      { labelKey: 'footer.phone', path: '#', isPlaceholder: true },
      { labelKey: 'footer.email', path: '#', isPlaceholder: true },
      { labelKey: 'footer.facebook', path: '#', isPlaceholder: true },
      { labelKey: 'footer.instagram', path: '#', isPlaceholder: true },
    ],
  },
];

export const HOME_SECTIONS: SectionBlock[] = [
  { id: 'introduction', titleKey: 'home.sections.introduction' },
  { id: 'core-values', titleKey: 'home.sections.coreValues' },
  { id: 'academics', titleKey: 'home.sections.academics' },
  { id: 'facilities', titleKey: 'home.sections.facilities' },
  { id: 'achievements', titleKey: 'home.sections.achievements' },
  { id: 'notices', titleKey: 'home.sections.notices' },
  { id: 'gallery', titleKey: 'home.sections.gallery' },
  { id: 'admissions-cta', titleKey: 'home.sections.admissionsCTA' },
  { id: 'fee-portal-cta', titleKey: 'home.sections.feePortalCTA' },
  { id: 'games-cta', titleKey: 'home.sections.gamesCTA' },
];

export const GAME_CATEGORIES: GameCategory[] = [
  { id: 'mathematics', nameKey: 'games.categories.mathematics', descriptionKey: 'games.categories.mathematicsDesc', icon: 'Calculator', accessLevel: 'public' },
  { id: 'quiz', nameKey: 'games.categories.quiz', descriptionKey: 'games.categories.quizDesc', icon: 'HelpCircle', accessLevel: 'public' },
  { id: 'science', nameKey: 'games.categories.science', descriptionKey: 'games.categories.scienceDesc', icon: 'FlaskConical', accessLevel: 'student' },
  { id: 'memory', nameKey: 'games.categories.memory', descriptionKey: 'games.categories.memoryDesc', icon: 'Brain', accessLevel: 'student' },
  { id: 'reasoning', nameKey: 'games.categories.reasoning', descriptionKey: 'games.categories.reasoningDesc', icon: 'Lightbulb', accessLevel: 'student' },
  { id: 'english', nameKey: 'games.categories.english', descriptionKey: 'games.categories.englishDesc', icon: 'BookOpen', accessLevel: 'student' },
  { id: 'puzzle', nameKey: 'games.categories.puzzle', descriptionKey: 'games.categories.puzzleDesc', icon: 'Puzzle', accessLevel: 'student' },
];

// ---------- Admission Constants ----------
export const ADMISSION_CLASSES = [
  'Nursery',
  'LKG',
  'UKG',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
] as const;

export const ADMISSION_GENDERS = ['Male', 'Female', 'Other'] as const;

export const ADMISSION_RELIGIONS = [
  'Hinduism',
  'Islam',
  'Sikhism',
  'Christianity',
  'Jainism',
  'Buddhism',
  'Other',
] as const;

