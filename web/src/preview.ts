import type { Me, PreviewMode } from "./authContext";

type Real = { token: string | null; email: string | null; me: Me | null };

// Works out what the site should show. Only people holding the
// "portal.preview" permission can preview; for everyone else this changes nothing.
export function applyPreview(real: Real, preview: PreviewMode | null) {
  const canPreview = !!real.me?.permissions.includes("portal.preview");
  const previewing = canPreview ? preview : null;

  let me = real.me;
  let token = real.token;
  let email = real.email;

  if (previewing === "customer" && real.me) {
    me = { ...real.me, roles: ["customer"], permissions: [] };
  } else if (previewing === "vendor" && real.me) {
    me = { ...real.me, roles: ["customer", "vendor"], permissions: [] };
  } else if (previewing === "guest") {
    me = null;
    token = null;
    email = null;
  }

  return { canPreview, previewing, me, token, email, readOnly: previewing !== null };
}
