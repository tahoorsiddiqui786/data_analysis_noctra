import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";

const REVENUE = [
  { m: "Jan", rev: 128, target: 120 }, { m: "Feb", rev: 134, target: 126 }, { m: "Mar", rev: 149, target: 132 },
  { m: "Apr", rev: 142, target: 140 }, { m: "May", rev: 168, target: 148 }, { m: "Jun", rev: 199, target: 156 },
  { m: "Jul", rev: 221, target: 168 }, { m: "Aug", rev: 214, target: 176 }, { m: "Sep", rev: 238, target: 184 },
  { m: "Oct", rev: 262, target: 196 }, { m: "Nov", rev: 279, target: 208 }, { m: "Dec", rev: 305, target: 222 },
];

const RETENTION = [
  { w: "W1", na: 100, apac: 100 }, { w: "W2", na: 82, apac: 78 }, { w: "W3", na: 71, apac: 64 },
  { w: "W4", na: 66, apac: 55 }, { w: "W5", na: 61, apac: 49 }, { w: "W6", na: 58, apac: 44 },
  { w: "W7", na: 56, apac: 41 }, { w: "W8", na: 55, apac: 39 },
];

const REGIONS = [
  { name: "North America", value: 41, color: "#7868ff", x: 22, y: 34 },
  { name: "Europe", value: 27, color: "#4de8ff", x: 50, y: 30 },
  { name: "Asia Pacific", value: 22, color: "#56f0b5", x: 78, y: 42 },
  { name: "LATAM", value: 10, color: "#ffc96b", x: 33, y: 66 },
];

const FUNNEL = [
  { stage: "Visited", value: 48230, pct: 100, color: "#7868ff" },
  { stage: "Signed up", value: 21140, pct: 44, color: "#8f6fff" },
  { stage: "Activated", value: 12880, pct: 27, color: "#4de8ff" },
  { stage: "Subscribed", value: 6420, pct: 13, color: "#56f0b5" },
  { stage: "Retained", value: 4110, pct: 9, color: "#ffc96b" },
];

const KPIS = [
  { label: "Total Revenue", value: "$2.44M", delta: "+18.4%", up: true, tone: "cyan", spark: "M1 20 L14 18 L26 19 L38 12 L50 14 L62 7 L75 3" },
  { label: "Active Customers", value: "18,204", delta: "+6.1%", up: true, tone: "violet", spark: "M1 16 L14 14 L26 15 L38 10 L50 12 L62 8 L75 5" },
  { label: "Net Retention", value: "112%", delta: "+3.2pts", up: true, tone: "mint", spark: "M1 18 L14 16 L26 17 L38 13 L50 11 L62 9 L75 6" },
  { label: "Churn Rate", value: "4.8%", delta: "-0.9pts", up: false, tone: "coral", spark: "M1 6 L14 8 L26 7 L38 11 L50 10 L62 14 L75 16" },
];

const INSIGHTS = [
  { icon: "✦", tone: "violet", title: "Revenue momentum accelerating", body: "Grew 18.4% after the May campaign — 2.3× the trailing average.", conf: 94 },
  { icon: "◉", tone: "coral", title: "Churn risk concentrated in LATAM", body: "Week-8 retention 16pts below NA; discount depth correlates (r=0.71).", conf: 88 },
  { icon: "↗", tone: "cyan", title: "Paid Search scaling efficiently", body: "Cost per activation −22% MoM while volume rose 14%.", conf: 81 },
];

const RECS = [
  { title: "Cap LATAM discounts at 20%", impact: "Protects ~$180K ARR", tone: "coral" },
  { title: "Reinvest Paid Search budget", impact: "Est. +1,900 activations", tone: "cyan" },
  { title: "Launch APAC win-back cohort", impact: "Recover ~6% retention", tone: "mint" },
];

function ChartTip({ active, payload, label, suffix = "" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rc-tip">
      <div className="rc-tip-lbl">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="rc-tip-row"><i style={{ background: p.color || p.stroke }} />{p.name}: <b>{typeof p.value === "number" ? p.value.toLocaleString() : p.value}{suffix}</b></div>
      ))}
    </div>
  );
}

const RANGES = ["7D", "30D", "Q2", "YTD", "12M"];

