import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useFetch } from "../hooks.js";
import { Badge, Empty, ErrorBox, Loader, Notice } from "../components/Status.jsx";

const emptyForm = { title: "", author: "", synopsis: "", pageCount: "", genres: "", themes: "", contentTags: "", priceNew: "", priceUsed: "", availableNew: "0", availableUsed: "0" };
const list = (text) => text.split(",").map((t) => t.trim()).filter(Boolean);

// Bookseller: catalog + exact stock numbers
export function StaffBooks() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const state = useFetch(`/books/staff/list${search ? `?q=${encodeURIComponent(search)}` : ""}`);
  const [form, setForm] = useState(emptyForm);
  const [reason, setReason] = useState("Stock update");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function run(fn, okText) {
    setMsg("");
    setError("");
    try {
      await fn();
      if (okText) setMsg(okText);
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }

  function create(e) {
    e.preventDefault();
    const body = {
      title: form.title, author: form.author, synopsis: form.synopsis, pageCount: Number(form.pageCount),
      genres: list(form.genres), themes: list(form.themes), contentTags: list(form.contentTags),
      availableNew: Number(form.availableNew || 0), availableUsed: Number(form.availableUsed || 0),
    };
    if (form.priceNew !== "") body.priceNew = Number(form.priceNew);
    if (form.priceUsed !== "") body.priceUsed = Number(form.priceUsed);
    run(async () => {
      const r = await api("/books", { method: "POST", body });
      setForm(emptyForm);
      if (r.embeddingStatus === "pending") throw new Error("Book saved, but the embedding is pending (is Ollama running?). Use 'Rebuild embeddings'.");
    }, "Book created.");
  }
  const stock = (id, field, delta) => run(() => api(`/books/${id}/stock`, { method: "PATCH", body: { [field]: delta, reason: reason.trim() || "Stock update" } }));
  const setStatus = (id, catalogStatus) => run(() => api(`/books/${id}`, { method: "PATCH", body: { catalogStatus } }), "Status updated.");
  const reindex = () => run(async () => { const r = await api("/books/reindex", { method: "POST" }); setMsg(`Embeddings rebuilt for ${r.updated} book(s).`); });

  return (
    <div>
      <h1>Books &amp; stock</h1>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />

      <details className="card">
        <summary><strong>Add a new book</strong></summary>
        <form onSubmit={create} style={{ marginTop: ".8rem" }}>
          <div className="row">
            <div style={{ flex: "1 1 220px" }}><label htmlFor="t">Title</label><input id="t" type="text" required value={form.title} onChange={set("title")} /></div>
            <div style={{ flex: "1 1 180px" }}><label htmlFor="a">Author</label><input id="a" type="text" required value={form.author} onChange={set("author")} /></div>
            <div><label htmlFor="p">Pages</label><input id="p" type="number" min="1" required value={form.pageCount} onChange={set("pageCount")} style={{ width: 90 }} /></div>
          </div>
          <div className="field"><label htmlFor="s">Synopsis (spoiler-free, at least 20 characters)</label><textarea id="s" required minLength={20} value={form.synopsis} onChange={set("synopsis")} /></div>
          <div className="row">
            <div><label htmlFor="g">Genres (comma separated)</label><input id="g" type="text" value={form.genres} onChange={set("genres")} /></div>
            <div><label htmlFor="th">Themes</label><input id="th" type="text" value={form.themes} onChange={set("themes")} /></div>
            <div><label htmlFor="ct">Content notes</label><input id="ct" type="text" value={form.contentTags} onChange={set("contentTags")} /></div>
          </div>
          <div className="row" style={{ marginTop: ".6rem" }}>
            <div><label htmlFor="pn">Price new</label><input id="pn" type="number" min="0" value={form.priceNew} onChange={set("priceNew")} style={{ width: 100 }} /></div>
            <div><label htmlFor="pu">Price used</label><input id="pu" type="number" min="0" value={form.priceUsed} onChange={set("priceUsed")} style={{ width: 100 }} /></div>
            <div><label htmlFor="an">Copies new</label><input id="an" type="number" min="0" value={form.availableNew} onChange={set("availableNew")} style={{ width: 90 }} /></div>
            <div><label htmlFor="au">Copies used</label><input id="au" type="number" min="0" value={form.availableUsed} onChange={set("availableUsed")} style={{ width: 90 }} /></div>
            <button>Create book</button>
          </div>
        </form>
      </details>

      <form className="row card" onSubmit={(e) => { e.preventDefault(); setSearch(q); }}>
        <div><label htmlFor="sq">Search</label><input id="sq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="title or author" /></div>
        <button>Search</button>
        <div><label htmlFor="rs">Reason for stock changes (saved in the audit log)</label><input id="rs" type="text" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <button type="button" className="secondary" onClick={reindex}>Rebuild embeddings</button>
      </form>

      <Loader state={state}>
        {({ books }) =>
          books.length === 0 ? <Empty>No books found.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Book</th><th>Status</th><th>New (free / held)</th><th>Used (free / held)</th></tr></thead>
                <tbody>
                  {books.map((b) => (
                    <tr key={b.id}>
                      <td><Link to={`/books/${b.id}`}>{b.title}</Link><div className="muted small">{b.author} {!b.hasEmbedding && <span className="badge failed">no embedding</span>}</div></td>
                      <td>
                        <select aria-label={`status of ${b.title}`} value={b.catalogStatus} onChange={(e) => setStatus(b.id, e.target.value)}>
                          <option value="active">active</option><option value="unavailable">unavailable</option><option value="draft">draft</option>
                        </select> <Badge value={b.catalogStatus === "active" ? "ready" : b.catalogStatus} />
                      </td>
                      <td>{b.availableNew} / {b.heldNew} <button className="small secondary" onClick={() => stock(b.id, "newDelta", 1)}>+1</button> <button className="small secondary" onClick={() => stock(b.id, "newDelta", -1)}>-1</button></td>
                      <td>{b.availableUsed} / {b.heldUsed} <button className="small secondary" onClick={() => stock(b.id, "usedDelta", 1)}>+1</button> <button className="small secondary" onClick={() => stock(b.id, "usedDelta", -1)}>-1</button></td>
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
