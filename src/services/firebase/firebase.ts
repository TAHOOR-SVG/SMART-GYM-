import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseAppletConfig from '../../../firebase-applet-config.json';
import { FirestoreErrorInfo, OperationType } from '../../types/firebase';

interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function readEnv(key: string): string | undefined {
  const env = import.meta.env as Record<string, string | undefined>;
  const val = env[key];
  if (!val || val.startsWith('YOUR_') || val.startsWith('MY_')) {
    return undefined;
  }
  return val;
}

export const firebaseConfig: ResolvedFirebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY') ?? firebaseAppletConfig.apiKey,
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN') ?? firebaseAppletConfig.authDomain,
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID') ?? firebaseAppletConfig.projectId,
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET') ?? firebaseAppletConfig.storageBucket,
  messagingSenderId:
    readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') ?? firebaseAppletConfig.messagingSenderId,
  appId: readEnv('VITE_FIREBASE_APP_ID') ?? firebaseAppletConfig.appId,
  firestoreDatabaseId:
    readEnv('VITE_FIREBASE_FIRESTORE_DATABASE_ID') ?? firebaseAppletConfig.firestoreDatabaseId,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
export const db: Firestore = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

let connectionChecked = false;

export async function testFirestoreConnection(): Promise<{
  reachable: boolean;
  offline: boolean;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { reachable: true, offline: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
      return { reachable: false, offline: true };
    }
    // Permission denied or missing test doc still confirms Firestore server reachability
    return { reachable: true, offline: false };
  }
}

if (!connectionChecked && typeof window !== 'undefined') {
  connectionChecked = true;
  void testFirestoreConnection();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

export function extractFriendlyFirestoreMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    const inner = parsed.error ?? raw;
    if (inner.includes('Missing or insufficient permissions') || inner.includes('permission-denied')) {
      return 'Permission denied while accessing your SmartGym database record.';
    }
    if (inner.includes('offline') || inner.includes('unavailable') || inner.includes('network')) {
      return 'Network unavailable. Check your internet connection and retry.';
    }
    return inner;
  } catch {
    if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
      return 'Permission denied while accessing your SmartGym database record.';
    }
    if (raw.includes('offline') || raw.includes('unavailable')) {
      return 'Unable to reach Firestore right now. Check your connection and retry.';
    }
    return raw || 'An unexpected database error occurred.';
  }
}
