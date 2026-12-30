import { useState, type FormEvent } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../authContext";

export default function Login() {
  const auth = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [mode, setMode] = useState<"signin" | "signup_learner" | "signup_tutor" | "forgot">("signin");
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

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setMessage("Please enter your email address first.");
      return;
    }
    const error = await auth.resetPassword(email.trim());
    setMessage(error || "Password reset link sent to your email!");
  }

  async function handleSignUp(role: "customer" | "vendor") {
    if (!firstName.trim() || !lastName.trim()) {
      setMessage("Please enter both your first name and last name.");
      return;
    }
    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const error = await auth.signUp(email, password, role, fullName, phone.trim() || undefined);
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
          {mode === "forgot" && "Reset Your Password"}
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
            <label>
              Password
              <div style={{ position: "relative" }}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="8+ characters"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: "100%", paddingRight: "40px" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: "absolute",
                    right: "8px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    boxShadow: "none",
                    padding: "4px",
                    cursor: "pointer",
                    color: "var(--muted)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: "auto",
                  }}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" /></svg>
                  ) : (
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  )}
                </button>
              </div>
            </label>
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "-4px", marginBottom: "4px" }}>
              <button
                type="button"
                onClick={() => { setMessage(""); setMode("forgot"); }}
                style={{ background: "none", border: "none", color: "var(--primary)", padding: 0, minHeight: "auto", fontSize: "0.85rem", cursor: "pointer", boxShadow: "none" }}
              >
                Forgot password?
              </button>
            </div>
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

        {mode === "forgot" && (
          <form onSubmit={handleResetPassword} style={{ border: "none", padding: 0, boxShadow: "none" }}>
            <p className="muted" style={{ fontSize: "0.9rem", marginBottom: "12px" }}>
              Enter your account email address below, and we'll send you a link to reset your password.
            </p>
            <label>
              Forgot Email address
              <input
                type="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button type="submit" className="primary" style={{ width: "100%", marginTop: "8px" }}>
              Send Reset Link
            </button>
            <button
              type="button"
              style={{ width: "100%", marginTop: "10px", background: "transparent", border: "1.5px solid var(--line)", color: "var(--muted)" }}
              onClick={() => { setMessage(""); setMode("signin"); }}
            >
              Back to Sign in
            </button>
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
            <label>
              Password
              <div style={{ position: "relative" }}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="8+ characters"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: "100%", paddingRight: "40px" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: "absolute",
                    right: "8px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    boxShadow: "none",
                    padding: "4px",
                    cursor: "pointer",
                    color: "var(--muted)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: "auto",
                  }}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" /></svg>
                  ) : (
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  )}
                </button>
              </div>
            </label>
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
              Mobile Number (optional)
              <input
                type="tel"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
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
          <p style={{ marginTop: "16px", textAlign: "center", color: message.includes("success") || message.includes("sent") ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
