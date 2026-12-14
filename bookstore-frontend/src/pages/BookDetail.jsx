import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { formatDate, money, useFetch } from "../hooks.js";
import { Badge, ErrorBox, Loader, Notice } from "../components/Status.jsx";
import { ChatPanel } from "../components/ChatPanel.jsx";

// ---- reserve one copy (optionally choosing a pickup window) ----
function ReservePanel({ book }) {
  const windows = useFetch("/pickup-windows");
  const [condition, setCondition] = useState(book.availability.newAvailable ? "new" : "used");
  const [windowId, setWindowId] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canReserve = book.availability.newAvailable || book.availability.usedAvailable;

  async function reserve() {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      await api(`/books/${book.id}/reservations`, { method: "POST", body: { condition, pickupWindowId: windowId || undefined } });
      setMsg("Reserved! The hold lasts 48 hours (or until your pickup window ends).");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  if (book.catalogStatus === "unavailable") return <Notice type="info">This title is unavailable (out of print) and cannot be reserved.</Notice>;
  if (!canReserve) return <Notice type="info">No copies are in stock right now.</Notice>;
  return (
    <div>
      <div className="row">
        <div>
          <label>Condition</label>
          <label className="inline"><input type="radio" checked={condition === "new"} disabled={!book.availability.newAvailable} onChange={() => setCondition("new")} /> New ({money(book.priceNew)})</label>{" "}
          <label className="inline"><input type="radio" checked={condition === "used"} disabled={!book.availability.usedAvailable} onChange={() => setCondition("used")} /> Used ({money(book.priceUsed)})</label>
        </div>
        <div>
          <label htmlFor="win">Pickup window (optional)</label>
          <select id="win" value={windowId} onChange={(e) => setWindowId(e.target.value)}>
            <option value="">Any time in opening hours</option>
            {windows.data?.windows.filter((w) => w.remaining > 0).map((w) => (
              <option key={w.id} value={w.id}>{formatDate(w.startsAt)} ({w.remaining} left)</option>
            ))}
          </select>
        </div>
        <button onClick={reserve} disabled={busy}>{busy ? "Reserving..." : "Reserve"}</button>
      </div>
      <Notice type="ok">{msg && <>{msg} <Link to="/reservations">See my reservations</Link></>}</Notice>
      <ErrorBox message={error} />
    </div>
  );
}

// ---- my reading progress for this book (this is the spoiler boundary) ----
function ProgressPanel({ bookId }) {
  const [chapter, setChapter] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  async function save(e) {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      await api("/reading-progress", { method: "PATCH", body: { bookId, chapter: Number(chapter), visibility } });
      setMsg("Progress saved. The assistant will not spoil anything after this chapter.");
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form onSubmit={save} className="row">
      <div><label htmlFor="ch">I have read up to chapter</label><input id="ch" type="number" min="0" required value={chapter} onChange={(e) => setChapter(e.target.value)} style={{ width: 90 }} /></div>
      <div><label htmlFor="vis">Who can see my progress</label>
        <select id="vis" value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="private">Only me</option><option value="club">My clubs</option></select></div>
      <button>Save progress</button>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
    </form>
  );
}

// ---- add to a reading list ----
function ListPanel({ bookId }) {
  const lists = useFetch("/reading-lists");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  async function add(e) {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      // the server replaces the books of a list, so we send the old books + this one
      const existing = lists.data.lists.find((l) => l.name === name.trim());
      const ids = new Set((existing?.bookIds || []).map((b) => b._id));
      ids.add(bookId);
      await api("/reading-lists", { method: "POST", body: { name: name.trim(), bookIds: [...ids] } });
      setMsg(`Added to "${name.trim()}".`);
      lists.reload();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form onSubmit={add} className="row">
      <div><label htmlFor="ln">List name</label>
        <input id="ln" list="my-lists" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Winter reads" />
        <datalist id="my-lists">{lists.data?.lists.map((l) => <option key={l._id} value={l.name} />)}</datalist></div>
      <button disabled={!lists.data}>Add to list</button>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
    </form>
  );
}

export function BookDetail() {
  const { id } = useParams();
  const { user, myClubs } = useAuth();
  const state = useFetch(`/books/${id}`);
  const [clubId, setClubId] = useState("");

  return (
    <Loader state={state}>
      {({ book }) => (
        <div>
          <p><Link to="/">&larr; Back to catalog</Link></p>
          <div className="card">
            <div className="between"><h1>{book.title}</h1><Badge value={book.availability.status} /></div>
            <p className="muted">{book.author} · {book.pageCount} pages{book.year ? ` · ${book.year}` : ""}</p>
            <div className="chips">
              {book.genres.map((g) => <span className="chip" key={g}>{g}</span>)}
              {book.themes.map((t) => <span className="chip" key={t}>{t}</span>)}
            </div>
            <p>{book.synopsis}</p>
            {book.contentTags.length > 0 && <p className="small muted">Content notes: {book.contentTags.join(", ")}</p>}
            <p className="small">New {money(book.priceNew)}{book.priceUsed !== undefined && ` · Used ${money(book.priceUsed)}`}</p>
          </div>

          {!user ? (
            <Notice type="info"><Link to="/login">Login</Link> to reserve this book, save your reading progress and ask the assistant about it.</Notice>
          ) : (
            <>
              <div className="card"><h2>Reserve</h2><ReservePanel book={book} /></div>
              <div className="card"><h2>My reading progress</h2><ProgressPanel bookId={book.id} /></div>
              <div className="card"><h2>Reading list</h2><ListPanel bookId={book.id} /></div>
              <div className="card">
                <h2>Ask about this book (spoiler-safe)</h2>
                {myClubs.length > 0 && (
                  <div className="field">
                    <label htmlFor="club">Also use the material of my club (optional)</label>
                    <select id="club" value={clubId} onChange={(e) => setClubId(e.target.value)}>
                      <option value="">No club</option>
                      {myClubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
                <ChatPanel key={clubId} bookId={book.id} clubId={clubId || undefined} placeholder="e.g. Who is Tess Arden?" />
              </div>
            </>
          )}
        </div>
      )}
    </Loader>
  );
}
