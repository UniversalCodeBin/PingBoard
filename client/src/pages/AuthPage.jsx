import { lazy, Suspense, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Field, { fieldErrors } from "../components/Field.jsx";
import Logo from "../components/Logo.jsx";
import { useAuth } from "../hooks/useAuth.jsx";

const Orbit = lazy(() => import("../components/Orbit.jsx"));

// Decorative satellites for the sign-in screen.
const SAMPLE = [
  { id: "a", name: "Payments API", state: "up", avgMs: 120 },
  { id: "b", name: "Search", state: "up", avgMs: 340 },
  { id: "c", name: "Auth", state: "up", avgMs: 60 },
  { id: "d", name: "Webhooks", state: "down", avgMs: 1400 },
  { id: "e", name: "Reports", state: "paused", avgMs: 800 },
  { id: "f", name: "CDN", state: "up", avgMs: 35 },
  { id: "g", name: "Inventory", state: "pending", avgMs: 500 },
];

export default function AuthPage({ mode }) {
  const isLogin = mode === "login";
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const errors = fieldErrors(error);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await (isLogin ? signIn(email, password) : signUp(name, email, password));
      navigate(location.state?.from ?? "/", { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-scope scope" aria-label="About PingBoard">
        <div className="auth-brand">
          <Logo size={34} />
          <span>PingBoard</span>
        </div>
        <Suspense fallback={null}>
          <Orbit satellites={SAMPLE} interactive={false} className="auth-orbit" />
        </Suspense>
        <div className="auth-pitch">
          <h1>Know when an API you rely on stops answering.</h1>
          <p>
            PingBoard checks your endpoints on a schedule, records every response, and opens an incident after
            three failures in a row.
          </p>
        </div>
      </section>

      <section className="auth-panel">
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <h2>{isLogin ? "Sign in" : "Create your account"}</h2>
          {error && !error.details && (
            <p className="note note-error" role="alert">
              {error.message}
            </p>
          )}
          {!isLogin && (
            <Field label="Name" error={errors.name}>
              {(props) => (
                <input
                  {...props}
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </Field>
          )}
          <Field label="Email" error={errors.email}>
            {(props) => (
              <input
                {...props}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Field label="Password" hint={isLogin ? undefined : "At least 8 characters."} error={errors.password}>
            {(props) => (
              <input
                {...props}
                type="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
                minLength={isLogin ? undefined : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
          </Field>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? (isLogin ? "Signing in" : "Creating account") : isLogin ? "Sign in" : "Create account"}
          </button>
          <p className="auth-switch">
            {isLogin ? "New to PingBoard? " : "Already have an account? "}
            <Link to={isLogin ? "/register" : "/login"}>{isLogin ? "Create an account" : "Sign in"}</Link>
          </p>
          {isLogin && import.meta.env.DEV && (
            <p className="auth-demo">
              Seeded demo account: <code>demo@pingboard.dev</code> with password <code>pingboard-demo</code>
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
