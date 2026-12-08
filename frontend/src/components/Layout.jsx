import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Layout() {
  const { user, logout } = useAuth();
  const initials = user?.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U";
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">₹</span><span className="brand-name">SpendSense</span></div>
        <nav>
          <NavLink to="/" end><span className="nav-icon">⌂</span>Overview</NavLink>
          <NavLink to="/transactions"><span className="nav-icon">↕</span>Transactions</NavLink>
          <NavLink to="/budgets"><span className="nav-icon">◎</span>Budgets</NavLink>
          <NavLink to="/import"><span className="nav-icon">⇧</span>Import message</NavLink>
          <NavLink to="/reports"><span className="nav-icon">▥</span>Reports</NavLink>
        </nav>
        <div className="user-panel">
          <span className="avatar">{initials}</span>
          <span className="user-identity"><strong>{user?.name}</strong><span>{user?.email}</span></span>
          <button className="logout-button" onClick={logout} aria-label="Log out" title="Log out">↗</button>
        </div>
      </aside>
      <main className="main-content">
        <div className="mobile-brand"><span className="brand-mark">₹</span><strong>SpendSense</strong><button onClick={logout}>Log out</button></div>
        <Outlet />
      </main>
    </div>
  );
}
