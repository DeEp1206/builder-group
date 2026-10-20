import { useState } from "react";
import { login, registerAccount } from "./api";

export default function Login({ onDone }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("customer");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const switchMode = (next) => {
    setMode(next);
    setError("");
    setMessage("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (mode === "login") {
        onDone(await login(username, password));
      } else {
        const result = await registerAccount({ username, password, name, phone, email, role });
        setMessage(result.message);
      }
    } catch (err) {
      setError(err.message || (mode === "login" ? "Wrong username or password." : "Could not create account."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`login auth-page auth-page-${mode}`}>
      <div className="auth-grain" aria-hidden="true" />
      <div className="auth-shell">
        <section className="auth-story" aria-label="Builder Group">
          <div className="auth-brand">
            <span className="auth-brand-mark">BG</span><span>BUILDER <b>GROUP</b><small>CONSTRUCTION · PROPERTY · PEOPLE</small></span>
          </div>
          <div className="auth-story-copy">
            <p className="auth-kicker"><i /> BUILT WITH PURPOSE</p>
            <h2>Big plans.<br /><span>Solid foundations.</span></h2>
            <p>One clear view of every project, every customer, and every step forward.</p>
          </div>
          <div className="auth-blueprint" aria-hidden="true">
            <div className="auth-blueprint-grid" />
            <svg viewBox="0 0 640 400" fill="none">
              <path className="blueprint-draw" d="M92 328V166l99-62 99 62v162M119 328V184l72-46 72 46v144M139 328V201h104v127M162 223h26v36h-26zM198 223h26v36h-26zM162 277h26v51h-26zM198 277h26v51h-26zM316 328V122h174v206M342 328V151h122v177M365 178h28v40h-28zM414 178h28v40h-28zM365 239h28v40h-28zM414 239h28v40h-28zM365 298h77v30h-77z" />
              <path className="blueprint-accent" d="M70 328h467M470 122V62h90M516 62v22m28-22v22M91 166l100-62 99 62M316 122h174" />
              <path className="blueprint-measure" d="M92 350v14m398-14v14M92 358h398M78 166h-13m13 162h-13M71 166v162" />
              <circle className="blueprint-orbit" cx="515" cy="126" r="93" />
            </svg>
            <div className="auth-float-card auth-float-one"><span className="float-icon">⌂</span><span><b>PROJECTS</b><small>Built step by step</small></span><i /></div>
            <div className="auth-float-card auth-float-two"><span className="float-pulse" /><span><b>ONE WORKSPACE</b><small>People · sites · progress</small></span></div>
          </div>
          <div className="auth-story-footer"><span>PLAN WITH CLARITY</span><i /><span>BUILD WITH CONFIDENCE</span></div>
        </section>

        <form id="login" onSubmit={submit} className="login-box">
          <div className="auth-card-top"><span className="auth-card-icon">↗</span><span>SECURE WORKSPACE ACCESS</span><span className="auth-live"><i /> ONLINE</span></div>
          <p className="login-eyebrow">{mode === "login" ? "YOUR PROJECTS AWAIT" : "JOIN THE WORKSPACE"}</p>
          <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="muted">
            {mode === "login"
              ? "Sign in to manage your projects or view your customer account."
              : "Choose the account type you need. Staff access requires owner approval."}
          </p>
          {mode === "register" && (
            <>
            <label>Account type
              <select value={role} onChange={(e) => setRole(e.target.value)} required>
                <option value="customer">Customer</option>
                <option value="sales">Sales staff</option>
                <option value="manager">Manager</option>
              </select>
            </label>
            <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
            <label>Mobile number<input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel" required /></label>
            <label><span className="email-label-heading">Email <span className="optional-label">(optional)</span></span><input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" /></label>
          </>
        )}
        <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus required autoComplete="username" /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          {message && <p className="success-message" role="status">{message}</p>}
          {message ? (
            <button type="button" className="primary" onClick={() => { setUsername(""); setPassword(""); switchMode("login"); }}>
              Back to sign in <span aria-hidden="true">↗</span>
            </button>
          ) : (
            <button className="primary auth-submit" disabled={busy}>{busy ? <><i className="auth-spinner" /> Please wait…</> : <>{mode === "login" ? "Enter workspace" : "Create account"}<span aria-hidden="true">↗</span></>}</button>
          )}
          {!message && (
            <p className="login-switch">
              {mode === "login" ? "New to Builder Group?" : "Already have an account?"}{" "}
              <button type="button" className="link-button" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
                {mode === "login" ? "Create account" : "Sign in"}
              </button>
            </p>
          )}
          <div className="auth-card-foot"><span>BUILDER GROUP</span><span>SECURE SIGN IN <i>✳</i></span></div>
        </form>
      </div>
    </div>
  );
}
