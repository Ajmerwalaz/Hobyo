import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../authContext";

export default function Login() {
  const auth = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup_learner" | "signup_tutor">("signin");
  const [message, setMessage] = useState("");

  if (!auth.enabled) {
    return <p>Login is switched off: the website settings are missing.</p>;
  }
  if (auth.token) {
    return <Navigate to="/" replace />;
  }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setMessage(await auth.signIn(email, password));
  }

  async function handleSignUp(role: "customer" | "vendor") {
    if (!firstName.trim() || !lastName.trim()) {
      setMessage("Please enter both your first name and last name.");
      return;
    }
    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const error = await auth.signUp(email, password, role, fullName);
    setMessage(error || "Account created successfully! You can now sign in.");
    if (!error) {
      setMode("signin");
    }
  }

  return (
    <section style={{ maxWidth: "440px", margin: "40px auto" }}>
      <div className="card" style={{ padding: "28px" }}>
        <h2 style={{ textAlign: "center", marginBottom: "20px" }}>
          {mode === "signin" && "Welcome to Hobbyo"}
          {mode === "signup_learner" && "Create Learner / Parent Account"}
          {mode === "signup_tutor" && "Create Tutor / Provider Account"}
        </h2>

        {mode === "signin" && (
          <form onSubmit={handleSignIn} style={{ border: "none", padding: 0, boxShadow: "none" }}>
            <label>
              Email address
              <input
                type="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                placeholder="8+ characters"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button type="submit" className="primary" style={{ width: "100%", marginTop: "8px" }}>
              Sign in
            </button>

            <div style={{ textAlign: "center", marginTop: "20px", borderTop: "1px solid var(--line)", paddingTop: "16px" }}>
              <p className="muted" style={{ marginBottom: "10px", fontSize: "0.9rem" }}>New to Hobbyo?</p>
              <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
                <button
                  type="button"
                  onClick={() => { setMessage(""); setMode("signup_learner"); }}
                  style={{ flex: 1, fontSize: "0.9rem" }}
                >
                  Sign up as Learner
                </button>
                <button
                  type="button"
                  onClick={() => { setMessage(""); setMode("signup_tutor"); }}
                  style={{ flex: 1, fontSize: "0.9rem" }}
                >
                  Sign up as Tutor
                </button>
              </div>
            </div>
          </form>
        )}

        {(mode === "signup_learner" || mode === "signup_tutor") && (
          <div style={{ display: "grid", gap: "12px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <label>
                First name
                <input
                  type="text"
                  placeholder="Aarav"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </label>
              <label>
                Last name
                <input
                  type="text"
                  placeholder="Sharma"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </label>
            </div>
            <label>
              Email address
              <input
                type="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                placeholder="8+ characters"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="primary"
              style={{ width: "100%", marginTop: "8px" }}
              onClick={() => handleSignUp(mode === "signup_learner" ? "customer" : "vendor")}
            >
              Complete Sign Up
            </button>
            <button
              type="button"
              style={{ width: "100%", background: "transparent", border: "1.5px solid var(--line)", color: "var(--muted)" }}
              onClick={() => { setMessage(""); setMode("signin"); }}
            >
              Back to Sign in
            </button>
          </div>
        )}

        {message && (
          <p style={{ marginTop: "16px", textAlign: "center", color: message.includes("success") ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
