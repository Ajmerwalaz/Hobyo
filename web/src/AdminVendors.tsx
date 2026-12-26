import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL;

type AdminVendor = {
  id: number;
  business_name: string;
  vendor_type: string;
  description: string | null;
  phone: string | null;
  status: string;
  rejection_reason: string | null;
  owner_email: string | null;
};

export default function AdminVendors({ token }: { token: string }) {
  const [vendors, setVendors] = useState<AdminVendor[]>([]);
  const [filter, setFilter] = useState("pending");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let ignore = false;
    const query = filter ? `?status=${filter}` : "";

    fetch(`${API_URL}/admin/vendors${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setVendors(data);
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load vendors");
      });

    return () => {
      ignore = true;
    };
  }, [token, filter, reload]);

  async function act(id: number, action: "approve" | "reject" | "suspend") {
    setMessage("");
    let body: string | undefined;

    if (action !== "approve") {
      const reason = window.prompt(`Reason for ${action} (shown to the vendor):`);
      if (!reason) return;
      body = JSON.stringify({ reason });
    }

    const response = await fetch(`${API_URL}/admin/vendors/${id}/${action}`, {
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
      <h2>Vendor applications</h2>
      <select className="auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="pending">Pending</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
        <option value="suspended">Suspended</option>
        <option value="">All</option>
      </select>
      {message && <p>{message}</p>}
      {vendors.length === 0 && <p>No vendors in this list.</p>}
      {vendors.map((v) => (
        <div key={v.id} className="card">
          <h3>
            {v.business_name}
            <span className={`badge badge-${v.status}`}>{v.status}</span>
          </h3>
          <p>
            {v.vendor_type} · {v.owner_email}
            {v.phone && ` · ${v.phone}`}
          </p>
          {v.description && <p>{v.description}</p>}
          {v.rejection_reason && <p>Reason: {v.rejection_reason}</p>}
          {(v.status === "pending" ||
            v.status === "rejected" ||
            v.status === "suspended") && (
            <button onClick={() => act(v.id, "approve")}>Approve</button>
          )}
          {v.status === "pending" && (
            <button className="danger" onClick={() => act(v.id, "reject")}>Reject</button>
          )}
          {v.status === "approved" && (
            <button className="danger" onClick={() => act(v.id, "suspend")}>Suspend</button>
          )}
        </div>
      ))}
    </section>
  );
}
