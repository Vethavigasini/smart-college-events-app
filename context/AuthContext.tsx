import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { User, UserRole } from '../data/types';
import { API_URL } from '../constants/Api';
import { DEMO_CREDENTIALS, MOCK_USERS } from '../data/mockData';

const LOCAL_USERS_KEY = 'local_registered_users';
const AUTH_TOKEN_KEY = 'auth_token';

/** Normalize backend/client role strings into canonical lowercase UserRole values. */
export function normalizeRole(role?: string | null): UserRole {
  const normalized = (role || '').trim().toLowerCase();
  if (normalized === 'admin') return 'admin';
  if (normalized === 'faculty') return 'faculty';
  return 'student';
}

/** Resolve the Expo Router dashboard path corresponding to a user role. */
export function getDashboardRoute(role?: string | null): '/admin/dashboard' | '/faculty/dashboard' | '/student/dashboard' {
  const normalized = normalizeRole(role);
  if (normalized === 'admin') return '/admin/dashboard';
  if (normalized === 'faculty') return '/faculty/dashboard';
  return '/student/dashboard';
}

function hydrateUser(raw: any, overrideRole?: UserRole): User {
  const candidate = raw?.user && typeof raw.user === 'object' ? raw.user : raw;
  const role = overrideRole ?? normalizeRole(candidate?.role);
  return {
    ...candidate,
    id: candidate?.id || candidate?._id || `usr_${Date.now()}`,
    name: candidate?.name || 'User',
    email: (candidate?.email || '').toLowerCase(),
    role,
    joinedAt: candidate?.joinedAt || new Date().toISOString(),
    certificates: candidate?.certificates || [],
    badges: candidate?.badges || [],
    eventsRegistered: candidate?.eventsRegistered || [],
    eventsAttended: candidate?.eventsAttended || [],
  };
}

