import { Link } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { useFetch } from "../hooks.js";
import { Loader } from "../components/Status.jsx";

function Stat({ label, value, to }) {
  const body = <><div className="stat">{value}</div><div className="muted">{label}</div></>;
  return <div className="card">{to ? <Link to={to}>{body}</Link> : body}</div>;
}

function ReaderBlock() {
  const reservations = useFetch("/reservations/mine");
  const lists = useFetch("/reading-lists");
  const { myClubs } = useAuth();
  return (
    <>
      <h2>Your reading life</h2>
      <div className="stats">
        <Loader state={reservations}>{(d) => <Stat label="Active holds" value={d.reservations.filter((r) => r.status === "held").length} to="/reservations" />}</Loader>
        <Loader state={lists}>{(d) => <Stat label="Reading lists" value={d.lists.length} to="/lists" />}</Loader>
        <Stat label="Clubs" value={myClubs.length} to="/clubs" />
      </div>
      <p><Link className="btn" to="/">Find a book</Link> <Link className="btn" to="/assistant">Ask the assistant</Link></p>
    </>
  );
}

function BooksellerBlock() {
  const holds = useFetch("/reservations/staff");
  const docs = useFetch("/documents");
  const windows = useFetch("/pickup-windows");
  return (
    <>
      <h2>Shop today</h2>
      <div className="stats">
        <Loader state={holds}>{(d) => <Stat label="Holds waiting for collection" value={d.reservations.length} to="/staff/holds" />}</Loader>
        <Loader state={docs}>{(d) => <Stat label="Failed documents" value={d.documents.filter((x) => x.status === "failed").length} to="/staff/documents" />}</Loader>
        <Loader state={windows}>{(d) => <Stat label="Upcoming pickup windows" value={d.windows.length} to="/staff/pickup" />}</Loader>
      </div>
      <p><Link className="btn" to="/staff/books">Books &amp; stock</Link></p>
    </>
  );
}

function AdminBlock() {
  const invitations = useFetch("/invitations");
  const audit = useFetch("/audit-events");
  return (
    <>
      <h2>Administration</h2>
      <div className="stats">
        <Loader state={invitations}>{(d) => <Stat label="Pending invitations" value={d.invitations.filter((i) => i.status === "pending").length} to="/admin/invitations" />}</Loader>
        <Loader state={audit}>{(d) => <Stat label="Recent audit events" value={d.events.length} to="/admin/audit" />}</Loader>
      </div>
      <p><Link className="btn" to="/admin/users">Manage staff roles</Link></p>
    </>
  );
}

// the dashboard changes with the role
export function Dashboard() {
  const { user, myClubs } = useAuth();
  const moderated = myClubs.filter((c) => c.role === "moderator");
  return (
    <div>
      <h1>Welcome, {user.name}</h1>
      <p className="muted">Role: {user.role}</p>
      {user.role === "bookseller" && <BooksellerBlock />}
      {user.role === "admin" && <AdminBlock />}
      <ReaderBlock />
      {moderated.length > 0 && (
        <>
          <h2>You moderate</h2>
          <ul>{moderated.map((c) => <li key={c.id}><Link to={`/clubs/${c.id}`}>{c.name}</Link></li>)}</ul>
        </>
      )}
    </div>
  );
}
