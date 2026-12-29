import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';
import { notifyAuthChanged, useLiveSync } from '../hooks/useLiveSync';

const AuthContext = createContext(null);

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem('workdesk_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(() => localStorage.getItem('workdesk_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('workdesk_token')));

  const persistSession = (nextToken, nextUser) => {
    localStorage.setItem('workdesk_token', nextToken);
    localStorage.setItem('workdesk_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
    notifyAuthChanged();
  };

  const clearSession = () => {
    localStorage.removeItem('workdesk_token');
    localStorage.removeItem('workdesk_user');
    setToken(null);
    setUser(null);
    notifyAuthChanged();
  };

  useEffect(() => {
    const restore = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const { data } = await api.get('/auth/me');
        setUser(data.user);
        localStorage.setItem('workdesk_user', JSON.stringify(data.user));
      } catch {
        clearSession();
      } finally {
        setLoading(false);
      }
    };

    restore();
  }, [token]);

  useLiveSync(async () => {
    if (!token) return;
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      localStorage.setItem('workdesk_user', JSON.stringify(data.user));
    } catch {
      // Interceptor handles 401 / deactivated account logout.
    }
  }, 60000);

  const login = async (email, password, role) => {
    const { data } = await api.post('/auth/login', { email, password, ...(role ? { role } : {}) });
    persistSession(data.token, data.user);
    return data.user;
  };

  const logout = () => {
    clearSession();
  };

  const refreshUser = (nextUser) => {
    setUser(nextUser);
    localStorage.setItem('workdesk_user', JSON.stringify(nextUser));
  };

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(token && user),
      isBoss: user?.role === 'BOSS',
      isAdmin: user?.role === 'BOSS',
      isEmployee: user?.role === 'BUSINESS_HEAD',
      isBusinessHead: user?.role === 'BUSINESS_HEAD',
      login,
      logout,
      refreshUser,
    }),
    [user, token, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
