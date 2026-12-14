import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Badge, ErrorBox, Notice } from "../components/Status.jsx";
import { ChatPanel } from "../components/ChatPanel.jsx";

// ---- the reading agent: it PROPOSES, a person CONFIRMS ----
function AgentTab() {
  const { myClubs } = useAuth();
  const [message, setMessage] = useState("Find a short mystery for our next club meeting");
  const [clubId, setClubId] = useState("");
  const [groupSize, setGroupSize] = useState("");
  const [run, setRun] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmMsg, setConfirmMsg] = useState("");
  const [conditions, setConditions] = useState({});

  async function start(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setRun(null);
    setConfirmMsg("");
    try {
      const body = { message };
      if (clubId) body.clubId = clubId;
      if (groupSize) body.groupSize = Number(groupSize);
      setRun(await api("/reading-agent", { method: "POST", body }));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function confirm(action, bookId) {
    setError("");
    setConfirmMsg("");
    try {
      const r = await api(`/agent-runs/${run.runId}/confirm`, {
        method: "POST",
        body: { action, bookId, condition: action === "reserve" ? conditions[bookId] || "new" : undefined },
      });
      setConfirmMsg(r.message);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <p className="muted">The agent searches the catalog, checks <strong>real stock</strong> and your club's limits, and then <strong>proposes</strong> books. Nothing is reserved or chosen until you press Confirm.</p>
      <form className="card" onSubmit={start}>
        <div className="field"><label htmlFor="am">What do you need?</label><input id="am" type="text" value={message} onChange={(e) => setMessage(e.target.value)} minLength={5} maxLength={500} required /></div>
        <div className="row">
          <div><label htmlFor="ac">Club (optional)</label>
            <select id="ac" value={clubId} onChange={(e) => setClubId(e.target.value)}>
              <option value="">No club</option>
              {myClubs.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.role})</option>)}
            </select></div>
          <div><label htmlFor="ag">Copies needed</label><input id="ag" type="number" min="1" max="50" value={groupSize} onChange={(e) => setGroupSize(e.target.value)} style={{ width: 100 }} /></div>
          <button disabled={busy}>{busy ? "Working..." : "Ask the agent"}</button>
        </div>
        {busy && <p className="muted"><span className="spinner" />The agent is checking the shop. The first run can take a minute or two.</p>}
      </form>
      <ErrorBox message={error} />

      {run && (
        <div>
          <div className="card">
            <div className="between"><h2>Answer</h2><Badge value={run.status} /></div>
            <p style={{ whiteSpace: "pre-wrap" }}>{run.answer}</p>
            {run.proposal.failedChecks.length > 0 && <Notice type="error">These checks failed, so the result is incomplete: {run.proposal.failedChecks.join(", ")}</Notice>}
          </div>

          <div className="card">
            <h2>Checks the agent ran</h2>
            {run.toolRuns.length === 0 ? <p className="muted">No tools were used.</p> : (
              <table><thead><tr><th>Tool</th><th>Status</th><th>Time</th><th>Details</th></tr></thead>
                <tbody>{run.toolRuns.map((t, i) => (
                  <tr key={i}><td>{t.tool}</td><td><Badge value={t.status === "ok" ? "ready" : "failed"} /></td><td>{t.durationMs} ms</td><td className="small">{t.error || JSON.stringify(t.input)}</td></tr>
                ))}</tbody></table>
            )}
          </div>

          <h2>Proposal</h2>
          {run.proposal.items.length === 0 && <p className="muted">No books to propose.</p>}
          <div className="grid">
            {run.proposal.items.map((item) => {
              const actions = run.proposal.actions.filter((a) => a.bookId === item.bookId);
              return (
                <div className="card" key={item.bookId}>
                  <div className="between"><h3><Link to={`/books/${item.bookId}`}>{item.title}</Link></h3><Badge value={item.suitable ? "ready" : "failed"} /></div>
                  <div className="muted small">{item.author} · {item.pageCount} pages</div>
                  {item.matchedAttributes.length > 0 && <div className="small">Matched on: {item.matchedAttributes.join(", ")}</div>}
                  {item.stock ? (
                    <div className="small">Stock: {item.stock.reservableCopies} reservable · ~{item.stock.estimatedReadingHours} h reading{item.stock.reasons.length > 0 && <> · <em>{item.stock.reasons.join(", ")}</em></>}</div>
                  ) : <div className="small muted">Stock was not checked, so this cannot be proposed.</div>}
                  {item.club && <div className="small">Club: {item.club.notes.join("; ")}</div>}
                  {actions.map((a) => (
                    <div className="row" key={a.action}>
                      {a.action === "reserve" && (
                        <select aria-label="condition" value={conditions[item.bookId] || "new"} onChange={(e) => setConditions({ ...conditions, [item.bookId]: e.target.value })}>
                          <option value="new">new</option><option value="used">used</option>
                        </select>
                      )}
                      <button className="small" onClick={() => confirm(a.action, a.bookId)}>
                        {a.action === "reserve" ? "Confirm: reserve for me" : "Confirm: make it the club book"}
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <Notice type="ok">{confirmMsg}</Notice>
        </div>
      )}
    </div>
  );
}

export function Assistant() {
  const [tab, setTab] = useState("chat");
  return (
    <div>
      <h1>Assistant</h1>
      <div className="tabs">
        <button className={tab === "chat" ? "on" : ""} onClick={() => setTab("chat")}>Ask the shop</button>
        <button className={tab === "agent" ? "on" : ""} onClick={() => setTab("agent")}>Reading agent</button>
      </div>
      {tab === "chat" ? (
        <div>
          <p className="muted">Ask about reservations, pickup, returns, used books or clubs. Answers come only from the shop's approved documents, with sources.</p>
          <ChatPanel placeholder="e.g. How long is a reservation held?" />
        </div>
      ) : <AgentTab />}
    </div>
  );
}
