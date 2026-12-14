import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { formatDate, useFetch } from "../hooks.js";
import { Empty, ErrorBox, Loader, Notice } from "../components/Status.jsx";
import { ChatPanel } from "../components/ChatPanel.jsx";

// ---------- list of clubs (public) ----------
export function Clubs() {
  const state = useFetch("/clubs");
  const { myClubs } = useAuth();
  return (
    <div>
      <h1>Reading clubs</h1>
      <Loader state={state}>
        {({ clubs }) =>
          clubs.length === 0 ? <Empty>No clubs yet.</Empty> : (
            <div className="grid">
              {clubs.map((c) => {
                const mine = myClubs.find((m) => m.id === c.id);
                return (
                  <div className="card" key={c.id}>
                    <h3><Link to={`/clubs/${c.id}`}>{c.name}</Link> {mine && <span className="badge ready">{mine.role}</span>}</h3>
                    <div className="muted small">{c.description}</div>
                    <div className="small">Reading: {c.currentBook ? <Link to={`/books/${c.currentBook.id}`}>{c.currentBook.title}</Link> : "to be chosen"}</div>
                    <div className="small">Next meeting: {c.nextMeeting ? formatDate(c.nextMeeting.date) : "not scheduled"}</div>
                  </div>
                );
              })}
            </div>
          )
        }
      </Loader>
    </div>
  );
}

