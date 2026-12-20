import { createContext, useContext, useState, useEffect } from "react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("mager_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("mager_token");
    if (token && !user) {
      request({ url: API_ENDPOINTS.AUTH.PROFILE })
        .then((res) => {
          setUser(res.data);
          localStorage.setItem("mager_user", JSON.stringify(res.data));
        })
        .catch(() => {
          localStorage.removeItem("mager_token");
          localStorage.removeItem("mager_user");
        });
    }
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const res = await request({
        url: API_ENDPOINTS.AUTH.LOGIN,
        method: "POST",
        data: { email, password },
      });
      localStorage.setItem("mager_token", res.data.token);
      localStorage.setItem("mager_user", JSON.stringify(res.data.user));
      setUser(res.data.user);
      return res.data.user;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("mager_token");
    localStorage.removeItem("mager_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAuthenticated: Boolean(user) }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
