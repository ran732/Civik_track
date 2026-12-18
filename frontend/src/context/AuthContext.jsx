import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('civictrack_access_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me/')
      .then((res) => setUser(res.data))
      .catch(() => {
        localStorage.removeItem('civictrack_access_token');
        localStorage.removeItem('civictrack_refresh_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login/', { email, password });
    localStorage.setItem('civictrack_access_token', res.data.access);
    localStorage.setItem('civictrack_refresh_token', res.data.refresh);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register/', payload);
    return res.data;
  };

  const logout = async () => {
    const refresh = localStorage.getItem('civictrack_refresh_token');
    try {
      if (refresh) {
        await api.post('/auth/logout/', { refresh });
      }
    } catch {
      // Clear local session regardless of server blacklist state
    } finally {
      localStorage.removeItem('civictrack_access_token');
      localStorage.removeItem('civictrack_refresh_token');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
