import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  ISSUE_TYPES,
  MAX_DESCRIPTION_LENGTH,
  MAX_LANDMARK_LENGTH,
  MAX_LOCATION_LENGTH,
  MAX_PHOTO_SIZE_BYTES,
  REPORT_STATUSES,
  generateReferenceNumber,
  toPublicReport,
} from '../shared/waterConstants.js';

const DEFAULT_DATA_FILE = path.resolve(
  process.cwd(),
  'server',
  'data',
  'reports.json'
);
const DEFAULT_UPLOAD_DIR = path.resolve(
  process.cwd(),
  'server',
  'private_uploads'
);

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.statusCode = 404;
  }
}

function detectValidatedImageFormat(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new ValidationError('Uploaded photo file is empty or unreadable.');
  }
  if (file.buffer.length > MAX_PHOTO_SIZE_BYTES) {
    throw new ValidationError(
      'Photo is too large. Please choose an image up to 5 MB.'
    );
  }
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.mimetype)) {
    throw new ValidationError(
      'Unsupported image format. Please upload a JPG, PNG, or WebP photo.'
    );
  }

  const buf = file.buffer;
  const isJpeg =
    buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  const isWebp =
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP';

  if (isJpeg && file.mimetype === 'image/jpeg') {
    return { ext: '.jpg', mimeType: 'image/jpeg' };
  }
  if (isPng && file.mimetype === 'image/png') {
    return { ext: '.png', mimeType: 'image/png' };
  }
  if (isWebp && file.mimetype === 'image/webp') {
    return { ext: '.webp', mimeType: 'image/webp' };
  }

  throw new ValidationError(
    'Invalid image file content. Please upload a valid JPG, PNG, or WebP photo.'
  );
}

/**
 * File-backed JSON store for water reports + private photo storage
 * with serialized writes so concurrent requests never overwrite one another.
 */
