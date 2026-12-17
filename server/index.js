import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { MAX_PHOTO_SIZE_BYTES } from '../shared/waterConstants.js';
import {
  NotFoundError,
  ValidationError,
  createReportStore,
} from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

function tokensEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createApp({
  dataFilePath,
  uploadDir,
  reviewerToken = process.env.REVIEWER_API_TOKEN || '',
  serveStatic = true,
} = {}) {
  const app = express();
  const store = createReportStore(dataFilePath, uploadDir);

  const jsonParser = express.json({ limit: '16kb' });
  const photoUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_PHOTO_SIZE_BYTES,
      files: 1,
      fields: 10,
      fieldSize: 4096,
    },
  });

  function parseReportBody(req, res, next) {
    if (req.is('multipart/form-data')) {
      photoUpload.single('photo')(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
              error: 'Photo is too large. Please upload an image up to 5 MB.',
            });
          }
          if (err.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({
              error: 'Only one photo can be attached per report.',
            });
          }
          return res.status(400).json({ error: err.message });
        }
        if (err) {
          return next(err);
        }
        return next();
      });
      return;
    }

    jsonParser(req, res, next);
  }

  function requireReviewerAuth(req, res, next) {
    const trimmedConfigured = reviewerToken.trim();
    if (!trimmedConfigured) {
      return res.status(403).json({
        error:
          'Reviewer access is disabled. Configure REVIEWER_API_TOKEN on the server to enable authorized reviewer endpoints.',
      });
    }

    const authHeader = req.get('authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !tokensEqual(match[1].trim(), trimmedConfigured)) {
      return res.status(401).json({
        error: 'Reviewer authorization is required to access this resource.',
      });
    }

    return next();
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'jalreport-udaipur-api',
      storage: 'local-json',
    });
  });

  app.get('/api/reports', async (req, res, next) => {
    try {
      const { locality, issueType, status } = req.query;
      const reports = await store.listPublicReports({
        locality,
        issueType,
        status,
      });
      res.json({
        reports,
        total: reports.length,
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/reports/:referenceNumber', async (req, res, next) => {
    try {
      const report = await store.getPublicReportByReference(
        req.params.referenceNumber
      );
      if (!report) {
        return res.status(404).json({
          error: `No report found for reference number "${req.params.referenceNumber.trim().toUpperCase()}".`,
        });
      }
      return res.json({ report });
    } catch (error) {
      return next(error);
    }
  });

  app.post('/api/reports', parseReportBody, async (req, res, next) => {
    try {
      const receipt = await store.createReport(req.body, req.file || null);
      res.status(201).json({ report: receipt });
    } catch (error) {
      next(error);
    }
  });

  // Keep public report endpoints read-only: block updates and deletes
  app.all('/api/reports*', (_req, res) => {
    res.status(405).json({
      error: 'Public reports are read-only and cannot be modified or deleted.',
    });
  });

  // Protected reviewer endpoints (require server-side REVIEWER_API_TOKEN)
  app.get(
    '/api/reviewer/reports/:referenceNumber',
    requireReviewerAuth,
    async (req, res, next) => {
      try {
        const detail = await store.getReviewerReportDetail(
          req.params.referenceNumber
        );
        if (!detail) {
          return res.status(404).json({
            error: `No report found for reference number "${req.params.referenceNumber.trim().toUpperCase()}".`,
          });
        }
        return res.json({ report: detail });
      } catch (error) {
        return next(error);
      }
    }
  );

  app.get(
    '/api/reviewer/reports/:referenceNumber/photo',
    requireReviewerAuth,
    async (req, res, next) => {
      try {
        const photoInfo = await store.getReviewerPhotoInfo(
          req.params.referenceNumber
        );
        if (!photoInfo) {
          return res.status(404).json({
            error: 'No photo found for this report.',
          });
        }
        res.setHeader('Content-Type', photoInfo.mimeType);
        res.setHeader('Cache-Control', 'private, no-store');
        return res.sendFile(photoInfo.filePath);
      } catch (error) {
        return next(error);
      }
    }
  );

  app.patch(
    '/api/reviewer/reports/:referenceNumber/status',
    requireReviewerAuth,
    jsonParser,
    async (req, res, next) => {
      try {
        const updated = await store.updateReportStatus(
          req.params.referenceNumber,
          req.body?.status
        );
        return res.json({ report: updated });
      } catch (error) {
        return next(error);
      }
    }
  );

  // Serve built frontend assets when dist/ exists (private_uploads is never served publicly)
  if (serveStatic && fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    app.use(express.static(DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err instanceof ValidationError || err instanceof NotFoundError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    console.error('[api error]', err);
    return res.status(500).json({
      error: 'Server error while processing your water report.',
    });
  });

  return app;
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    console.log(`JalReport Udaipur API listening on http://localhost:${port}`);
  });
}