// ---------- join / leave ----------
function JoinForm({ clubId, onDone }) {
  const [chapter, setChapter] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [error, setError] = useState("");
  async function join(e) {
    e.preventDefault();
    setError("");
    try {
      const body = { progressVisibility: visibility };
      if (chapter !== "") body.declaredChapter = Number(chapter);
      await api(`/clubs/${clubId}/join`, { method: "POST", body });
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form className="row" onSubmit={join}>
      <div><label htmlFor="jc">Chapter I have reached in the club book (optional)</label><input id="jc" type="number" min="0" value={chapter} onChange={(e) => setChapter(e.target.value)} style={{ width: 100 }} /></div>
      <div><label htmlFor="jv">Progress visible to</label><select id="jv" value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="private">Only me</option><option value="club">Club members</option></select></div>
      <button>Join this club</button>
      <ErrorBox message={error} />
    </form>
  );
}

// ---------- moderator tools (only shown to the moderator of THIS club) ----------
function ModeratorTools({ club, members, onChange }) {
  const [rules, setRules] = useState(club.discussionRules || "");
  const [maxPages, setMaxPages] = useState("");
  const [avoid, setAvoid] = useState("");
  const [meeting, setMeeting] = useState({ meetingDate: "", location: "", readThroughChapter: "" });
  const [removing, setRemoving] = useState({ userId: "", reason: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function run(fn, okText) {
    setMsg("");
    setError("");
    try {
      await fn();
      setMsg(okText);
      onChange();
    } catch (err) {
      setError(err.message);
    }
  }
  const saveRules = (e) => {
    e.preventDefault();
    const body = { discussionRules: rules };
    if (maxPages) body.maxPagesPerDay = Number(maxPages);
    if (avoid.trim()) body.avoidContentTags = avoid.split(",").map((t) => t.trim()).filter(Boolean);
    run(() => api(`/clubs/${club.id}`, { method: "PATCH", body }), "Club settings saved.");
  };
  const addMeeting = (e) => {
    e.preventDefault();
    const body = { meetingDate: new Date(meeting.meetingDate).toISOString() };
    if (meeting.location) body.location = meeting.location;
    if (meeting.readThroughChapter !== "") body.readThroughChapter = Number(meeting.readThroughChapter);
    run(() => api(`/clubs/${club.id}/meetings`, { method: "POST", body }), "Meeting scheduled.");
  };
  const removeMember = (e) => {
    e.preventDefault();
    run(() => api(`/clubs/${club.id}/members/${removing.userId}`, { method: "DELETE", body: { reason: removing.reason } }), "Member removed.");
    setRemoving({ userId: "", reason: "" });
  };

  return (
    <div className="card">
      <h2>Moderator tools</h2>
      <Notice type="ok">{msg}</Notice>
      <ErrorBox message={error} />
      <form onSubmit={saveRules}>
        <div className="field"><label htmlFor="rules">Discussion rules</label><textarea id="rules" value={rules} onChange={(e) => setRules(e.target.value)} /></div>
        <div className="row">
          <div><label htmlFor="mpd">Max pages per day</label><input id="mpd" type="number" min="1" value={maxPages} onChange={(e) => setMaxPages(e.target.value)} placeholder="unchanged" style={{ width: 110 }} /></div>
          <div style={{ flex: "1 1 240px" }}><label htmlFor="avoid">Content the club avoids (comma separated)</label><input id="avoid" type="text" value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder="violence, war" /></div>
          <button>Save settings</button>
        </div>
      </form>
      <h3 style={{ marginTop: "1rem" }}>Schedule a meeting</h3>
      <form className="row" onSubmit={addMeeting}>
        <div><label htmlFor="md">Date and time</label><input id="md" type="datetime-local" required value={meeting.meetingDate} onChange={(e) => setMeeting({ ...meeting, meetingDate: e.target.value })} /></div>
        <div><label htmlFor="ml">Location</label><input id="ml" type="text" value={meeting.location} onChange={(e) => setMeeting({ ...meeting, location: e.target.value })} /></div>
        <div><label htmlFor="mc">Read through chapter</label><input id="mc" type="number" min="0" value={meeting.readThroughChapter} onChange={(e) => setMeeting({ ...meeting, readThroughChapter: e.target.value })} style={{ width: 100 }} /></div>
        <button>Schedule</button>
      </form>
      <h3 style={{ marginTop: "1rem" }}>Remove a member</h3>
      <form className="row" onSubmit={removeMember}>
        <div><label htmlFor="rm">Member</label>
          <select id="rm" required value={removing.userId} onChange={(e) => setRemoving({ ...removing, userId: e.target.value })}>
            <option value="">Choose...</option>
            {members.filter((m) => m.role === "member").map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
          </select></div>
        <div style={{ flex: "1 1 240px" }}><label htmlFor="rr">Reason (kept in the audit log)</label><input id="rr" type="text" required minLength={5} value={removing.reason} onChange={(e) => setRemoving({ ...removing, reason: e.target.value })} /></div>
        <button className="danger">Remove</button>
      </form>
      <p className="small muted">Club reading material (PDF/TXT) is uploaded on the <Link to="/staff/documents">Club documents</Link> page.</p>
    </div>
  );
}

// ---------- one club ----------
export function ClubDetail() {
  const { id } = useParams();
  const { user, myClubs, reloadClubs } = useAuth();
  const state = useFetch(`/clubs/${id}`);
  const mine = myClubs.find((c) => c.id === id);
  const members = useFetch(mine ? `/clubs/${id}/members` : null);
  const [error, setError] = useState("");

  function refreshAll() {
    state.reload();
    members.reload();
    reloadClubs();
  }
  async function leave() {
    setError("");
    try {
      await api(`/clubs/${id}/leave`, { method: "POST" });
      refreshAll();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Loader state={state}>
      {({ club, meetings }) => (
        <div>
          <p><Link to="/clubs">&larr; All clubs</Link></p>
          <div className="card">
            <h1>{club.name}</h1>
            <p>{club.description}</p>
            <p className="small">Currently reading: {club.currentBook ? <Link to={`/books/${club.currentBook.id}`}>{club.currentBook.title}</Link> : "to be chosen"}</p>
            {club.discussionRules && <p className="small"><strong>Rules:</strong> {club.discussionRules}</p>}
            <h3>Upcoming meetings</h3>
            {meetings.length === 0 ? <p className="muted">No meetings scheduled.</p> : (
              <ul>{meetings.map((m) => <li key={m.id}>{formatDate(m.date)} - {m.location}{m.readThroughChapter !== undefined && ` (read through chapter ${m.readThroughChapter})`}</li>)}</ul>
            )}
          </div>
          <ErrorBox message={error} />
          {!user && <Notice type="info"><Link to="/login">Login</Link> to join this club.</Notice>}
          {user && !mine && <div className="card"><h2>Join</h2><JoinForm clubId={id} onDone={refreshAll} /></div>}
          {mine && (
            <>
              <div className="card">
                <div className="between"><h2>Members</h2>{mine.role === "member" && <button className="small secondary" onClick={leave}>Leave club</button>}</div>
                <Loader state={members}>
                  {({ members: list }) => (
                    <table><thead><tr><th>Name</th><th>Role</th><th>Progress (if shared)</th></tr></thead>
                      <tbody>{list.map((m) => <tr key={m.userId}><td>{m.name}</td><td>{m.role}</td><td>{m.progress ? `chapter ${m.progress.chapter}` : "-"}</td></tr>)}</tbody></table>
                  )}
                </Loader>
              </div>
              {mine.role === "moderator" && members.data && <ModeratorTools club={club} members={members.data.members} onChange={refreshAll} />}
              <div className="card">
                <h2>Club assistant</h2>
                <p className="muted small">Answers use the club rules and approved club material, and never go past your reading progress.</p>
                <ChatPanel bookId={club.currentBook?.id} clubId={id} placeholder="e.g. What are the club discussion rules?" />
              </div>
            </>
          )}
        </div>
      )}
    </Loader>
  );
}