export function createReportStore(
  dataFilePath = DEFAULT_DATA_FILE,
  uploadDir = DEFAULT_UPLOAD_DIR
) {
  let writeQueue = Promise.resolve();

  async function ensureFile() {
    await fs.mkdir(path.dirname(dataFilePath), { recursive: true });
    try {
      await fs.access(dataFilePath);
    } catch {
      await fs.writeFile(dataFilePath, '[]\n', 'utf8');
    }
  }

  async function ensureUploadDir() {
    await fs.mkdir(uploadDir, { recursive: true });
  }

  async function readAllRaw() {
    await ensureFile();
    const raw = await fs.readFile(dataFilePath, 'utf8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  async function writeAllRaw(records) {
    await ensureFile();
    const tempPath = `${dataFilePath}.tmp`;
    await fs.writeFile(
      tempPath,
      `${JSON.stringify(records, null, 2)}\n`,
      'utf8'
    );
    await fs.rename(tempPath, dataFilePath);
  }

  async function listPublicReports({ locality, issueType, status } = {}) {
    const records = await readAllRaw();
    let publicReports = records
      .map((item) => toPublicReport(item.id || item.referenceNumber, item))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    if (locality && locality !== 'ALL') {
      publicReports = publicReports.filter((r) => r.locality === locality);
    }
    if (issueType && issueType !== 'ALL') {
      publicReports = publicReports.filter((r) => r.issueType === issueType);
    }
    if (status && status !== 'ALL') {
      publicReports = publicReports.filter((r) => r.status === status);
    }

    return publicReports;
  }

  async function getPublicReportByReference(referenceNumber) {
    const normalized =
      typeof referenceNumber === 'string'
        ? referenceNumber.trim().toUpperCase()
        : '';
    if (!normalized) {
      throw new ValidationError('Reference number is required.');
    }

    const records = await readAllRaw();
    const match = records.find(
      (item) =>
        typeof item.referenceNumber === 'string' &&
        item.referenceNumber.trim().toUpperCase() === normalized
    );

    if (!match) {
      return null;
    }

    return toPublicReport(match.id || match.referenceNumber, match);
  }

  function createReport(payload = {}, photoFile = null) {
    const locality =
      typeof payload.locality === 'string' ? payload.locality.trim() : '';
    const nearbyLandmark =
      typeof payload.nearbyLandmark === 'string'
        ? payload.nearbyLandmark.trim()
        : '';
    const issueType =
      typeof payload.issueType === 'string' ? payload.issueType.trim() : '';
    const description =
      typeof payload.description === 'string'
        ? payload.description.trim()
        : '';

    if (!locality) {
      throw new ValidationError('Search your locality is required.');
    }
    if (locality.length > MAX_LOCATION_LENGTH) {
      throw new ValidationError(
        `Locality must be ${MAX_LOCATION_LENGTH} characters or fewer.`
      );
    }
    if (nearbyLandmark.length > MAX_LANDMARK_LENGTH) {
      throw new ValidationError(
        `Nearby landmark must be ${MAX_LANDMARK_LENGTH} characters or fewer.`
      );
    }
    if (!issueType || !ISSUE_TYPES.includes(issueType)) {
      throw new ValidationError('Please select a valid issue type.');
    }
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      throw new ValidationError(
        `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`
      );
    }

    const validatedImage = photoFile
      ? detectValidatedImageFormat(photoFile)
      : null;

    const task = writeQueue.then(async () => {
      const existing = await readAllRaw();
      const existingRefs = new Set(existing.map((r) => r.referenceNumber));
      const referenceNumber = generateReferenceNumber(existingRefs);
      const nowMs = Date.now();
      const timestamp = new Date(nowMs).toISOString();

      let privatePhoto = null;
      if (validatedImage && photoFile) {
        await ensureUploadDir();
        const photoToken = crypto.randomBytes(8).toString('hex');
        const fileName = `${referenceNumber}-${photoToken}${validatedImage.ext}`;
        const destPath = path.join(uploadDir, fileName);
        await fs.writeFile(destPath, photoFile.buffer);
        privatePhoto = {
          fileName,
          mimeType: validatedImage.mimeType,
          sizeBytes: photoFile.buffer.length,
          uploadedAt: timestamp,
        };
      }

      const newRecord = {
        id: referenceNumber,
        referenceNumber,
        locality,
        nearbyLandmark,
        issueType,
        description,
        status: 'Open',
        timestamp,
        createdAtMs: nowMs,
        ...(privatePhoto ? { privatePhoto } : {}),
      };

      await writeAllRaw([newRecord, ...existing]);

      return toPublicReport(newRecord.id, newRecord);
    });

    writeQueue = task.catch(() => {});
    return task;
  }

  async function getReviewerReportDetail(referenceNumber) {
    const normalized =
      typeof referenceNumber === 'string'
        ? referenceNumber.trim().toUpperCase()
        : '';
    if (!normalized) {
      throw new ValidationError('Reference number is required.');
    }

    const records = await readAllRaw();
    const match = records.find(
      (item) =>
        typeof item.referenceNumber === 'string' &&
        item.referenceNumber.trim().toUpperCase() === normalized
    );
    if (!match) return null;

    return {
      ...toPublicReport(match.id || match.referenceNumber, match),
      description: typeof match.description === 'string' ? match.description : '',
      hasPhoto: Boolean(match.privatePhoto?.fileName),
    };
  }

  async function getReviewerPhotoInfo(referenceNumber) {
    const normalized =
      typeof referenceNumber === 'string'
        ? referenceNumber.trim().toUpperCase()
        : '';
    if (!normalized) {
      throw new ValidationError('Reference number is required.');
    }

    const records = await readAllRaw();
    const match = records.find(
      (item) =>
        typeof item.referenceNumber === 'string' &&
        item.referenceNumber.trim().toUpperCase() === normalized
    );

    if (!match || !match.privatePhoto?.fileName) {
      return null;
    }

    const safeBase = path.basename(match.privatePhoto.fileName);
    const resolvedUploadRoot = path.resolve(uploadDir);
    const filePath = path.resolve(resolvedUploadRoot, safeBase);
    if (!filePath.startsWith(resolvedUploadRoot + path.sep)) {
      return null;
    }

    try {
      await fs.access(filePath);
    } catch {
      return null;
    }

    return {
      filePath,
      mimeType: match.privatePhoto.mimeType || 'image/jpeg',
    };
  }

  function updateReportStatus(referenceNumber, nextStatus) {
    const normalizedRef =
      typeof referenceNumber === 'string'
        ? referenceNumber.trim().toUpperCase()
        : '';
    const trimmedStatus =
      typeof nextStatus === 'string' ? nextStatus.trim() : '';

    if (!normalizedRef) {
      throw new ValidationError('Reference number is required.');
    }
    if (!REPORT_STATUSES.includes(trimmedStatus)) {
      throw new ValidationError(
        `Status must be one of: ${REPORT_STATUSES.join(', ')}.`
      );
    }

    const task = writeQueue.then(async () => {
      const records = await readAllRaw();
      const index = records.findIndex(
        (item) =>
          typeof item.referenceNumber === 'string' &&
          item.referenceNumber.trim().toUpperCase() === normalizedRef
      );

      if (index === -1) {
        throw new NotFoundError(
          `No report found for reference number "${normalizedRef}".`
        );
      }

      const nowMs = Date.now();
      const updated = {
        ...records[index],
        status: trimmedStatus,
        statusUpdatedAt: new Date(nowMs).toISOString(),
        statusUpdatedAtMs: nowMs,
      };
      records[index] = updated;
      await writeAllRaw(records);

      return toPublicReport(updated.id || updated.referenceNumber, updated);
    });

    writeQueue = task.catch(() => {});
    return task;
  }

  return {
    listPublicReports,
    getPublicReportByReference,
    createReport,
    getReviewerReportDetail,
    getReviewerPhotoInfo,
    updateReportStatus,
  };
}
