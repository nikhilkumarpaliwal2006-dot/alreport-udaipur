import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Droplets,
  Filter,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  ISSUE_TYPES,
  REPORT_STATUSES,
  UDAIPUR_LOCATIONS,
} from '../constants/waterData';
import { trackReportByReference } from '../services/reportService';
import { useTranslation } from '../i18n/index.jsx';

function getStatusBadgeClass(status) {
  if (status === 'In Progress') return 'status-badge status-in-progress';
  if (status === 'Resolved') return 'status-badge status-resolved';
  return 'status-badge status-open';
}

export default function Dashboard({
  reports,
  isLoading,
  error,
  mode,
  trackingRequest,
  onRetry,
  onSwitchToDemo,
  onGoToReport,
}) {
  const {
    t,
    formatLocality,
    formatIssueType,
    formatStatus,
    formatReportTime,
  } = useTranslation();

  const [localityFilter, setLocalityFilter] = useState('ALL');
  const [issueFilter, setIssueFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [trackInput, setTrackInput] = useState('');
  const [trackValidationKey, setTrackValidationKey] = useState('');
  const [trackErrorState, setTrackErrorState] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [trackedReport, setTrackedReport] = useState(null);

  const performLookup = useCallback(
    async (rawRef) => {
      const trimmed = typeof rawRef === 'string' ? rawRef.trim() : '';
      setTrackValidationKey('');
      setTrackErrorState(null);

      if (!trimmed) {
        setTrackedReport(null);
        setTrackValidationKey('track.emptyError');
        return;
      }

      setIsTracking(true);
      try {
        const result = await trackReportByReference(mode, trimmed);
        setTrackedReport(result);
      } catch (lookupError) {
        setTrackedReport(null);
        if (lookupError?.code === 'NOT_FOUND') {
          setTrackErrorState({
            type: 'not-found',
            ref: lookupError.referenceNumber || trimmed.toUpperCase(),
          });
        } else {
          setTrackErrorState({
            type: 'message',
            text: lookupError?.message || '',
          });
        }
      } finally {
        setIsTracking(false);
      }
    },
    [mode]
  );

  useEffect(() => {
    if (!trackingRequest?.referenceNumber) return;
    setTrackInput(trackingRequest.referenceNumber);
    performLookup(trackingRequest.referenceNumber);
  }, [trackingRequest, performLookup]);

  function handleTrackSubmit(event) {
    event.preventDefault();
    performLookup(trackInput);
  }

  const localityOptions = useMemo(() => {
    const set = new Set(UDAIPUR_LOCATIONS.filter((loc) => loc !== 'Other'));
    reports.forEach((r) => {
      if (r.locality) set.add(r.locality);
    });
    return Array.from(set).sort((a, b) =>
      formatLocality(a).localeCompare(formatLocality(b))
    );
  }, [reports, formatLocality]);

  const filteredReports = useMemo(() => {
    return reports.filter((report) => {
      const matchesLocality =
        localityFilter === 'ALL' || report.locality === localityFilter;
      const matchesIssue =
        issueFilter === 'ALL' || report.issueType === issueFilter;
      const matchesStatus =
        statusFilter === 'ALL' || report.status === statusFilter;
      return matchesLocality && matchesIssue && matchesStatus;
    });
  }, [reports, localityFilter, issueFilter, statusFilter]);

  const groupedLocalities = useMemo(() => {
    const groups = new Map();
    for (const report of filteredReports) {
      const key = report.locality;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(report);
    }

    return Array.from(groups.entries())
      .map(([localityName, items]) => {
        const sortedItems = [...items].sort(
          (a, b) => b.createdAtMs - a.createdAtMs
        );
        return {
          locality: localityName,
          count: sortedItems.length,
          newestMs: sortedItems[0]?.createdAtMs || 0,
          reports: sortedItems,
        };
      })
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.newestMs - a.newestMs;
      });
  }, [filteredReports]);

  const hasActiveFilters =
    localityFilter !== 'ALL' ||
    issueFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const affectedLocalitiesCount = useMemo(
    () => new Set(reports.map((r) => r.locality)).size,
    [reports]
  );

  function clearFilters() {
    setLocalityFilter('ALL');
    setIssueFilter('ALL');
    setStatusFilter('ALL');
  }

  const trackErrorMessage = trackErrorState
    ? trackErrorState.type === 'not-found'
      ? t('track.notFoundDefault', { ref: trackErrorState.ref })
      : trackErrorState.text || t('track.lookupErrorDefault')
    : '';

  return (
    <section className="dashboard-stack">
      <div className="card track-card">
        <div className="track-header">
          <div className="track-title-row">
            <Search size={18} className="accent-icon" aria-hidden="true" />
            <h2>{t('track.heading')}</h2>
          </div>
          <p className="track-subtitle">{t('track.subtitle')}</p>
        </div>

        <form onSubmit={handleTrackSubmit} noValidate className="track-form">
          <div className="track-input-group">
            <label htmlFor="track-reference-input" className="sr-only">
              {t('track.inputAria')}
            </label>
            <input
              id="track-reference-input"
              name="referenceLookup"
              type="text"
              value={trackInput}
              onChange={(e) => {
                setTrackInput(e.target.value);
                if (trackValidationKey) setTrackValidationKey('');
                if (trackErrorState) setTrackErrorState(null);
              }}
              placeholder={t('track.inputPlaceholder')}
              className={`form-control track-input ${
                trackValidationKey ? 'has-error' : ''
              }`}
              aria-invalid={Boolean(trackValidationKey)}
              aria-describedby={
                trackValidationKey ? 'track-input-error' : undefined
              }
              disabled={isTracking}
            />
            <button
              type="submit"
              className="btn btn-primary track-submit-btn"
              disabled={isTracking}
            >
              {isTracking ? (
                <>
                  <Loader2 size={16} className="spin" aria-hidden="true" />
                  <span>{t('track.checkingBtn')}</span>
                </>
              ) : (
                <span>{t('track.submitBtn')}</span>
              )}
            </button>
          </div>

          {trackValidationKey && (
            <p id="track-input-error" className="field-error">
              {t(trackValidationKey)}
            </p>
          )}
        </form>

        {trackErrorMessage && (
          <div className="alert alert-error track-alert" role="alert">
            <AlertCircle size={18} className="alert-icon" aria-hidden="true" />
            <div className="alert-body">
              <p className="alert-title">{t('track.notFoundTitle')}</p>
              <p className="alert-message">{trackErrorMessage}</p>
            </div>
          </div>
        )}

        {trackedReport && (
          <div className="tracked-result" data-testid="tracked-report-result">
            <div className="tracked-result-top">
              <div className="tracked-title-block">
                <strong className="tracked-locality">
                  {formatLocality(trackedReport.locality)}
                </strong>
                <span className="tracked-issue">
                  {formatIssueType(trackedReport.issueType)}
                </span>
              </div>
              <span className={getStatusBadgeClass(trackedReport.status)}>
                {formatStatus(trackedReport.status)}
              </span>
            </div>

            {trackedReport.nearbyLandmark && (
              <div className="report-landmark">
                <MapPin size={12} aria-hidden="true" />
                <span>
                  {t('dashboard.nearbyPrefix', {
                    landmark: trackedReport.nearbyLandmark,
                  })}
                </span>
              </div>
            )}

            <dl className="tracked-meta-grid">
              <div className="tracked-meta-item">
                <dt>{t('track.referenceLabel')}</dt>
                <dd>
                  <span className="report-ref">
                    {trackedReport.referenceNumber}
                  </span>
                </dd>
              </div>
              <div className="tracked-meta-item">
                <dt>{t('track.reportedLabel')}</dt>
                <dd>{formatReportTime(trackedReport.createdAtMs)}</dd>
              </div>
              {trackedReport.statusUpdatedAtIso && (
                <div className="tracked-meta-item">
                  <dt>{t('track.statusChangedLabel')}</dt>
                  <dd>{formatReportTime(trackedReport.statusUpdatedAtMs)}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </div>

      <div className="card overview-card">
        <div className="overview-stats">
          <div className="overview-stat">
            <span className="stat-label">{t('dashboard.totalReports')}</span>
            <strong className="stat-value" data-testid="total-reports">
              {reports.length}
            </strong>
          </div>
          <div className="overview-divider" aria-hidden="true" />
          <div className="overview-stat">
            <span className="stat-label">{t('dashboard.localitiesCount')}</span>
            <strong className="stat-value">{affectedLocalitiesCount}</strong>
          </div>
        </div>

        <div className="overview-filters">
          <div className="filter-header">
            <span className="filter-label-row">
              <Filter size={14} className="accent-icon" aria-hidden="true" />
              <span>{t('dashboard.filterHeading')}</span>
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn-link"
                onClick={clearFilters}
              >
                {t('dashboard.clearFilters', {
                  count: filteredReports.length,
                })}
              </button>
            )}
          </div>

          <div className="filter-grid">
            <div className="filter-field">
              <label htmlFor="filter-locality" className="filter-field-label">
                {t('dashboard.filterLocalityLabel')}
              </label>
              <select
                id="filter-locality"
                value={localityFilter}
                onChange={(e) => setLocalityFilter(e.target.value)}
                className="form-control form-control-compact"
              >
                <option value="ALL">{t('dashboard.allLocalities')}</option>
                {localityOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {formatLocality(loc)}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="filter-issue" className="filter-field-label">
                {t('dashboard.filterIssueLabel')}
              </label>
              <select
                id="filter-issue"
                value={issueFilter}
                onChange={(e) => setIssueFilter(e.target.value)}
                className="form-control form-control-compact"
              >
                <option value="ALL">{t('dashboard.allIssueTypes')}</option>
                {ISSUE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {formatIssueType(type)}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="filter-status" className="filter-field-label">
                {t('dashboard.filterStatusLabel')}
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="form-control form-control-compact"
              >
                <option value="ALL">{t('dashboard.allStatuses')}</option>
                {REPORT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {formatStatus(status)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} className="alert-icon" aria-hidden="true" />
          <div className="alert-body">
            <p className="alert-title">{t('dashboard.loadErrorTitle')}</p>
            <p className="alert-message">{error}</p>
            <div className="alert-actions">
              <button
                type="button"
                className="btn btn-small btn-secondary"
                onClick={onRetry}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{t('dashboard.retryBtn')}</span>
              </button>
              {mode !== 'demo' && (
                <button
                  type="button"
                  className="btn btn-small btn-outline-danger"
                  onClick={onSwitchToDemo}
                >
                  {t('form.switchToDemoBtn')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="card state-card" aria-busy="true">
          <Loader2 size={28} className="spin accent-icon" aria-hidden="true" />
          <p className="state-title">{t('dashboard.loadingTitle')}</p>
          <p className="state-subtitle">{t('dashboard.loadingSubtitle')}</p>
        </div>
      )}

      {!isLoading && !error && reports.length === 0 && (
        <div className="card state-card">
          <div className="empty-icon-wrap" aria-hidden="true">
            <Droplets size={26} />
          </div>
          <p className="state-title">{t('dashboard.emptyTitle')}</p>
          <p className="state-subtitle">{t('dashboard.emptySubtitle')}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onGoToReport}
          >
            {t('dashboard.emptyAction')}
          </button>
        </div>
      )}

      {!isLoading &&
        !error &&
        reports.length > 0 &&
        groupedLocalities.length === 0 && (
          <div className="card state-card">
            <Filter size={26} className="accent-icon" aria-hidden="true" />
            <p className="state-title">{t('dashboard.filteredEmptyTitle')}</p>
            <p className="state-subtitle">
              {t('dashboard.filteredEmptySubtitle')}
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={clearFilters}
            >
              {t('dashboard.clearFiltersBtn')}
            </button>
          </div>
        )}

      {!isLoading && groupedLocalities.length > 0 && (
        <div className="locality-groups">
          {groupedLocalities.map((group, index) => (
            <article
              key={group.locality}
              className="card locality-card"
              style={{ '--card-index': Math.min(index, 6) }}
              data-testid={`locality-group-${group.locality}`}
            >
              <header className="locality-header">
                <div className="locality-title-wrap">
                  <MapPin size={17} className="accent-icon" aria-hidden="true" />
                  <h3 className="locality-name">
                    {formatLocality(group.locality)}
                  </h3>
                </div>
                <span
                  className={`count-badge ${
                    group.count >= 2 ? 'count-badge-hot' : ''
                  }`}
                  data-testid={`locality-count-${group.locality}`}
                >
                  {group.count}{' '}
                  {group.count === 1
                    ? t('dashboard.reportSingular')
                    : t('dashboard.reportPlural')}
                </span>
              </header>

              <ul className="report-list">
                {group.reports.map((report) => (
                  <li key={report.id} className="report-item">
                    <div className="report-top">
                      <div className="report-heading-group">
                        <span className="report-locality-inline">
                          {formatLocality(report.locality)}
                        </span>
                        <span className="report-issue">
                          {formatIssueType(report.issueType)}
                        </span>
                      </div>
                      <span className={getStatusBadgeClass(report.status)}>
                        {formatStatus(report.status)}
                      </span>
                    </div>
                    {report.nearbyLandmark && (
                      <div className="report-landmark">
                        <MapPin size={12} aria-hidden="true" />
                        <span>
                          {t('dashboard.nearbyPrefix', {
                            landmark: report.nearbyLandmark,
                          })}
                        </span>
                      </div>
                    )}
                    <div className="report-bottom">
                      <span className="report-ref">
                        {report.referenceNumber}
                      </span>
                      <span className="report-time">
                        <Clock size={13} aria-hidden="true" />
                        <span>{formatReportTime(report.createdAtMs)}</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
