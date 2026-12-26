import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Item = { id: number; name: string };

type Kind = "areas" | "categories";

function Editor({ kind, title, token }: { kind: Kind; title: string; token: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [newName, setNewName] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let ignore = false;
    fetch(`${API_URL}/${kind}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setItems(data);
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load the list");
      });
    return () => {
      ignore = true;
    };
  }, [kind, reload]);

  async function send(method: string, path: string, body?: object) {
    setMessage("");
    const response = await fetch(`${API_URL}/admin/${kind}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setMessage(typeof data?.detail === "string" ? data.detail : "Please check the name");
      return false;
    }
    setReload((n) => n + 1);
    return true;
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (await send("POST", "", { name: newName })) setNewName("");
  }

  function handleRename(item: Item) {
    const name = window.prompt("New name:", item.name);
    if (name && name.trim() !== item.name) send("PUT", `/${item.id}`, { name });
  }

  function handleDelete(item: Item) {
    if (window.confirm(`Delete "${item.name}"?`)) send("DELETE", `/${item.id}`);
  }

  return (
    <section>
      <h2>{title}</h2>
      <form onSubmit={handleAdd}>
        <input
          placeholder={`New ${kind === "areas" ? "area" : "category"} name`}
          required
          minLength={2}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>
      {message && <p>{message}</p>}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.name}{" "}
            <button onClick={() => handleRename(item)}>Rename</button>{" "}
            <button className="danger" onClick={() => handleDelete(item)}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function AdminCatalogue() {
  const { token } = useAuth();
  if (!token) return null;

  return (
    <>
      <Editor kind="categories" title="Categories" token={token} />
      <Editor kind="areas" title="Areas" token={token} />
    </>
  );
}
