import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "./authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Vendor = {
  id: number;
  business_name: string;
  vendor_type: string;
  status: string;
  rejection_reason: string | null;
};

type Area = { id: number; name: string };

const typeLabels: Record<string, string> = {
  studio: "Studio or academy",
  private_teacher: "Private teacher",
  event_organiser: "Event organiser",
};

export default function VendorApply({ token }: { token: string }) {
  const { readOnly } = useAuth();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [areas, setAreas] = useState<Area[]>([]);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    business_name: "",
    vendor_type: "studio",
    description: "",
    phone: "",
    area_id: "",
  });

  // Has this person already applied?
  useEffect(() => {
    let ignore = false;
    const auth = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch(`${API_URL}/vendors/me`, { headers: auth }),
      fetch(`${API_URL}/areas`).then((r) => r.json()),
    ])
      .then(async ([vendorResponse, areaData]) => {
        if (ignore) return;
        setAreas(areaData);
        setVendor(vendorResponse.ok ? await vendorResponse.json() : null);
        setLoaded(true);
      })
      .catch(() => {
        if (!ignore) setLoaded(true);
      });

    return () => {
      ignore = true;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");

    const response = await fetch(`${API_URL}/vendors/apply`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        business_name: form.business_name,
        vendor_type: form.vendor_type,
        description: form.description || null,
        phone: form.phone || null,
        area_id: form.area_id ? Number(form.area_id) : null,
      }),
    });

    if (response.status === 422) {
      setMessage("Please check the details (the phone number should be digits only).");
      return;
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setMessage(typeof body?.detail === "string" ? body.detail : "Something went wrong");
      return;
    }
    setVendor(await response.json());
  }

  if (!loaded) return null;

  if (vendor) {
    return (
      <section>
        <h2>Your vendor application</h2>
        <p>
          {vendor.business_name} ({typeLabels[vendor.vendor_type] ?? vendor.vendor_type})
        </p>
        {vendor.status === "pending" && (
          <p>Status: waiting for approval. We will review it soon.</p>
        )}
        {vendor.status === "approved" && (
          <p>Status: approved. Use the refresh button below to see your vendor access.</p>
        )}
        {vendor.status === "rejected" && (
          <p>Status: not approved. Reason: {vendor.rejection_reason}</p>
        )}
        {vendor.status === "suspended" && (
          <p>Status: suspended. Reason: {vendor.rejection_reason}</p>
        )}
      </section>
    );
  }

  return (
    <section>
      <h2>Offer activities on Hobbyo</h2>
      <form onSubmit={handleSubmit}>
        <input
          placeholder="Business or teacher name"
          required
          minLength={2}
          value={form.business_name}
          onChange={(e) => setForm({ ...form, business_name: e.target.value })}
        />
        <select
          value={form.vendor_type}
          onChange={(e) => setForm({ ...form, vendor_type: e.target.value })}
        >
          {Object.entries(typeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={form.area_id}
          onChange={(e) => setForm({ ...form, area_id: e.target.value })}
        >
          <option value="">Area (optional)</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <input
          placeholder="Business phone (optional)"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <textarea
          placeholder="Tell parents about your classes (optional)"
          maxLength={1000}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
        <button type="submit" disabled={readOnly}>
          Apply
        </button>
        {readOnly && <p>Preview mode: applying is switched off.</p>}
      </form>
      {message && <p>{message}</p>}
    </section>
  );
}
