import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

const TABS = [
  { id: "profile", label: "Profile", icon: "◍" },
  { id: "workspace", label: "Workspace", icon: "◫" },
  { id: "appearance", label: "Appearance", icon: "◐" },
  { id: "notifications", label: "Notifications", icon: "◔" },
  { id: "security", label: "Security", icon: "⛨" },
  { id: "api", label: "API & Integrations", icon: "⌁" },
  { id: "billing", label: "Billing & Plan", icon: "◈" },
  { id: "danger", label: "Danger Zone", icon: "▲" },
];

const MEMBERS = [
  { name: "Admin Singh", email: "admin@atlasstudio.io", role: "Owner", color: "#7868FF" },
  { name: "Rhea Nair", email: "rhea@atlasstudio.io", role: "Editor", color: "#4DE8FF" },
  { name: "Jonah Kim", email: "jonah@atlasstudio.io", role: "Editor", color: "#56F0B5" },
  { name: "Priya Desai", email: "priya@atlasstudio.io", role: "Viewer", color: "#FFC96B" },
];

const SESSIONS = [
  { device: "Chrome · Windows", location: "Mumbai, IN", active: true, last: "Active now" },
  { device: "Safari · iPhone 16", location: "Mumbai, IN", active: false, last: "3h ago" },
  { device: "Chrome · macOS", location: "Bengaluru, IN", active: false, last: "2 days ago" },
];

const INTEGRATIONS = [
  { name: "Slack", desc: "Send insight alerts to a channel", connected: true, tone: "mint" },
  { name: "Snowflake", desc: "Sync warehouse datasets nightly", connected: true, tone: "cyan" },
  { name: "Zapier", desc: "Trigger workflows from AI insights", connected: false, tone: "violet" },
  { name: "Webhook", desc: "Post report exports to a custom URL", connected: false, tone: "gold" },
];

function Toggle({ checked, onChange, label }) {
  return (
    <label className="noctra-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="noctra-toggle-track"><span className="noctra-toggle-thumb" /></span>
      {label && <span className="noctra-toggle-label">{label}</span>}
    </label>
  );
}

