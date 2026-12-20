import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { get, post, patch } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('tb_token'));

  useEffect(() => {
    if (!localStorage.getItem('tb_token')) return;
    get('/auth/me').then((d) => setUser(d.user)).catch(() => localStorage.removeItem('tb_token')).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onOut = () => setUser(null);
    window.addEventListener('tb:signed-out', onOut);
    return () => window.removeEventListener('tb:signed-out', onOut);
  }, []);

  const finish = (d) => { localStorage.setItem('tb_token', d.token); setUser(d.user); };
  const login = useCallback(async (email, password) => finish(await post('/auth/login', { email, password })), []);
  const register = useCallback(async (name, email, password) => finish(await post('/auth/register', { name, email, password })), []);
  const logout = useCallback(() => { localStorage.removeItem('tb_token'); setUser(null); }, []);
  const updateProfile = useCallback(async (body) => { const d = await patch('/auth/me', body); setUser(d.user); }, []);

  return <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>{children}</AuthContext.Provider>;
}
