import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { Spinner, Notice } from "./Status.jsx";

// Wrap a page in <RequireAuth> to make it login-only.
//   <RequireAuth roles={["bookseller"]}>  -> only that role
// NOTE: this only HIDES pages. The real protection is on the server (hiding is not security).
export function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="container"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="container">
        <Notice type="error">You are not allowed to see this page.</Notice>
      </div>
    );
  }
  return children;
}
