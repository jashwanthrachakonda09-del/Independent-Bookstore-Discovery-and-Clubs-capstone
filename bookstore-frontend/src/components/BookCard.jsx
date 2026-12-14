import { Link } from "react-router-dom";
import { Badge } from "./Status.jsx";
import { money } from "../hooks.js";

// one book in the catalog grid
export function BookCard({ book }) {
  return (
    <div className="card">
      <div className="between">
        <h3><Link to={`/books/${book.id}`}>{book.title}</Link></h3>
        <Badge value={book.availability.status} />
      </div>
      <div className="muted">{book.author} · {book.pageCount} pages</div>
      <div className="chips">
        {book.genres.map((g) => <span className="chip" key={g}>{g}</span>)}
      </div>
      <div className="small">{book.synopsis.slice(0, 110)}...</div>
      <div className="small muted">New {money(book.priceNew)}{book.priceUsed !== undefined && ` · Used ${money(book.priceUsed)}`}</div>
      {book.matchedAttributes?.length > 0 && (
        <div className="small">Matched on: {book.matchedAttributes.join(", ")}</div>
      )}
      {book.matchStrength && <div className="small muted">Match: {book.matchStrength}</div>}
    </div>
  );
}
