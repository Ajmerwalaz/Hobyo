import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import AdminUsers from "./AdminUsers";
import AdminVendors from "./AdminVendors";
import { supabase } from "./supabase";
import VendorApply from "./VendorApply";

const API_URL = import.meta.env.VITE_API_URL;

type Me = {
  id: string;
  email: string | null;
  roles: string[];
  permissions: string[];
};

export default function AuthPanel() {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  // Keep track of whether someone is logged in
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Ask our own backend who this person is and what they may do
  const token = session?.access_token;
  useEffect(() => {
    if (!token) return;
    let ignore = false;
    fetch(`${API_URL}/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => {
        if (!ignore) setMe(data);
      })
      .catch(() => {
        if (!ignore) setMessage("Signed in, but the server did not accept the login");
      });
    return () => {
      ignore = true;
    };
  }, [token]);

    if (!supabase) {
      return (
        <p>
          Login is switched off. URL setting:{" "}
          {import.meta.env.VITE_SUPABASE_URL ? "found" : "missing"}. Key setting:{" "}
          {import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ? "found" : "missing"}.
        </p>
      );
    }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    setMessage(error ? error.message : "");
  }

  async function handleSignUp() {
    setMessage("");
    const { error } = await supabase!.auth.signUp({ email, password });
    setMessage(error ? error.message : "Account created. You can sign in now.");
  }

  async function handleSignOut() {
    await supabase!.auth.signOut();
    setMe(null);
  }

  if (session) {
    return (
      <section>
        <p>
          Signed in as {session.user.email}
          {me && ` · Roles: ${me.roles.join(", ")}`}
        </p>
        {me && me.permissions.length > 0 && (
          <p>Permissions: {me.permissions.join(", ")}</p>
        )}
        <button onClick={handleSignOut}>Sign out</button>
        {message && <p>{message}</p>}
        {token && <VendorApply token={token} />}
        {token && me && me.permissions.includes("vendors.approve") && (
          <AdminVendors token={token} />
        )}
        {token && me && me.permissions.includes("users.view") && (
          <AdminUsers
            token={token}
            canAssign={me.permissions.includes("roles.assign")}
          />
        )}
      </section>
    );
  }

  return (
    <section>
      <form onSubmit={handleSignIn}>
        <input
          type="email"
          placeholder="Email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          placeholder="Password (8+ characters)"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit">Sign in</button>
        <button type="button" onClick={handleSignUp}>
          Create account
        </button>
      </form>
      {message && <p>{message}</p>}
    </section>
  );
}
