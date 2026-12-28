import { createContext, useContext } from "react";

export type Me = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  roles: string[];
  permissions: string[];
};

export type PreviewMode = "customer" | "vendor" | "guest";

export type AuthState = {
  enabled: boolean; // false when the website's login settings are missing
  loading: boolean; // true until we know who (if anyone) is signed in
  token: string | null;
  email: string | null;
  me: Me | null;
  meFailed: boolean; // signed in, but the server did not accept the login
  hasRole: (role: string) => boolean;
  can: (permission: string) => boolean;
  signIn: (email: string, password: string) => Promise<string>; // "" means success
  signUp: (email: string, password: string, role: "customer" | "vendor", fullName: string, phone?: string) => Promise<string>;
  resetPassword: (email: string) => Promise<string>;
  signOut: () => Promise<void>;
  reloadMe: () => void;
  canPreview: boolean; // may use "view as" (needs the portal.preview permission)
  previewing: PreviewMode | null; // which role is being previewed, if any
  setPreview: (mode: PreviewMode | null) => void;
  readOnly: boolean; // true while previewing: pages must not save anything
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
