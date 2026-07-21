import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Cell,
} from "recharts";

const MODELS = [
  { id: "forecast", icon: "◒", name: "Forecasting", tone: "cyan", detail: "Project a metric forward in time with confidence bands." },
  { id: "classify", icon: "◈", name: "Classification", tone: "violet", detail: "Predict a category — churn, tier, or intent." },
  { id: "regress", icon: "⌁", name: "Regression", tone: "mint", detail: "Estimate a continuous value from many signals." },
  { id: "segment", icon: "◍", name: "Segmentation", tone: "gold", detail: "Group records into natural, meaningful clusters." },
  { id: "anomaly", icon: "◉", name: "Anomaly Detection", tone: "coral", detail: "Surface outliers and unexpected behaviour." },
];

const PIPELINE = ["Data", "Features", "Model", "Validate", "Predict"];

const FEATURES = [
  { name: "Region", on: true }, { name: "Discount rate", on: true }, { name: "Marketing spend", on: true },
  { name: "Channel", on: true }, { name: "Seasonality", on: true }, { name: "Prior revenue", on: true },
  { name: "Support tickets", on: false }, { name: "Account age", on: false },
];

const TRAIN_STEPS = [
  "Reading 48,230 records",
  "Engineering 6 features",
  "Splitting train / validation",
  "Fitting gradient-boosted trees",
  "Cross-validating folds",
  "Calibrating confidence intervals",
  "Scoring hold-out set",
];

// Forecast data — actuals then predicted band
const FORECAST = [
  { m: "Jan", actual: 128 }, { m: "Feb", actual: 134 }, { m: "Mar", actual: 149 },
  { m: "Apr", actual: 142 }, { m: "May", actual: 168 }, { m: "Jun", actual: 199 },
  { m: "Jul", actual: 221 }, { m: "Aug", actual: 214 }, { m: "Sep", actual: 238 },
  { m: "Oct", actual: 262, forecast: 262, lo: 262, hi: 262 },
  { m: "Nov", forecast: 279, lo: 262, hi: 296 },
  { m: "Dec", forecast: 305, lo: 280, hi: 331 },
  { m: "Jan+", forecast: 322, lo: 289, hi: 356 },
  { m: "Feb+", forecast: 338, lo: 297, hi: 380 },
  { m: "Mar+", forecast: 351, lo: 302, hi: 401 },
];

const IMPORTANCE = [
  { name: "Region", v: 0.31, color: "#7868ff" },
  { name: "Discount rate", v: 0.24, color: "#b185ff" },
  { name: "Marketing spend", v: 0.19, color: "#4de8ff" },
  { name: "Seasonality", v: 0.13, color: "#56f0b5" },
  { name: "Channel", v: 0.08, color: "#ffc96b" },
  { name: "Prior revenue", v: 0.05, color: "#ff7a90" },
];

const COMPARE = [
  { name: "Gradient Boosting", score: 94.2, best: true },
  { name: "Random Forest", score: 91.6 },
  { name: "Prophet (seasonal)", score: 89.1 },
  { name: "Linear baseline", score: 78.4 },
];

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rc-tip">
      <div className="rc-tip-lbl">{label}</div>
      {payload.filter((p) => p.value != null).map((p) => (
        <div key={p.dataKey} className="rc-tip-row"><i style={{ background: p.color || p.stroke }} />{p.name}: <b>{typeof p.value === "number" ? p.value.toLocaleString() : p.value}</b></div>
      ))}
    </div>
  );
}

