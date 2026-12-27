import { useEffect, useState } from "react";
import { useAuth } from "./authContext";

const API_URL = import.meta.env.VITE_API_URL;

type AdminUser = { id: string; email: string | null; roles: string[]; is_active: boolean };
type Role = { id: number; name: string; description: string | null };

type Props = {
  token: string;
  canAssign: boolean; // true when the person holds the "roles.assign" permission
};

export default function AdminUsers({ token, canAssign }: Props) {
  const { can, email: myEmail, readOnly } = useAuth();
  const canDisable = can("users.disable");
  const canDelete = can("users.delete");

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  // Load users and roles (again whenever "reload" changes)
  useEffect(() => {
    let ignore = false;
    const auth = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch(`${API_URL}/admin/users`, { headers: auth }).then((r) =>
        r.ok ? r.json() : Promise.reject()
      ),
      fetch(`${API_URL}/admin/roles`, { headers: auth }).then((r) =>
        r.ok ? r.json() : Promise.reject()
      ),
    ])
      .then(([userData, roleData]) => {
        if (!ignore) {
          setUsers(userData);
          setRoles(roleData);
        }
      })
      .catch(() => {
        if (!ignore) setMessage("Could not load users");
      });

    return () => {
      ignore = true;
    };
  }, [token, reload]);

  // One helper for every change. It shows the server's message when something is refused.
  async function send(method: string, path: string, body?: object) {
    setMessage("");
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      setMessage(typeof data?.detail === "string" ? data.detail : "Something went wrong");
      return false;
    }
    setReload((n) => n + 1);
    return true;
  }

  function handleRevoke(user: AdminUser, role: string) {
    if (window.confirm(`Remove "${role}" from ${user.email}?`)) {
      send("DELETE", `/admin/users/${user.id}/roles/${role}`);
    }
  }

  function handleDisable(user: AdminUser) {
    if (window.confirm(`Disable ${user.email}? They will not be able to use the site until you enable them again.`)) {
      send("POST", `/admin/users/${user.id}/disable`);
    }
  }

  async function handleDelete(user: AdminUser) {
    const typed = window.prompt(
      `This permanently deletes ${user.email}, including their children, bookings and, for a vendor, their activities. It cannot be undone.\n\nType their email to confirm:`
    );
    if (!typed) return;
    if (await send("DELETE", `/admin/users/${user.id}?confirm=${encodeURIComponent(typed)}`)) {
      setMessage("Account deleted");
    }
  }

  const shown = users.filter((u) => (u.email ?? "").toLowerCase().includes(search.toLowerCase()));

  return (
    <section>
      <h2>Users and roles</h2>
      <input
        placeholder="Search by email"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {message && <p>{message}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Roles</th>
              {canAssign && <th>Add a role</th>}
              {(canDisable || canDelete) && <th>Account</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((user) => {
              const missing = roles.filter((r) => !user.roles.includes(r.name));
              const choice = picked[user.id] ?? "";
              const isMe = user.email === myEmail;
              return (
                <tr key={user.id}>
                  <td>
                    {user.email}
                    {!user.is_active && <span className="badge badge-suspended">Disabled</span>}
                    {isMe && <span className="badge">You</span>}
                  </td>
                  <td>
                    {user.roles.map((role) => (
                      <span key={role}>
                        {role}
                        {canAssign && (
                          <button
                            className="danger"
                            aria-label={`Remove ${role}`}
                            disabled={readOnly}
                            onClick={() => handleRevoke(user, role)}
                          >
                            ×
                          </button>
                        )}{" "}
                      </span>
                    ))}
                  </td>
                  {canAssign && (
                    <td>
                      <select
                        className="auto"
                        value={choice}
                        onChange={(e) => setPicked({ ...picked, [user.id]: e.target.value })}
                      >
                        <option value="">Choose a role</option>
                        {missing.map((r) => (
                          <option key={r.id} value={r.name}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={!choice || readOnly}
                        onClick={() => {
                          send("POST", `/admin/users/${user.id}/roles`, { role: choice });
                          setPicked({ ...picked, [user.id]: "" });
                        }}
                      >
                        Add
                      </button>
                    </td>
                  )}
                  {(canDisable || canDelete) && (
                    <td>
                      {canDisable && !isMe && user.is_active && (
                        <button disabled={readOnly} onClick={() => handleDisable(user)}>
                          Disable
                        </button>
                      )}
                      {canDisable && !user.is_active && (
                        <button
                          disabled={readOnly}
                          onClick={() => send("POST", `/admin/users/${user.id}/enable`)}
                        >
                          Enable
                        </button>
                      )}
                      {canDelete && !isMe && (
                        <button className="danger" disabled={readOnly} onClick={() => handleDelete(user)}>
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
