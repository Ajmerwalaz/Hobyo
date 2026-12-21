import { Link, NavLink, Outlet } from "react-router";
import { useAuth, type PreviewMode } from "./authContext";

const previewLabels: Record<PreviewMode, string> = {
  customer: "a customer",
  vendor: "a vendor",
  guest: "a signed-out visitor",
};

export default function Layout() {
  const auth = useAuth();

  return (
    <>
      <header>
        <h1>
          <Link to="/">Hobbyo</Link>
        </h1>
        <nav>
          <NavLink to="/">Find activities</NavLink>{" "}
          {!auth.hasRole("vendor") && <NavLink to="/for-vendors">For vendors</NavLink>}{" "}
          {auth.hasRole("vendor") && <NavLink to="/vendor">My vendor area</NavLink>}{" "}
          {auth.can("users.view") && <NavLink to="/admin/users">Users</NavLink>}{" "}
          {auth.can("vendors.approve") && <NavLink to="/admin/vendors">Vendors</NavLink>}{" "}
          {auth.can("activities.manage") && (
            <NavLink to="/admin/activities">Add activities</NavLink>
          )}
        </nav>
        <p>
          {auth.token ? (
            <>
              {auth.email}
              {auth.me && ` · ${auth.me.roles.join(", ")}`}{" "}
              <button onClick={() => auth.signOut()}>Sign out</button>
            </>
          ) : (
            <Link to="/login">Sign in</Link>
          )}
        </p>
        {auth.canPreview && (
          <p>
            View as:{" "}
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
          </p>
        )}
        {auth.previewing && (
          <p>
            <strong>
              Preview: you are seeing the site as {previewLabels[auth.previewing]}.
              Saving is switched off.
            </strong>{" "}
            <button onClick={() => auth.setPreview(null)}>Back to admin</button>
          </p>
        )}
        {auth.meFailed && <p>Signed in, but the server did not accept the login.</p>}
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
