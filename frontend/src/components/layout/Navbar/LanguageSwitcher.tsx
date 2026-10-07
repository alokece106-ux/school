// ============================================
// JPID PUBLIC SCHOOL — Language Switcher
// ============================================

import { useTranslation } from 'react-i18next';

export interface LanguageSwitcherProps {
  variant?: 'compact' | 'full';
  className?: string;
}

export function LanguageSwitcher({ variant = 'compact', className = '' }: LanguageSwitcherProps) {
  const { i18n } = useTranslation();
  const currentLang = i18n.language?.startsWith('hi') ? 'hi' : 'en';

  const switchTo = (lang: string) => {
    i18n.changeLanguage(lang);
  };

  const isFull = variant === 'full';

  return (
    <div
      className={`navbar__lang-switcher ${isFull ? 'navbar__lang-switcher--full' : ''} ${className}`.trim()}
      role="group"
      aria-label="Language selection"
    >
      <button
        type="button"
        className={`navbar__lang-btn ${isFull ? 'navbar__lang-btn--full' : ''} ${currentLang === 'en' ? 'navbar__lang-btn--active' : ''}`}
        onClick={() => switchTo('en')}
        aria-label="Switch to English"
        aria-pressed={currentLang === 'en'}
      >
        {isFull ? 'English' : 'EN'}
      </button>
      <span className="navbar__lang-divider" />
      <button
        type="button"
        className={`navbar__lang-btn ${isFull ? 'navbar__lang-btn--full' : ''} ${currentLang === 'hi' ? 'navbar__lang-btn--active' : ''}`}
        onClick={() => switchTo('hi')}
        aria-label="हिंदी में बदलें"
        aria-pressed={currentLang === 'hi'}
      >
        {isFull ? 'हिन्दी' : 'हिं'}
      </button>
    </div>
  );
}

