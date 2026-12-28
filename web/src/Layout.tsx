import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { useAuth, type PreviewMode } from "./authContext";

const API_URL = import.meta.env.VITE_API_URL;

const previewLabels: Record<PreviewMode, string> = {
  customer: "a customer",
  vendor: "a vendor",
  guest: "a signed-out visitor",
};

export default function Layout() {
  const auth = useAuth();
  const [siteName, setSiteName] = useState("Hobbyo");
  const [supportEmail, setSupportEmail] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  // The site name and support email are settings that admins can change
  useEffect(() => {
    function load() {
      fetch(`${API_URL}/settings/public`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((data) => {
          setSiteName(data.site_name || "Hobbyo");
          setSupportEmail(data.support_email || "");
          document.title = data.site_name || "Hobbyo";
        })
        .catch(() => {});
    }
    load();
    window.addEventListener("hobbyo:settings-changed", load);
    return () => window.removeEventListener("hobbyo:settings-changed", load);
  }, []);

  const roleLabel =
    auth.me && auth.me.permissions.length > 0
      ? "Admin"
      : auth.hasRole("vendor")
        ? "Vendor"
        : "Parent";

  return (
    <>
      <header className="site-header">
        <div className="bar">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            {siteName}
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>

          <div className={`nav-wrap${menuOpen ? " open" : ""}`}>
            <nav className="main-nav" onClick={() => setMenuOpen(false)}>
              <NavLink to="/" end>
                Find activities
              </NavLink>
              {auth.token && auth.hasRole("customer") && (
                <NavLink to="/my-children">My children</NavLink>
              )}
              {!auth.token && <NavLink to="/for-vendors">For vendors</NavLink>}
              {auth.hasRole("vendor") && <NavLink to="/vendor">My vendor area</NavLink>}
              {auth.can("users.view") && <NavLink to="/admin/users">Users</NavLink>}
              {auth.can("vendors.approve") && <NavLink to="/admin/vendors">Vendors</NavLink>}
              {auth.can("activities.manage") && (
                <NavLink to="/admin/review">Review activities</NavLink>
              )}
              {auth.can("activities.manage") && (
                <NavLink to="/admin/events">Review events</NavLink>
              )}
              {auth.can("activities.manage") && (
                <NavLink to="/admin/activities">Add activities</NavLink>
              )}
              {auth.can("catalogue.manage") && (
                <NavLink to="/admin/catalogue">Catalogue</NavLink>
              )}
              {auth.can("settings.edit") && <NavLink to="/admin/settings">Settings</NavLink>}
            </nav>

            <div className="account" onClick={() => setMenuOpen(false)}>
              {auth.canPreview && (
                <label className="auto">
                  View as
                  <select
                    value={auth.previewing ?? "admin"}
                    onChange={(e) =>
                      auth.setPreview(
                        e.target.value === "admin" ? null : (e.target.value as PreviewMode)
                      )
                    }
                  >
                    <option value="admin">Myself (admin)</option>
                    <option value="customer">Customer</option>
                    <option value="vendor">Vendor</option>
                    <option value="guest">Guest (signed out)</option>
                  </select>
                </label>
              )}
              {auth.token ? (
                <>
                  <span className="who" style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <Link to="/account" style={{ display: "inline-flex", alignItems: "center", gap: "8px", textDecoration: "none", color: "var(--ink)" }}>
                      <span style={{
                        width: "34px", height: "34px", borderRadius: "50%", background: "var(--primary-soft)",
                        color: "var(--primary-dark)", display: "inline-flex", alignItems: "center", justifyContent: "center",
                        fontWeight: 700, fontSize: "0.95rem", boxShadow: "0 2px 4px rgba(11, 127, 114, 0.15)"
                      }}>
                        {(auth.me?.full_name || auth.email || "U").charAt(0).toUpperCase()}
                      </span>
                      <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                        {auth.me?.full_name || auth.email}
                      </span>
                    </Link>
                    {auth.me && <span className="role-badge">{roleLabel}</span>}
                  </span>
                  <button type="button" onClick={() => auth.signOut()}>
                    Sign out
                  </button>
                </>
              ) : (
                <Link to="/login" className="button primary">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>

        {auth.previewing && (
          <div className="preview-banner">
            <p>
              <strong>
                Preview: you are seeing the site as {previewLabels[auth.previewing]}. Saving is
                switched off.
              </strong>{" "}
              <button type="button" onClick={() => auth.setPreview(null)}>
                Back to admin
              </button>
            </p>
          </div>
        )}
        {auth.meFailed && (
          <p className="error-banner">Signed in, but the server did not accept the login.</p>
        )}
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="site-footer">
        {supportEmail && (
          <p>
            Need help? <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        )}
        {auth.token && !auth.hasRole("vendor") && !auth.can("users.view") && (
          <p>
            Run classes yourself? <Link to="/for-vendors">List your classes on {siteName}</Link>
          </p>
        )}
        <p>{siteName}</p>
      </footer>
    </>
  );
}
