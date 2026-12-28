import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthContext, type AuthState, type Me, type PreviewMode } from "./authContext";
import { applyPreview } from "./preview";
import { supabase } from "./supabase";

const API_URL = import.meta.env.VITE_API_URL;

type MeState = { userId: string; me: Me | null };

const PREVIEW_KEY = "hobbyo_preview";

function readStoredPreview(): PreviewMode | null {
  try {
    const value = sessionStorage.getItem(PREVIEW_KEY);
    return value === "customer" || value === "vendor" || value === "guest" ? value : null;
  } catch {
    return null;
  }
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(!supabase);
  const [meState, setMeState] = useState<MeState | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [preview, setPreviewState] = useState<PreviewMode | null>(readStoredPreview);

  // Keep track of whether someone is signed in
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoaded(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const token = session?.access_token ?? null;
  const userId = session?.user.id ?? null;

  // Ask our own backend who this person is and what they may do
  useEffect(() => {
    if (!token || !userId) return;
    let ignore = false;
    fetch(`${API_URL}/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((me: Me) => {
        if (!ignore) setMeState({ userId, me });
      })
      .catch(() => {
        if (!ignore) setMeState({ userId, me: null });
      });
    return () => {
      ignore = true;
    };
  }, [token, userId, reloadCount]);

  const current = meState && meState.userId === userId ? meState : null;
  const me = current?.me ?? null;
  const loading = !!supabase && (!sessionLoaded || (!!token && current === null));
  const meFailed = !!token && current !== null && current.me === null;

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return "Login is switched off";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : "";
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) return "Login is switched off";
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/login",
    });
    return error ? error.message : "";
  }, []);

  const signUp = useCallback(async (email: string, password: string, role: "customer" | "vendor", fullName: string) => {
    if (!supabase) return "Login is switched off";
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return error.message;
    if (data.session?.access_token) {
      try {
        const res = await fetch(`${API_URL}/auth/role`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({ role, full_name: fullName }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          return errData.detail || "Account created, but failed to assign role";
        }
      } catch {
        return "Account created, but network error occurred while assigning role";
      }
    }
    return "";
  }, []);

  const setPreview = useCallback((mode: PreviewMode | null) => {
    setPreviewState(mode);
    try {
      if (mode) sessionStorage.setItem(PREVIEW_KEY, mode);
      else sessionStorage.removeItem(PREVIEW_KEY);
    } catch {
      // storage can be unavailable; the preview then lasts until the page reloads
    }
  }, []);

  const signOut = useCallback(async () => {
    setPreview(null);
    if (supabase) await supabase.auth.signOut();
  }, [setPreview]);

  const reloadMe = useCallback(() => setReloadCount((n) => n + 1), []);

  const view = applyPreview({ token, email: session?.user.email ?? null, me }, preview);

  const value: AuthState = {
    enabled: !!supabase,
    loading,
    token: view.token,
    email: view.email,
    me: view.me,
    meFailed,
    hasRole: (role) => !!view.me?.roles.includes(role),
    can: (permission) => !!view.me?.permissions.includes(permission),
    signIn,
    resetPassword,
    signUp,
    signOut,
    reloadMe,
    canPreview: view.canPreview,
    previewing: view.previewing,
    setPreview,
    readOnly: view.readOnly,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
