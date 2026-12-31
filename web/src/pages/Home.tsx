import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Activity = {
  id: number;
  name: string;
  area: string;
  min_age: number;
  max_age: number;
  fee: number;
  fee_unit: string;
  vendor_name: string | null;
  description: string | null;
  category_id: number | null;
};

type Child = { id: number; name: string; birth_year: number };
type Area = { id: number; city: string; name: string };
type Category = { id: number; name: string; slug: string };
type SiteEvent = {
  id: number;
  title: string;
  poster_url: string | null;
  join_link: string | null;
  description: string;
  click_count?: number;
};

export default function Home() {
  const { token, hasRole, can } = useAuth();
  const isParent = hasRole("customer");
  const isVendor = hasRole("vendor");
  const isAdmin = can("users.view") || hasRole("super_admin");
  const [myChildren, setMyChildren] = useState<Child[]>([]);
  const [childId, setChildId] = useState("");
  const shownChildren = token && isParent ? myChildren : [];
  const thisYear = new Date().getFullYear();

  const [events, setEvents] = useState<SiteEvent[]>([]);

  // Load approved events/news for the marquee
  useEffect(() => {
    fetch(`${API_URL}/events`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setEvents(data))
      .catch(() => {});
  }, []);

  // Signed-in parents can pick one of their children to fill in the age
  useEffect(() => {
    if (!token || !isParent) return;
    let ignore = false;
    fetch(`${API_URL}/children`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setMyChildren(data);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [token, isParent]);

  const [activities, setActivities] = useState<Activity[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");

  // Search and filters
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [age, setAge] = useState("");
  const [maxFee, setMaxFee] = useState("");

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
  }, [search, area, categoryId, age, maxFee]);

  function categoryName(id: number | null) {
    return categories.find((c) => c.id === id)?.name ?? "";
  }

  return (
    <section>
      {/* Trending News / Events Ticker Marquee */}
      {events.length > 0 && (
        <div className="trending-ticker-wrap">
          <div className="trending-label">🔥 Trending Events & News</div>
          <div className="trending-ticker">
            <div className="trending-track">
              {events.concat(events).map((ev, i) => (
                <div key={`${ev.id}-${i}`} className="trending-card">
                  {ev.poster_url && (
                    <img src={ev.poster_url.startsWith("http") ? ev.poster_url : `${API_URL}${ev.poster_url}`} alt={ev.title} className="trending-poster" />
                  )}
                  <div className="trending-content">
                    <h4>{ev.title}</h4>
                    <p>{ev.description}</p>
                    {ev.join_link && (
                      <a
                        href={ev.join_link}
                        target="_blank"
                        rel="noreferrer"
                        className="button primary"
                        style={{ minHeight: "30px", padding: "0 10px", fontSize: "0.8rem", marginTop: "4px" }}
                        onClick={() => {
                          fetch(`${API_URL}/events/${ev.id}/click`, { method: "POST" }).catch(() => {});
                        }}
                      >
                        Join / Register →
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="hero" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <h2>Find the right class for your child</h2>
          <p>Dance, chess, robotics, art and more, from local teachers near you.</p>
        </div>
        {token && (isParent || isVendor || isAdmin) && (
          <Link to="/submit-event" className="button primary" style={{ background: "var(--accent)", borderColor: "var(--accent)" }}>
            + Submit Event / News
          </Link>
        )}
      </div>

      <div className="filters">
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
        {shownChildren.length > 0 && (
          <select
            value={childId}
            onChange={(e) => {
              setChildId(e.target.value);
              const child = shownChildren.find((c) => String(c.id) === e.target.value);
              setAge(child ? String(thisYear - child.birth_year) : "");
            }}
          >
            <option value="">Choose a child</option>
            {shownChildren.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({thisYear - c.birth_year})
              </option>
            ))}
          </select>
        )}
        <input
          type="number"
          placeholder="Child's age"
          value={age}
          onChange={(e) => {
            setAge(e.target.value);
            setChildId("");
          }}
        />
        <input
          type="number"
          placeholder="Max fee (₹)"
          value={maxFee}
          onChange={(e) => setMaxFee(e.target.value)}
        />
      </div>

      {error && <p className="error-banner">{error}</p>}
      {!error && activities.length === 0 && (
        <p className="muted">No activities match your search. Try changing the filters.</p>
      )}

      <div className="grid">
        {activities.map((activity) => (
          <article className="card" key={activity.id}>
            <div className="chips">
              {categoryName(activity.category_id) && (
                <span className="chip">{categoryName(activity.category_id)}</span>
              )}
              <span className="chip accent">
                Age {activity.min_age}-{activity.max_age}
              </span>
            </div>
            <h3>{activity.name}</h3>
            {activity.vendor_name && <p className="muted">By {activity.vendor_name}</p>}
            {activity.description && <p className="clamp">{activity.description}</p>}
            <p className="muted">{activity.area}</p>
            <p className="price">
              {activity.fee === 0 ? "Free" : `₹${activity.fee}`}
              {activity.fee > 0 && (
                <span className="muted"> / {activity.fee_unit}</span>
              )}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
