"use client";

/**
 * auth.tsx — Frontend authentication state backed by FastAPI HttpOnly cookies.
 *
 * No tokens ever touch localStorage (XSS-safe). Session state is fetched from
 * GET /api/auth/me (Zod-validated); login, register, and logout use apiValidated
 * with automatic CSRF cookie bootstrap.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { API_BASE, apiValidated } from "@/lib/api";

const AuthUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  provider: z.string(),
  created_at: z.number(),
});

const AuthSessionSchema = z.object({
  authenticated: z.boolean(),
  user: AuthUserSchema.nullable(),
});

const AuthConfigSchema = z.object({
  google_enabled: z.boolean(),
  password_min_length: z.number(),
});

export type AuthUser = z.infer<typeof AuthUserSchema>;

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  googleEnabled: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, acceptedTerms: boolean) => Promise<void>;
  logout: () => Promise<void>;
  loginWithGoogle: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [me, cfg] = await Promise.all([
        apiValidated("/auth/me", AuthSessionSchema, { timeoutMs: 8_000 }),
        apiValidated("/auth/config", AuthConfigSchema, { timeoutMs: 8_000 }),
      ]);
      setUser(me.authenticated ? me.user : null);
      setGoogleEnabled(cfg.google_enabled);
    } catch {
      // Backend offline or unreachable — stay gracefully signed out.
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiValidated("/auth/login", AuthSessionSchema, {
      method: "POST",
      body: { email, password },
    });
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string, acceptedTerms: boolean) => {
      const res = await apiValidated("/auth/register", AuthSessionSchema, {
        method: "POST",
        body: { name, email, password, accepted_terms: acceptedTerms },
      });
      setUser(res.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiValidated("/auth/logout", AuthSessionSchema, { method: "POST", body: {} });
    } finally {
      setUser(null);
    }
  }, []);

  const loginWithGoogle = useCallback(() => {
    window.location.href = `${API_BASE}/api/auth/google/start`;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      googleEnabled,
      refresh,
      login,
      register,
      logout,
      loginWithGoogle,
    }),
    [user, loading, googleEnabled, refresh, login, register, logout, loginWithGoogle],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider.");
  return ctx;
}
