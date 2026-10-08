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
    id: 'cultural-dance-1',
    src: '/images/gallery/cultural-dance-1.jpg',
    titleEn: 'Patriotic Dance & Cultural Celebration',
    titleHi: 'देशभक्ति नृत्य एवं सांस्कृतिक उत्सव',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: true,
  },
  {
    id: 'patriotic-group-dance',
    src: '/images/gallery/patriotic-group-dance.jpg',
    titleEn: 'Tricolor Unity Dance Performance',
    titleHi: 'तिरंगा समरसता समूह नृत्य',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: true,
  },
  {
    id: 'cultural-dance-2',
    src: '/images/gallery/cultural-dance-2.jpg',
    titleEn: 'Traditional Stage Performance',
    titleHi: 'पारंपरिक मंच प्रस्तुति',
    category: 'cultural',
    categoryLabelEn: 'Cultural Events',
    categoryLabelHi: 'सांस्कृतिक कार्यक्रम',
    featured: true,
  },
  {
    id: 'celebration-performance',
    src: '/images/gallery/celebration-performance.jpg',
    titleEn: 'Spirited Student Performance',
    titleHi: 'उत्साहपूर्ण देशभक्ति प्रस्तुति',
    category: 'celebrations',
    categoryLabelEn: 'Celebrations',
    categoryLabelHi: 'उत्सव',
    featured: true,
  },
  {
    id: 'stage-celebration',
    src: '/images/gallery/stage-celebration.jpg',
    titleEn: 'Annual Function Dance Celebration',
    titleHi: 'वार्षिकोत्सव नृत्य प्रस्तुति',
    category: 'cultural',
    categoryLabelEn: 'Cultural Events',
    categoryLabelHi: 'सांस्कृतिक कार्यक्रम',
    featured: true,
  },
];
