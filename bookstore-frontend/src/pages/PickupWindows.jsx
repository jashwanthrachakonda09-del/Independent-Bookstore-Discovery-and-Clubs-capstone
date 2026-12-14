import { useState } from "react";
import { api } from "../api.js";
import { formatDate, useFetch } from "../hooks.js";
import { Empty, ErrorBox, Loader, Notice } from "../components/Status.jsx";

// Bookseller: time slots when readers can collect their books
export function PickupWindows() {
  const state = useFetch("/pickup-windows");
  const [form, setForm] = useState({ startsAt: "", endsAt: "", capacity: "5", note: "" });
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
  const create = (e) => {
    e.preventDefault();
    run(() => api("/pickup-windows", { method: "POST", body: { startsAt: new Date(form.startsAt).toISOString(), endsAt: new Date(form.endsAt).toISOString(), capacity: Number(form.capacity), note: form.note || undefined } }), "Window created.");
  };

  return (
    <div>
      <h1>Pickup windows</h1>
      <form className="card row" onSubmit={create}>
        <div><label htmlFor="s">Starts</label><input id="s" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></div>
        <div><label htmlFor="e">Ends</label><input id="e" type="datetime-local" required value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></div>
        <div><label htmlFor="c">Places</label><input id="c" type="number" min="1" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} style={{ width: 80 }} /></div>
        <div><label htmlFor="n">Note</label><input id="n" type="text" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
        <button>Create window</button>
      </form>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
      <Loader state={state}>
        {({ windows }) =>
          windows.length === 0 ? <Empty>No upcoming windows.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>From</th><th>To</th><th>Places</th><th>Booked</th><th>Note</th><th /></tr></thead>
                <tbody>
                  {windows.map((w) => (
                    <tr key={w.id}>
                      <td>{formatDate(w.startsAt)}</td><td>{formatDate(w.endsAt)}</td><td>{w.capacity}</td><td>{w.capacity - w.remaining}</td><td>{w.note}</td>
                      <td>
                        <button className="small secondary" onClick={() => run(() => api(`/pickup-windows/${w.id}`, { method: "PATCH", body: { capacity: w.capacity + 1 } }), "Capacity increased.")}>+1 place</button>{" "}
                        <button className="small danger" onClick={() => run(() => api(`/pickup-windows/${w.id}`, { method: "DELETE" }), "Window deleted.")}>Delete</button>
                      </td>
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