export default function ModelsPage() {
  const location = useLocation();
  const state = location.state || {};
  const navigate = useNavigate();
  const [model, setModel] = useState("forecast");
  const [features, setFeatures] = useState(FEATURES);
  const [horizon, setHorizon] = useState(90);
  const [split, setSplit] = useState(80);
  const [target, setTarget] = useState("Revenue");
  const [phase, setPhase] = useState("setup"); // setup | training | results
  const [progress, setProgress] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [liveMetric, setLiveMetric] = useState(0);
  const timer = useRef(null);

  const activeModel = MODELS.find((m) => m.id === model);
  const featureCount = features.filter((f) => f.on).length;
  const stageIndex = phase === "results" ? 4 : phase === "training" ? 2 : 1;

  const toggleFeature = (name) =>
    setFeatures((fs) => fs.map((f) => (f.name === name ? { ...f, on: !f.on } : f)));

  const runTraining = () => {
    setPhase("training");
    setProgress(0);
    setStepIdx(0);
    setLiveMetric(0);
    const start = Date.now();
    const total = 3200;
    timer.current = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / total);
      setProgress(Math.round(t * 100));
      setStepIdx(Math.min(TRAIN_STEPS.length - 1, Math.floor(t * TRAIN_STEPS.length)));
      setLiveMetric(+(78 + t * 16.2).toFixed(1));
      if (t >= 1) {
        clearInterval(timer.current);
        setTimeout(() => setPhase("results"), 350);
      }
    }, 60);
  };

  useEffect(() => () => clearInterval(timer.current), []);

  const reset = () => { setPhase("setup"); clearInterval(timer.current); };

  return (
    <div className="noctra-models">
      <div className="noctra-models-head">
        <div>
          <span className="noctra-eyebrow"><i /> MODELS · MACHINE LEARNING</span>
          <h1>Teach your data to predict.</h1>
          <p>Compose a model, watch it learn, and turn signal into forward-looking decisions — no notebooks required.</p>
        </div>
        <div className="noctra-models-pipeline">
          {PIPELINE.map((s, i) => (
            <React.Fragment key={s}>
              <div className={`noctra-pipe-step ${i < stageIndex ? "done" : ""} ${i === stageIndex ? "active" : ""}`}>
                <span className="noctra-pipe-dot">{i < stageIndex ? "✓" : i + 1}</span>{s}
              </div>
              {i < PIPELINE.length - 1 && <span className={`noctra-pipe-line ${i < stageIndex ? "done" : ""}`} />}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Model selection */}
      <section className="noctra-models-section">
        <div className="noctra-section-heading"><div><span>1 · CHOOSE A MODEL</span><h2>What should NOCTRA learn?</h2></div></div>
        <div className="noctra-model-grid">
          {MODELS.map((m) => (
            <button key={m.id} className={`noctra-model-card ${m.tone} ${model === m.id ? "selected" : ""}`} onClick={() => { setModel(m.id); if (phase !== "setup") reset(); }}>
              <span className="noctra-model-icon">{m.icon}</span>
              <b>{m.name}</b>
              <small>{m.detail}</small>
              {model === m.id && <i className="noctra-model-check">✓</i>}
            </button>
          ))}
        </div>
      </section>

      <div className="noctra-models-body">
        {/* Config column */}
        <aside className="noctra-model-config noctra-panel">
          <div className="noctra-panel-title"><div><span>2 · CONFIGURE</span><h2>Setup</h2></div></div>

          <label className="noctra-config-field"><span>Target field</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option>Revenue</option><option>Churn probability</option><option>Units sold</option><option>Retention rate</option>
            </select>
          </label>

          <div className="noctra-config-field">
            <span>Features · {featureCount} active</span>
            <div className="noctra-feature-list">
              {features.map((f) => (
                <button key={f.name} type="button" className={`noctra-feature-pill ${f.on ? "on" : ""}`} onClick={() => toggleFeature(f.name)}>
                  <i>{f.on ? "✓" : "+"}</i>{f.name}
                </button>
              ))}
            </div>
          </div>

          <label className="noctra-config-field"><span>Forecast horizon · {horizon} days</span>
            <input type="range" min="30" max="180" step="30" value={horizon} onChange={(e) => setHorizon(+e.target.value)} className="noctra-range" />
          </label>

          <label className="noctra-config-field"><span>Validation split · {split}% train</span>
            <input type="range" min="60" max="90" step="5" value={split} onChange={(e) => setSplit(+e.target.value)} className="noctra-range" />
          </label>

          <div className="noctra-config-field"><span>Model settings</span>
            <div className="noctra-config-tags">
              <span>GBM · depth 6</span><span>lr 0.05</span><span>400 trees</span>
            </div>
          </div>

          <button className="noctra-primary-cta noctra-train-btn" onClick={runTraining} disabled={phase === "training"}>
            {phase === "training" ? "Training…" : phase === "results" ? "Retrain model" : "Train model"} <span>{phase === "training" ? "◍" : "→"}</span>
          </button>
        </aside>

        {/* Main stage */}
        <section className="noctra-model-stage">
          {phase === "setup" && (
            <div className="noctra-model-empty noctra-panel">
              <div className="noctra-model-empty-orbit"><span /><span /><span /><b>{activeModel.icon}</b></div>
              <h3>{activeModel.name} ready to train</h3>
              <p>Using <b>{featureCount} features</b> to predict <b>{target}</b> over the next <b>{horizon} days</b>. Press <b>Train model</b> to begin.</p>
            </div>
          )}

          {phase === "training" && (
            <div className="noctra-model-training noctra-panel">
              <div className="noctra-training-top">
                <div><span className="noctra-eyebrow"><i /> TRAINING IN PROGRESS</span><h3>{TRAIN_STEPS[stepIdx]}…</h3></div>
                <div className="noctra-live-metric"><span>VALIDATION SCORE</span><b>{liveMetric}<em>%</em></b></div>
              </div>
              <div className="noctra-train-graph">
                <svg viewBox="0 0 600 160" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="trainStroke" x1="0" x2="1"><stop stopColor="#7868ff" /><stop offset="1" stopColor="#4de8ff" /></linearGradient>
                    <linearGradient id="trainFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#7868ff" stopOpacity=".3" /><stop offset="1" stopColor="#7868ff" stopOpacity="0" /></linearGradient>
                  </defs>
                  <path d="M0 140 C60 130 90 120 140 96 S220 70 280 74 S360 48 420 40 S500 24 600 14 V160 H0Z" fill="url(#trainFill)" style={{ clipPath: `inset(0 ${100 - progress}% 0 0)` }} />
                  <path d="M0 140 C60 130 90 120 140 96 S220 70 280 74 S360 48 420 40 S500 24 600 14" fill="none" stroke="url(#trainStroke)" strokeWidth="3" strokeDasharray="1200" strokeDashoffset={1200 - progress * 12} />
                </svg>
                <div className="noctra-train-scan" style={{ left: `${progress}%` }} />
              </div>
              <div className="noctra-train-steps">
                {TRAIN_STEPS.map((s, i) => (
                  <div key={s} className={`noctra-train-step ${i < stepIdx ? "done" : ""} ${i === stepIdx ? "now" : ""}`}>
                    <i>{i < stepIdx ? "✓" : i === stepIdx ? "◍" : "○"}</i>{s}
                  </div>
                ))}
              </div>
              <div className="noctra-train-bar"><span style={{ width: `${progress}%` }} /></div>
            </div>
          )}

          {phase === "results" && (
            <div className="noctra-model-results">
              <div className="noctra-result-scores">
                {[["Model score", "94.2", "%", "mint", "R² on hold-out set"], ["Confidence", "91", "%", "cyan", "Avg. interval coverage"], ["MAPE", "6.4", "%", "violet", "Mean abs. % error"], ["Horizon", "90", "d", "gold", "Days projected"]].map(([l, v, u, tone, sub]) => (
                  <div key={l} className={`noctra-result-score ${tone}`}>
                    <span>{l}</span><b>{v}<em>{u}</em></b><small>{sub}</small>
                  </div>
                ))}
              </div>

              <div className="noctra-panel noctra-result-forecast">
                <div className="noctra-panel-title"><div><span>PREDICTION</span><h2>Revenue forecast · next {horizon} days</h2></div><span className="noctra-badge-mint">✓ Deployed-ready</span></div>
                <div className="noctra-chart-h">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={FORECAST} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="bandFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#7868ff" stopOpacity=".22" /><stop offset="1" stopColor="#7868ff" stopOpacity="0" /></linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
                      <XAxis dataKey="m" tick={{ fill: "#697294", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#697294", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTip />} cursor={{ stroke: "rgba(255,255,255,.15)" }} />
                      <Area dataKey="hi" stroke="none" fill="url(#bandFill)" name="Upper" />
                      <Area dataKey="lo" stroke="none" fill="#0e1220" fillOpacity={1} name="Lower" />
                      <Line dataKey="actual" stroke="#4de8ff" strokeWidth={2.5} dot={false} name="Actual" />
                      <Line dataKey="forecast" stroke="#b185ff" strokeWidth={2.5} strokeDasharray="5 5" dot={false} name="Forecast" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="noctra-result-lower">
                <div className="noctra-panel">
                  <div className="noctra-panel-title"><div><span>EXPLAINABILITY</span><h2>Feature importance</h2></div></div>
                  <div className="noctra-chart-h sm">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={IMPORTANCE} layout="vertical" margin={{ top: 4, right: 12, left: 24, bottom: 4 }}>
                        <XAxis type="number" hide domain={[0, 0.35]} />
                        <YAxis type="category" dataKey="name" tick={{ fill: "#a7b0d0", fontSize: 11 }} axisLine={false} tickLine={false} width={92} />
                        <Tooltip content={<ChartTip />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
                        <Bar dataKey="v" radius={[0, 6, 6, 0]} barSize={13} name="Importance">
                          {IMPORTANCE.map((d) => <Cell key={d.name} fill={d.color} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="noctra-panel">
                  <div className="noctra-panel-title"><div><span>BENCHMARK</span><h2>Model comparison</h2></div></div>
                  <div className="noctra-compare">
                    {COMPARE.map((c) => (
                      <div key={c.name} className={`noctra-compare-row ${c.best ? "best" : ""}`}>
                        <span className="noctra-compare-name">{c.name}{c.best && <em>Best</em>}</span>
                        <div className="noctra-compare-bar"><i style={{ width: `${c.score}%` }} /></div>
                        <b>{c.score}</b>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="noctra-panel noctra-result-explain">
                <span className="noctra-ai-star small">✦</span>
                <div>
                  <b>In plain language</b>
                  <p>Revenue is most influenced by <strong>region, discount rate, and marketing spend</strong>. The model projects <strong>+15.1% growth</strong> over the next quarter, with the widest uncertainty in month three. Deeper discounts in LATAM are the largest downside risk to the forecast.</p>
                </div>
              </div>

              <div className="noctra-result-actions">
                <button className="noctra-primary-cta" onClick={() => navigate("/reports", { state })}>Deploy model <span>↗</span></button>
                <button className="noctra-ghost-cta">Save model</button>
                <button className="noctra-ghost-cta" onClick={() => navigate("/build-visualization", { state })}>Apply prediction</button>
                <button className="noctra-ghost-cta">Export result</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
