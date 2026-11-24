
import fs from 'node:fs';
import path from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const serviceAccountPath = path.resolve(
  process.cwd(),
  'serviceAccountKey.json'
);

const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

let serviceAccountJson: any;

if (rawCredentials) {
  serviceAccountJson = JSON.parse(rawCredentials);

  // Handle JSON that was accidentally encoded twice
  if (typeof serviceAccountJson === 'string') {
    serviceAccountJson = JSON.parse(serviceAccountJson);
  }
} else {
  serviceAccountJson = JSON.parse(
    fs.readFileSync(serviceAccountPath, 'utf8')
  );
}

// Validate credentials without printing secrets
if (
  !serviceAccountJson ||
  typeof serviceAccountJson !== 'object' ||
  typeof serviceAccountJson.private_key !== 'string' ||
  !serviceAccountJson.private_key.includes('PRIVATE KEY')
) {
  throw new Error(
    `Invalid Firebase credentials. Received fields: ${
      serviceAccountJson && typeof serviceAccountJson === 'object'
        ? Object.keys(serviceAccountJson).join(', ')
        : typeof serviceAccountJson
    }`
  );
}

const firebaseApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: cert(serviceAccountJson),
      });

export const db = getFirestore(firebaseApp);