function RevenueChart() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={REVENUE} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="revFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#7868ff" stopOpacity=".4" /><stop offset="1" stopColor="#7868ff" stopOpacity="0" /></linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
        <XAxis dataKey="m" tick={{ fill: "#697294", fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "#697294", fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip content={<ChartTip suffix="K" />} cursor={{ stroke: "rgba(255,255,255,.15)" }} />
        <Area dataKey="rev" name="Revenue" stroke="#7868ff" strokeWidth={2.6} fill="url(#revFill)" />
        <Line dataKey="target" name="Target" stroke="#687493" strokeWidth={1.4} strokeDasharray="4 5" dot={false} type="monotone" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function RetentionChart() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={RETENTION} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
        <XAxis dataKey="w" tick={{ fill: "#697294", fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "#697294", fontSize: 10 }} axisLine={false} tickLine={false} domain={[30, 100]} />
        <Tooltip content={<ChartTip suffix="%" />} cursor={{ stroke: "rgba(255,255,255,.15)" }} />
        <Line dataKey="na" name="North America" stroke="#4de8ff" strokeWidth={2.4} dot={false} type="monotone" />
        <Line dataKey="apac" name="Asia Pacific" stroke="#ff7a90" strokeWidth={2.4} dot={false} type="monotone" />
      </LineChart>
    </ResponsiveContainer>
  );
}

function RegionMap() {
  return (
    <div className="noctra-map">
      <svg viewBox="0 0 100 80" className="noctra-map-grid" preserveAspectRatio="none">
        {[...Array(9)].map((_, i) => <line key={"h" + i} x1="0" x2="100" y1={i * 10} y2={i * 10} />)}
        {[...Array(11)].map((_, i) => <line key={"v" + i} y1="0" y2="80" x1={i * 10} x2={i * 10} />)}
      </svg>
      {REGIONS.map((r) => (
        <div key={r.name} className="noctra-map-node" style={{ left: `${r.x}%`, top: `${r.y}%`, "--c": r.color, "--s": `${18 + r.value}px` }} title={`${r.name} · ${r.value}%`}>
          <span className="noctra-map-pulse" />
          <b>{r.value}%</b>
        </div>
      ))}
      <div className="noctra-map-legend">
        {REGIONS.map((r) => <span key={r.name}><i style={{ background: r.color }} />{r.name}</span>)}
      </div>
    </div>
  );
}

function FunnelChart() {
  return (
    <div className="noctra-funnel">
      {FUNNEL.map((f, i) => (
        <div key={f.stage} className="noctra-funnel-row">
          <div className="noctra-funnel-track">
            <div className="noctra-funnel-fill" style={{ width: `${f.pct}%`, background: `linear-gradient(90deg, ${f.color}, ${f.color}66)`, animationDelay: `${i * 0.08}s` }}>
              <span>{f.value.toLocaleString()}</span>
            </div>
          </div>
          <div className="noctra-funnel-meta"><b>{f.stage}</b><small>{f.pct}%</small></div>
        </div>
      ))}
    </div>
  );
}

