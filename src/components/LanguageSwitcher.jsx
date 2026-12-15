import { Languages } from 'lucide-react';
import { useTranslation } from '../i18n/index.jsx';

export default function LanguageSwitcher() {
  const { language, setLanguage, t } = useTranslation();

  return (
    <div
      className="lang-switcher"
      role="group"
      aria-label={t('header.languageLabel')}
    >
      <Languages size={14} className="lang-icon" aria-hidden="true" />
      <button
        type="button"
        className={`lang-btn ${language === 'en' ? 'is-active' : ''}`}
        aria-pressed={language === 'en'}
        onClick={() => setLanguage('en')}
      >
        English
      </button>
      <button
        type="button"
        className={`lang-btn ${language === 'hi' ? 'is-active' : ''}`}
        aria-pressed={language === 'hi'}
        onClick={() => setLanguage('hi')}
      >
        हिंदी
      </button>
    </div>
  );
}
