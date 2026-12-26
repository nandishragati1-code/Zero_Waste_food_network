import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { OperationType, handleFirestoreError } from '../lib/firestoreError';
import { UserProfile } from '../types/network';

const ADMIN_EMAIL = 'nandishragati1@gmail.com';

interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<User>;
  signOutUser: () => Promise<void>;
  saveUserProfile: (draft: Omit<UserProfile, 'uid' | 'email' | 'joinedAt'>) => Promise<UserProfile>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function sanitizeText(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      const verifiedEmail = Boolean(nextUser.emailVerified);
      let adminFlag =
        verifiedEmail && nextUser.email?.toLowerCase() === ADMIN_EMAIL;

      if (!adminFlag && verifiedEmail) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          adminFlag = adminSnap.exists();
        } catch {
          adminFlag = false;
        }
      }
      setIsAdmin(adminFlag);

      try {
        const userSnap = await getDoc(doc(db, 'users', nextUser.uid));
        if (userSnap.exists()) {
          const data = userSnap.data();
          setProfile({
            uid: nextUser.uid,
            role: data.role === 'ngo' ? 'ngo' : 'donor',
            organization: String(data.organization || nextUser.displayName || 'Community Partner'),
            contactName: String(data.contactName || nextUser.displayName || 'Partner Contact'),
            email: String(data.email || nextUser.email || ''),
            businessType: typeof data.businessType === 'string' ? data.businessType : undefined,
            registrationId:
              typeof data.registrationId === 'string' ? data.registrationId : undefined,
            hasColdChain:
              typeof data.hasColdChain === 'boolean' ? data.hasColdChain : undefined,
            dailyMealsServed:
              typeof data.dailyMealsServed === 'number' ? data.dailyMealsServed : undefined,
            neighborhood: typeof data.neighborhood === 'string' ? data.neighborhood : undefined,
            joinedAt:
              data.createdAt && typeof data.createdAt.toDate === 'function'
                ? data.createdAt.toDate().toISOString()
                : new Date().toISOString(),
          });
        } else {
          setProfile(null);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${nextUser.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async (): Promise<User> => {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  };

  const signOutUser = async (): Promise<void> => {
    await signOut(auth);
    setProfile(null);
    setIsAdmin(false);
  };

  const saveUserProfile = async (
    draft: Omit<UserProfile, 'uid' | 'email' | 'joinedAt'>
  ): Promise<UserProfile> => {
    const current = auth.currentUser;
    if (!current || !current.email) {
      throw new Error('Sign in with Google first to save your organization profile.');
    }

    const userRef = doc(db, 'users', current.uid);
    const organization = sanitizeText(draft.organization, 120) || 'Community Partner';
    const contactName =
      sanitizeText(draft.contactName, 100) ||
      sanitizeText(current.displayName ?? '', 100) ||
      'Partner Contact';

    const optionalFields: Record<string, unknown> = {};
    if (draft.businessType) optionalFields.businessType = sanitizeText(draft.businessType, 80);
    if (draft.registrationId) optionalFields.registrationId = sanitizeText(draft.registrationId, 80);
    if (typeof draft.hasColdChain === 'boolean') optionalFields.hasColdChain = draft.hasColdChain;
    if (typeof draft.dailyMealsServed === 'number') {
      optionalFields.dailyMealsServed = Math.max(0, Math.min(100000, Math.round(draft.dailyMealsServed)));
    }
    if (draft.neighborhood) optionalFields.neighborhood = sanitizeText(draft.neighborhood, 120);

    try {
      const existingSnap = await getDoc(userRef);
      if (existingSnap.exists()) {
        await updateDoc(userRef, {
          role: draft.role,
          organization,
          contactName,
          ...optionalFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: current.uid,
          role: draft.role,
          organization,
          contactName,
          email: current.email,
          ...optionalFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Ensure non-PII donor trust doc exists when user registers as donor
      if (draft.role === 'donor') {
        const trustRef = doc(db, 'donorTrust', current.uid);
        const trustSnap = await getDoc(trustRef);
        if (!trustSnap.exists()) {
          await setDoc(trustRef, {
            donorUid: current.uid,
            donorName: organization,
            verified: false,
            completedPickups: 0,
            ratingSum: 0,
            ratingCount: 0,
            reportCount: 0,
            suspended: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${current.uid}`);
    }

    const saved: UserProfile = {
      uid: current.uid,
      role: draft.role,
      organization,
      contactName,
      email: current.email,
      businessType: optionalFields.businessType as string | undefined,
      registrationId: optionalFields.registrationId as string | undefined,
      hasColdChain: optionalFields.hasColdChain as boolean | undefined,
      dailyMealsServed: optionalFields.dailyMealsServed as number | undefined,
      neighborhood: optionalFields.neighborhood as string | undefined,
      joinedAt: profile?.joinedAt || new Date().toISOString(),
    };
    setProfile(saved);
    return saved;
  };

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        signInWithGoogle,
        signOutUser,
        saveUserProfile,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider.');
  }
  return ctx;
}
