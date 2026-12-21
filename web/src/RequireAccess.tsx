import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "./authContext";

type Props = {
  role?: string; // the person must have this role...
  permission?: string; // ...and/or this permission
  children: ReactNode;
};

// Wrap a page in this to decide who may open it.
export default function RequireAccess({ role, permission, children }: Props) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.loading) return <p>Loading…</p>;

  if (!auth.token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if ((role && !auth.hasRole(role)) || (permission && !auth.can(permission))) {
    return <p>You do not have access to this page.</p>;
  }

  return <>{children}</>;
}
