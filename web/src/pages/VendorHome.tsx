import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Activity = {
  id: number;
  name: string;
  description: string | null;
  category_id: number | null;
  area_id: number | null;
  area: string;
  min_age: number;
  max_age: number;
  fee: number;
  fee_unit: string;
  status: string;
  rejection_reason: string | null;
};

type Option = { id: number; name: string };

const emptyForm = {
  name: "",
  description: "",
  category_id: "",
  area_id: "",
  min_age: "",
  max_age: "",
  fee: "",
  fee_unit: "month",
};

const statusText: Record<string, string> = {
  pending: "Waiting for approval",
  published: "Live",
  paused: "Paused",
  rejected: "Not approved",
};

export default function VendorHome() {
  const { token, readOnly } = useAuth();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [areas, setAreas] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [listError, setListError] = useState("");
  const [reload, setReload] = useState(0);

  // Areas and categories: public lists, loaded on their own
  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetch(`${API_URL}/areas`).then((r) => (r.ok ? r.json() : Promise.reject())),
      fetch(`${API_URL}/categories`).then((r) => (r.ok ? r.json() : Promise.reject())),
    ])
      .then(([areaData, categoryData]) => {
        if (ignore) return;
        setAreas(Array.isArray(areaData) ? areaData : []);
        setCategories(Array.isArray(categoryData) ? categoryData : []);
      })
      .catch(() => {
        if (!ignore) setListError("Could not load the area and category lists");
      });
    return () => {
      ignore = true;
    };
  }, []);

  // The vendor's own activities
  useEffect(() => {
    if (!token) return;
    let ignore = false;
    fetch(`${API_URL}/vendor/activities`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setActivities(data);
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load your activities");
      });
    return () => {
      ignore = true;
    };
  }, [token, reload]);

  function updateForm(field: keyof typeof emptyForm, value: string) {
    setForm({ ...form, [field]: value });
  }

  function startEdit(activity: Activity) {
    setEditingId(activity.id);
    setForm({
      name: activity.name,
      description: activity.description ?? "",
      category_id: String(activity.category_id ?? ""),
      area_id: String(activity.area_id ?? ""),
      min_age: String(activity.min_age),
      max_age: String(activity.max_age),
      fee: String(activity.fee),
      fee_unit: activity.fee_unit,
    });
    setMessage("");
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function call(method: string, path: string, body?: object) {
    const response = await fetch(`${API_URL}/vendor/activities${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setMessage(
        typeof data?.detail === "string" ? data.detail : "Please check the details"
      );
      return false;
    }
    setReload((n) => n + 1);
    return true;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const body = {
      name: form.name,
      description: form.description || null,
      category_id: Number(form.category_id),
      area_id: Number(form.area_id),
      min_age: Number(form.min_age),
      max_age: Number(form.max_age),
      fee: Number(form.fee),
      fee_unit: form.fee_unit,
    };
    const ok =
      editingId === null
        ? await call("POST", "", body)
        : await call("PUT", `/${editingId}`, body);
    if (ok) {
      setMessage(
        editingId === null
          ? "Sent for approval. It goes live once we approve it."
          : "Saved. Changes to the name, description or category need approval again."
      );
      cancelEdit();
    }
  }

  function handleDelete(activity: Activity) {
    if (window.confirm(`Delete "${activity.name}"?`)) call("DELETE", `/${activity.id}`);
  }

  return (
    <section>
      <h2>Your activities</h2>
      {message && <p>{message}</p>}
      {listError && <p className="error-banner">{listError}</p>}
      {activities.length === 0 && <p>You have not added any activities yet.</p>}

      {activities.map((a) => (
        <div key={a.id} className="card">
          <h3>
            {a.name}
            <span className={`badge badge-${a.status}`}>{statusText[a.status] ?? a.status}</span>
          </h3>
          <p>
            {a.area} · Age {a.min_age}-{a.max_age} · ₹{a.fee}/{a.fee_unit}
          </p>
          {a.status === "rejected" && a.rejection_reason && (
            <p>Reason: {a.rejection_reason}. Edit it and save to send it again.</p>
          )}
          <button onClick={() => startEdit(a)}>Edit</button>{" "}
          <Link className="button" to={`/vendor/activities/${a.id}/batches`}>Batches</Link>{" "}
          {a.status === "published" && (
            <button disabled={readOnly} onClick={() => call("POST", `/${a.id}/pause`)}>
              Pause
            </button>
          )}{" "}
          {a.status === "paused" && (
            <button disabled={readOnly} onClick={() => call("POST", `/${a.id}/resume`)}>
              Resume
            </button>
          )}{" "}
          {a.status !== "published" && (
            <button className="danger" disabled={readOnly} onClick={() => handleDelete(a)}>
              Delete
            </button>
          )}
        </div>
      ))}

      <h2>{editingId === null ? "Add an activity" : "Edit activity"}</h2>
      <form onSubmit={handleSubmit}>
        <input
          placeholder="Activity name"
          required
          minLength={2}
          value={form.name}
          onChange={(e) => updateForm("name", e.target.value)}
        />
        <textarea
          placeholder="Describe the activity for parents (optional)"
          maxLength={2000}
          value={form.description}
          onChange={(e) => updateForm("description", e.target.value)}
        />
        <select
          required
          value={form.category_id}
          onChange={(e) => updateForm("category_id", e.target.value)}
        >
          <option value="">Choose a category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          required
          value={form.area_id}
          onChange={(e) => updateForm("area_id", e.target.value)}
        >
          <option value="">Choose an area</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          placeholder="Min age"
          required
          min={0}
          value={form.min_age}
          onChange={(e) => updateForm("min_age", e.target.value)}
        />
        <input
          type="number"
          placeholder="Max age"
          required
          min={0}
          value={form.max_age}
          onChange={(e) => updateForm("max_age", e.target.value)}
        />
        <input
          type="number"
          placeholder="Fee (₹)"
          required
          min={0}
          value={form.fee}
          onChange={(e) => updateForm("fee", e.target.value)}
        />
        <select value={form.fee_unit} onChange={(e) => updateForm("fee_unit", e.target.value)}>
          <option value="month">per month</option>
          <option value="session">per session</option>
          <option value="course">per course</option>
        </select>
        <button type="submit" disabled={readOnly}>
          {editingId === null ? "Submit for approval" : "Save changes"}
        </button>
        {editingId !== null && (
          <button type="button" onClick={cancelEdit}>
            Cancel
          </button>
        )}
        {readOnly && <p>Preview mode: saving is switched off.</p>}
      </form>
    </section>
  );
}
