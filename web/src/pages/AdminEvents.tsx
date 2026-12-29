import { useEffect, useState } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type SiteEvent = {
  id: number;
  title: string;
  poster_url: string | null;
  join_link: string | null;
  description: string;
  status: string;
  click_count: number;
  created_at: string;
};

export default function AdminEvents() {
  const { token } = useAuth();
  const [events, setEvents] = useState<SiteEvent[]>([]);
  const [message, setMessage] = useState("");

  function loadEvents() {
    if (!token) return;
    fetch(`${API_URL}/admin/events`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setEvents(data))
      .catch(() => setMessage("Could not load events"));
  }

  useEffect(() => {
    loadEvents();
  }, [token]);

  async function handleAction(id: number, action: "approve" | "reject" | "delete") {
    setMessage("");
    try {
      let res;
      if (action === "delete") {
        res = await fetch(`${API_URL}/admin/events/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
      } else {
        res = await fetch(`${API_URL}/admin/events/${id}/${action}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      if (!res.ok) {
        setMessage(`Failed to ${action} event`);
        return;
      }
      loadEvents();
    } catch {
      setMessage("Could not reach server");
    }
  }

  return (
    <section>
      <h2>Review Submitted Events & News</h2>
      <p className="muted">Approve or reject events submitted by parents, learners, and tutors before they appear on the homepage ticker.</p>

      {message && <p className="error-banner" style={{ margin: "10px 0" }}>{message}</p>}

      <div style={{ display: "grid", gap: "16px", marginTop: "16px" }}>
        {events.map((ev) => (
          <div key={ev.id} className="card" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
              <div>
                <h3 style={{ margin: 0 }}>{ev.title}</h3>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "4px" }}>
                  <span className={`badge badge-${ev.status}`}>
                    {ev.status}
                  </span>
                  <span className="muted" style={{ fontSize: "0.85rem" }}>
                    🔥 Redirects / Clicks: <strong>{ev.click_count ?? 0}</strong>
                  </span>
                </div>
              </div>
              <span className="muted" style={{ fontSize: "0.85rem" }}>
                {new Date(ev.created_at).toLocaleDateString()}
              </span>
            </div>

            {ev.poster_url && (
              <div style={{ maxHeight: "200px", overflow: "hidden", borderRadius: "8px", background: "#f1f5f9" }}>
                <img src={ev.poster_url} alt={ev.title} style={{ width: "100%", maxHeight: "180px", objectFit: "cover" }} />
              </div>
            )}

            <p style={{ margin: "4px 0", whiteSpace: "pre-line" }}>{ev.description}</p>

            {ev.join_link && (
              <p style={{ margin: 0 }}>
                <strong>Link:</strong> <a href={ev.join_link} target="_blank" rel="noreferrer">{ev.join_link}</a>
              </p>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
              {ev.status !== "approved" && (
                <button type="button" className="primary" onClick={() => handleAction(ev.id, "approve")}>
                  Approve & Publish
                </button>
              )}
              {ev.status !== "rejected" && (
                <button type="button" onClick={() => handleAction(ev.id, "reject")} style={{ background: "var(--warning-soft)", color: "var(--warning)", border: "1px solid #e2cb98" }}>
                  Reject
                </button>
              )}
              <button type="button" className="danger" onClick={() => handleAction(ev.id, "delete")}>
                Delete
              </button>
            </div>
          </div>
        ))}
        {events.length === 0 && <p className="muted">No event submissions found.</p>}
      </div>
    </section>
  );
}