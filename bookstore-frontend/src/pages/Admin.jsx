import { useState } from "react";
import { api } from "../api.js";
import { formatDate, useFetch } from "../hooks.js";
import { Badge, Empty, ErrorBox, Loader, Notice } from "../components/Status.jsx";

// ---------- users: staff roles and club moderators ----------
export function AdminUsers() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const state = useFetch(`/users${search ? `?q=${encodeURIComponent(search)}` : ""}`);
  const clubs = useFetch("/clubs");
  const [roles, setRoles] = useState({});
  const [reason, setReason] = useState("");
  const [mod, setMod] = useState({ clubId: "", userId: "", action: "add", reason: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function run(fn, okText) {
    setMsg("");
    setError("");
    try {
      await fn();
      setMsg(okText);
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }
  const changeRole = (u) => run(() => api(`/users/${u._id}/staff-role`, { method: "PATCH", body: { role: roles[u._id] || u.role, reason } }), `Role of ${u.name} updated.`);
  const setModerator = (e) => {
    e.preventDefault();
    run(() => api(`/clubs/${mod.clubId}/moderators`, { method: "POST", body: { userId: mod.userId, action: mod.action, reason: mod.reason } }), "Club moderator updated.");
  };

  return (
    <div>
      <h1>Users and roles</h1>
      <p className="muted">Signup always creates a reader. Only you can give staff roles. Every change needs a reason and is saved in the audit log.</p>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
      <form className="card row" onSubmit={(e) => { e.preventDefault(); setSearch(q); }}>
        <div><label htmlFor="uq">Find a user</label><input id="uq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="name or email" /></div>
        <button>Search</button>
        <div style={{ flex: "1 1 240px" }}><label htmlFor="rr">Reason for the role change</label><input id="rr" type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="at least 5 characters" /></div>
      </form>
      <Loader state={state}>
        {({ users }) =>
          users.length === 0 ? <Empty>No users found.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Email</th><th>Verified</th><th>Role</th><th /></tr></thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u._id}>
                      <td>{u.name}</td><td>{u.email}</td><td>{u.emailVerified ? "yes" : "no"}</td>
                      <td>
                        <select aria-label={`role of ${u.name}`} value={roles[u._id] || u.role} onChange={(e) => setRoles({ ...roles, [u._id]: e.target.value })}>
                          <option value="reader">reader</option><option value="bookseller">bookseller</option><option value="admin">admin</option>
                        </select>
                      </td>
                      <td><button className="small" disabled={reason.trim().length < 5} onClick={() => changeRole(u)}>Apply</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loader>

      <div className="card">
        <h2>Club moderator</h2>
        <form className="row" onSubmit={setModerator}>
          <div><label htmlFor="mc">Club</label>
            <select id="mc" required value={mod.clubId} onChange={(e) => setMod({ ...mod, clubId: e.target.value })}>
              <option value="">Choose...</option>{clubs.data?.clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label htmlFor="mu">User</label>
            <select id="mu" required value={mod.userId} onChange={(e) => setMod({ ...mod, userId: e.target.value })}>
              <option value="">Choose...</option>{state.data?.users.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select></div>
          <div><label htmlFor="ma">Action</label><select id="ma" value={mod.action} onChange={(e) => setMod({ ...mod, action: e.target.value })}><option value="add">make moderator</option><option value="remove">remove moderator</option></select></div>
          <div style={{ flex: "1 1 200px" }}><label htmlFor="mr">Reason</label><input id="mr" type="text" required minLength={5} value={mod.reason} onChange={(e) => setMod({ ...mod, reason: e.target.value })} /></div>
          <button>Apply</button>
        </form>
      </div>
    </div>
  );
}

// ---------- invitations ----------
export function Invitations() {
  const state = useFetch("/invitations");
  const [form, setForm] = useState({ email: "", role: "bookseller", reason: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function run(fn, okText) {
    setMsg("");
    setError("");
    try {
      await fn();
      setMsg(okText);
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }
  const invite = (e) => {
    e.preventDefault();
    run(() => api("/invitations", { method: "POST", body: form }), "Invitation sent. It expires in 72 hours.");
  };

  return (
    <div>
      <h1>Staff invitations</h1>
      <p className="muted">The person registers (or logs in) with the same email, then opens the link from the email. The link works once.</p>
      <form className="card row" onSubmit={invite}>
        <div><label htmlFor="ie">Email</label><input id="ie" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label htmlFor="ir">Role</label><select id="ir" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="bookseller">bookseller</option><option value="admin">admin</option></select></div>
        <div style={{ flex: "1 1 220px" }}><label htmlFor="iw">Reason</label><input id="iw" type="text" required minLength={5} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
        <button>Send invitation</button>
      </form>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
      <Loader state={state}>
        {({ invitations }) =>
          invitations.length === 0 ? <Empty>No invitations yet.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires</th><th /></tr></thead>
                <tbody>
                  {invitations.map((i) => (
                    <tr key={i._id}>
                      <td>{i.email}</td><td>{i.role}</td><td><Badge value={i.status} /></td><td>{formatDate(i.expiresAt)}</td>
                      <td>{i.status === "pending" && <button className="small danger" onClick={() => run(() => api(`/invitations/${i._id}`, { method: "DELETE" }), "Invitation revoked.")}>Revoke</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loader>
    </div>
  );
}

// ---------- audit log ----------
export function AuditLog() {
  const state = useFetch("/audit-events");
  return (
    <div>
      <h1>Audit log</h1>
      <Loader state={state}>
        {({ events }) =>
          events.length === 0 ? <Empty>No events yet.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>When</th><th>Action</th><th>Reason</th><th>Details</th></tr></thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e._id}><td>{formatDate(e.createdAt)}</td><td>{e.action}</td><td>{e.reason || "-"}</td><td className="small">{e.details ? JSON.stringify(e.details) : "-"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loader>
    </div>
  );
}
