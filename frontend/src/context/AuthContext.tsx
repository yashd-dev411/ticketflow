import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../lib/api";
import type { User } from "../lib/types";

interface AuthValue {
  user: User | null;
  status: "loading" | "ready";
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<"loading" | "ready">(
    api.token() ? "loading" : "ready",
  );

  useEffect(() => {
    if (!api.token()) {
      setStatus("ready");
      return;
    }
    let alive = true;
    api
      .me()
      .then((res) => {
        if (!alive) return;
        setUser(res.user);
      })
      .catch(() => {
        if (!alive) return;
        api.persistToken(null);
        setUser(null);
      })
      .finally(() => {
        if (alive) setStatus("ready");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setStatus("ready");
    };
    window.addEventListener("ticketflow:unauthorized", onUnauthorized);
    return () => window.removeEventListener("ticketflow:unauthorized", onUnauthorized);
  }, []);

  const adopt = useCallback((token: string, nextUser: User) => {
    api.persistToken(token);
    setUser(nextUser);
    setStatus("ready");
    return nextUser;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      return adopt(res.token, res.user);
    },
    [adopt],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.register({ name, email, password });
      return adopt(res.token, res.user);
    },
    [adopt],
  );

  const logout = useCallback(() => {
    api.persistToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout }),
    [user, status, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
