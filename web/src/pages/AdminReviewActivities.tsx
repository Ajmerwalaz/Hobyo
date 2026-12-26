import { useEffect, useState } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Item = {
  id: number;
  name: string;
  description: string | null;
  area: string;
  min_age: number;
  max_age: number;
  fee: number;
  fee_unit: string;
  status: string;
  rejection_reason: string | null;
  vendor_name: string | null;
};

export default function AdminReviewActivities() {
  const { token } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState("pending");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    const query = filter ? `?status=${filter}` : "";
    fetch(`${API_URL}/admin/activities${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setItems(data);
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load activities");
      });
    return () => {
      ignore = true;
    };
  }, [token, filter, reload]);

  async function act(id: number, action: "approve" | "reject") {
    setMessage("");
    let body: string | undefined;
    if (action === "reject") {
      const reason = window.prompt("Reason for rejecting (shown to the vendor):");
      if (!reason) return;
      body = JSON.stringify({ reason });
    }
    const response = await fetch(`${API_URL}/admin/activities/${id}/${action}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setMessage(typeof data?.detail === "string" ? data.detail : "Something went wrong");
      return;
    }
    setReload((n) => n + 1);
  }

  return (
    <section>
      <h2>Review activities</h2>
      <select className="auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="pending">Waiting for approval</option>
        <option value="published">Live</option>
        <option value="paused">Paused</option>
        <option value="rejected">Rejected</option>
        <option value="">All</option>
      </select>
      {message && <p>{message}</p>}
      {items.length === 0 && <p>Nothing in this list.</p>}
      {items.map((item) => (
        <div key={item.id} className="card">
          <h3>
            {item.name}
            <span className={`badge badge-${item.status}`}>{item.status}</span>
          </h3>
          <p>
            By {item.vendor_name ?? "Hobbyo"} · {item.area} · Age {item.min_age}-
            {item.max_age} · ₹{item.fee}/{item.fee_unit}
          </p>
          {item.description && <p>{item.description}</p>}
          {item.rejection_reason && <p>Reason: {item.rejection_reason}</p>}
          {item.status === "pending" && (
            <button onClick={() => act(item.id, "approve")}>Approve</button>
          )}{" "}
          {(item.status === "pending" ||
            item.status === "published" ||
            item.status === "paused") && (
            <button className="danger" onClick={() => act(item.id, "reject")}>Reject</button>
          )}
        </div>
      ))}
    </section>
  );
}
