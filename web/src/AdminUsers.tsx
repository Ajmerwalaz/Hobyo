import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL;

type AdminUser = { id: string; email: string | null; roles: string[] };
type Role = { id: number; name: string; description: string | null };

type Props = {
  token: string;
  canAssign: boolean; // true when the person holds the "roles.assign" permission
};

export default function AdminUsers({ token, canAssign }: Props) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [picked, setPicked] = useState<Record<string, string>>({});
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

  async function changeRole(method: "POST" | "DELETE", userId: string, role: string) {
    setMessage("");

    const url =
      method === "POST"
        ? `${API_URL}/admin/users/${userId}/roles`
        : `${API_URL}/admin/users/${userId}/roles/${role}`;

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: method === "POST" ? JSON.stringify({ role }) : undefined,
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setMessage(body?.detail ?? "Something went wrong");
      return;
    }
    setReload((n) => n + 1);
  }

  function handleRevoke(user: AdminUser, role: string) {
    if (window.confirm(`Remove "${role}" from ${user.email}?`)) {
      changeRole("DELETE", user.id, role);
    }
  }

  return (
    <section>
      <h2>Users and roles</h2>
      {message && <p>{message}</p>}
      <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Email</th>
            <th>Roles</th>
            {canAssign && <th>Add a role</th>}
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const missing = roles.filter((r) => !user.roles.includes(r.name));
            const choice = picked[user.id] ?? "";
            return (
              <tr key={user.id}>
                <td>{user.email}</td>
                <td>
                  {user.roles.map((role) => (
                    <span key={role}>
                      {role}
                      {canAssign && (
                        <button className="danger" aria-label={`Remove ${role}`} onClick={() => handleRevoke(user, role)}>×</button>
                      )}{" "}
                    </span>
                  ))}
                </td>
                {canAssign && (
                  <td>
                    <select
                      className="auto"
                      value={choice}
                      onChange={(e) =>
                        setPicked({ ...picked, [user.id]: e.target.value })
                      }
                    >
                      <option value="">Choose a role</option>
                      {missing.map((r) => (
                        <option key={r.id} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={!choice}
                      onClick={() => {
                        changeRole("POST", user.id, choice);
                        setPicked({ ...picked, [user.id]: "" });
                      }}
                    >
                      Add
                    </button>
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
