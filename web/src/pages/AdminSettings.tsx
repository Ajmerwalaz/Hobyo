import { useEffect, useState } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Setting = {
  key: string;
  label: string;
  help: string;
  type: string;
  value: string;
  default: string;
  public: boolean;
};

export default function AdminSettings() {
  const { token } = useAuth();
  const [settings, setSettings] = useState<Setting[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    fetch(`${API_URL}/admin/settings`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setSettings(data);
      })
      .catch(() => {
        if (!ignore) setLoadError("Could not load the settings");
      });
    return () => {
      ignore = true;
    };
  }, [token]);

  async function save(setting: Setting) {
    const value = edits[setting.key] ?? setting.value;
    const response = await fetch(`${API_URL}/admin/settings/${setting.key}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ value }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setMessages({
        ...messages,
        [setting.key]: typeof data?.detail === "string" ? data.detail : "Could not save",
      });
      return;
    }

    const saved: Setting = await response.json();
    setSettings(settings.map((s) => (s.key === saved.key ? saved : s)));
    setEdits({ ...edits, [setting.key]: saved.value });
    setMessages({ ...messages, [setting.key]: "Saved" });
    // Tell the page header to reload the site name and support email
    window.dispatchEvent(new Event("hobbyo:settings-changed"));
  }

  return (
    <section>
      <h2>Site settings</h2>
      {loadError && <p>{loadError}</p>}
      {settings.map((setting) => (
        <div key={setting.key} className="card">
          <h3>{setting.label}</h3>
          <p>{setting.help}</p>
          <input
            className="auto"
            type={setting.type === "int" ? "number" : "text"}
            value={edits[setting.key] ?? setting.value}
            onChange={(e) => setEdits({ ...edits, [setting.key]: e.target.value })}
          />{" "}
          <button onClick={() => save(setting)}>Save</button>{" "}
          <button
            onClick={() => setEdits({ ...edits, [setting.key]: setting.default })}
          >
            Use default
          </button>
          {messages[setting.key] && <p>{messages[setting.key]}</p>}
        </div>
      ))}
    </section>
  );
}
