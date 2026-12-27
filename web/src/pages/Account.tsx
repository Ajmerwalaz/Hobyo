import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

export default function Account() {
  const auth = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(auth.me?.full_name ?? "");
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg("");
    setSavingProfile(true);
    try {
      const response = await fetch(`${API_URL}/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ full_name: fullName.trim() }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setProfileMsg(typeof data?.detail === "string" ? data.detail : "Failed to update profile");
        return;
      }
      setProfileMsg("Profile updated successfully!");
      auth.reloadMe();
    } catch {
      setProfileMsg("Could not reach the server");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDelete() {
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}/me?confirm=${encodeURIComponent(typed)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setMessage(typeof data?.detail === "string" ? data.detail : "Something went wrong");
        return;
      }
      await auth.signOut();
      navigate("/");
    } catch {
      setMessage("Could not reach the server");
    } finally {
      setBusy(false);
    }
  }

  const roles = auth.me?.roles ?? [];
  const isVendor = roles.includes("vendor");
  const isCustomer = roles.includes("customer");
  const isAdmin = auth.can("users.view") || roles.includes("super_admin");

  return (
    <section>
      <h2>My Profile & Account</h2>
      
      {/* Profile Edit Card */}
      <div className="card" style={{ marginBottom: "20px" }}>
        <h3>Personal Details</h3>
        <form onSubmit={handleSaveProfile} style={{ border: "none", padding: 0, boxShadow: "none", marginTop: "12px" }}>
          <label>
            Full Name (First & Last name)
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              placeholder="e.g. Aarav Sharma"
            />
          </label>
          <label>
            Email Address
            <input type="email" value={auth.email ?? ""} disabled style={{ background: "#f1f5f9", cursor: "not-allowed" }} />
          </label>
          <div>
            <button type="submit" className="primary" disabled={savingProfile || auth.readOnly}>
              {savingProfile ? "Saving..." : "Save Changes"}
            </button>
          </div>
          {profileMsg && (
            <p style={{ marginTop: "8px", color: profileMsg.includes("success") ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
              {profileMsg}
            </p>
          )}
        </form>
      </div>

      {/* Roles & Dual-Role Dual-Dashboard Preview Card */}
      <div className="card" style={{ marginBottom: "20px" }}>
        <h3>Account Role & Portal Access</h3>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "10px 0 14px" }}>
          {roles.map((r) => (
            <span key={r} className="chip accent" style={{ textTransform: "capitalize", fontSize: "0.9rem", padding: "4px 12px" }}>
              {r === "customer" ? "Learner / Parent" : r === "vendor" ? "Tutor / Provider" : r}
            </span>
          ))}
          {isAdmin && <span className="chip" style={{ fontSize: "0.9rem", padding: "4px 12px" }}>Administrator</span>}
        </div>

        {isCustomer && isVendor ? (
          <div style={{ background: "var(--primary-soft)", padding: "14px", borderRadius: "10px", marginTop: "12px" }}>
            <p style={{ margin: 0, fontWeight: 600, color: "var(--primary-dark)" }}>
              ⭐ Dual-Role Account Active (Learner & Tutor)
            </p>
            <p style={{ margin: "6px 0 0", fontSize: "0.92rem", color: "var(--ink)" }}>
              You have both Parent/Learner and Tutor privileges. You can discover and book classes for your children via <strong>Find activities</strong> & <strong>My children</strong>, as well as manage your teaching studio and batches via <strong>My vendor area</strong> in the top menu.
            </p>
          </div>
        ) : isVendor ? (
          <p className="muted" style={{ fontSize: "0.92rem" }}>
            You are registered as a <strong>Tutor / Provider</strong>. You can offer classes, manage schedules, and track enrollments in your <a href="/vendor">Vendor Area</a>.
          </p>
        ) : (
          <p className="muted" style={{ fontSize: "0.92rem" }}>
            You are registered as a <strong>Learner / Parent</strong>. You can browse activities, manage child profiles, and track bookings.
          </p>
        )}
      </div>

      {/* Subscription & Plan Status */}
      <div className="card" style={{ marginBottom: "20px" }}>
        <h3>Subscription & Plan Status</h3>
        <p style={{ marginTop: "8px" }}>
          <strong>Current Plan:</strong> <span className="chip">Hobbyo Standard Access (Free Tier)</span>
        </p>
        <p className="muted" style={{ fontSize: "0.9rem" }}>
          You have full discovery, booking, and management privileges. Upcoming premium family passes and advanced provider analytics will appear here when active.
        </p>
      </div>

      <h2>Delete my account</h2>
      <div className="card">
        <p>
          This permanently deletes your account and everything attached to it: your children's
          details, your bookings and, if you are a vendor, your activities and batches. It cannot be
          undone.
        </p>
        <label>
          Type your email to confirm
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={auth.email ?? ""} />
        </label>
        <p></p>
        <button
          className="danger"
          disabled={auth.readOnly || busy || typed.trim().toLowerCase() !== (auth.email ?? "").toLowerCase()}
          onClick={handleDelete}
        >
          Delete my account
        </button>
        {auth.readOnly && <p>Preview mode: deleting is switched off.</p>}
        {message && <p className="error-banner" style={{ marginTop: "10px" }}>{message}</p>}
      </div>
    </section>
  );
}
