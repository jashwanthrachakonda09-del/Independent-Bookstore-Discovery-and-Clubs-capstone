import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { ErrorBox } from "./Status.jsx";

// The conversation panel. Used for the store assistant, for a book (spoiler-safe) and for a club.
//   <ChatPanel />                         -> store questions (policies, pickup ...)
//   <ChatPanel bookId="..." />            -> questions about one book
//   <ChatPanel bookId="..." clubId="..."/> -> also uses the club's rules and material
export function ChatPanel({ bookId, clubId, placeholder = "Ask a question..." }) {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState("");
  const [chapter, setChapter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages, busy]);

  async function send(e) {
    e.preventDefault();
    const text = input.trim();
    if (text.length < 2 || busy) return;
    setError("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: text }]);
    setInput("");
    try {
      const body = { message: text, conversationId: conversationId || undefined, bookId, clubId };
      if (bookId && chapter !== "") body.declaredChapter = Number(chapter);
      const r = await api("/book-chat", { method: "POST", body });
      setConversationId(r.conversationId);
      setMessages((m) => [...m, { role: "assistant", content: r.answer, sources: r.sources, note: r.spoilerNote, enough: r.enoughInformation }]);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="chat">
      {bookId && (
        <div className="row" style={{ padding: ".6rem .8rem", borderBottom: "1px solid var(--line)" }}>
          <div>
            <label htmlFor="chapter">I have read up to chapter (spoiler limit)</label>
            <input id="chapter" type="number" min="0" max="500" value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="uses saved progress" style={{ width: 170 }} />
          </div>
          <span className="muted small">The assistant will not reveal anything after this chapter.</span>
        </div>
      )}
      <div className="chat-log">
        {messages.length === 0 && <div className="muted">No messages yet. {placeholder}</div>}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.content}
            {m.note && <div className="notice info">{m.note}</div>}
            {m.sources?.length > 0 && (
              <div className="sources">
                <strong>Sources</strong>
                {m.sources.map((s) => (
                  <div key={s.number}>[{s.number}] {s.label}{s.pageStart ? ` (page ${s.pageStart})` : ""}: <em>{s.snippet}</em></div>
                ))}
              </div>
            )}
            {m.role === "assistant" && m.enough === false && <div className="muted small">No approved source answers this.</div>}
          </div>
        ))}
        {busy && <div className="muted"><span className="spinner" />Thinking (the first answer can take a minute)...</div>}
        <div ref={endRef} />
      </div>
      <ErrorBox message={error} />
      <form className="chat-form" onSubmit={send}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={placeholder} maxLength={1000} aria-label="Your question" />
        <button disabled={busy || input.trim().length < 2}>Send</button>
      </form>
    </div>
  );
}
