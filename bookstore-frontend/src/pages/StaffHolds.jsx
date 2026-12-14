import { useState } from "react";
import { api } from "../api.js";
import { formatDate, useFetch } from "../hooks.js";
import { Badge, Empty, ErrorBox, Loader } from "../components/Status.jsx";

// Bookseller: reservations waiting for the reader to collect
export function StaffHolds() {
  const [status, setStatus] = useState("held");
  const state = useFetch(`/reservations/staff?status=${status}`);
  const [error, setError] = useState("");

  async function collect(id) {
    setError("");
    try {
      await api(`/reservations/${id}/collection`, { method: "POST" });
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>Reservations</h1>
      <div className="tabs">
        {["held", "collected", "cancelled", "expired"].map((s) => <button key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>{s}</button>)}
      </div>
      <ErrorBox message={error} />
      <Loader state={state}>
        {({ reservations }) =>
          reservations.length === 0 ? <Empty>No {status} reservations.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Reader</th><th>Book</th><th>Condition</th><th>Status</th><th>Hold until</th><th>Pickup window</th><th /></tr></thead>
                <tbody>
                  {reservations.map((r) => (
                    <tr key={r._id}>
                      <td>{r.userId?.name}<div className="muted small">{r.userId?.email}</div></td>
                      <td>{r.bookId?.title}</td>
                      <td>{r.condition}</td>
                      <td><Badge value={r.status} /></td>
                      <td>{formatDate(r.holdExpiresAt)}</td>
                      <td>{r.pickupWindowId ? formatDate(r.pickupWindowId.startsAt) : "-"}</td>
                      <td>{r.status === "held" && <button className="small" onClick={() => collect(r._id)}>Mark collected</button>}</td>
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
