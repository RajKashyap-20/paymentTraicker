import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const token = localStorage.getItem("spendsense_token");
    if (!token) { setLoading(false); return; }
    api.get("/auth/me").then((response) => setUser(response.data)).catch(() => localStorage.removeItem("spendsense_token")).finally(() => setLoading(false));
  }, []);
  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    localStorage.setItem("spendsense_token", response.data.token);
    setUser(response.data.user);
  };
  const register = async (name, email, password) => {
    const response = await api.post("/auth/register", { name, email, password });
    localStorage.setItem("spendsense_token", response.data.token);
    setUser(response.data.user);
  };
  const logout = () => {
    api.post("/auth/logout").catch(() => {});
    localStorage.removeItem("spendsense_token");
    setUser(null);
  };
  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
