import { logError } from '../utils/logError';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../firebase';
import { fetchRealtimeAdminStatus } from '../services/storeService';
import {
  getCachedAdminStatus,
  isAdminAccessAllowed,
  type AdminStatusCache,
} from '../utils/adminLogic';

interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  verifyAdminAccess: (uid: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState<boolean>(true);

  const adminCacheRef = useRef<AdminStatusCache>({});
  const inFlightCheckRef = useRef<Record<string, Promise<boolean>>>({});

  const checkAndCacheAdminStatus = useCallback(async (uid: string): Promise<boolean> => {
    const cachedStatus = getCachedAdminStatus(adminCacheRef.current, uid);
    if (typeof cachedStatus === 'boolean') {
      return cachedStatus;
    }

    let pendingCheck = inFlightCheckRef.current[uid];
    if (!pendingCheck) {
      pendingCheck = fetchRealtimeAdminStatus(uid);
      inFlightCheckRef.current[uid] = pendingCheck;
    }

    try {
      const allowed = await pendingCheck;
      delete inFlightCheckRef.current[uid];
      adminCacheRef.current[uid] = allowed;
      return allowed;
    } catch (err) {
      logError('admin status check', err);
      delete inFlightCheckRef.current[uid];
      adminCacheRef.current[uid] = false;
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;

      setUser(firebaseUser);
      setAuthLoading(false);

      if (!firebaseUser) {
        adminCacheRef.current = {};
        inFlightCheckRef.current = {};
        setIsAdmin(false);
        setAdminCheckLoading(false);
        return;
      }

      const uid = firebaseUser.uid;
      const cachedStatus = getCachedAdminStatus(adminCacheRef.current, uid);
      if (typeof cachedStatus === 'boolean') {
        setIsAdmin(isAdminAccessAllowed(true, cachedStatus));
        setAdminCheckLoading(false);
        return;
      }

      setAdminCheckLoading(true);
      try {
        const allowed = await checkAndCacheAdminStatus(uid);
        if (!active || auth.currentUser?.uid !== uid) return;
        setIsAdmin(isAdminAccessAllowed(true, allowed));
      } finally {
        if (active) {
          setAdminCheckLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [checkAndCacheAdminStatus]);

  const verifyAdminAccess = useCallback(
    async (uid: string): Promise<boolean> => {
      if (!uid) {
        setIsAdmin(false);
        setAdminCheckLoading(false);
        return false;
      }
      const allowed = await checkAndCacheAdminStatus(uid);
      if (auth.currentUser?.uid === uid) {
        setIsAdmin(isAdminAccessAllowed(true, allowed));
        setAdminCheckLoading(false);
      }
      return isAdminAccessAllowed(true, allowed);
    },
    [checkAndCacheAdminStatus]
  );

  const signOutUser = useCallback(async () => {
    adminCacheRef.current = {};
    inFlightCheckRef.current = {};
    setIsAdmin(false);
    setAdminCheckLoading(false);
    await signOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authLoading,
      isAdmin,
      adminCheckLoading,
      verifyAdminAccess,
      signOutUser,
    }),
    [user, authLoading, isAdmin, adminCheckLoading, verifyAdminAccess, signOutUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