export default function ReportsPage() {
  const location = useLocation();
  const state = location.state || {};
  const navigate = useNavigate();
  const [range, setRange] = useState("Q2");
  const [present, setPresent] = useState(false);
  const [slide, setSlide] = useState(0);

  const slides = [
    { title: "Executive Summary", sub: "Q2 2026 · Atlas Studio", render: () => (
      <div className="noctra-present-kpis">{KPIS.map((k) => <div key={k.label} className={`noctra-kpi ${k.tone}`}><span>{k.label}</span><b>{k.value}</b><em className={k.up ? "up" : "down"}>{k.delta}</em></div>)}</div>
    ) },
    { title: "Revenue vs Target", sub: "Trailing 12 months", render: () => <div className="noctra-present-chart"><RevenueChart /></div> },
    { title: "Retention by Region", sub: "8-week cohort curve", render: () => <div className="noctra-present-chart"><RetentionChart /></div> },
    { title: "Conversion Funnel", sub: "Visited → Retained", render: () => <div className="noctra-present-chart"><FunnelChart /></div> },
  ];

  if (present) {
    return createPortal(
      <div className="noctra-present">
        <div className="noctra-present-orb one" /><div className="noctra-present-orb two" />
        <header className="noctra-present-bar">
          <div className="noctra-login-brand"><span className="noctra-brand-mark"><img src="/brand/noctra-icon.png" alt="NOCTRA logo" /></span>NOCTRA</div>
          <span className="noctra-present-count">{slide + 1} / {slides.length}</span>
          <button className="noctra-ghost-cta" onClick={() => setPresent(false)}>Exit ✕</button>
        </header>
        <div className="noctra-present-stage">
          <span className="noctra-eyebrow"><i /> {slides[slide].sub}</span>
          <h1>{slides[slide].title}</h1>
          <div className="noctra-present-body">{slides[slide].render()}</div>
        </div>
        <footer className="noctra-present-nav">
          <button className="noctra-ghost-cta" disabled={slide === 0} onClick={() => setSlide((s) => s - 1)}>← Prev</button>
          <div className="noctra-present-dots">{slides.map((_, i) => <i key={i} className={i === slide ? "on" : ""} onClick={() => setSlide(i)} />)}</div>
          <button className="noctra-primary-cta" disabled={slide === slides.length - 1} onClick={() => setSlide((s) => s + 1)}>Next →</button>
        </footer>
      </div>,
      document.body
    );
  }

  return (
    <div className="noctra-reports">
      <div className="noctra-reports-head">
        <div>
          <span className="noctra-eyebrow"><i /> REPORTS · EXECUTIVE</span>
          <h1>Q2 Executive Review</h1>
          <p>The state of the business at a glance — revenue, retention, and where to act next.</p>
        </div>
        <div className="noctra-reports-actions">
          <div className="noctra-range-filter">{RANGES.map((r) => <button key={r} className={range === r ? "active" : ""} onClick={() => setRange(r)}>{r}</button>)}</div>
          <div className="noctra-collaborators noctra-reports-collab"><span>R</span><span>J</span><span>+3</span></div>
          <button className="noctra-icon-btn" title="Comments">◌</button>
          <button className="noctra-icon-btn" title="Share link">↗</button>
          <button className="noctra-icon-btn" title="Schedule report">◷</button>
          <button className="noctra-icon-btn" title="Export">⭳</button>
          <button className="noctra-primary-cta" onClick={() => { setSlide(0); setPresent(true); }}>Present <span>▷</span></button>
        </div>
      </div>

      {/* KPI row */}
      <div className="noctra-kpi-row">
        {KPIS.map((k) => (
          <div key={k.label} className={`noctra-kpi-card ${k.tone}`}>
            <div className="noctra-kpi-top"><span>{k.label}</span><em className={k.up ? "up" : "down"}>{k.up ? "↗" : "↘"} {k.delta}</em></div>
            <b>{k.value}</b>
            <svg className="noctra-kpi-spark" viewBox="0 0 76 22" preserveAspectRatio="none"><path d={k.spark} /></svg>
          </div>
        ))}
      </div>

      {/* Asymmetrical chart grid */}
      <div className="noctra-report-grid">
        <div className="noctra-panel noctra-report-rev">
          <div className="noctra-panel-title"><div><span>PERFORMANCE</span><h2>Revenue vs. Target</h2></div><span className="noctra-badge-mint">104% of plan</span></div>
          <div className="noctra-chart-h"><RevenueChart /></div>
        </div>

        <div className="noctra-panel noctra-report-region">
          <div className="noctra-panel-title"><div><span>GEOGRAPHY</span><h2>Revenue by region</h2></div></div>
          <RegionMap />
        </div>

        <div className="noctra-panel noctra-report-ret">
          <div className="noctra-panel-title"><div><span>LOYALTY</span><h2>Retention curve</h2></div><span className="noctra-badge-coral">APAC at risk</span></div>
          <div className="noctra-chart-h sm"><RetentionChart /></div>
        </div>

        <div className="noctra-panel noctra-report-funnel">
          <div className="noctra-panel-title"><div><span>CONVERSION</span><h2>Acquisition funnel</h2></div></div>
          <FunnelChart />
        </div>

        <div className="noctra-panel noctra-report-insights">
          <div className="noctra-panel-title"><div><span>INTELLIGENCE</span><h2>Recent AI insights</h2></div><button onClick={() => navigate("/ai-builder", { state })}>Ask AI</button></div>
          <div className="noctra-insight-list">
            {INSIGHTS.map((ins) => (
              <div key={ins.title} className={`noctra-insight-item ${ins.tone}`}>
                <span className="noctra-insight-ico">{ins.icon}</span>
                <div><b>{ins.title}</b><p>{ins.body}</p></div>
                <div className="noctra-insight-conf" title="Confidence"><i style={{ width: `${ins.conf}%` }} /><em>{ins.conf}%</em></div>
              </div>
            ))}
          </div>
        </div>

        <div className="noctra-panel noctra-report-recs">
          <div className="noctra-panel-title"><div><span>NEXT STEPS</span><h2>Recommended actions</h2></div></div>
          <div className="noctra-rec-list">
            {RECS.map((r) => (
              <button key={r.title} className={`noctra-rec-item ${r.tone}`}>
                <span className="noctra-rec-dot" />
                <div><b>{r.title}</b><small>{r.impact}</small></div>
                <i>→</i>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
