import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  ISSUE_TYPES,
  MAX_DESCRIPTION_LENGTH,
  MAX_LANDMARK_LENGTH,
  MAX_LOCATION_LENGTH,
  MAX_PHOTO_SIZE_BYTES,
  UDAIPUR_LOCATIONS,
} from '../constants/waterData';
import { submitWaterReport } from '../services/reportService';
import { useTranslation } from '../i18n/index.jsx';
import SearchableAreaSelect from './SearchableAreaSelect';

function getInitialLocationState(defaultLocality) {
  const trimmed = defaultLocality?.trim() || '';
  if (!trimmed) {
    return { selection: '', custom: '' };
  }
  if (UDAIPUR_LOCATIONS.includes(trimmed) && trimmed !== 'Other') {
    return { selection: trimmed, custom: '' };
  }
  return { selection: 'Other', custom: trimmed };
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getStatusBadgeClass(status) {
  if (status === 'In Progress') return 'status-badge status-in-progress';
  if (status === 'Resolved') return 'status-badge status-resolved';
  return 'status-badge status-open';
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy fallback
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

export default function ReportForm({
  mode,
  defaultLocality = '',
  onTrackReport,
  onSwitchToDemo,
}) {
  const { t, formatLocality, formatIssueType, formatStatus } =
    useTranslation();
  const initialLocation = getInitialLocationState(defaultLocality);
  const [areaSelection, setAreaSelection] = useState(initialLocation.selection);
  const [customArea, setCustomArea] = useState(initialLocation.custom);
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [issueType, setIssueType] = useState('');
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [savedReceipt, setSavedReceipt] = useState(null);
  const [copied, setCopied] = useState(false);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    if (!photoFile || !photoFile.type?.startsWith('image/')) {
      setPhotoPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [photoFile]);

  const isOtherSelected = areaSelection === 'Other';
  const resolvedLocality = isOtherSelected
    ? customArea.trim()
    : areaSelection.trim();

  function clearPhotoInputs() {
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  }

  function handlePhotoSelected(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setPhotoFile(file);
    setSubmitError('');

    let photoErrorKey = '';
    if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.type)) {
      photoErrorKey = 'validation.photoInvalidFormat';
    } else if (file.size > MAX_PHOTO_SIZE_BYTES) {
      photoErrorKey = 'validation.photoTooLarge';
    }

    setFieldErrors((prev) => ({
      ...prev,
      photo: photoErrorKey,
    }));
  }

  function handleRemovePhoto() {
    setPhotoFile(null);
    setPhotoPreviewUrl('');
    clearPhotoInputs();
    setSubmitError('');
    setFieldErrors((prev) => ({ ...prev, photo: '' }));
  }

  function validate() {
    const errors = {};
    if (!areaSelection) {
      errors.areaSelection = 'validation.localityRequired';
    } else if (isOtherSelected && !customArea.trim()) {
      errors.customArea = 'validation.customAreaRequired';
    }

    if (!issueType) {
      errors.issueType = 'validation.issueTypeRequired';
    }

    if (photoFile) {
      if (!ALLOWED_PHOTO_MIME_TYPES.includes(photoFile.type)) {
        errors.photo = 'validation.photoInvalidFormat';
      } else if (photoFile.size > MAX_PHOTO_SIZE_BYTES) {
        errors.photo = 'validation.photoTooLarge';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    if (!validate()) {
      return;
    }

    setIsSaving(true);
    try {
      const receipt = await submitWaterReport(mode, {
        locality: resolvedLocality,
        nearbyLandmark: nearbyLandmark.trim(),
        issueType,
        description,
        photoFile,
      });
      setSavedReceipt(receipt);
      setCopied(false);
      const resetLocation = getInitialLocationState(defaultLocality);
      setAreaSelection(resetLocation.selection);
      setCustomArea(resetLocation.custom);
      setNearbyLandmark('');
      setIssueType('');
      setDescription('');
      setPhotoFile(null);
      setPhotoPreviewUrl('');
      clearPhotoInputs();
      setFieldErrors({});
    } catch (error) {
      setSubmitError(error?.message || t('form.saveErrorDefault'));
    } finally {
      setIsSaving(false);
    }
  }

  function handleResetConfirmation() {
    setSavedReceipt(null);
    setSubmitError('');
    setFieldErrors({});
    setCopied(false);
  }

  async function handleCopyReference() {
    if (!savedReceipt?.referenceNumber) return;
    const ok = await copyTextToClipboard(savedReceipt.referenceNumber);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  }

  if (savedReceipt) {
    return (
      <section className="card confirmation-card" aria-live="polite">
        <div className="confirmation-icon-wrap">
          <CheckCircle2 className="confirmation-icon" aria-hidden="true" />
        </div>
        <h2 className="confirmation-title">{t('confirmation.title')}</h2>
        <p className="confirmation-subtitle">{t('confirmation.subtitle')}</p>

        <div className="reference-box">
          <span className="reference-label">
            {t('confirmation.referenceLabel')}
          </span>
          <div className="reference-code-row">
            <strong className="reference-code" data-testid="reference-number">
              {savedReceipt.referenceNumber}
            </strong>
            <button
              type="button"
              className="btn-copy"
              onClick={handleCopyReference}
              aria-label={t('confirmation.copyAria')}
            >
              {copied ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>{t('confirmation.copiedBtn')}</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>{t('confirmation.copyBtn')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        <dl className="receipt-details">
          <div className="receipt-row">
            <dt>{t('confirmation.localityLabel')}</dt>
            <dd>{formatLocality(savedReceipt.locality)}</dd>
          </div>
          {savedReceipt.nearbyLandmark && (
            <div className="receipt-row">
              <dt>{t('confirmation.nearbyLandmarkLabel')}</dt>
              <dd>{savedReceipt.nearbyLandmark}</dd>
            </div>
          )}
          <div className="receipt-row">
            <dt>{t('confirmation.issueLabel')}</dt>
            <dd>{formatIssueType(savedReceipt.issueType)}</dd>
          </div>
          <div className="receipt-row">
            <dt>{t('confirmation.statusLabel')}</dt>
            <dd>
              <span className={getStatusBadgeClass(savedReceipt.status)}>
                {formatStatus(savedReceipt.status)}
              </span>
            </dd>
          </div>
        </dl>

        <div className="confirmation-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onTrackReport(savedReceipt.referenceNumber)}
          >
            <Search size={18} aria-hidden="true" />
            <span>{t('confirmation.trackThisReport')}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleResetConfirmation}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>{t('confirmation.submitAnother')}</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2>{t('form.heading')}</h2>
        <p className="card-subtitle">{t('form.subtitle')}</p>
      </div>

      {submitError && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} className="alert-icon" aria-hidden="true" />
          <div className="alert-body">
            <p className="alert-title">{t('form.saveErrorTitle')}</p>
            <p className="alert-message">{submitError}</p>
            <div className="alert-actions">
              {photoFile && (
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  onClick={handleRemovePhoto}
                >
                  {t('form.removePhotoErrorBtn')}
                </button>
              )}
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

      <form onSubmit={handleSubmit} noValidate className="report-form">
        <div className="form-group">
          <label htmlFor="area-or-landmark" className="form-label">
            {t('form.localityLabel')} <span className="required-mark">*</span>
          </label>
          <SearchableAreaSelect
            id="area-or-landmark"
            options={UDAIPUR_LOCATIONS}
            value={areaSelection}
            placeholder={t('form.localityPlaceholder')}
            onChange={(nextValue) => {
              setAreaSelection(nextValue);
              if (nextValue !== 'Other') {
                setCustomArea('');
              }
              setFieldErrors((prev) => ({
                ...prev,
                areaSelection: '',
                customArea: '',
              }));
            }}
            disabled={isSaving}
            hasError={Boolean(fieldErrors.areaSelection)}
            describedBy={
              fieldErrors.areaSelection ? 'area-or-landmark-error' : undefined
            }
          />
          {fieldErrors.areaSelection && (
            <p id="area-or-landmark-error" className="field-error">
              {t(fieldErrors.areaSelection)}
            </p>
          )}
        </div>

        {isOtherSelected && (
          <div className="form-group custom-area-group">
            <label htmlFor="custom-area" className="form-label">
              {t('form.customAreaLabel')}{' '}
              <span className="required-mark">*</span>
            </label>
            <input
              id="custom-area"
              name="customArea"
              type="text"
              maxLength={MAX_LOCATION_LENGTH}
              value={customArea}
              onChange={(e) => {
                setCustomArea(e.target.value);
                if (fieldErrors.customArea) {
                  setFieldErrors((prev) => ({ ...prev, customArea: '' }));
                }
              }}
              placeholder={t('form.customAreaPlaceholder')}
              className={`form-control ${
                fieldErrors.customArea ? 'has-error' : ''
              }`}
              aria-invalid={Boolean(fieldErrors.customArea)}
              aria-describedby={
                fieldErrors.customArea ? 'custom-area-error' : undefined
              }
              disabled={isSaving}
              required
            />
            {fieldErrors.customArea && (
              <p id="custom-area-error" className="field-error">
                {t(fieldErrors.customArea)}
              </p>
            )}
          </div>
        )}

        <div className="form-group">
          <label htmlFor="nearby-landmark" className="form-label">
            {t('form.nearbyLandmarkLabel')}{' '}
            <span className="optional-tag">{t('form.descriptionOptional')}</span>
          </label>
          <input
            id="nearby-landmark"
            name="nearbyLandmark"
            type="text"
            maxLength={MAX_LANDMARK_LENGTH}
            value={nearbyLandmark}
            onChange={(e) => setNearbyLandmark(e.target.value)}
            placeholder={t('form.nearbyLandmarkPlaceholder')}
            className="form-control"
            disabled={isSaving}
          />
        </div>

        <div className="form-group">
          <label htmlFor="issueType" className="form-label">
            {t('form.issueTypeLabel')} <span className="required-mark">*</span>
          </label>
          <select
            id="issueType"
            name="issueType"
            value={issueType}
            onChange={(e) => {
              setIssueType(e.target.value);
              if (fieldErrors.issueType) {
                setFieldErrors((prev) => ({ ...prev, issueType: '' }));
              }
            }}
            className={`form-control ${fieldErrors.issueType ? 'has-error' : ''}`}
            aria-invalid={Boolean(fieldErrors.issueType)}
            aria-describedby={
              fieldErrors.issueType ? 'issueType-error' : undefined
            }
            disabled={isSaving}
            required
          >
            <option value="">{t('form.issueTypePlaceholder')}</option>
            {ISSUE_TYPES.map((type) => (
              <option key={type} value={type}>
                {formatIssueType(type)}
              </option>
            ))}
          </select>
          {fieldErrors.issueType && (
            <p id="issueType-error" className="field-error">
              {t(fieldErrors.issueType)}
            </p>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="description" className="form-label">
            {t('form.descriptionLabel')}{' '}
            <span className="optional-tag">{t('form.descriptionOptional')}</span>
          </label>
          <textarea
            id="description"
            name="description"
            rows={3}
            maxLength={MAX_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('form.descriptionPlaceholder')}
            className="form-control form-textarea"
            disabled={isSaving}
          />
          <p className="field-hint">{t('form.descriptionHint')}</p>
        </div>

        <div className="form-group">
          <span className="form-label" id="photo-upload-label">
            {t('form.photoLabel')}{' '}
            <span className="optional-tag">{t('form.photoOptional')}</span>
          </span>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            aria-label={t('form.takePhoto')}
            onChange={handlePhotoSelected}
            disabled={isSaving}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="sr-only"
            aria-label={t('form.chooseFromGallery')}
            onChange={handlePhotoSelected}
            disabled={isSaving}
          />

          {!photoFile ? (
            <div
              className="photo-picker-actions"
              role="group"
              aria-labelledby="photo-upload-label"
            >
              <button
                type="button"
                className="btn btn-secondary photo-picker-btn"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isSaving}
              >
                <Camera size={18} aria-hidden="true" />
                <span>{t('form.takePhoto')}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary photo-picker-btn"
                onClick={() => galleryInputRef.current?.click()}
                disabled={isSaving}
              >
                <ImageIcon size={18} aria-hidden="true" />
                <span>{t('form.chooseFromGallery')}</span>
              </button>
            </div>
          ) : (
            <div
              className={`photo-preview-card ${
                fieldErrors.photo ? 'has-error' : ''
              }`}
            >
              <div className="photo-preview-main">
                {photoPreviewUrl ? (
                  <img
                    src={photoPreviewUrl}
                    alt={t('form.photoPreviewAlt')}
                    className="photo-preview-img"
                  />
                ) : (
                  <div className="photo-preview-fallback" aria-hidden="true">
                    <FileWarning size={22} />
                  </div>
                )}
                <div className="photo-preview-meta">
                  <span className="photo-file-name">{photoFile.name}</span>
                  <span className="photo-file-size">
                    {formatFileSize(photoFile.size)}
                  </span>
                </div>
              </div>
              <div className="photo-preview-actions">
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={isSaving}
                >
                  {t('form.replacePhoto')}
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-outline-danger"
                  onClick={handleRemovePhoto}
                  disabled={isSaving}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>{t('form.removePhoto')}</span>
                </button>
              </div>
            </div>
          )}

          {fieldErrors.photo ? (
            <p className="field-error" role="alert">
              {t(fieldErrors.photo)}
            </p>
          ) : (
            <p className="field-hint">{t('form.photoHint')}</p>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-full"
          disabled={isSaving}
        >
          {isSaving ? (
            <>
              <Loader2 size={18} className="spin" aria-hidden="true" />
              <span>{t('form.savingBtn')}</span>
            </>
          ) : (
            <span>{t('form.submitBtn')}</span>
          )}
        </button>
      </form>
    </section>
  );
}
