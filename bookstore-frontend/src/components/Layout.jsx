import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { Spinner } from "./Status.jsx";

// the top bar. The links change with the role of the logged-in user.
export function Layout() {
  const { user, myClubs, loading, logout } = useAuth();
  const navigate = useNavigate();
  const isModerator = myClubs.some((c) => c.role === "moderator");

  async function onLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <>
      <nav className="nav">
        <NavLink to="/" className="brand">Page Turner Books</NavLink>
        <NavLink to="/" end>Catalog</NavLink>
        <NavLink to="/clubs">Clubs</NavLink>
        {user && <NavLink to="/assistant">Assistant</NavLink>}
        {user && <NavLink to="/reservations">My reservations</NavLink>}
        {user && <NavLink to="/lists">Reading lists</NavLink>}

        {user?.role === "bookseller" && (
          <>
            <span className="group-label">Staff</span>
            <NavLink to="/staff/books">Books &amp; stock</NavLink>
            <NavLink to="/staff/holds">Holds</NavLink>
            <NavLink to="/staff/pickup">Pickup windows</NavLink>
            <NavLink to="/staff/documents">Documents</NavLink>
          </>
        )}
        {isModerator && user?.role !== "bookseller" && <NavLink to="/staff/documents">Club documents</NavLink>}
        {user?.role === "admin" && (
          <>
            <span className="group-label">Admin</span>
            <NavLink to="/admin/users">Users</NavLink>
            <NavLink to="/admin/invitations">Invitations</NavLink>
            <NavLink to="/admin/audit">Audit log</NavLink>
          </>
        )}

        <span className="spacer" />
        {user ? (
          <>
            <NavLink to="/dashboard" className="who">{user.name} ({user.role}{isModerator ? " + moderator" : ""})</NavLink>
            <NavLink to="/account">Account</NavLink>
            <a href="#logout" onClick={(e) => { e.preventDefault(); onLogout(); }}>Logout</a>
          </>
        ) : (
          <>
            <NavLink to="/login">Login</NavLink>
            <NavLink to="/register">Register</NavLink>
          </>
        )}
      </nav>
      <div className="container">
        {/* wait until we know if someone is logged in, so pages never flash the logged-out view */}
        {loading ? <Spinner /> : <Outlet />}
      </div>
    </>
  );
}
