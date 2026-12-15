import { useEffect, useState } from 'react';
import { ArrowRight, Droplets, UserCheck } from 'lucide-react';
import { UDAIPUR_LOCATIONS } from '../constants/waterData';
import { useTranslation } from '../i18n/index.jsx';
import LanguageSwitcher from './LanguageSwitcher';

const SPLASH_DURATION_MS = 1800;

export default function IntroGate({ initialStep = 'splash', onComplete }) {
  const { t, formatLocality } = useTranslation();
  const [step, setStep] = useState(initialStep);
  const [name, setName] = useState('');
  const [defaultLocality, setDefaultLocality] = useState('');
  const [nameErrorKey, setNameErrorKey] = useState('');

  useEffect(() => {
    if (step !== 'splash') return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const timer = window.setTimeout(
      () => {
        onComplete({ type: 'splash-finished', moveTo: setStep });
      },
      prefersReduced ? 450 : SPLASH_DURATION_MS
    );

    return () => window.clearTimeout(timer);
  }, [step, onComplete]);

  function handleSkipSplash() {
    onComplete({ type: 'splash-finished', moveTo: setStep });
  }

  function handleLoginSubmit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameErrorKey('intro.nameRequired');
      return;
    }

    onComplete({
      type: 'login',
      user: {
        name: trimmed,
        defaultLocality,
        isGuest: false,
        loggedInAt: new Date().toISOString(),
      },
    });
  }

  function handleGuestContinue() {
    onComplete({
      type: 'login',
      user: {
        name: 'Guest',
        defaultLocality,
        isGuest: true,
        loggedInAt: new Date().toISOString(),
      },
    });
  }

  if (step === 'splash') {
    return (
      <div className="intro-screen" role="status" aria-live="polite">
        <div className="splash-card">
          <div className="splash-logo-stage" aria-hidden="true">
            <span className="splash-ring splash-ring-outer" />
            <span className="splash-ring splash-ring-inner" />
            <div className="splash-logo-badge">
              <Droplets size={40} strokeWidth={2.2} />
            </div>
          </div>

          <h1 className="splash-title">JalReport Udaipur</h1>
          <p className="splash-subtitle">{t('intro.splashSubtitle')}</p>

          <div className="splash-loader-track" aria-hidden="true">
            <div className="splash-loader-fill" />
          </div>

          <button
            type="button"
            className="btn-skip-splash"
            onClick={handleSkipSplash}
          >
            {t('intro.continueBtn')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="intro-screen">
      <section className="card login-card">
        <div className="login-top-bar">
          <span className="prototype-badge">{t('intro.setupBadge')}</span>
          <LanguageSwitcher />
        </div>

        <div className="login-logo-header">
          <div className="brand-icon-wrap" aria-hidden="true">
            <Droplets size={22} />
          </div>
          <div>
            <h1 className="login-title">{t('intro.welcomeTitle')}</h1>
          </div>
        </div>

        <p className="login-subtitle">{t('intro.welcomeSubtitle')}</p>

        <form onSubmit={handleLoginSubmit} noValidate className="report-form">
          <div className="form-group">
            <label htmlFor="resident-name" className="form-label">
              {t('intro.nameLabel')} <span className="required-mark">*</span>
            </label>
            <input
              id="resident-name"
              name="residentName"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameErrorKey) setNameErrorKey('');
              }}
              placeholder={t('intro.namePlaceholder')}
              className={`form-control ${nameErrorKey ? 'has-error' : ''}`}
              autoFocus
            />
            {nameErrorKey && <p className="field-error">{t(nameErrorKey)}</p>}
          </div>

          <div className="form-group">
            <label htmlFor="default-locality" className="form-label">
              {t('intro.localityLabel')}{' '}
              <span className="optional-tag">{t('intro.optionalTag')}</span>
            </label>
            <select
              id="default-locality"
              name="defaultLocality"
              value={defaultLocality}
              onChange={(e) => setDefaultLocality(e.target.value)}
              className="form-control"
            >
              <option value="">{t('intro.chooseLater')}</option>
              {UDAIPUR_LOCATIONS.filter((loc) => loc !== 'Other').map((loc) => (
                <option key={loc} value={loc}>
                  {formatLocality(loc)}
                </option>
              ))}
            </select>
          </div>

          <div className="login-actions">
            <button type="submit" className="btn btn-primary btn-full">
              <UserCheck size={18} aria-hidden="true" />
              <span>{t('intro.signInBtn')}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={handleGuestContinue}
            >
              <span>{t('intro.guestBtn')}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
