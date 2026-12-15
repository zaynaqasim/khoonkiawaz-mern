// App-wide state shared through React Context:
//  - AuthContext: who is logged in (loaded once from GET /api/auth/me), plus login/logout/refresh
//  - ToastContext: short messages at the bottom of the screen
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);
const ToastContext = createContext(() => {});

export function AppProviders({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still loading, null = logged out
  const [toasts, setToasts] = useState([]);

  const refresh = useCallback(async () => {
    try {
      const { user } = await api('/auth/me');
      setUser(user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toast = useCallback((message, type = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const login = async (email, password) => {
    const { user } = await api('/auth/login', { method: 'POST', body: { email, password } });
    setUser(user);
    return user;
  };

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, refresh, login, logout }}>
      <ToastContext.Provider value={toast}>
        {children}
        {toasts.map((t, i) => (
          <div key={t.id} className={`toast${t.type === 'error' ? ' error' : ''}`} style={{ bottom: 24 + i * 52 }} role="status">
            {t.message}
          </div>
        ))}
      </ToastContext.Provider>
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
export const useToast = () => useContext(ToastContext);

/** Where a user lands after logging in. */
export function homeFor(user) {
  if (user.role === 'admin') return '/admin';
  return user.isDonor ? '/donor' : '/requester';
}
