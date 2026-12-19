import React, {createContext, useContext, useEffect, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {auth, googleProvider} from '../lib/firebase';
import {ADMIN_EMAIL, syncUserProfileToFirestore} from '../lib/firebaseSync';
import type {CreatorProfile} from '../types/pixora';

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  isAdmin: boolean;
  currentProfile: CreatorProfile;
  isAuthenticated: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  updateLocalProfile: (updates: Pick<CreatorProfile, 'displayName' | 'username' | 'bio' | 'avatarUrl'>) => void;
}

const GUEST_PROFILE_KEY = 'pixora_profile_v1';

const DEFAULT_LOCAL_PROFILE: CreatorProfile = {
  uid: 'local-guest',
  username: 'explorer',
  displayName: 'PIXORA Explorer',
  bio: 'Collecting obsidian gradients, architectural light, and high-resolution mobile frames.',
  avatarUrl: '',
  accentColor: '#7C5CFF',
  followersCount: 0,
  followingCount: 0,
  uploadsCount: 0,
  verified: false,
  isAdmin: false,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const AuthContext = createContext<AuthContextValue | null>(null);

function makeHandle(nameOrEmail: string): string {
  const base = nameOrEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  return (base || 'creator').slice(0, 32);
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentProfile, setCurrentProfile] = useState<CreatorProfile>(() => {
    try {
      const raw = localStorage.getItem(GUEST_PROFILE_KEY);
      if (raw) return {...DEFAULT_LOCAL_PROFILE, ...JSON.parse(raw)};
    } catch {
      // Ignore storage error
    }
    return DEFAULT_LOCAL_PROFILE;
  });

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        const displayName = user.displayName || user.email?.split('@')[0] || 'PIXORA Creator';
        const username = makeHandle(user.email || displayName);
        const admin = Boolean(user.emailVerified && user.email === ADMIN_EMAIL);
        setCurrentProfile((prev) => ({
          ...prev,
          uid: user.uid,
          displayName: prev.uid === user.uid ? prev.displayName : displayName,
          username: prev.uid === user.uid ? prev.username : username,
          avatarUrl: user.photoURL || prev.avatarUrl || '',
          verified: Boolean(user.emailVerified),
          isAdmin: admin,
        }));
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const persistProfile = (profile: CreatorProfile) => {
    setCurrentProfile(profile);
    try {
      localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage error
    }
  };

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    if (!auth) {
      setAuthError('Firebase Authentication is unavailable.');
      return false;
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const profileData = {
        email: user.email || '',
        displayName: user.displayName || 'PIXORA Creator',
        username: makeHandle(user.email || user.displayName || 'creator'),
        avatarUrl: user.photoURL || '',
      };
      if (user.emailVerified) {
        syncUserProfileToFirestore(user.uid, profileData).catch((err) => {
          console.warn('Profile sync warning:', err);
        });
      }
      persistProfile({
        ...currentProfile,
        uid: user.uid,
        displayName: profileData.displayName,
        username: profileData.username,
        avatarUrl: profileData.avatarUrl,
        verified: Boolean(user.emailVerified),
        isAdmin: Boolean(user.emailVerified && user.email === ADMIN_EMAIL),
      });
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google sign-in failed.';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in window was closed before completing.'
          : msg.includes('unauthorized-domain')
            ? 'This domain is not yet allowlisted in Firebase Authentication.'
            : msg,
      );
      return false;
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    if (!auth) {
      setAuthError('Firebase Authentication is unavailable.');
      return false;
    }
    if (!email.trim() || password.length < 6) {
      setAuthError('Enter a valid email address and a password of at least 6 characters.');
      return false;
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Email sign-in failed.';
      setAuthError(
        msg.includes('operation-not-allowed')
          ? 'Email/Password sign-in is not enabled yet in Firebase Console. Use Google Sign-In or enable Email/Password under Authentication → Sign-in method.'
          : msg,
      );
      return false;
    }
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    displayName: string,
  ): Promise<boolean> => {
    setAuthError(null);
    if (!auth) {
      setAuthError('Firebase Authentication is unavailable.');
      return false;
    }
    if (!email.trim() || !displayName.trim() || password.length < 6) {
      setAuthError('Provide your display name, email, and a password of at least 6 characters.');
      return false;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, {displayName: displayName.trim().slice(0, 60)});
      persistProfile({
        ...currentProfile,
        uid: cred.user.uid,
        displayName: displayName.trim().slice(0, 60),
        username: makeHandle(email.trim()),
        verified: Boolean(cred.user.emailVerified),
        isAdmin: false,
      });
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Account creation failed.';
      setAuthError(
        msg.includes('operation-not-allowed')
          ? 'Email/Password sign-in is not enabled yet in Firebase Console. Use Google Sign-In or enable Email/Password under Authentication → Sign-in method.'
          : msg,
      );
      return false;
    }
  };

  const signOut = async () => {
    if (auth && firebaseUser) {
      await firebaseSignOut(auth);
    }
    persistProfile(DEFAULT_LOCAL_PROFILE);
  };

  const updateLocalProfile = (
    updates: Pick<CreatorProfile, 'displayName' | 'username' | 'bio' | 'avatarUrl'>,
  ) => {
    persistProfile({
      ...currentProfile,
      displayName: updates.displayName.trim().slice(0, 60) || currentProfile.displayName,
      username: makeHandle(updates.username || currentProfile.username),
      bio: updates.bio.trim().slice(0, 280),
      avatarUrl: updates.avatarUrl.trim().slice(0, 500),
    });
  };

  const isAdmin = Boolean(firebaseUser?.emailVerified && firebaseUser.email === ADMIN_EMAIL);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        isAdmin,
        currentProfile,
        isAuthenticated: Boolean(firebaseUser),
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signOut,
        updateLocalProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
