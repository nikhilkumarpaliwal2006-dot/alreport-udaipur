import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardPlus,
  Database,
  Droplets,
  LogOut,
  Server,
  User,
} from 'lucide-react';
import { isFirebaseConfigured } from './firebase/config';
import { subscribeToReports } from './services/reportService';
import { useTranslation } from './i18n/index.jsx';
import LanguageSwitcher from './components/LanguageSwitcher';
import IntroGate from './components/IntroGate';
import ReportForm from './components/ReportForm';
import Dashboard from './components/Dashboard';

const USER_STORAGE_KEY = 'jalwater_udaipur_user_v1';
const SPLASH_SESSION_KEY = 'jalwater_udaipur_splash_seen';

function getDefaultMode() {
  return isFirebaseConfigured ? 'firestore' : 'backend';
}

function readSavedUser() {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.name === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { t } = useTranslation();
  const [user, setUser] = useState(readSavedUser);
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return !window.sessionStorage.getItem(SPLASH_SESSION_KEY);
    } catch {
      return true;
    }
  });
  const [activeTab, setActiveTab] = useState('report');
  const [mode, setMode] = useState(getDefaultMode);
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [subscriptionNonce, setSubscriptionNonce] = useState(0);
  const [trackingRequest, setTrackingRequest] = useState(null);

  useEffect(() => {
    setIsLoading(true);
    setLoadError('');

    const unsubscribe = subscribeToReports(mode, {
      onData: (items) => {
        setReports(items);
        setIsLoading(false);
        setLoadError('');
      },
      onError: (message) => {
        setLoadError(message);
        setIsLoading(false);
      },
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [mode, subscriptionNonce]);

  const handleIntroComplete = useCallback(
    (action) => {
      if (action.type === 'splash-finished') {
        try {
          window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
        } catch {
          // Ignore storage restrictions
        }

        if (user) {
          setShowSplash(false);
        } else {
          action.moveTo('login');
        }
        return;
      }

      if (action.type === 'login' && action.user) {
        try {
          window.localStorage.setItem(
            USER_STORAGE_KEY,
            JSON.stringify(action.user)
          );
          window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
        } catch {
          // Ignore storage restrictions
        }
        setUser(action.user);
        setShowSplash(false);
      }
    },
    [user]
  );

  function handleResetSession() {
    try {
      window.localStorage.removeItem(USER_STORAGE_KEY);
      window.sessionStorage.removeItem(SPLASH_SESSION_KEY);
    } catch {
      // Ignore storage restrictions
    }
    setUser(null);
    setShowSplash(true);
  }

  function handleSwitchToDemo() {
    setMode('demo');
    setLoadError('');
  }

  function handleReconnectPrimary() {
    setMode(getDefaultMode());
    setLoadError('');
    setSubscriptionNonce((n) => n + 1);
  }

  function handleRetryLoad() {
    setSubscriptionNonce((n) => n + 1);
  }

  function handleTrackReport(referenceNumber) {
    setTrackingRequest({
      referenceNumber,
      nonce: Date.now(),
    });
    setActiveTab('dashboard');
  }

  if (showSplash || !user) {
    return (
      <IntroGate
        initialStep={showSplash ? 'splash' : 'login'}
        onComplete={handleIntroComplete}
      />
    );
  }

  const displayUserName = user.isGuest ? t('intro.guestName') : user.name;

  return (
    <div className="app-shell app-enter">
      <header className="app-header">
        <div className="container header-inner">
          <div className="brand-top">
            <div className="brand-row">
              <div className="brand-icon-wrap" aria-hidden="true">
                <Droplets size={22} />
              </div>
              <div>
                <div className="brand-title-line">
                  <h1>JalReport Udaipur</h1>
                  <span className="prototype-badge">
                    {t('header.prototypeBadge')}
                  </span>
                </div>
                <p className="brand-tagline">{t('header.tagline')}</p>
              </div>
            </div>

            <div className="header-pills">
              <LanguageSwitcher />

              {mode === 'demo' && (
                <div className="mode-pill mode-pill-demo" role="status">
                  <span className="mode-dot" aria-hidden="true" />
                  <span>{t('header.demoMode')}</span>
                  <button
                    type="button"
                    className="btn-inline-link"
                    onClick={handleReconnectPrimary}
                  >
                    {isFirebaseConfigured ? (
                      <Database size={12} aria-hidden="true" />
                    ) : (
                      <Server size={12} aria-hidden="true" />
                    )}
                    <span>
                      {isFirebaseConfigured
                        ? t('header.useFirestore')
                        : t('header.useLiveServer')}
                    </span>
                  </button>
                </div>
              )}

              {mode === 'firestore' && (
                <div className="mode-pill mode-pill-live" role="status">
                  <span className="mode-dot" aria-hidden="true" />
                  <span>{t('header.cloudFirestore')}</span>
                </div>
              )}

              <div className="user-pill">
                <User size={13} aria-hidden="true" />
                <span>{displayUserName}</span>
                <button
                  type="button"
                  className="btn-user-switch"
                  onClick={handleResetSession}
                  title={t('header.switchUserTitle')}
                >
                  <LogOut size={12} aria-hidden="true" />
                  <span>{t('header.switchUser')}</span>
                </button>
              </div>
            </div>
          </div>

          <nav className="tab-nav" aria-label={t('header.navLabel')}>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'report' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('report')}
              aria-current={activeTab === 'report' ? 'page' : undefined}
            >
              <ClipboardPlus size={18} aria-hidden="true" />
              <span>{t('header.tabReport')}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${
                activeTab === 'dashboard' ? 'is-active' : ''
              }`}
              onClick={() => setActiveTab('dashboard')}
              aria-current={activeTab === 'dashboard' ? 'page' : undefined}
            >
              <BarChart3 size={18} aria-hidden="true" />
              <span>{t('header.tabDashboard')}</span>
              <span
                className="tab-count"
                aria-label={t('header.reportsCountAria', {
                  count: reports.length,
                })}
              >
                {reports.length}
              </span>
            </button>
          </nav>
        </div>
      </header>

      <main className="container main-content">
        <div key={activeTab} className="tab-panel-enter">
          {activeTab === 'report' ? (
            <ReportForm
              mode={mode}
              defaultLocality={user.defaultLocality || ''}
              onTrackReport={handleTrackReport}
              onSwitchToDemo={handleSwitchToDemo}
            />
          ) : (
            <Dashboard
              reports={reports}
              isLoading={isLoading}
              error={loadError}
              mode={mode}
              trackingRequest={trackingRequest}
              onRetry={handleRetryLoad}
              onSwitchToDemo={handleSwitchToDemo}
              onGoToReport={() => setActiveTab('report')}
            />
          )}
        </div>
      </main>

      <footer className="container app-footer">
        <p>{t('footer.text')}</p>
      </footer>
    </div>
  );
}
