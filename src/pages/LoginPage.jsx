import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = (event) => {
    event.preventDefault();
    setLoading(true);
    window.setTimeout(() => {
      if (username === "Admin" && password === "Admin") {
        navigate("/playground");
        return;
      }
      setLoading(false);
      setError('Invalid credentials. Use “Admin” for both fields.');
    }, 550);
  };

  return <main className="noctra-login">
    <div className="noctra-login-orb noctra-login-orb-one" /><div className="noctra-login-orb noctra-login-orb-two" />
    <section className="noctra-login-art" aria-hidden="true">
      <div className="noctra-login-brand"><span className="noctra-brand-mark"><img src="/brand/noctra-icon.png" alt="NOCTRA logo" /></span>NOCTRA</div>
      <div className="noctra-data-universe"><span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="orbit orbit-three" /><span className="node n1" /><span className="node n2" /><span className="node n3" /><span className="node n4" /><span className="node n5" /><div className="data-line line-one" /><div className="data-line line-two" /><div className="data-spark"><i /><i /><i /><i /><i /><i /><i /></div></div>
      <div className="noctra-login-art-copy"><span className="noctra-eyebrow"><i /> INTELLIGENCE, ILLUMINATED</span><h1>Make your data<br />impossible to ignore.</h1><p>Explore the signals beneath every decision with an analytics workspace designed for clarity and momentum.</p><div className="noctra-trust-row"><span>⌾ Secure workspace</span><span>✦ AI-native analysis</span></div></div>
    </section>
    <section className="noctra-login-panel"><div className="noctra-login-card"><div className="noctra-login-mobile-brand"><span className="noctra-brand-mark"><img src="/brand/noctra-icon.png" alt="NOCTRA logo" /></span>NOCTRA</div><span className="noctra-eyebrow"><i /> WELCOME BACK</span><h2>Enter your universe.</h2><p>Sign in to continue where your insights left off.</p><form onSubmit={handleLogin}><label>Workspace email<input value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} placeholder="Admin" autoComplete="username" /></label><label>Password<input type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} placeholder="Admin" autoComplete="current-password" /></label>{error && <div className="noctra-login-error">◉ {error}</div>}<div className="noctra-login-options"><label className="noctra-check"><input type="checkbox" /> <span>Keep me signed in</span></label><button type="button">Forgot password?</button></div><button className="noctra-primary-cta" type="submit" disabled={loading}>{loading ? "Synchronizing…" : "Enter NOCTRA"}<span>→</span></button></form><div className="noctra-login-divider"><span>or continue with</span></div><div className="noctra-sso"><button type="button">G <span>Google</span></button><button type="button">◈ <span>Single sign-on</span></button></div><div className="noctra-demo-note"><span>Demo access</span><code>Admin / Admin</code></div></div></section>
  </main>;
}
