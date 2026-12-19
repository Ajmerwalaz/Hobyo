import { useEffect, useState, type FormEvent } from "react";
import AuthPanel from "./AuthPanel";

const API_URL = import.meta.env.VITE_API_URL;

type Activity = {
  id: number;
  name: string;
  area: string;
  min_age: number;
  max_age: number;
  fee: number;
  category_id: number | null;
};

type Area = { id: number; city: string; name: string };
type Category = { id: number; name: string; slug: string };

const emptyForm = {
  name: "",
  area: "",
  category_id: "",
  min_age: "",
  max_age: "",
  fee: "",
};

function App() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [adminKey, setAdminKey] = useState("");

  // Search and filters
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [age, setAge] = useState("");
  const [maxFee, setMaxFee] = useState("");

  // "Add activity" form
  const [form, setForm] = useState(emptyForm);
  const [formMessage, setFormMessage] = useState("");

  // Increase this number to ask the list to load again
  const [reload, setReload] = useState(0);

  // Load the dropdown choices once
  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/areas`).then((r) => r.json()),
      fetch(`${API_URL}/categories`).then((r) => r.json()),
    ])
      .then(([areaData, categoryData]) => {
        setAreas(areaData);
        setCategories(categoryData);
      })
      .catch(() => setError("Could not reach the backend"));
  }, []);

  // Load the activities whenever a filter changes
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (area) params.set("area", area);
    if (categoryId) params.set("category_id", categoryId);
    if (age) params.set("age", age);
    if (maxFee) params.set("max_fee", maxFee);

    // Ignore the answer if a newer search has already started
    let ignore = false;

    fetch(`${API_URL}/activities?${params}`)
      .then((response) => response.json())
      .then((data) => {
        if (!ignore) {
          setActivities(data);
          setError("");
        }
      })
      .catch(() => {
        if (!ignore) setError("Could not reach the backend");
      });

    return () => {
      ignore = true;
    };
  }, [search, area, categoryId, age, maxFee, reload]);

  function categoryName(id: number | null) {
    return categories.find((c) => c.id === id)?.name ?? "";
  }

  function updateForm(field: keyof typeof emptyForm, value: string) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault(); // stops the page from reloading
    setFormMessage("");

    try {
      const response = await fetch(`${API_URL}/activities`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": adminKey,
        },
        body: JSON.stringify({
          name: form.name,
          area: form.area,
          category_id: Number(form.category_id),
          min_age: Number(form.min_age),
          max_age: Number(form.max_age),
          fee: Number(form.fee),
        }),
      });

      if (response.status === 403) {
        setFormMessage("Admin key is missing or wrong");
        return;
      }

      if (!response.ok) {
        setFormMessage("Please check the values and try again");
        return;
      }

      setForm(emptyForm);
      setFormMessage("Activity added");
      setReload((n) => n + 1);
    } catch {
      setFormMessage("Could not reach the backend");
    }
  }

  return (
    <main>
      <h1>Hobbyo</h1>
      <AuthPanel />

      <h2>Find activities</h2>
      <input
        placeholder="Search by name"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select value={area} onChange={(e) => setArea(e.target.value)}>
        <option value="">All areas</option>
        {areas.map((a) => (
          <option key={a.id} value={a.name}>
            {a.name}
          </option>
        ))}
      </select>
      <input
        type="number"
        placeholder="Child's age"
        value={age}
        onChange={(e) => setAge(e.target.value)}
      />
      <input
        type="number"
        placeholder="Max fee (₹)"
        value={maxFee}
        onChange={(e) => setMaxFee(e.target.value)}
      />

      {error && <p>{error}</p>}
      {!error && activities.length === 0 && <p>No activities found</p>}

      {activities.map((activity) => (
        <div key={activity.id}>
          <h3>{activity.name}</h3>
          <p>
            {categoryName(activity.category_id) &&
              `${categoryName(activity.category_id)} · `}
            {activity.area} · Age {activity.min_age}-{activity.max_age} · ₹
            {activity.fee}/month
          </p>
        </div>
      ))}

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
          placeholder="Monthly fee (₹)"
          required
          min={0}
          value={form.fee}
          onChange={(e) => updateForm("fee", e.target.value)}
        />
        <input
          type="password"
          placeholder="Admin key"
          required
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>
      {formMessage && <p>{formMessage}</p>}
    </main>
  );
}

export default App;
