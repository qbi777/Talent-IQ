import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
];

function createProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account consent',
  });
  return provider;
}

// In-memory cache ONLY for OAuth access token (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export const initAuth = (
  onAuthChange: (user: User | null, hasDriveToken: boolean) => void
) => {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      onAuthChange(null, false);
    } else if (!isSigningIn) {
      onAuthChange(user, Boolean(cachedAccessToken));
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const provider = createProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Workspace access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const getFirebaseIdToken = async (): Promise<string | null> => {
  const current = auth.currentUser;
  if (!current) return null;
  return current.getIdToken();
};

export const logoutAdmin = async (): Promise<void> => {
  cachedAccessToken = null;
  await signOut(auth);
};
// Faculty: Create account using Gmail and password
export const registerFacultyWithPassword = async (
  email: string,
  password: string
): Promise<User> => {
  const result = await createUserWithEmailAndPassword(
    auth,
    email.trim().toLowerCase(),
    password
  );

  await sendEmailVerification(result.user);

  await signOut(auth);

  return result.user;
};

// Faculty: Sign in using Gmail and password
export const facultySignIn = async (
  email: string,
  password: string
): Promise<User> => {
  const result = await signInWithEmailAndPassword(
    auth,
    email.trim().toLowerCase(),
    password
  );

  if (!result.user.emailVerified) {
    await signOut(auth);
    throw new Error('Please verify your email before signing in.');
  }

  return result.user;
};
