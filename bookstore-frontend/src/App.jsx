import { Link, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout.jsx";
import { RequireAuth } from "./components/RequireAuth.jsx";
import { Login, Register, VerifyEmail, ForgotPassword, ResetPassword, Account, AcceptInvitation } from "./pages/Auth.jsx";
import { Catalog } from "./pages/Catalog.jsx";
import { BookDetail } from "./pages/BookDetail.jsx";
import { Reservations } from "./pages/Reservations.jsx";
import { ReadingLists } from "./pages/ReadingLists.jsx";
import { Clubs, ClubDetail } from "./pages/Clubs.jsx";
import { Assistant } from "./pages/Assistant.jsx";
import { Dashboard } from "./pages/Dashboard.jsx";
import { StaffBooks } from "./pages/StaffBooks.jsx";
import { StaffHolds } from "./pages/StaffHolds.jsx";
import { PickupWindows } from "./pages/PickupWindows.jsx";
import { Documents } from "./pages/Documents.jsx";
import { AdminUsers, Invitations, AuditLog } from "./pages/Admin.jsx";

function NotFound() {
  return <div className="empty">Page not found. <Link to="/">Go to the catalog</Link></div>;
}

// All the screens and their addresses. RequireAuth hides pages from people who may not use them
// (the real permission check is always done by the server).
export function AppRoutes() {
  const user = (el) => <RequireAuth>{el}</RequireAuth>;
  const seller = (el) => <RequireAuth roles={["bookseller"]}>{el}</RequireAuth>;
  const admin = (el) => <RequireAuth roles={["admin"]}>{el}</RequireAuth>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Catalog />} />
        <Route path="/books/:id" element={<BookDetail />} />
        <Route path="/clubs" element={<Clubs />} />
        <Route path="/clubs/:id" element={<ClubDetail />} />

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route path="/dashboard" element={user(<Dashboard />)} />
        <Route path="/account" element={user(<Account />)} />
        <Route path="/assistant" element={user(<Assistant />)} />
        <Route path="/reservations" element={user(<Reservations />)} />
        <Route path="/lists" element={user(<ReadingLists />)} />
        <Route path="/accept-invitation" element={user(<AcceptInvitation />)} />

        <Route path="/staff/books" element={seller(<StaffBooks />)} />
        <Route path="/staff/holds" element={seller(<StaffHolds />)} />
        <Route path="/staff/pickup" element={seller(<PickupWindows />)} />
        {/* bookseller (policies, excerpts) and club moderators (club material) */}
        <Route path="/staff/documents" element={user(<Documents />)} />

        <Route path="/admin/users" element={admin(<AdminUsers />)} />
        <Route path="/admin/invitations" element={admin(<Invitations />)} />
        <Route path="/admin/audit" element={admin(<AuditLog />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
