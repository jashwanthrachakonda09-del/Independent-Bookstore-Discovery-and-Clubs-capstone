import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setCsrfToken } from "./api.js";

// The AuthContext keeps "who is logged in" for the whole app.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [myClubs, setMyClubs] = useState([]);
  const [loading, setLoading] = useState(true);

  // load my clubs (needed to know if I am a club moderator)
  const loadClubs = useCallback(async () => {
    try {
      const r = await api("/clubs/mine");
      setMyClubs(r.clubs);
    } catch {
      setMyClubs([]);
    }
  }, []);

  // when the page opens: ask the server "am I already logged in?"
  useEffect(() => {
    (async () => {
      try {
        const r = await api("/auth/me");
        setCsrfToken(r.csrfToken);
        setUser(r.user);
        await loadClubs();
      } catch {
        setUser(null);
      }
      setLoading(false);
    })();
  }, [loadClubs]);

  async function login(email, password) {
    const r = await api("/auth/login", { method: "POST", body: { email, password } });
    setCsrfToken(r.csrfToken);
    setUser(r.user);
    await loadClubs();
    return r.user;
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setCsrfToken("");
      setUser(null);
      setMyClubs([]);
    }
  }

  // after change-password the server gives a new csrf token
  function updateCsrf(token) {
    setCsrfToken(token);
  }

  // refresh the user (e.g. after accepting a staff invitation)
  async function refreshUser() {
    const r = await api("/auth/me");
    setCsrfToken(r.csrfToken);
    setUser(r.user);
  }

  const value = { user, myClubs, loading, login, logout, updateCsrf, refreshUser, reloadClubs: loadClubs };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
