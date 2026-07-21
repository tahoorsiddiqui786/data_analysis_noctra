import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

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
  { to: "/settings", label: "Settings", icon: "/brand/nav-icons/settings.png" },
];

const TITLES = {
  "/playground": "Overview",
  "/datasource": "Data Sources",
  "/aggregation": "Explore",
  "/build-visualization": "Visual Studio",
  "/ai-builder": "AI Analyst",
  "/models": "Models",
  "/reports": "Reports",
  "/settings": "Settings",
};

const SIDEBAR_DEFAULT_W = 236;
const SIDEBAR_MIN_W = 200;
const SIDEBAR_MAX_W = 340;
const clampSidebarW = (w) => Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, w));

export default function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [commandOpen, setCommandOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "dark");
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(localStorage.getItem("noctra-sidebar-w"));
    return saved ? clampSidebarW(saved) : SIDEBAR_DEFAULT_W;
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("noctra-sidebar-collapsed") === "1");
  const resizing = useRef(false);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("noctra-theme", next);
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("noctra-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((current) => !current);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
      if (event.key === "Escape") { setCommandOpen(false); setProfileOpen(false); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onClick = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [profileOpen]);

  useEffect(() => { setProfileOpen(false); }, [location.pathname]);

  const startSidebarResize = (event) => {
    event.preventDefault();
    resizing.current = true;
    document.body.classList.add("noctra-resizing-x");
  };

  useEffect(() => {
    const onMove = (event) => {
      if (!resizing.current) return;
      setSidebarWidth(clampSidebarW(event.clientX));
    };
    const onUp = () => {
      if (!resizing.current) return;
      resizing.current = false;
      document.body.classList.remove("noctra-resizing-x");
      setSidebarWidth((w) => {
        localStorage.setItem("noctra-sidebar-w", String(w));
        return w;
      });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const resetSidebarWidth = (event) => {
    event.preventDefault();
    setSidebarWidth(SIDEBAR_DEFAULT_W);
    localStorage.setItem("noctra-sidebar-w", String(SIDEBAR_DEFAULT_W));
  };

  const goSettings = () => { setProfileOpen(false); navigate("/settings"); };
  const signOut = () => { setProfileOpen(false); navigate("/login"); };

  return (
    <div className={`noctra-app${sidebarCollapsed ? " sidebar-collapsed" : ""}`} style={{ "--sidebar-w": `${sidebarWidth}px` }}>
      <aside className="noctra-sidebar">
        {!sidebarCollapsed && (
          <div
            className="noctra-sidebar-resize"
            onMouseDown={startSidebarResize}
            onDoubleClick={resetSidebarWidth}
            title={`Drag to resize (${SIDEBAR_MIN_W}–${SIDEBAR_MAX_W}px) · double-click to reset`}
          />
        )}
        <div className="noctra-brand-row">
          <NavLink to="/playground" className="noctra-brand" aria-label="NOCTRA overview">
            <span className="noctra-brand-mark"><img src="/brand/noctra-icon.png" alt="NOCTRA logo" /></span>
            <span>NOCTRA</span>
          </NavLink>
          <button
            type="button"
            className="noctra-sidebar-toggle"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={`${sidebarCollapsed ? "Expand" : "Collapse"} sidebar (⌘B)`}
          >
            {sidebarCollapsed ? "»" : "«"}
          </button>
        </div>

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
          <div className="noctra-profile-wrap" ref={profileRef}>
            <button className="noctra-profile" type="button" onClick={() => setProfileOpen((v) => !v)} aria-expanded={profileOpen} aria-haspopup="true">
              <span className="noctra-avatar noctra-avatar-small">AS</span><span>Admin Singh</span><em>•••</em>
            </button>
            {profileOpen && (
              <div className="noctra-profile-menu" role="menu">
                <div className="noctra-profile-menu-head">
                  <span className="noctra-avatar noctra-avatar-small">AS</span>
                  <div><b>Admin Singh</b><small>admin@atlasstudio.io</small></div>
                </div>
                <div className="noctra-profile-menu-items">
                  <button role="menuitem" onClick={goSettings}><i>◍</i>View profile</button>
                  <button role="menuitem" onClick={goSettings}><i><img src="/brand/nav-icons/settings.png" alt="" /></i>Settings</button>
                  <button role="menuitem" onClick={toggleTheme}><i>{theme === "dark" ? "☀" : "☾"}</i>{theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}</button>
                  <button role="menuitem" onClick={() => setCommandOpen(true)}><i>⌘</i>Command palette<kbd>⌘K</kbd></button>
                  <button role="menuitem"><i>?</i>Help &amp; docs</button>
                </div>
                <div className="noctra-profile-menu-foot">
                  <button role="menuitem" className="noctra-profile-signout" onClick={signOut}><i>⏻</i>Sign out</button>
                </div>
              </div>
            )}
          </div>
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
