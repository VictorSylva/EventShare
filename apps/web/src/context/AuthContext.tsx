import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AuthUserDTO,
  StorageUsageDTO,
  SubscriptionSummaryDTO,
} from '@eventshare/shared';
import { api } from '../lib/api';

interface AuthContextValue {
  user: AuthUserDTO | null;
  subscription: SubscriptionSummaryDTO | null;
  storage: StorageUsageDTO | null;
  loading: boolean;
  refreshAuth: () => Promise<AuthUserDTO | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  subscription: null,
  storage: null,
  loading: true,
  refreshAuth: async () => null,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionSummaryDTO | null>(null);
  const [storage, setStorage] = useState<StorageUsageDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await api.me();
      setUser(res.user);
      setSubscription(res.subscription);
      setStorage(res.storage);
      return res.user;
    } catch {
      setUser(null);
      setSubscription(null);
      setStorage(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setSubscription(null);
    setStorage(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, subscription, storage, loading, refreshAuth, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
