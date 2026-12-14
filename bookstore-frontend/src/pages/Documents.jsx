import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { formatDate, useFetch } from "../hooks.js";
import { Badge, Empty, ErrorBox, Loader, Notice } from "../components/Status.jsx";

const BUSY = ["uploaded", "extracting", "embedding"];

// Upload + status view of documents (PDF or TXT).
// Bookseller: store policies and book excerpts. Club moderator: material for their own club.
export function Documents() {
  const { user, myClubs } = useAuth();
  const isSeller = user.role === "bookseller";
  const moderated = myClubs.filter((c) => c.role === "moderator");
  const kinds = [...(isSeller ? ["store_policy", "excerpt"] : []), ...(moderated.length ? ["club_material"] : [])];

  const state = useFetch("/documents");
  const books = useFetch(isSeller ? "/books?limit=50" : null);
  const [form, setForm] = useState({ title: "", kind: kinds[0] || "store_policy", bookId: "", clubId: moderated[0]?.id || "" });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // while a document is still being processed, ask the server again every 2 seconds
  const anyBusy = state.data?.documents.some((d) => BUSY.includes(d.status));
  useEffect(() => {
    if (!anyBusy) return undefined;
    const timer = setInterval(() => state.reload(), 2000);
    return () => clearInterval(timer);
  }, [anyBusy, state]);

  async function upload(e) {
    e.preventDefault();
    setMsg("");
    setError("");
    if (!file) return setError("Choose a PDF or TXT file first.");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title);
      fd.append("kind", form.kind);
      if (form.kind === "excerpt" && form.bookId) fd.append("bookId", form.bookId);
      if (form.kind === "club_material") {
        fd.append("clubId", form.clubId);
        if (form.bookId) fd.append("bookId", form.bookId);
      }
      fd.append("file", file); // the file goes last
      await api("/documents", { method: "POST", form: fd });
      setMsg("Uploaded. Processing has started - watch the status below.");
      setForm({ ...form, title: "" });
      setFile(null);
      setFileKey((k) => k + 1);
      state.reload();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function act(fn, okText) {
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

  return (
    <div>
      <h1>{isSeller ? "Documents" : "Club documents"}</h1>
      <p className="muted">Only approved, text-based PDF or TXT files up to 5 MB. Put "Chapter 1", "Chapter 2" ... lines in excerpt files so the spoiler limit works.</p>
      <form className="card" onSubmit={upload}>
        <div className="row">
          <div style={{ flex: "1 1 220px" }}><label htmlFor="dt">Title</label><input id="dt" type="text" required minLength={2} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div><label htmlFor="dk">Kind</label>
            <select id="dk" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {kinds.map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}
            </select></div>
          {form.kind === "club_material" && (
            <div><label htmlFor="dc">Club</label>
              <select id="dc" value={form.clubId} onChange={(e) => setForm({ ...form, clubId: e.target.value })}>
                {moderated.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
          )}
          {isSeller && form.kind !== "store_policy" && (
            <div><label htmlFor="db">Book {form.kind === "excerpt" ? "" : "(optional)"}</label>
              <select id="db" required={form.kind === "excerpt"} value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })}>
                <option value="">Choose...</option>
                {books.data?.books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select></div>
          )}
          <div><label htmlFor="df">File</label><input key={fileKey} id="df" type="file" accept=".pdf,.txt,application/pdf,text/plain" onChange={(e) => setFile(e.target.files[0] || null)} /></div>
          <button disabled={busy}>{busy ? "Uploading..." : "Upload"}</button>
        </div>
      </form>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
      {isSeller && <p><button className="secondary small" onClick={() => act(async () => { const r = await api("/documents/reembed", { method: "POST" }); setMsg(`Re-embedded ${r.documentsReembedded} document(s) with ${r.model}.`); })}>Re-embed after a model change</button></p>}

      <Loader state={state}>
        {({ documents }) =>
          documents.length === 0 ? <Empty>No documents yet.</Empty> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Title</th><th>Kind</th><th>Status</th><th>Chunks</th><th>Uploaded</th><th>Actions</th></tr></thead>
                <tbody>
                  {documents.map((d) => (
                    <tr key={d._id}>
                      <td>{d.title}<div className="muted small">{d.fileName}</div>{d.status === "failed" && <div className="small" style={{ color: "var(--bad)" }}>{d.error}</div>}</td>
                      <td>{d.kind.replace("_", " ")}</td>
                      <td><Badge value={d.status} /></td>
                      <td>{d.chunkCount}</td>
                      <td>{formatDate(d.createdAt)}</td>
                      <td>
                        {d.status === "failed" && d.failedStage === "embedding" && <button className="small" onClick={() => act(() => api(`/documents/${d._id}/retry`, { method: "POST" }), "Retry started.")}>Retry</button>}{" "}
                        {d.status === "ready" && (
                          <button className="small secondary" onClick={() => act(() => api(`/documents/${d._id}/approval`, { method: "PATCH", body: { approved: !d.approved } }), d.approved ? "Approval revoked: the assistant no longer uses this text." : "Approved again.")}>
                            {d.approved ? "Revoke approval" : "Approve"}
                          </button>
                        )}{" "}
                        <button className="small danger" onClick={() => act(() => api(`/documents/${d._id}`, { method: "DELETE" }), "Deleted with its chunks.")}>Delete</button>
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
