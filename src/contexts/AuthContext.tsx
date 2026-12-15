import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { getAuthError } from '@/lib/authErrors';
import { compareFaceDescriptors } from '@/lib/faceApi';
import { COLLECTIONS, type UserProfile } from '@/schema/index';
import { normalizeDepartment, normalizeSemester } from '@/schema/normalize';

export interface UserData extends UserProfile {
  id: string;
}

interface AuthResult {
  success: boolean;
  error?: string;
  userId?: string;
}

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userData: UserData | null;
  loading: boolean;
  isFullyAuthenticated: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<AuthResult>;
  signup: (email: string, password: string) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  createUserProfile: (
    userId: string,
    data: Partial<UserData>,
    faceDescriptor?: number[]
  ) => Promise<void>;
  verifyFace: (descriptor: Float32Array) => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

function mapUserDoc(uid: string, raw: Record<string, any>): UserData {
  return {
    id: uid,
    uid,
    name: raw.name || raw.full_name || 'Student',
    email: raw.email || '',
    role: raw.role || '',
    studentId: raw.studentId || raw.usn || '',
    department: normalizeDepartment(raw.department || raw.branch),
    semester: normalizeSemester(raw.semester),
    profilePhoto: raw.profilePhoto,
    hasBiometric: Boolean(raw.hasBiometric),
    accountStatus: raw.accountStatus || '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserProfile = useCallback(async (user: FirebaseUser) => {
    const docRef = doc(db, COLLECTIONS.USERS, user.uid);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) {
      // Incomplete registration recovery: allow user to complete profile setup
      setUserData(null);
      return;
    }

    const mapped = mapUserDoc(docSnap.id, docSnap.data());
    if (mapped.role !== 'student') {
      await firebaseSignOut(auth);
      setUserData(null);
      setCurrentUser(null);
      setAuthError(`Access denied: this dashboard is for students only (your role is "${mapped.role}").`);
      return;
    }

    if (mapped.accountStatus !== 'active') {
      await firebaseSignOut(auth);
      setUserData(null);
      setCurrentUser(null);
      setAuthError(`Account is ${mapped.accountStatus}. Please contact administration.`);
      return;
    }

    setAuthError(null);
    setUserData(mapped);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          await loadUserProfile(user);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setUserData(null);
          setAuthError('Could not load your student profile. Check your connection and retry.');
        }
      } else {
        setUserData(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [loadUserProfile]);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    try {
      setAuthError(null);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const docSnap = await getDoc(doc(db, COLLECTIONS.USERS, cred.user.uid));
      if (docSnap.exists()) {
        const mapped = mapUserDoc(docSnap.id, docSnap.data());
        if (mapped.role !== 'student') {
          await firebaseSignOut(auth);
          return {
            success: false,
            error: `This portal is for students only. Your account role is "${mapped.role}".`,
          };
        }
        if (mapped.accountStatus !== 'active') {
          await firebaseSignOut(auth);
          return {
            success: false,
            error: `Account status is "${mapped.accountStatus}".`,
          };
        }
        setUserData(mapped);
      }
      return { success: true, userId: cred.user.uid };
    } catch (error: any) {
      return { success: false, error: getAuthError(error) };
    }
  };

  const signup = async (email: string, password: string): Promise<AuthResult> => {
    try {
      setAuthError(null);
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      return { success: true, userId: result.user.uid };
    } catch (error: any) {
      console.error('Signup error:', error);
      return { success: false, error: getAuthError(error) };
    }
  };

  const resetPassword = async (email: string): Promise<AuthResult> => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { success: true };
    } catch (error: any) {
      return { success: false, error: getAuthError(error) };
    }
  };

  const createUserProfile = async (
    userId: string,
    data: Partial<UserData>,
    faceDescriptor?: number[]
  ) => {
    if (currentUser?.uid !== userId) throw new Error('Sign in to complete your own profile.');
    const existing = await getDoc(doc(db, COLLECTIONS.USERS, userId));
    if (existing.exists()) throw new Error('A profile already exists for this account.');
    if (!data.name?.trim() || !data.studentId?.trim() || !data.department || !data.semester) throw new Error('Name, student ID, department and semester are required.');
    const profilePayload: Record<string, unknown> = {
      uid: userId,
      name: data.name || 'Student',
      email: currentUser?.email || '',
      role: 'student',
      studentId: data.studentId || '',
      department: normalizeDepartment(data.department),
      semester: normalizeSemester(data.semester),
      profilePhoto: data.profilePhoto || null,
      hasBiometric: Array.isArray(faceDescriptor) && faceDescriptor.length === 128,
      accountStatus: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, COLLECTIONS.USERS, userId), profilePayload);

    if (Array.isArray(faceDescriptor) && faceDescriptor.length === 128) {
      batch.set(doc(db, COLLECTIONS.BIOMETRICS, userId), {
        uid: userId,
        faceDescriptor,
        modelVersion: 'face-api-ssd-mobilenetv1-128',
        consentGiven: true,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    const docSnap = await getDoc(doc(db, COLLECTIONS.USERS, userId));
    if (docSnap.exists()) {
      setUserData(mapUserDoc(docSnap.id, docSnap.data()));
    }
  };

  /**
   * Verify face against ONLY the currently authenticated user's own biometric record.
   * Never downloads other users' descriptors.
   */
  const verifyFace = async (descriptor: Float32Array): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      const bioSnap = await getDoc(doc(db, COLLECTIONS.BIOMETRICS, currentUser.uid));
      if (!bioSnap.exists()) return false;
      const stored = bioSnap.data()?.faceDescriptor;
      if (!Array.isArray(stored) || stored.length !== 128) return false;
      const distance = compareFaceDescriptors(descriptor, stored);
      return distance < 0.55;
    } catch (error) {
      console.error('Face verification error:', error);
      return false;
    }
  };

  const refreshProfile = async () => {
    if (currentUser) {
      await loadUserProfile(currentUser);
    }
  };

  const logout = async () => {
    await firebaseSignOut(auth);
    setUserData(null);
    setCurrentUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userData,
        loading,
        isFullyAuthenticated: !!currentUser && !!userData,
        authError,
        login,
        signup,
        resetPassword,
        createUserProfile,
        verifyFace,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
