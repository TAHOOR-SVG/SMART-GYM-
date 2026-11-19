import { FirebaseError } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  UserCredential,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth } from './firebase';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/email-already-in-use':
        return 'An account with this email address already exists. Try signing in instead.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password is too weak. Use at least 8 characters with letters and numbers.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Invalid email or password. Double-check your credentials and try again.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Wait a moment before trying again.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase Authentication. Check your connection.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled yet in Firebase Console -> Authentication -> Sign-in method. Enable it or sign in with Google.';
      case 'auth/popup-closed-by-user':
        return 'Sign-in popup was closed before completing authentication.';
      case 'auth/popup-blocked':
        return 'Browser blocked the sign-in popup. Allow popups for this site and try again.';
      case 'auth/user-disabled':
        return 'This account has been disabled. Contact support for assistance.';
      default:
        return error.message || 'Authentication failed. Please try again.';
    }
  }
  return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
}

export async function signUpWithEmail(params: {
  fullName: string;
  email: string;
  password: string;
}): Promise<User> {
  const credential: UserCredential = await createUserWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password
  );
  await updateProfile(credential.user, {
    displayName: params.fullName.trim(),
  });
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // Verification email failure should not block account profile setup
  }
  return credential.user;
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<User> {
  await setPersistence(
    auth,
    params.rememberMe ? browserLocalPersistence : browserSessionPersistence
  );
  const credential = await signInWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password
  );
  return credential.user;
}

export async function signInWithGoogle(): Promise<User> {
  await setPersistence(auth, browserLocalPersistence);
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}
