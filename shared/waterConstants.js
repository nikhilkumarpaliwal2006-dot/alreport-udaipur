export const UDAIPUR_LOCATIONS = [
  'Ambedkar Chauraha',
  'Chetak Circle',
  'Hiran Magri Sector 4',
  'Sevashram Chauraha',
  'Surajpole',
  'Pratap Nagar',
  'Sukhadia Circle',
  'Savina',
  'Bhuwana',
  'Sukher',
  'Other',
];

// Keep backward-compatible alias if any module imports UDAIPUR_LOCALITIES
export const UDAIPUR_LOCALITIES = UDAIPUR_LOCATIONS;

export const ISSUE_TYPES = [
  'No Water Supply',
  'Low Water Pressure',
  'Pipe Leak',
  'Other',
];

export const REPORT_STATUSES = ['Open', 'In Progress', 'Resolved'];

export const MAX_LOCATION_LENGTH = 100;
export const MAX_LANDMARK_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 300;
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomChars(length) {
  const bytes = new Uint8Array(length);
  if (
    typeof globalThis.crypto !== 'undefined' &&
    globalThis.crypto.getRandomValues
  ) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return result;
}

/**
 * Generates a readable, unique reference number such as JWU-4K9M-2P7X.
 * Checks against optional existing reference numbers to prevent collisions.
 */
export function generateReferenceNumber(existingRefs = new Set()) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `JWU-${randomChars(4)}-${randomChars(4)}`;
    if (!existingRefs.has(candidate)) {
      return candidate;
    }
  }
  const timeSuffix = Date.now().toString(36).toUpperCase().slice(-4);
  return `JWU-${timeSuffix}-${randomChars(4)}`;
}

export function normalizeTimestampMs(rawTimestamp) {
  if (!rawTimestamp) return null;
  if (typeof rawTimestamp === 'number') return rawTimestamp;
  if (typeof rawTimestamp === 'string') {
    const parsed = Date.parse(rawTimestamp);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof rawTimestamp.toMillis === 'function') {
    return rawTimestamp.toMillis();
  }
  if (typeof rawTimestamp.seconds === 'number') {
    return rawTimestamp.seconds * 1000;
  }
  return null;
}

export function normalizeReportStatus(rawStatus) {
  return REPORT_STATUSES.includes(rawStatus) ? rawStatus : 'Open';
}

/**
 * Projects a stored record into a public dashboard/tracking summary.
 * Strictly omits photos, photo paths/URLs, optional descriptions, and reporter details,
 * while safely handling older records missing nearbyLandmark or statusUpdatedAt.
 */
export function toPublicReport(id, data) {
  const createdAtMs =
    normalizeTimestampMs(data.timestamp ?? data.createdAtMs) ?? Date.now();
  const statusUpdatedAtMs = normalizeTimestampMs(
    data.statusUpdatedAt ?? data.statusUpdatedAtMs
  );
  const nearbyLandmark =
    typeof data.nearbyLandmark === 'string' ? data.nearbyLandmark.trim() : '';

  return {
    id,
    referenceNumber: data.referenceNumber || id,
    locality: data.locality || 'Unknown',
    nearbyLandmark,
    issueType: data.issueType || 'Other',
    status: normalizeReportStatus(data.status),
    createdAtMs,
    timestampIso: new Date(createdAtMs).toISOString(),
    statusUpdatedAtMs,
    statusUpdatedAtIso: statusUpdatedAtMs
      ? new Date(statusUpdatedAtMs).toISOString()
      : null,
  };
}