function Row({ title, desc, children }) {
  return (
    <div className="noctra-settings-row">
      <div><b>{title}</b>{desc && <small>{desc}</small>}</div>
      <div className="noctra-settings-row-control">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("profile");
  const [saved, setSaved] = useState(false);
  const [name, setName] = useState("Admin Singh");
  const [email, setEmail] = useState("admin@atlasstudio.io");
  const [role, setRole] = useState("Owner");
  const [timezone, setTimezone] = useState("Asia/Kolkata (GMT+5:30)");
  const [notifs, setNotifs] = useState({ digest: true, insights: true, product: false, security: true, comments: true });
  const [twoFA, setTwoFA] = useState(true);
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const apiKey = "noc_live_9f1c7a2e4b6d8f0a3c5e7b9d1f2a4c6e";

  const save = () => {
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };

  return (
    <div className="noctra-settings">
      <div className="noctra-settings-head">
        <div>
          <span className="noctra-eyebrow"><i /> ACCOUNT &amp; WORKSPACE</span>
          <h1>Settings</h1>
          <p>Manage your profile, workspace, security, and integrations in one place.</p>
        </div>
        {saved && <span className="noctra-badge-mint noctra-settings-saved">✓ Changes saved</span>}
      </div>

      <div className="noctra-settings-body">
        <aside className="noctra-settings-tabs">
          {TABS.map((t) => (
            <button key={t.id} className={`noctra-settings-tab ${tab === t.id ? "active" : ""} ${t.id === "danger" ? "danger" : ""}`} onClick={() => setTab(t.id)}>
              <i>{t.icon}</i>{t.label}
            </button>
          ))}
        </aside>

        <section className="noctra-settings-panel noctra-panel">
          {tab === "profile" && (
            <>
              <div className="noctra-panel-title"><div><span>PROFILE</span><h2>Personal information</h2></div></div>
              <div className="noctra-settings-profile-head">
                <span className="noctra-avatar noctra-settings-avatar">AS</span>
                <div>
                  <button className="noctra-ghost-cta">Upload photo</button>
                  <small>PNG or JPG, at least 256×256px</small>
                </div>
              </div>
              <div className="noctra-settings-grid">
                <label className="noctra-config-field"><span>Full name</span><input className="noctra-settings-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label className="noctra-config-field"><span>Email address</span><input className="noctra-settings-input" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                <label className="noctra-config-field"><span>Role</span>
                  <select className="noctra-settings-input" value={role} onChange={(e) => setRole(e.target.value)}>
                    <option>Owner</option><option>Admin</option><option>Editor</option><option>Viewer</option>
                  </select>
                </label>
                <label className="noctra-config-field"><span>Timezone</span>
                  <select className="noctra-settings-input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                    <option>Asia/Kolkata (GMT+5:30)</option><option>UTC</option><option>America/New_York (GMT-4)</option><option>Europe/London (GMT+1)</option>
                  </select>
                </label>
              </div>
              <div className="noctra-settings-actions"><button className="noctra-primary-cta" onClick={save}>Save changes <span>→</span></button></div>
            </>
          )}

          {tab === "workspace" && (
            <>
              <div className="noctra-panel-title"><div><span>WORKSPACE</span><h2>Atlas Studio</h2></div><span className="noctra-badge-mint">Pro plan</span></div>
              <div className="noctra-settings-grid">
                <label className="noctra-config-field"><span>Workspace name</span><input className="noctra-settings-input" defaultValue="Atlas Studio" /></label>
                <label className="noctra-config-field"><span>Workspace URL</span><input className="noctra-settings-input" defaultValue="atlasstudio.noctra.app" /></label>
              </div>
              <div className="noctra-settings-subhead"><h3>Members</h3><button className="noctra-ghost-cta">+ Invite member</button></div>
              <div className="noctra-member-list">
                {MEMBERS.map((m) => (
                  <div key={m.email} className="noctra-member-row">
                    <span className="noctra-avatar noctra-member-avatar" style={{ background: `linear-gradient(135deg, ${m.color}, #7868FF)` }}>{m.name.split(" ").map((s) => s[0]).join("")}</span>
                    <div><b>{m.name}</b><small>{m.email}</small></div>
                    <select className="noctra-settings-input noctra-member-role" defaultValue={m.role}><option>Owner</option><option>Admin</option><option>Editor</option><option>Viewer</option></select>
                    <button className="noctra-icon-btn" title="Remove member">✕</button>
                  </div>
                ))}
              </div>
              <div className="noctra-settings-actions"><button className="noctra-primary-cta" onClick={save}>Save changes <span>→</span></button></div>
            </>
          )}

          {tab === "appearance" && (
            <>
              <div className="noctra-panel-title"><div><span>APPEARANCE</span><h2>Theme &amp; display</h2></div></div>
              <Row title="Theme" desc="NOCTRA defaults to dark. Switch anytime from the top bar.">
                <div className="noctra-theme-swatches">
                  <button className="noctra-swatch dark active"><span /><small>Dark</small></button>
                  <button className="noctra-swatch light"><span /><small>Light</small></button>
                </div>
              </Row>
              <Row title="Accent glow" desc="Primary gradient used across charts and highlights.">
                <div className="noctra-accent-dots"><i style={{ background: "#7868FF" }} /><i style={{ background: "#B185FF" }} /><i style={{ background: "#4DE8FF" }} /><i style={{ background: "#56F0B5" }} /><i style={{ background: "#FF7A90" }} /></div>
              </Row>
              <Row title="Reduce motion" desc="Minimize animations and ambient background effects.">
                <Toggle checked={false} onChange={() => {}} />
              </Row>
              <Row title="Compact density" desc="Tighter spacing across tables and panels.">
                <Toggle checked={false} onChange={() => {}} />
              </Row>
            </>
          )}

          {tab === "notifications" && (
            <>
              <div className="noctra-panel-title"><div><span>NOTIFICATIONS</span><h2>What you hear about</h2></div></div>
              <Row title="Weekly digest" desc="A summary of key metrics every Monday morning."><Toggle checked={notifs.digest} onChange={(v) => setNotifs((n) => ({ ...n, digest: v }))} /></Row>
              <Row title="AI insight alerts" desc="Get notified when the AI Analyst finds something notable."><Toggle checked={notifs.insights} onChange={(v) => setNotifs((n) => ({ ...n, insights: v }))} /></Row>
              <Row title="Comments & mentions" desc="When someone mentions you on a report or chart."><Toggle checked={notifs.comments} onChange={(v) => setNotifs((n) => ({ ...n, comments: v }))} /></Row>
              <Row title="Product updates" desc="New features and changes to NOCTRA."><Toggle checked={notifs.product} onChange={(v) => setNotifs((n) => ({ ...n, product: v }))} /></Row>
              <Row title="Security alerts" desc="Sign-ins from new devices or locations."><Toggle checked={notifs.security} onChange={(v) => setNotifs((n) => ({ ...n, security: v }))} /></Row>
              <div className="noctra-settings-actions"><button className="noctra-primary-cta" onClick={save}>Save preferences <span>→</span></button></div>
            </>
          )}

          {tab === "security" && (
            <>
              <div className="noctra-panel-title"><div><span>SECURITY</span><h2>Password &amp; access</h2></div></div>
              <div className="noctra-settings-grid">
                <label className="noctra-config-field"><span>Current password</span><input type="password" className="noctra-settings-input" placeholder="••••••••" /></label>
                <label className="noctra-config-field"><span>New password</span><input type="password" className="noctra-settings-input" placeholder="••••••••" /></label>
              </div>
              <div className="noctra-settings-actions"><button className="noctra-ghost-cta">Update password</button></div>
              <hr className="noctra-studio-rule" />
              <Row title="Two-factor authentication" desc="Require an authenticator code at sign-in."><Toggle checked={twoFA} onChange={setTwoFA} /></Row>
              <div className="noctra-settings-subhead"><h3>Active sessions</h3></div>
              <div className="noctra-session-list">
                {SESSIONS.map((s) => (
                  <div key={s.device} className="noctra-session-row">
                    <span className={`q-dot-lg ${s.active ? "on" : ""}`} />
                    <div><b>{s.device}</b><small>{s.location} · {s.last}</small></div>
                    {!s.active && <button className="noctra-ghost-cta noctra-session-revoke">Revoke</button>}
                    {s.active && <span className="noctra-badge-mint">This device</span>}
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "api" && (
            <>
              <div className="noctra-panel-title"><div><span>API</span><h2>API key</h2></div></div>
              <div className="noctra-api-key-row">
                <code className="noctra-api-key">{apiKeyVisible ? apiKey : "noc_live_" + "•".repeat(32)}</code>
                <button className="noctra-icon-btn" onClick={() => setApiKeyVisible((v) => !v)} title={apiKeyVisible ? "Hide" : "Reveal"}>{apiKeyVisible ? "◔" : "◍"}</button>
                <button className="noctra-icon-btn" title="Copy">⧉</button>
                <button className="noctra-ghost-cta">Regenerate</button>
              </div>
              <div className="noctra-settings-subhead"><h3>Connected integrations</h3></div>
              <div className="noctra-integration-list">
                {INTEGRATIONS.map((it) => (
                  <div key={it.name} className={`noctra-integration-row ${it.tone}`}>
                    <span className="noctra-integration-dot" />
                    <div><b>{it.name}</b><small>{it.desc}</small></div>
                    <button className={it.connected ? "noctra-ghost-cta" : "noctra-primary-cta noctra-integration-connect"}>{it.connected ? "Disconnect" : "Connect"}</button>
                  </div>
                ))}
              </div>
              <div className="noctra-settings-subhead"><h3>Data sources</h3></div>
              <p className="noctra-settings-hint">Manage connected databases and files from the Data Sources workspace.</p>
              <button className="noctra-ghost-cta" onClick={() => navigate("/datasource")}>Open Data Sources →</button>
            </>
          )}

          {tab === "billing" && (
            <>
              <div className="noctra-panel-title"><div><span>BILLING</span><h2>Plan &amp; usage</h2></div></div>
              <div className="noctra-plan-card">
                <div><span className="noctra-eyebrow"><i /> CURRENT PLAN</span><h3>NOCTRA Pro</h3><small>$89/month · renews Aug 21, 2026</small></div>
                <button className="noctra-primary-cta">Upgrade plan <span>→</span></button>
              </div>
              <div className="noctra-usage-grid">
                <div className="noctra-usage-item"><span>AI queries</span><div className="noctra-usage-bar"><i style={{ width: "62%" }} /></div><small>3,100 / 5,000</small></div>
                <div className="noctra-usage-item"><span>Connected datasets</span><div className="noctra-usage-bar"><i style={{ width: "40%" }} /></div><small>4 / 10</small></div>
                <div className="noctra-usage-item"><span>Seats</span><div className="noctra-usage-bar"><i style={{ width: "80%" }} /></div><small>4 / 5</small></div>
                <div className="noctra-usage-item"><span>Storage</span><div className="noctra-usage-bar"><i style={{ width: "23%" }} /></div><small>2.3 / 10 GB</small></div>
              </div>
              <div className="noctra-settings-subhead"><h3>Invoices</h3></div>
              <div className="noctra-invoice-list">
                {["Jul 2026", "Jun 2026", "May 2026"].map((m) => (
                  <div key={m} className="noctra-invoice-row"><span>{m}</span><span className="mono">$89.00</span><span className="noctra-badge-mint">Paid</span><button className="noctra-icon-btn" title="Download">⭳</button></div>
                ))}
              </div>
            </>
          )}

          {tab === "danger" && (
            <>
              <div className="noctra-panel-title"><div><span>DANGER ZONE</span><h2>Irreversible actions</h2></div></div>
              <div className="noctra-danger-row">
                <div><b>Transfer ownership</b><small>Move this workspace to another Owner-role member.</small></div>
                <button className="noctra-ghost-cta">Transfer</button>
              </div>
              <div className="noctra-danger-row">
                <div><b>Leave workspace</b><small>Remove your account from Atlas Studio.</small></div>
                <button className="noctra-ghost-cta">Leave</button>
              </div>
              <div className="noctra-danger-row critical">
                <div><b>Delete workspace</b><small>Permanently delete Atlas Studio and all its data. This cannot be undone.</small></div>
                <div className="noctra-danger-confirm">
                  <input className="noctra-settings-input" placeholder="Type DELETE to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
                  <button className="noctra-danger-cta" disabled={confirmText !== "DELETE"}>Delete workspace</button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
