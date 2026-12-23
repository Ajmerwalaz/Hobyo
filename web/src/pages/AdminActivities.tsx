import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Area = { id: number; name: string };
type Category = { id: number; name: string };

const emptyForm = {
  name: "",
  area: "",
  category_id: "",
  min_age: "",
  max_age: "",
  fee: "",
  fee_unit: "month",
};

export default function AdminActivities() {
  const { token } = useAuth();
  const [areas, setAreas] = useState<Area[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/areas`).then((r) => r.json()),
      fetch(`${API_URL}/categories`).then((r) => r.json()),
    ])
      .then(([areaData, categoryData]) => {
        setAreas(areaData);
        setCategories(categoryData);
      })
      .catch(() => setMessage("Could not reach the backend"));
  }, []);

  function updateForm(field: keyof typeof emptyForm, value: string) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/activities`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: form.name,
          area: form.area,
          category_id: Number(form.category_id),
          min_age: Number(form.min_age),
          max_age: Number(form.max_age),
          fee: Number(form.fee),
          fee_unit: form.fee_unit,
        }),
      });

      if (response.status === 401 || response.status === 403) {
        setMessage("You are not allowed to add activities");
        return;
      }
      if (!response.ok) {
        setMessage("Please check the values and try again");
        return;
      }

      setForm(emptyForm);
      setMessage("Activity added");
    } catch {
      setMessage("Could not reach the backend");
    }
  }

  return (
    <section>
      <h2>Add an activity</h2>
      <form onSubmit={handleSubmit}>
        <input
          placeholder="Name"
          required
          minLength={2}
          value={form.name}
          onChange={(e) => updateForm("name", e.target.value)}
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
          value={form.area}
          onChange={(e) => updateForm("area", e.target.value)}
        >
          <option value="">Choose an area</option>
          {areas.map((a) => (
            <option key={a.id} value={a.name}>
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
        <button type="submit">Add</button>
      </form>
      {message && <p>{message}</p>}
    </section>
  );
}
