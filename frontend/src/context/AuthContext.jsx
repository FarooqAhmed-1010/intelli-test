import { createContext, useContext, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext();

// sessionStorage belongs to one browser tab, so two students can be logged in
// in two tabs or windows of the same browser without being mixed up.
const store = window.sessionStorage;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = store.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    store.setItem('token', res.data.token);
    store.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    store.removeItem('token');
    store.removeItem('user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);