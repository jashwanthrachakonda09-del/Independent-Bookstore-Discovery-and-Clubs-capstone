import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { formatDate, useFetch } from "../hooks.js";
import { Badge, Empty, ErrorBox, Loader } from "../components/Status.jsx";

export function Reservations() {
  const state = useFetch("/reservations/mine");
  const [error, setError] = useState("");

  async function cancel(id) {
    setError("");
    try {
      await api(`/reservations/${id}/cancellation`, { method: "POST" });
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>My reservations</h1>
      <ErrorBox message={error} />
      <Loader state={state}>
        {({ reservations }) =>
          reservations.length === 0 ? (
            <Empty>You have no reservations yet. <Link to="/">Browse the catalog</Link>.</Empty>
          ) : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Book</th><th>Condition</th><th>Status</th><th>Hold until</th><th>Pickup window</th><th /></tr></thead>
                <tbody>
                  {reservations.map((r) => (
                    <tr key={r._id}>
                      <td>{r.bookId ? <Link to={`/books/${r.bookId._id}`}>{r.bookId.title}</Link> : "(removed)"}</td>
                      <td>{r.condition}</td>
                      <td><Badge value={r.status} /></td>
                      <td>{formatDate(r.holdExpiresAt)}</td>
                      <td>{r.pickupWindowId ? formatDate(r.pickupWindowId.startsAt) : "-"}</td>
                      <td>{r.status === "held" && <button className="small danger" onClick={() => cancel(r._id)}>Cancel</button>}</td>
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
