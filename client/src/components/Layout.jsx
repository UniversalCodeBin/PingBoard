import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.jsx";
import { useTheme } from "../hooks/useTheme.js";
import Logo from "./Logo.jsx";

const LINKS = [
  { to: "/", label: "Overview", end: true, icon: "M3 12h4l2-6 4 12 2-6h6" },
  { to: "/monitors", label: "Monitors", icon: "M4 5h16v10H4zM9 19h6M12 15v4" },
  { to: "/incidents", label: "Incidents", icon: "M12 4 21 19H3zM12 10v4M12 17v.5" },
  { to: "/projects", label: "QA projects", icon: "M9 3h6v4H9zM6 5H4v16h16V5h-2M8 13l2.5 2.5L16 10" },
  { to: "/activity", label: "Activity", icon: "M4 6h16M4 12h16M4 18h10" },
  { to: "/status-page", label: "Status page", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" },
];

function NavIcon({ d }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Layout() {
  const { user, signOut } = useAuth();
  const { theme, toggle } = useTheme();

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="rail">
        <NavLink to="/" className="brand" aria-label="PingBoard overview">
          <Logo />
          <span>PingBoard</span>
        </NavLink>
        <nav aria-label="Main">
          <ul className="nav">
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end={link.end} className="nav-link">
                  <NavIcon d={link.icon} />
                  <span>{link.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="rail-foot">
          <button
            type="button"
            className="btn btn-quiet theme-toggle"
            onClick={toggle}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            <NavIcon d={theme === "dark" ? "M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" : "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"} />
            <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
          </button>
          <p className="rail-user" title={user?.email}>
            {user?.email}
          </p>
          <button type="button" className="btn btn-quiet" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>
      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
