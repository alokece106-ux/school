// ============================================
// JPID PUBLIC SCHOOL — Gallery Data
// Authentic photographs from school events & celebrations
// ============================================

export interface GalleryItem {
  id: string;
  src: string;
  titleEn: string;
  titleHi: string;
  category: 'celebrations' | 'cultural' | 'activities';
  categoryLabelEn: string;
  categoryLabelHi: string;
  featured?: boolean;
}

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'patriotic-floor-dance',
    src: '/images/gallery/patriotic-floor-dance.jpg',
    titleEn: 'Tricolor Patriotic Classical Dance',
    titleHi: 'तिरंगा देशभक्ति शास्त्रीय नृत्य',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: true,
  },
  {
    id: 'gandhi-shastri-jayanti',
    src: '/images/gallery/gandhi-shastri-jayanti.jpg',
    titleEn: 'Gandhi & Shastri Jayanti Commemoration',
    titleHi: 'गांधी एवं शास्त्री जयंती स्मृति सभा',
    category: 'activities',
    categoryLabelEn: 'Assemblies & Events',
    categoryLabelHi: 'विशेष सभा एवं कार्यक्रम',
    featured: true,
  },
  {
    id: 'stage-drama-performance',
    src: '/images/gallery/stage-drama-performance.png',
    titleEn: 'Historic Theatrical Drama & Act',
    titleHi: 'ऐतिहासिक नाटक एवं मंच अभिनय',
    category: 'cultural',
    categoryLabelEn: 'Drama & Cultural',
    categoryLabelHi: 'नाटक एवं अभिनय',
    featured: true,
  },
  {
    id: 'cultural-dance-1',
    src: '/images/gallery/cultural-dance-1.jpg',
    titleEn: 'Patriotic Dance & Cultural Celebration',
    titleHi: 'देशभक्ति नृत्य एवं सांस्कृतिक उत्सव',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: false,
  },
  {
    id: 'cultural-skit-act',
    src: '/images/gallery/cultural-skit-act.jpg',
    titleEn: 'Traditional Stage Storytelling & Skit',
    titleHi: 'पारंपरिक मंच एकांकी एवं नाट्य प्रस्तुति',
    category: 'cultural',
    categoryLabelEn: 'Drama & Cultural',
    categoryLabelHi: 'नाटक एवं अभिनय',
    featured: false,
  },
  {
    id: 'tricolor-group-celebration',
    src: '/images/gallery/tricolor-group-celebration.jpg',
    titleEn: 'National Pride & Tricolor Assembly',
    titleHi: 'राष्ट्रीय गौरव एवं तिरंगा समूहगान',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: false,
  },
  {
    id: 'patriotic-group-dance',
    src: '/images/gallery/patriotic-group-dance.jpg',
    titleEn: 'Tricolor Unity Dance Performance',
    titleHi: 'तिरंगा समरसता समूह नृत्य',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: false,
  },
  {
    id: 'cultural-dance-2',
    src: '/images/gallery/cultural-dance-2.jpg',
    titleEn: 'Traditional Stage Performance',
    titleHi: 'पारंपरिक मंच प्रस्तुति',
    category: 'cultural',
    categoryLabelEn: 'Cultural Events',
    categoryLabelHi: 'सांस्कृतिक कार्यक्रम',
    featured: false,
  },
  {
    id: 'celebration-performance',
    src: '/images/gallery/celebration-performance.jpg',
    titleEn: 'Spirited Student Performance',
    titleHi: 'उत्साहपूर्ण देशभक्ति प्रस्तुति',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: false,
  },
  {
    id: 'stage-celebration',
    src: '/images/gallery/stage-celebration.jpg',
    titleEn: 'Annual Function Dance Celebration',
    titleHi: 'वार्षिकोत्सव नृत्य प्रस्तुति',
    category: 'cultural',
    categoryLabelEn: 'Cultural Events',
    categoryLabelHi: 'सांस्कृतिक कार्यक्रम',
    featured: false,
  },
];
