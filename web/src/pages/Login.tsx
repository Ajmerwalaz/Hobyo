import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../authContext";

export default function Login() {
  const auth = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  if (!auth.enabled) {
    return <p>Login is switched off: the website settings are missing.</p>;
  }
  if (auth.token) {
    return <Navigate to={from} replace />;
  }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setMessage(await auth.signIn(email, password));
  }

  async function handleSignUp() {
    const error = await auth.signUp(email, password);
    setMessage(error || "Account created. You can sign in now.");
  }

  return (
    <section>
      <h2>Sign in</h2>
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
