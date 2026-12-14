import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useFetch } from "../hooks.js";
import { Empty, ErrorBox, Loader } from "../components/Status.jsx";

// private reading lists (only the owner can see them)
export function ReadingLists() {
  const state = useFetch("/reading-lists");
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function create(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/reading-lists", { method: "POST", body: { name: name.trim(), bookIds: [] } });
      setName("");
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }
  async function removeBook(list, bookId) {
    setError("");
    try {
      const ids = list.bookIds.map((b) => b._id).filter((id) => id !== bookId);
      await api("/reading-lists", { method: "POST", body: { name: list.name, bookIds: ids } });
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }
  async function deleteList(id) {
    setError("");
    try {
      await api(`/reading-lists/${id}`, { method: "DELETE" });
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>My reading lists</h1>
      <p className="muted">Only you can see these lists.</p>
      <form className="card row" onSubmit={create}>
        <div><label htmlFor="n">New list</label><input id="n" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Name of the list" /></div>
        <button>Create list</button>
      </form>
      <ErrorBox message={error} />
      <Loader state={state}>
        {({ lists }) =>
          lists.length === 0 ? (
            <Empty>No lists yet. Create one above, then add books from a book page.</Empty>
          ) : (
            lists.map((l) => (
              <div className="card" key={l._id}>
                <div className="between"><h2>{l.name}</h2><button className="small danger" onClick={() => deleteList(l._id)}>Delete list</button></div>
                {l.bookIds.length === 0 ? <p className="muted">Empty list.</p> : (
                  <ul>
                    {l.bookIds.map((b) => (
                      <li key={b._id}>
                        <Link to={`/books/${b._id}`}>{b.title}</Link> <span className="muted">by {b.author}, {b.pageCount} pages</span>{" "}
                        <button className="small secondary" onClick={() => removeBook(l, b._id)}>Remove</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )
        }
      </Loader>
    </div>
  );
}
