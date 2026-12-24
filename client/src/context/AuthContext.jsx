import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  const logout = useCallback(() => { setToken(null); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!getToken()) return;
    api.me().then((r) => setUser(r.data.user)).catch(() => setToken(null)).finally(() => setReady(true));
  }, [logout]);

  const finish = (res) => {
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };
  const login = async (body) => finish(await api.login(body));
  const register = async (body) => finish(await api.register(body));
  const refresh = async () => setUser((await api.me()).data.user);

  return <AuthContext.Provider value={{ user, ready, login, register, logout, refresh }}>{children}</AuthContext.Provider>;
}
