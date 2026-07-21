import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/playground", label: "Overview", icon: "/brand/nav-icons/overview.png" },
  { to: "/datasource", label: "Data Sources", icon: "/brand/nav-icons/datasources.png" },
  { to: "/aggregation", label: "Explore", icon: "/brand/nav-icons/explore.png" },
  { to: "/build-visualization", label: "Visual Studio", icon: "/brand/nav-icons/visualstudio.png" },
  { to: "/ai-builder", label: "AI Analyst", icon: "/brand/nav-icons/aianalyst.png" },
];

const MANAGE_ITEMS = [
  { to: "/models", label: "Models", icon: "/brand/nav-icons/models.png" },
  { to: "/reports", label: "Reports", icon: "/brand/nav-icons/reports.png" },
];

const TITLES = {
  "/playground": "Overview",
  "/datasource": "Data Sources",
  "/aggregation": "Explore",
  "/build-visualization": "Visual Studio",
  "/ai-builder": "AI Analyst",
  "/models": "Models",
  "/reports": "Reports",
};

export default function AppShell() {
  const location = useLocation();
  const [commandOpen, setCommandOpen] = useState(false);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "dark");

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("noctra-theme", next);
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((current) => !current);
      }
      if (event.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="noctra-app">
      <aside className="noctra-sidebar">
        <NavLink to="/playground" className="noctra-brand" aria-label="NOCTRA overview">
          <span className="noctra-brand-mark"><img src="/brand/noctra-icon.png" alt="NOCTRA logo" /></span>
          <span>NOCTRA</span>
        </NavLink>

        <button className="noctra-workspace-switcher" type="button">
          <span className="noctra-avatar">A</span>
          <span><b>Atlas Studio</b><small>Personal workspace</small></span>
          <em>⌄</em>
        </button>

        <nav className="noctra-nav" aria-label="Main navigation">
          <span className="noctra-nav-label">WORKSPACE</span>
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} className="noctra-nav-link">
              <span className="noctra-nav-icon"><img src={item.icon} alt="" /></span>{item.label}
            </NavLink>
          ))}
          <span className="noctra-nav-label noctra-nav-label-secondary">MANAGE</span>
          {MANAGE_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} className="noctra-nav-link">
              <span className="noctra-nav-icon"><img src={item.icon} alt="" /></span>{item.label}
            </NavLink>
          ))}
        </nav>

        <div className="noctra-sidebar-footer">
          <button className="noctra-command-button" type="button" onClick={() => setCommandOpen(true)}>
            <span>⌘ Command</span><kbd>⌘ K</kbd>
          </button>
          <button className="noctra-profile" type="button"><span className="noctra-avatar noctra-avatar-small">AS</span><span>Admin Singh</span><em>•••</em></button>
        </div>
      </aside>

      <main className="noctra-main">
        <header className="noctra-topbar">
          <div className="noctra-breadcrumb"><span>Atlas Studio</span><b>/</b><strong>{TITLES[location.pathname] || "Workspace"}</strong></div>
          <button className="noctra-global-search" type="button" onClick={() => setCommandOpen(true)}><span>⌕</span> Search datasets, charts, actions… <kbd>⌘ K</kbd></button>
          <div className="noctra-top-actions"><span className="noctra-sync"><i /> Synced</span><button type="button" className="noctra-theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>{theme === "dark" ? "☀" : "☾"}</button><button type="button" aria-label="Notifications">◌</button><div className="noctra-collaborators"><span>R</span><span>J</span><span>+2</span></div></div>
        </header>
        <div className="noctra-page"><Outlet /></div>
      </main>

      {commandOpen && <div className="noctra-command-overlay" onMouseDown={() => setCommandOpen(false)}><div className="noctra-command-modal" onMouseDown={(event) => event.stopPropagation()}><div className="noctra-command-input"><span>⌕</span><input autoFocus placeholder="Search anything in NOCTRA…" /><kbd>ESC</kbd></div><div className="noctra-command-results"><span>QUICK ACTIONS</span><button type="button">✦ Ask AI Analyst <kbd>⌘ A</kbd></button><button type="button">◌ Connect a data source</button><button type="button">◫ Create visualization</button></div></div></div>}
    </div>
  );
}
