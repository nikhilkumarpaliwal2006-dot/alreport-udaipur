import {
  addDoc,
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { getFirestoreDb } from '../firebase/config';
import {
  generateReferenceNumber,
  toPublicReport,
} from '../constants/waterData';

export const DEMO_STORAGE_KEY = 'jalwater_udaipur_demo_reports_v1';
const REPORTS_COLLECTION = 'water_reports';
const BACKEND_POLL_INTERVAL_MS = 15000;

function readDemoRecords() {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (error) {
    console.error('Failed to read demo reports from localStorage:', error);
    return [];
  }
}

function writeDemoRecords(records) {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(records));
  } catch {
    throw new Error(
      'Unable to save report in browser storage. Please ensure browser storage is enabled.'
    );
  }
}

function sortNewestFirst(reports) {
  return [...reports].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function formatFirestoreError(error, actionLabel) {
  const code = error?.code || '';
  if (code === 'permission-denied') {
    return `Firestore permission denied while ${actionLabel}. Check your Firestore security rules or switch to Demo mode.`;
  }
  if (code === 'unavailable') {
    return `Firestore is currently unreachable while ${actionLabel}. Check your internet connection or retry.`;
  }
  if (code === 'failed-precondition') {
    return `Firestore is not ready (${error.message}). Verify your database is created in Firebase Console.`;
  }
  return error?.message
    ? `Firestore error while ${actionLabel}: ${error.message}`
    : `Unable to complete ${actionLabel} in Firestore.`;
}

async function fetchBackendReports() {
  let response;
  try {
    response = await fetch('/api/reports', {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new Error(
      'Could not reach the backend API (/api/reports). Make sure the server is running with "npm run dev" or switch to Demo mode.'
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(
      data?.error ||
        `Backend API returned HTTP ${response.status} while loading reports.`
    );
  }

  const items = Array.isArray(data?.reports) ? data.reports : [];
  return sortNewestFirst(
    items.map((item) => toPublicReport(item.id || item.referenceNumber, item))
  );
}

/**
 * Subscribes to public report summaries (newest first).
 * Supports 'backend', 'firestore', and 'demo' modes.
 * Returns an unsubscribe function.
 */
export function subscribeToReports(mode, { onData, onError }) {
  if (mode === 'demo') {
    const emitDemo = () => {
      const records = readDemoRecords();
      const publicReports = sortNewestFirst(
        records.map((item) => toPublicReport(item.id, item))
      );
      onData(publicReports);
    };

    emitDemo();

    const handleDemoChange = () => emitDemo();
    const handleStorage = (event) => {
      if (event.key === DEMO_STORAGE_KEY) {
        emitDemo();
      }
    };

    window.addEventListener('jalwater:demo-updated', handleDemoChange);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('jalwater:demo-updated', handleDemoChange);
      window.removeEventListener('storage', handleStorage);
    };
  }

  if (mode === 'backend') {
    let cancelled = false;

    const load = async () => {
      try {
        const reports = await fetchBackendReports();
        if (!cancelled) {
          onData(reports);
        }
      } catch (error) {
        if (!cancelled) {
          onError(error.message);
        }
      }
    };

    load();

    const handleUpdated = () => load();
    const handleFocus = () => load();
    const timer = window.setInterval(load, BACKEND_POLL_INTERVAL_MS);

    window.addEventListener('jalwater:backend-updated', handleUpdated);
    window.addEventListener('focus', handleFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('jalwater:backend-updated', handleUpdated);
      window.removeEventListener('focus', handleFocus);
    };
  }

  try {
    const db = getFirestoreDb();
    const reportsQuery = query(
      collection(db, REPORTS_COLLECTION),
      orderBy('timestamp', 'desc')
    );

    const unsubscribe = onSnapshot(
      reportsQuery,
      (snapshot) => {
        const publicReports = sortNewestFirst(
          snapshot.docs.map((doc) => toPublicReport(doc.id, doc.data()))
        );
        onData(publicReports);
      },
      (error) => {
        onError(formatFirestoreError(error, 'loading reports'));
      }
    );

    return unsubscribe;
  } catch (error) {
    onError(formatFirestoreError(error, 'connecting to Firestore'));
    return () => {};
  }
}

/**
 * Looks up a single public report summary by reference number.
 * Trims surrounding spaces and handles lowercase input.
 */
export async function trackReportByReference(mode, rawReferenceNumber) {
  const normalized =
    typeof rawReferenceNumber === 'string'
      ? rawReferenceNumber.trim().toUpperCase()
      : '';

  if (!normalized) {
    throw new Error('Please enter a reference number to track.');
  }

  if (mode === 'demo') {
    const records = readDemoRecords();
    const match = records.find(
      (item) =>
        typeof item.referenceNumber === 'string' &&
        item.referenceNumber.trim().toUpperCase() === normalized
    );
    if (!match) {
      const err = new Error(
        `No report found for reference number "${normalized}".`
      );
      err.code = 'NOT_FOUND';
      err.referenceNumber = normalized;
      throw err;
    }
    return toPublicReport(match.id || match.referenceNumber, match);
  }

  if (mode === 'backend') {
    let response;
    try {
      response = await fetch(
        `/api/reports/${encodeURIComponent(normalized)}`,
        {
          headers: { Accept: 'application/json' },
        }
      );
    } catch {
      throw new Error(
        'Could not reach the backend server to look up this report. Please check your connection and try again.'
      );
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (response.status === 404) {
      const err = new Error(
        data?.error ||
          `No report found for reference number "${normalized}".`
      );
      err.code = 'NOT_FOUND';
      err.referenceNumber = normalized;
      throw err;
    }

    if (!response.ok || !data?.report) {
      throw new Error(
        data?.error ||
          `Server returned HTTP ${response.status} while tracking your report.`
      );
    }

    return toPublicReport(
      data.report.id || data.report.referenceNumber,
      data.report
    );
  }

  try {
    const db = getFirestoreDb();
    const q = query(
      collection(db, REPORTS_COLLECTION),
      where('referenceNumber', '==', normalized),
      limit(1)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      const err = new Error(
        `No report found for reference number "${normalized}".`
      );
      err.code = 'NOT_FOUND';
      err.referenceNumber = normalized;
      throw err;
    }
    const docSnap = snapshot.docs[0];
    return toPublicReport(docSnap.id, docSnap.data());
  } catch (error) {
    if (error?.message?.startsWith('No report found')) {
      throw error;
    }
    throw new Error(formatFirestoreError(error, 'tracking this report'));
  }
}

/**
 * Saves a new water issue report (with optional private photo in Backend mode).
 * Returns public report receipt without photo URLs or descriptions.
 */
export async function submitWaterReport(mode, payload) {
  const locality = payload.locality?.trim() || '';
  const nearbyLandmark = payload.nearbyLandmark?.trim() || '';
  const issueType = payload.issueType?.trim() || '';
  const description = payload.description?.trim() || '';
  const photoFile = payload.photoFile || null;

  if (!locality || !issueType) {
    throw new Error('Please select both your locality and an issue type.');
  }

  if (mode === 'demo') {
    if (photoFile) {
      throw new Error(
        'Private photo upload requires the backend server. Remove the photo to submit in Demo mode.'
      );
    }

    const existing = readDemoRecords();
    const existingRefs = new Set(existing.map((r) => r.referenceNumber));
    const referenceNumber = generateReferenceNumber(existingRefs);
    const nowMs = Date.now();
    const newRecord = {
      id: referenceNumber,
      referenceNumber,
      locality,
      nearbyLandmark,
      issueType,
      description,
      status: 'Open',
      timestamp: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
    };

    writeDemoRecords([newRecord, ...existing]);
    window.dispatchEvent(new CustomEvent('jalwater:demo-updated'));

    return toPublicReport(newRecord.id, newRecord);
  }

  if (mode === 'backend') {
    let response;
    try {
      if (photoFile) {
        const formData = new FormData();
        formData.append('locality', locality);
        formData.append('nearbyLandmark', nearbyLandmark);
        formData.append('issueType', issueType);
        formData.append('description', description);
        formData.append('photo', photoFile);

        response = await fetch('/api/reports', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: formData,
        });
      } else {
        response = await fetch('/api/reports', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            locality,
            nearbyLandmark,
            issueType,
            description,
          }),
        });
      }
    } catch {
      throw new Error(
        'Could not connect to the backend server (/api/reports). Make sure "npm run dev" is running, or remove the photo and switch to Demo mode.'
      );
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok || !data?.report) {
      throw new Error(
        data?.error ||
          `Server returned HTTP ${response.status} while saving your report.`
      );
    }

    window.dispatchEvent(new CustomEvent('jalwater:backend-updated'));
    return toPublicReport(
      data.report.id || data.report.referenceNumber,
      data.report
    );
  }

  if (photoFile) {
    throw new Error(
      'Private photo uploads are not enabled in direct Firestore client mode without Firebase Storage and reviewer roles. Remove the photo to submit without it.'
    );
  }

  try {
    const db = getFirestoreDb();
    const referenceNumber = generateReferenceNumber();
    const nowIso = new Date().toISOString();
    await addDoc(collection(db, REPORTS_COLLECTION), {
      referenceNumber,
      locality,
      nearbyLandmark,
      issueType,
      description,
      status: 'Open',
      timestamp: serverTimestamp(),
      createdAtClientIso: nowIso,
    });

    return toPublicReport(referenceNumber, {
      referenceNumber,
      locality,
      nearbyLandmark,
      issueType,
      status: 'Open',
      timestamp: nowIso,
    });
  } catch (error) {
    throw new Error(formatFirestoreError(error, 'saving your report'));
  }
}
