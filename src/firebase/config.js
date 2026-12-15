import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const rawConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

const PLACEHOLDER_PATTERNS = [
  'your-',
  'replace-',
  'example',
  'placeholder',
  'xxx',
];

function isValidValue(value) {
  if (!value) return false;
  const lower = value.toLowerCase();
  return !PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

export const isFirebaseConfigured = Boolean(
  isValidValue(rawConfig.apiKey) &&
    isValidValue(rawConfig.authDomain) &&
    isValidValue(rawConfig.projectId) &&
    isValidValue(rawConfig.appId)
);

export const firebaseConfig = rawConfig;

let cachedDb = null;

export function getFirestoreDb() {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Firebase configuration is missing. Add your VITE_FIREBASE_* values in .env or switch to Demo mode.'
    );
  }
  if (!cachedDb) {
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    cachedDb = getFirestore(app);
  }
  return cachedDb;
}
