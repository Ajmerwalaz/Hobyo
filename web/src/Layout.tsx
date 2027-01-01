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
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
    <div className="app-layout">
      <header className="site-header">
        <div className="bar">
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(!sidebarOpen)}
            title="Toggle Menu"
          >
            <span className="burger-icon">☰</span> Menu
          </button>

          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            {siteName}
          </Link>

          <div className="header-right">
            {auth.canPreview && (
              <label className="auto preview-select-label">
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
              <div className="user-profile-bar">
                <Link to="/account" className="user-profile-link">
                  <span className="user-avatar">
                    {(auth.me?.full_name || auth.email || "U").charAt(0).toUpperCase()}
                  </span>
                  <span className="user-name">{auth.me?.full_name || auth.email}</span>
                </Link>
                {auth.me && <span className="role-badge">{roleLabel}</span>}
                <button type="button" className="sign-out-btn" onClick={() => auth.signOut()}>
                  Sign out
                </button>
              </div>
            ) : (
              <Link to="/login" className="button primary sign-in-btn">
                Sign in
              </Link>
            )}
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

      <div className="main-container">
        <aside
          className={`sidebar-fixed${sidebarOpen ? " expanded" : ""}`}
          onMouseEnter={() => setSidebarOpen(true)}
          onMouseLeave={() => setSidebarOpen(false)}
        >
          <div className="sidebar-top-action">
            <button
              type="button"
              className="sidebar-burger-btn"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title={sidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
            >
              <span className="icon">☰</span>
              <span className="label">Menu</span>
            </button>
          </div>

          <nav className="main-nav" onClick={() => setSidebarOpen(false)}>
            <NavLink to="/" end title="Home">
              <span className="nav-icon">🏠</span>
              <span className="nav-text">Home</span>
            </NavLink>
            <NavLink to="/activities" title="Find activities">
              <span className="nav-icon">🔍</span>
              <span className="nav-text">Find activities</span>
            </NavLink>
            {auth.token && auth.hasRole("customer") && (
              <NavLink to="/my-children" title="My children">
                <span className="nav-icon">👶</span>
                <span className="nav-text">My children</span>
              </NavLink>
            )}
            {!auth.token && (
              <NavLink to="/for-vendors" title="For vendors">
                <span className="nav-icon">🏢</span>
                <span className="nav-text">For vendors</span>
              </NavLink>
            )}
            {auth.hasRole("vendor") && (
              <NavLink to="/vendor" title="My vendor area">
                <span className="nav-icon">🏪</span>
                <span className="nav-text">My vendor area</span>
              </NavLink>
            )}
            {auth.can("users.view") && (
              <NavLink to="/admin/users" title="Users">
                <span className="nav-icon">👥</span>
                <span className="nav-text">Users</span>
              </NavLink>
            )}
            {auth.can("vendors.approve") && (
              <NavLink to="/admin/vendors" title="Vendors">
                <span className="nav-icon">🛡️</span>
                <span className="nav-text">Vendors</span>
              </NavLink>
            )}
            {auth.can("activities.manage") && (
              <NavLink to="/admin/review" title="Review activities">
                <span className="nav-icon">📋</span>
                <span className="nav-text">Review activities</span>
              </NavLink>
            )}
            {auth.can("activities.manage") && (
              <NavLink to="/admin/events" title="Review events">
                <span className="nav-icon">📅</span>
                <span className="nav-text">Review events</span>
              </NavLink>
            )}
            {auth.can("activities.manage") && (
              <NavLink to="/admin/activities" title="Add activities">
                <span className="nav-icon">➕</span>
                <span className="nav-text">Add activities</span>
              </NavLink>
            )}
            {auth.can("catalogue.manage") && (
              <NavLink to="/admin/catalogue" title="Catalogue">
                <span className="nav-icon">🏷️</span>
                <span className="nav-text">Catalogue</span>
              </NavLink>
            )}
            {auth.can("settings.edit") && (
              <NavLink to="/admin/settings" title="Settings">
                <span className="nav-icon">⚙️</span>
                <span className="nav-text">Settings</span>
              </NavLink>
            )}
          </nav>
        </aside>

        <main className="content-area">
          <Outlet />
        </main>
      </div>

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
    </div>
  );
}
