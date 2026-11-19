import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  logoutUser,
  mapFirebaseAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  subscribeAuthState,
} from '../services/firebase/authService';
import { extractFriendlyFirestoreMessage } from '../services/firebase/firebase';
import { ensureUserPreferences } from '../services/firebase/settingsService';
import { ensureUserProfile } from '../services/firebase/userService';

export interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  profileReady: boolean;
  profileSetupError: string | null;
  registerWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  loginWithEmail: (params: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  retryProfileSetup: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileReady, setProfileReady] = useState(false);
  const [profileSetupError, setProfileSetupError] = useState<string | null>(null);
  const signupNameRef = useRef<string | undefined>(undefined);
  const registeringRef = useRef(false);
  const initializingUidRef = useRef<string | null>(null);
  const hydrationInFlightRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  const hydrateUserAccount = useCallback((firebaseUser: User, fallbackName?: string) => {
    if (hydrationInFlightRef.current?.uid === firebaseUser.uid) {
      return hydrationInFlightRef.current.promise;
    }

    const promise = (async () => {
      initializingUidRef.current = firebaseUser.uid;
      setProfileSetupError(null);
      try {
        await ensureUserProfile(firebaseUser, fallbackName);
        await ensureUserPreferences(firebaseUser.uid);
        if (initializingUidRef.current === firebaseUser.uid) {
          setProfileReady(true);
        }
      } catch (error) {
        if (initializingUidRef.current === firebaseUser.uid) {
          setProfileReady(false);
          setProfileSetupError(extractFriendlyFirestoreMessage(error));
        }
        throw error;
      } finally {
        if (hydrationInFlightRef.current?.uid === firebaseUser.uid) {
          hydrationInFlightRef.current = null;
        }
      }
    })();

    hydrationInFlightRef.current = { uid: firebaseUser.uid, promise };
    return promise;
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeAuthState((firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        initializingUidRef.current = null;
        hydrationInFlightRef.current = null;
        setProfileReady(false);
        setProfileSetupError(null);
        setAuthLoading(false);
        return;
      }

      if (registeringRef.current) {
        // registerWithEmail drives profile creation & sets authLoading false once complete
        return;
      }

      const pendingName = signupNameRef.current;
      signupNameRef.current = undefined;
      void hydrateUserAccount(firebaseUser, pendingName)
        .catch(() => {
          // profileSetupError is captured inside hydrateUserAccount
        })
        .finally(() => {
          setAuthLoading(false);
        });
    });

    return () => unsubscribe();
  }, [hydrateUserAccount]);

  const registerWithEmail = useCallback(
    async (params: { fullName: string; email: string; password: string }) => {
      signupNameRef.current = params.fullName.trim();
      registeringRef.current = true;
      let createdUser: User;
      try {
        createdUser = await signUpWithEmail(params);
      } catch (error) {
        signupNameRef.current = undefined;
        registeringRef.current = false;
        throw new Error(mapFirebaseAuthError(error));
      }

      try {
        await hydrateUserAccount(createdUser, params.fullName.trim());
        signupNameRef.current = undefined;
      } catch (error) {
        const msg = extractFriendlyFirestoreMessage(error);
        throw new Error(
          `Your account was created, but saving your Firestore profile failed: ${msg}`
        );
      } finally {
        registeringRef.current = false;
        setAuthLoading(false);
      }
    },
    [hydrateUserAccount]
  );

  const loginWithEmail = useCallback(
    async (params: { email: string; password: string; rememberMe: boolean }) => {
      try {
        const loggedInUser = await signInWithEmail(params);
        await hydrateUserAccount(loggedInUser);
      } catch (error) {
        throw new Error(mapFirebaseAuthError(error));
      }
    },
    [hydrateUserAccount]
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      const loggedInUser = await signInWithGoogle();
      await hydrateUserAccount(loggedInUser);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, [hydrateUserAccount]);

  const requestPasswordReset = useCallback(async (email: string) => {
    try {
      await sendPasswordReset(email);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setProfileReady(false);
    setProfileSetupError(null);
  }, []);

  const retryProfileSetup = useCallback(async () => {
    if (!user) return;
    await hydrateUserAccount(user);
  }, [user, hydrateUserAccount]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authLoading,
      profileReady,
      profileSetupError,
      registerWithEmail,
      loginWithEmail,
      loginWithGoogle,
      requestPasswordReset,
      logout,
      retryProfileSetup,
    }),
    [
      user,
      authLoading,
      profileReady,
      profileSetupError,
      registerWithEmail,
      loginWithEmail,
      loginWithGoogle,
      requestPasswordReset,
      logout,
      retryProfileSetup,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
