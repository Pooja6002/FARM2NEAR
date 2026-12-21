import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { LoginInput, RegisterInput, Role } from '@farm2near/shared';
import { apiClient, setAccessToken } from '../api/client';

export interface FarmerProfileDto {
  id: string;
  farmName: string;
  farmNameTa: string | null;
  bio: string | null;
  farmType: string | null;
  isOrganicCertified: boolean;
  certificationNo: string | null;
  verificationStatus: string;
  farmAddressLine: string;
  locality: string;
  district: string;
  state: string;
  pincode: string;
  farmLat: number | string;
  farmLng: number | string;
  deliveryRadiusKm: number;
  offersPickup: boolean;
  offersDelivery: boolean;
  upiId: string | null;
  ratingAvg: number | string;
  ratingCount: number;
  completedOrderCount: number;
}

export interface BuyerProfileDto {
  id: string;
  businessName: string | null;
  businessType: string | null;
  gstNumber: string | null;
  fssaiNumber: string | null;
  verificationStatus: string;
  defaultAddressId: string | null;
  preferredRadiusKm: number;
}

export interface AuthUserDto {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: Role;
  accountStatus: string;
  preferredLanguage: 'EN' | 'TA' | 'HI';
  avatarUrl: string | null;
  farmerProfile: FarmerProfileDto | null;
  buyerProfile: BuyerProfileDto | null;
}

interface AuthContextValue {
  user: AuthUserDto | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<AuthUserDto>;
  register: (input: RegisterInput) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function roleHomePath(role: Role): string {
  switch (role) {
    case 'FARMER':
      return '/farmer/dashboard';
    case 'WHOLESALER':
      return '/wholesaler/dashboard';
    case 'CONSUMER':
      return '/consumer/dashboard';
    case 'ADMIN':
      return '/admin/dashboard';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = useCallback((nextUser: AuthUserDto | null, nextToken: string | null) => {
    setUser(nextUser);
    setToken(nextToken);
    setAccessToken(nextToken);
  }, []);

  useEffect(() => {
    let active = true;
    // Silent refresh via HttpOnly cookie on initial load.
    apiClient
      .post<{ success: true; data: { user: AuthUserDto; accessToken: string } }>('/auth/refresh')
      .then((res) => {
        if (active && res.data.data) {
          applySession(res.data.data.user, res.data.data.accessToken);
        }
      })
      .catch(() => {
        if (active) applySession(null, null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await apiClient.post<{
        success: true;
        data: { user: AuthUserDto; accessToken: string };
      }>('/auth/login', input);
      applySession(res.data.data.user, res.data.data.accessToken);
      return res.data.data.user;
    },
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const res = await apiClient.post<{
        success: true;
        data: { user: AuthUserDto; accessToken: string };
      }>('/auth/register', input);
      applySession(res.data.data.user, res.data.data.accessToken);
      return res.data.data.user;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      applySession(null, null);
    }
  }, [applySession]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiClient.get<{ success: true; data: { user: AuthUserDto } }>('/auth/me');
      setUser(res.data.data.user);
    } catch {
      applySession(null, null);
    }
  }, [applySession]);

  return (
    <AuthContext.Provider
      value={{ user, accessToken: token, isLoading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