function findDemoRoleByEmail(email: string): UserRole | undefined {
  for (const role of ['student', 'admin', 'faculty'] as const) {
    if (DEMO_CREDENTIALS[role].email.toLowerCase() === email) {
      return role;
    }
  }
  return undefined;
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface StoredLocalUser extends User {
  password?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string; role?: UserRole }>;
  register: (name: string, email: string, password: string, role: UserRole, department?: string) => Promise<{ success: boolean; error?: string; role?: UserRole }>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const persistSession = async (nextUser: User, nextToken?: string | null) => {
    setUser(nextUser);
    if (nextToken !== undefined) {
      setToken(nextToken);
    }
    try {
      await AsyncStorage.setItem('user', JSON.stringify(nextUser));
      if (nextToken) {
        await AsyncStorage.setItem(AUTH_TOKEN_KEY, nextToken);
      } else if (nextToken === null) {
        await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
      }
    } catch {
      const { avatar: _avatar, ...withoutAvatar } = nextUser;
      try {
        await AsyncStorage.setItem('user', JSON.stringify(withoutAvatar));
      } catch {
        // Storage quota fallback
      }
    }
  };

  useEffect(() => {
    const loadSession = async () => {
      try {
        const [storedUser, storedToken] = await Promise.all([
          AsyncStorage.getItem('user'),
          AsyncStorage.getItem(AUTH_TOKEN_KEY),
        ]);
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          const candidate = parsed?.user && typeof parsed.user === 'object' ? parsed.user : parsed;
          if (candidate?.email) {
            const cleanEmail = String(candidate.email).trim().toLowerCase();
            // Reconcile stale fallback sessions created prior to role fix
            const demoRole = String(candidate.id || '').startsWith('usr_')
              ? findDemoRoleByEmail(cleanEmail)
              : undefined;
            const hydrated = hydrateUser(candidate, demoRole);
            setUser(hydrated);
            if (demoRole && demoRole !== candidate.role) {
              await AsyncStorage.setItem('user', JSON.stringify(hydrated));
            }
          }
          const resolvedToken = storedToken || parsed?.token || null;
          if (resolvedToken) {
            setToken(resolvedToken);
          }
        }
      } catch {
        console.error('Failed to load session');
      } finally {
        setIsLoading(false);
      }
    };
    loadSession();
  }, []);

  const login = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    let allowOfflineFallback = false;

    try {
      const response = await fetchWithTimeout(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const authenticatedUser = hydrateUser(data);
        await persistSession(authenticatedUser, data.token || null);
        return { success: true, role: authenticatedUser.role };
      }
      if (response.status >= 400 && response.status < 500) {
        return { success: false, error: data?.error || 'Invalid email or password' };
      }
      allowOfflineFallback = true;
    } catch {
      console.warn('Backend connection unavailable, attempting local authentication fallback.');
      allowOfflineFallback = true;
    }

    if (allowOfflineFallback) {
      // 1. Validate against seeded demo accounts
      const demoRole = findDemoRoleByEmail(cleanEmail);
      if (demoRole) {
        if (password !== DEMO_CREDENTIALS[demoRole].password) {
          return { success: false, error: 'Invalid email or password' };
        }
        const mockMatch = MOCK_USERS.find(u => u.email.toLowerCase() === cleanEmail);
        const demoUser = hydrateUser(
          mockMatch || {
            id: `demo_${demoRole}`,
            name: `${demoRole.charAt(0).toUpperCase() + demoRole.slice(1)} User`,
            email: cleanEmail,
            role: demoRole,
            department: demoRole === 'admin' ? 'Event Management Cell' : 'Computer Science',
          },
          demoRole
        );
        await persistSession(demoUser, null);
        return { success: true, role: demoUser.role };
      }

      // 2. Validate against locally registered users
      try {
        const rawLocalUsers = await AsyncStorage.getItem(LOCAL_USERS_KEY);
        const localUsers: StoredLocalUser[] = rawLocalUsers ? JSON.parse(rawLocalUsers) : [];
        const matched = localUsers.find(u => u.email.toLowerCase() === cleanEmail);
        if (matched && matched.password === password) {
          const { password: _pw, ...safeUser } = matched;
          const hydrated = hydrateUser(safeUser);
          await persistSession(hydrated, null);
          return { success: true, role: hydrated.role };
        }
      } catch {
        // Ignore storage read issues
      }
    }

    return { success: false, error: 'Invalid email or password' };
  };

  const register = async (name: string, email: string, password: string, role: UserRole, department?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const targetRole = normalizeRole(role);
    let allowOfflineFallback = false;

    try {
      const response = await fetchWithTimeout(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: cleanEmail, password, role: targetRole, department }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const registeredUser = hydrateUser(data);
        await persistSession(registeredUser, data.token || null);
        return { success: true, role: registeredUser.role };
      }
      if (response.status >= 400 && response.status < 500) {
        return { success: false, error: data?.error || 'Registration failed.' };
      }
      allowOfflineFallback = true;
    } catch {
      console.warn('Backend registration unavailable, fallback local user creation.');
      allowOfflineFallback = true;
    }

    if (allowOfflineFallback) {
      const newUser: User = {
        id: `usr_${Date.now()}`,
        name: name || 'User',
        email: cleanEmail,
        role: targetRole,
        department: department || (targetRole === 'admin' ? 'Event Management Cell' : 'Computer Science'),
        rollNumber: targetRole === 'student' ? 'REG2025' : undefined,
        phone: '+91 98765 43210',
        joinedAt: new Date().toISOString(),
        certificates: [],
        badges: targetRole === 'student' ? [{ id: 'b_new', name: 'New Member', description: 'Joined SmartEvents', icon: 'star', color: '#4DA6FF', earnedAt: new Date().toISOString() }] : [],
        eventsRegistered: [],
        eventsAttended: [],
      };

      try {
        const rawLocalUsers = await AsyncStorage.getItem(LOCAL_USERS_KEY);
        const localUsers: StoredLocalUser[] = rawLocalUsers ? JSON.parse(rawLocalUsers) : [];
        const filtered = localUsers.filter(u => u.email.toLowerCase() !== cleanEmail);
        filtered.push({ ...newUser, password });
        await AsyncStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(filtered));
      } catch {
        // Storage quota fallback
      }

      await persistSession(newUser, null);
      return { success: true, role: newUser.role };
    }

    return { success: false, error: 'Registration failed.' };
  };

  const logout = async () => {
    setUser(null);
    setToken(null);
    try {
      await AsyncStorage.multiRemove(['user', AUTH_TOKEN_KEY]);
    } catch {
      await AsyncStorage.removeItem('user').catch(() => {});
      await AsyncStorage.removeItem(AUTH_TOKEN_KEY).catch(() => {});
    }
  };

  const updateUser = async (updates: Partial<User>) => {
    if (!user) return;
    try {
      const { avatar: _avatar, ...backendUpdates } = updates;
      if (Object.keys(backendUpdates).length > 0 && token) {
        await fetch(`${API_URL}/auth/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ userId: user.id, ...backendUpdates }),
        });
      }
    } catch {
      console.warn('Failed to sync profile to backend');
    }
    const updated = { ...user, ...updates };
    await persistSession(updated);
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated: !!user, isLoading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
