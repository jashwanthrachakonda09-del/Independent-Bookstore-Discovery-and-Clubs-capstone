import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { ErrorBox, Notice, Spinner } from "../components/Status.jsx";

// ---------- LOGIN ----------
export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="card auth-box">
      <h1>Login</h1>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        <ErrorBox message={error} />
        <button disabled={busy}>{busy ? "Logging in..." : "Login"}</button>
      </form>
      <p className="small"><Link to="/forgot-password">Forgot your password?</Link> · <Link to="/register">Create an account</Link></p>
    </div>
  );
}

// ---------- REGISTER ----------
export function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api("/auth/register", { method: "POST", body: form });
      setDone(r.message);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div className="card auth-box">
        <h1>Check your email</h1>
        <Notice type="ok">{done}</Notice>
        <p className="small muted">Development tip: emails are stored in the database. Open <code>/api/dev/mails?to=your-email</code> to read the verification link.</p>
        <Link to="/login">Go to login</Link>
      </div>
    );
  }
  return (
    <div className="card auth-box">
      <h1>Create an account</h1>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="name">Name</label><input id="name" type="text" value={form.name} onChange={set("name")} required minLength={2} /></div>
        <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" value={form.email} onChange={set("email")} required /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" value={form.password} onChange={set("password")} required minLength={8} />
          <span className="muted small">At least 8 characters, with a letter and a number.</span></div>
        <ErrorBox message={error} />
        <button disabled={busy}>{busy ? "Creating..." : "Register"}</button>
      </form>
      <p className="small">Already registered? <Link to="/login">Login</Link></p>
    </div>
  );
}

// ---------- VERIFY EMAIL (the link in the email opens this page) ----------
export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState({ loading: !!token, message: "", error: token ? "" : "The link has no token." });
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // a token works only once, so call it once
    started.current = true;
    api("/auth/verify-email", { method: "POST", body: { token } })
      .then((r) => setState({ loading: false, message: r.message, error: "" }))
      .catch((err) => setState({ loading: false, message: "", error: err.message }));
  }, [token]);

  return (
    <div className="card auth-box">
      <h1>Verify email</h1>
      {state.loading && <Spinner text="Verifying..." />}
      <Notice type="ok">{state.message}</Notice>
      <ErrorBox message={state.error} />
      <Link to="/login">Go to login</Link>
    </div>
  );
}

// ---------- FORGOT PASSWORD ----------
export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      const r = await api("/auth/forgot-password", { method: "POST", body: { email } });
      setMsg(r.message);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="card auth-box">
      <h1>Forgot password</h1>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="email">Your email</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <Notice type="ok">{msg}</Notice>
        <ErrorBox message={error} />
        <button>Send reset link</button>
      </form>
      <p className="small"><Link to="/login">Back to login</Link></p>
    </div>
  );
}

// ---------- RESET PASSWORD (the link in the email opens this page) ----------
export function ResetPassword() {
  const [params] = useSearchParams();
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      const r = await api("/auth/reset-password", { method: "POST", body: { token: params.get("token") || "", newPassword } });
      setMsg(r.message);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="card auth-box">
      <h1>Choose a new password</h1>
      {msg ? (
        <>
          <Notice type="ok">{msg}</Notice>
          <Link to="/login">Login</Link>
        </>
      ) : (
        <form onSubmit={submit}>
          <div className="field"><label htmlFor="np">New password</label><input id="np" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} /></div>
          <ErrorBox message={error} />
          <button>Change password</button>
        </form>
      )}
    </div>
  );
}

// ---------- ACCOUNT: change password ----------
export function Account() {
  const { user, updateCsrf } = useAuth();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const r = await api("/auth/change-password", { method: "POST", body: form });
      updateCsrf(r.csrfToken);
      setMsg(r.message + ". Your other devices were logged out.");
      setForm({ currentPassword: "", newPassword: "" });
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div>
      <h1>My account</h1>
      <div className="card">
        <p><strong>{user.name}</strong> · {user.email} · role: {user.role}</p>
      </div>
      <div className="card" style={{ maxWidth: 420 }}>
        <h2>Change password</h2>
        <form onSubmit={submit}>
          <div className="field"><label htmlFor="cp">Current password</label><input id="cp" type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required /></div>
          <div className="field"><label htmlFor="np">New password</label><input id="np" type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required minLength={8} /></div>
          <Notice type="ok">{msg}</Notice>
          <ErrorBox message={error} />
          <button>Change password</button>
        </form>
      </div>
    </div>
  );
}

// ---------- ACCEPT STAFF INVITATION ----------
export function AcceptInvitation() {
  const [params] = useSearchParams();
  const { refreshUser } = useAuth();
  const [state, setState] = useState({ loading: true, message: "", error: "" });
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api("/invitations/accept", { method: "POST", body: { token: params.get("token") || "" } })
      .then(async (r) => {
        await refreshUser();
        setState({ loading: false, message: `Done! Your role is now: ${r.role}.`, error: "" });
      })
      .catch((err) => setState({ loading: false, message: "", error: err.message }));
  }, [params, refreshUser]);
  return (
    <div className="card auth-box">
      <h1>Staff invitation</h1>
      {state.loading && <Spinner text="Checking invitation..." />}
      <Notice type="ok">{state.message}</Notice>
      <ErrorBox message={state.error} />
      <p className="small muted">You must be logged in with the same email the invitation was sent to.</p>
      <Link to="/dashboard">Go to dashboard</Link>
    </div>
  );
}
