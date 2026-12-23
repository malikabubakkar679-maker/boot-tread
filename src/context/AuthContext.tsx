import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { TradableMarketCategory, TraderProfile } from '../types/trading';
import {
  normalizePreferredMarkets,
  ProfileFormInput,
  TRADABLE_MARKETS,
  validateProfileInput,
} from './profileValidation';

export { TRADABLE_MARKETS, validateProfileInput };
export type { ProfileFormInput };

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profile: TraderProfile | null;
  profileLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  saveTraderProfile: (input: ProfileFormInput) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<TraderProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadUserProfile = useCallback(async (uid: string) => {
    setProfileLoading(true);
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        setProfile(snap.data() as TraderProfile);
      } else {
        setProfile(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        loadUserProfile(nextUser.uid).catch((err) => {
          console.error('Failed to load user profile:', err);
        });
      } else {
        setProfile(null);
      }
    });
    return unsub;
  }, [loadUserProfile]);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (email: string, password: string) => {
    await createUserWithEmailAndPassword(auth, email.trim(), password);
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const saveTraderProfile = async (input: ProfileFormInput) => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('You must be signed in to save profile details.');
    }

    const validationError = validateProfileInput(input);
    if (validationError) {
      throw new Error(validationError);
    }

    const cleanName = input.fullName.trim().slice(0, 80);
    const cleanMobile = input.mobileNumber.trim().slice(0, 24);
    const markets: TradableMarketCategory[] = normalizePreferredMarkets(input);

    const path = `users/${current.uid}`;
    const docRef = doc(db, 'users', current.uid);
    const email = (current.email || 'user@tradevision.local').slice(0, 200);

    try {
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists()) {
        const payload = {
          uid: current.uid,
          email,
          fullName: cleanName,
          mobileNumber: cleanMobile,
          tradeAllMarkets: Boolean(input.tradeAllMarkets),
          preferredMarkets: markets,
          onboardingCompleted: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(docRef, payload);
        setProfile({
          ...payload,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      } else {
        const updatePayload = {
          email,
          fullName: cleanName,
          mobileNumber: cleanMobile,
          tradeAllMarkets: Boolean(input.tradeAllMarkets),
          preferredMarkets: markets,
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(docRef, updatePayload);
        setProfile({
          uid: current.uid,
          ...updatePayload,
          updatedAt: Date.now(),
        });
      }

      if (current.displayName !== cleanName) {
        await updateProfile(current, { displayName: cleanName }).catch(() => {});
      }
    } catch (error) {
      handleFirestoreError(error, existingIsSet(profile) ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profile,
        profileLoading,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        logout,
        saveTraderProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

function existingIsSet(profile: TraderProfile | null): boolean {
  return profile !== null;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
