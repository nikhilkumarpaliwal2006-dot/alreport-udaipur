import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import en from './en';
import hi from './hi';

export const LANGUAGE_STORAGE_KEY = 'jalreport_udaipur_lang_v1';
export const SUPPORTED_LANGUAGES = ['en', 'hi'];

const TRANSLATIONS = { en, hi };

const LanguageContext = createContext(null);

function readInitialLanguage() {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'en';
}

function getByPath(obj, dotPath) {
  const parts = dotPath.split('.');
  let current = obj;
  for (const part of parts) {
    if (current == null || typeof current !== 'object') {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function interpolate(template, vars = {}) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{(\w+)\}/g, (_match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : ''
  );
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readInitialLanguage);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage restrictions
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      const dict = TRANSLATIONS[language] || en;
      document.title = dict.meta.pageTitle;
    }
  }, [language]);

  const setLanguage = useCallback((nextLang) => {
    if (SUPPORTED_LANGUAGES.includes(nextLang)) {
      setLanguageState(nextLang);
    }
  }, []);

  const value = useMemo(() => {
    const dict = TRANSLATIONS[language] || en;

    const t = (key, vars) => {
      const raw = getByPath(dict, key) ?? getByPath(en, key) ?? key;
      return typeof raw === 'string' ? interpolate(raw, vars) : String(raw);
    };

    const formatLocality = (canonicalLocality) => {
      if (!canonicalLocality) return '';
      return dict.localities?.[canonicalLocality] || canonicalLocality;
    };

    const formatIssueType = (canonicalIssueType) => {
      if (!canonicalIssueType) return '';
      return dict.issueTypes?.[canonicalIssueType] || canonicalIssueType;
    };

    const formatStatus = (canonicalStatus) => {
      if (!canonicalStatus) return '';
      return dict.statuses?.[canonicalStatus] || canonicalStatus;
    };

    const formatReportTime = (timestampMs) => {
      const date = new Date(timestampMs);
      const diffSeconds = Math.max(
        0,
        Math.floor((Date.now() - timestampMs) / 1000)
      );

      let relative = '';
      if (diffSeconds < 60) {
        relative = t('dashboard.justNow');
      } else if (diffSeconds < 3600) {
        relative = t('dashboard.minutesAgo', {
          count: Math.floor(diffSeconds / 60),
        });
      } else if (diffSeconds < 86400) {
        relative = t('dashboard.hoursAgo', {
          count: Math.floor(diffSeconds / 3600),
        });
      } else {
        relative = t('dashboard.daysAgo', {
          count: Math.floor(diffSeconds / 86400),
        });
      }

      const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
      const formattedClock = date.toLocaleString(locale, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });

      return `${relative} · ${formattedClock}`;
    };

    return {
      language,
      setLanguage,
      t,
      formatLocality,
      formatIssueType,
      formatStatus,
      formatReportTime,
    };
  }, [language, setLanguage]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return ctx;
}
