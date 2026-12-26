import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../authContext";

const API_URL = import.meta.env.VITE_API_URL;

type Child = { id: number; name: string; birth_year: number };
type ConsentText = { version: string; paragraphs: string[] };

const thisYear = new Date().getFullYear();
const birthYears = Array.from({ length: 18 }, (_, i) => thisYear - i);

export default function MyChildren() {
  const { token, readOnly } = useAuth();
  const [children, setChildren] = useState<Child[]>([]);
  const [consent, setConsent] = useState<ConsentText | null>(null);
  const [form, setForm] = useState({ name: "", birth_year: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [guardian, setGuardian] = useState(false);
  const [agree, setAgree] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    Promise.all([
      fetch(`${API_URL}/children`, { headers: { Authorization: `Bearer ${token}` } }).then(
        (r) => (r.ok ? r.json() : Promise.reject())
      ),
      fetch(`${API_URL}/consent-text`).then((r) => r.json()),
    ])
      .then(([childData, consentData]) => {
        if (ignore) return;
        setChildren(childData);
        setConsent(consentData);
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load your children");
      });
    return () => {
      ignore = true;
    };
  }, [token, reload]);

  function startEdit(child: Child) {
    setEditingId(child.id);
    setForm({ name: child.name, birth_year: String(child.birth_year) });
    setMessage("");
  }

  function reset() {
    setEditingId(null);
    setForm({ name: "", birth_year: "" });
    setGuardian(false);
    setAgree(false);
  }

  async function send(method: string, path: string, body?: object) {
    const response = await fetch(`${API_URL}/children${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setMessage(typeof data?.detail === "string" ? data.detail : "Please check the details");
      return false;
    }
    setReload((n) => n + 1);
    return true;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const details = { name: form.name, birth_year: Number(form.birth_year) };
    const ok =
      editingId === null
        ? await send("POST", "", {
            ...details,
            guardian_confirmed: guardian,
            consent_given: agree,
          })
        : await send("PUT", `/${editingId}`, details);
    if (ok) {
      setMessage(editingId === null ? "Child added" : "Saved");
      reset();
    }
  }

  function handleDelete(child: Child) {
    if (
      window.confirm(
        `Delete ${child.name}'s details? This also withdraws your consent for them.`
      )
    ) {
      send("DELETE", `/${child.id}`);
    }
  }

  return (
    <section>
      <h2>My children</h2>
      {message && <p>{message}</p>}
      {children.length === 0 && <p>You have not added a child yet.</p>}
      {children.map((child) => (
        <p key={child.id}>
          {child.name}, about {thisYear - child.birth_year} years old{" "}
          <button onClick={() => startEdit(child)}>Edit</button>{" "}
          <button className="danger" disabled={readOnly} onClick={() => handleDelete(child)}>
            Delete
          </button>
        </p>
      ))}

      <h2>{editingId === null ? "Add a child" : "Edit child"}</h2>
      <form onSubmit={handleSubmit}>
        <input
          placeholder="First name or nickname"
          required
          maxLength={60}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <select
          required
          value={form.birth_year}
          onChange={(e) => setForm({ ...form, birth_year: e.target.value })}
        >
          <option value="">Birth year</option>
          {birthYears.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>

        {editingId === null && consent && (
          <fieldset>
            <legend>How we use your child's details</legend>
            {consent.paragraphs.map((text, index) => (
              <p key={index}>{text}</p>
            ))}
            <label className="check">
              <input
                type="checkbox"
                checked={guardian}
                onChange={(e) => setGuardian(e.target.checked)}
              />{" "}
              I am this child's parent or legal guardian, and I am 18 or older.
            </label>
            <br />
            <label className="check">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
              />{" "}
              I agree to the above.
            </label>
          </fieldset>
        )}

        <button
          type="submit"
          disabled={readOnly || (editingId === null && !(guardian && agree))}
        >
          {editingId === null ? "Add child" : "Save changes"}
        </button>
        {editingId !== null && (
          <button type="button" onClick={reset}>
            Cancel
          </button>
        )}
        {readOnly && <p>Preview mode: saving is switched off.</p>}
      </form>
    </section>
  );
}
