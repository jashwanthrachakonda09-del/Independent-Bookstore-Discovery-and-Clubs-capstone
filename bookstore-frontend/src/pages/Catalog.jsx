import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useFetch } from "../hooks.js";
import { BookCard } from "../components/BookCard.jsx";
import { Empty, ErrorBox, Spinner } from "../components/Status.jsx";

const PAGE_SIZE = 12;

// The home page: browse the catalog. Two ways to search:
//  1) Keyword  - normal filters (title, genre, pages ...)
//  2) Smart    - describe what you remember; the AI finds books by MEANING
export function Catalog() {
  const themes = useFetch("/books/themes");
  const [mode, setMode] = useState("keyword");
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [maxPages, setMaxPages] = useState("");
  const [reservableOnly, setReservableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ books: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function search(pageNumber = 1, searchMode = mode) {
    setLoading(true);
    setError("");
    try {
      if (searchMode === "smart") {
        if (q.trim().length < 2) throw new Error("Describe what you are looking for (at least 2 characters).");
        const body = { query: q.trim() };
        if (maxPages) body.maxPages = Number(maxPages);
        if (genre) body.genres = [genre];
        const r = await api("/books/search", { method: "POST", body });
        setResult({ books: r.books, total: r.books.length });
      } else {
        const params = new URLSearchParams({ page: String(pageNumber), limit: String(PAGE_SIZE) });
        if (q.trim()) params.set("q", q.trim());
        if (genre) params.set("genre", genre);
        if (maxPages) params.set("maxPages", maxPages);
        if (reservableOnly) params.set("reservableOnly", "true");
        const r = await api(`/books?${params}`);
        setResult({ books: r.books, total: r.total });
      }
      setPage(pageNumber);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    search(1);
  }, []);

  function submit(e) {
    e.preventDefault();
    search(1);
  }
  function switchMode(m) {
    setMode(m);
    setResult({ books: [], total: 0 });
  }

  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  return (
    <div>
      <h1>Find your next book</h1>
      <div className="tabs">
        <button className={mode === "keyword" ? "on" : ""} onClick={() => switchMode("keyword")}>Keyword search</button>
        <button className={mode === "smart" ? "on" : ""} onClick={() => switchMode("smart")}>Smart search (AI)</button>
      </div>
      <form className="card" onSubmit={submit}>
        <div className="row">
          <div style={{ flex: "1 1 280px" }}>
            <label htmlFor="q">{mode === "smart" ? "Describe the book (theme, mood, plot you remember)" : "Title or author"}</label>
            <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={mode === "smart" ? "a cosy mystery in a small seaside town" : "e.g. Lantern"} />
          </div>
          <div>
            <label htmlFor="genre">Genre</label>
            <select id="genre" value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="">All</option>
              {themes.data?.genres.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="mp">Max pages</label>
            <input id="mp" type="number" min="1" value={maxPages} onChange={(e) => setMaxPages(e.target.value)} style={{ width: 100 }} />
          </div>
          {mode === "keyword" && (
            <label className="inline"><input type="checkbox" checked={reservableOnly} onChange={(e) => setReservableOnly(e.target.checked)} /> Reservable now</label>
          )}
          <button>Search</button>
        </div>
        {mode === "smart" && <p className="muted small">Smart search ranks books by meaning. The page limit and genre are exact filters. Stock always comes from the shop system.</p>}
      </form>

      <ErrorBox message={error} onRetry={() => search(page)} />
      {loading && <Spinner text="Searching..." />}
      {!loading && !error && result.books.length === 0 && <Empty>No books found. Try different words or filters.</Empty>}
      <div className="grid">{result.books.map((b) => <BookCard key={b.id} book={b} />)}</div>
      {mode === "keyword" && pages > 1 && (
        <div className="row" style={{ marginTop: "1rem" }}>
          <button className="secondary" disabled={page <= 1 || loading} onClick={() => search(page - 1)}>Previous</button>
          <span className="muted">Page {page} of {pages}</span>
          <button className="secondary" disabled={page >= pages || loading} onClick={() => search(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
