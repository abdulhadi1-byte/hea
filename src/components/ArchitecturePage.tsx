import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Laptop,
  Server,
  Cpu,
  Layers,
  ExternalLink,
} from 'lucide-react';
import type { HealthInfo } from '../types';

interface ArchitecturePageProps {
  onNavigate: (url: string) => void;
}

export const ArchitecturePage: React.FC<ArchitecturePageProps> = ({ onNavigate }) => {
  const [swCount, setSwCount] = useState<number | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((r) => setSwCount(r.length))
        .catch(() => setSwCount(0));
    } else {
      setSwCount(0);
    }
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="h-full overflow-auto px-5 py-8" style={{ background: 'var(--bg-surface)' }}>
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Hero */}
        <div
          className="rounded-2xl p-6"
          style={{
            background: 'linear-gradient(135deg, rgba(37,99,235,0.10), rgba(16,185,129,0.06))',
            border: '1px solid var(--border)',
          }}
        >
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <CheckCircle2 className="h-3.5 w-3.5" /> Winner Chosen by Pros &amp; Cons
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Service-Workerless Rewriting Proxy Browser
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Instead of choosing between a broken plain iframe browser or a fragile Service-Worker proxy,
            <strong> Hea Browser</strong> uses a <strong>service-workerless server-side rewriting proxy</strong> paired
            with a tiny synchronous client shim and clean Reader Mode. That gives you real website loading,
            <strong> zero Service Worker registrations</strong>, and <strong>100% free Chromebook hosting without Linux</strong>.
          </p>

          {/* Live verification strip */}
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <Badge
              icon={<ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--success)' }} />}
              label={`Service Workers Registered: ${swCount === null ? '…' : swCount}`}
            />
            <Badge
              icon={<Server className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
              label={`Engine: ${health ? health.runtime : 'Offline'}`}
            />
            <Badge
              icon={<Cpu className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
              label={`Adblock: ${health ? `${health.blocklist.domains} domains` : 'Active'}`}
            />
            <Badge
              icon={<Layers className="h-3.5 w-3.5" style={{ color: 'var(--warn)' }} />}
              label={`SSRF Guard: ${health ? (health.ssrfProtection ? 'Enabled' : 'Dev Override') : 'Checking'}`}
            />
          </div>
        </div>

        {/* Comparison Table */}
        <section>
          <h2 className="mb-3 text-base font-bold">Architecture Comparison (Chromebook · Free · No Linux)</h2>
          <div className="overflow-x-auto rounded-2xl" style={{ border: '1px solid var(--border)', background: 'var(--bg-surface-2)' }}>
            <table className="w-full min-w-[640px] text-left text-[12.5px]">
              <thead style={{ background: 'var(--bg-surface-3)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="px-4 py-3 font-semibold">Criterion</th>
                  <th className="px-4 py-3 font-semibold" style={{ color: 'var(--accent)' }}>
                    Service-Workerless Proxy (Hea) ★
                  </th>
                  <th className="px-4 py-3 font-semibold">Service-Worker Proxy (UV / Scramjet)</th>
                  <th className="px-4 py-3 font-semibold">Pure Client (No Proxy, No SW)</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                <CompRow
                  label="Bypasses X-Frame-Options & CSP"
                  hea="yes"
                  heaNote="Stripped at proxy server"
                  sw="yes"
                  swNote="Via Bare/Wisp server"
                  pure="no"
                  pureNote="Blocked on ~90% of sites"
                />
                <CompRow
                  label="Works without Service Workers"
                  hea="yes"
                  heaNote="0 SWs registered"
                  sw="no"
                  swNote="Fails if SW disabled/blocked"
                  pure="yes"
                  pureNote="Static HTML only"
                />
                <CompRow
                  label="Works in Incognito / Guest ChromeOS"
                  hea="yes"
                  heaNote="Zero persistent SW state"
                  sw="warn"
                  swNote="Often flaky or restricted"
                  pure="yes"
                  pureNote="Limited framing"
                />
                <CompRow
                  label="Free Vercel Hobby Hosting"
                  hea="yes"
                  heaNote="Pure HTTP serverless functions"
                  sw="no"
                  swNote="Bare/Wisp usually needs WS server"
                  pure="yes"
                  pureNote="Static only"
                />
                <CompRow
                  label="Instant First Load (No Reload Bug)"
                  hea="yes"
                  heaNote="No SW install handshake"
                  sw="warn"
                  swNote="Needs SW claim/activate"
                  pure="yes"
                  pureNote="No server"
                />
                <CompRow
                  label="Complex JS SPAs / WebSockets"
                  hea="warn"
                  heaNote="Good via shim; no WS on serverless"
                  sw="yes"
                  swNote="Best deep JS interception"
                  pure="no"
                  pureNote="CORS breaks API calls"
                />
                <CompRow
                  label="Forms, Cookies & Downloads"
                  hea="yes"
                  heaNote="GET/POST + scoped cookie jar"
                  sw="yes"
                  swNote="Full interception"
                  pure="no"
                  pureNote="Broken cross-origin"
                />
                <CompRow
                  label="Server-Side Ad & Tracker Stripping"
                  hea="yes"
                  heaNote="Faster on low-RAM Chromebooks"
                  sw="warn"
                  swNote="Client-side overhead"
                  pure="no"
                  pureNote="Not possible"
                />
              </tbody>
            </table>
          </div>
        </section>

        {/* Honest Pros & Cons */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl p-5" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--success)' }}>
              <CheckCircle2 className="h-4 w-4" /> Why Hea Wins (Pros)
            </h3>
            <ul className="space-y-2 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <li>• <strong>Zero Service Workers:</strong> Leaves nothing installed in <code>chrome://serviceworker-internals</code> and works even on restrictive managed Chromebook policies.</li>
              <li>• <strong>Full DOM + CSS + ES Module Rewriting:</strong> Uses <code>cheerio</code> (HTML5 parser), spec-aware CSS rewriting, and <code>es-module-lexer</code> (safe AST-verified import rewriting) — never corrupts minified JS with reckless regexes.</li>
              <li>• <strong>Synchronous Client Runtime Shim:</strong> Hooks <code>fetch</code>, XHR, <code>sendBeacon</code>, <code>EventSource</code>, <code>Worker</code>, <code>history.pushState</code>, <code>window.open</code>, GET/POST forms, and virtualized <code>document.cookie</code>/<code>localStorage</code>.</li>
              <li>• <strong>Smart Referer Fallback:</strong> Any dynamic relative fetch missed by JS rewriting is transparently routed via the server&apos;s Referer fallback.</li>
              <li>• <strong>3 Modes per Tab:</strong> Switch instantly between <strong>Proxy</strong>, clean sanitized <strong>Reader Mode</strong>, and zero-overhead <strong>Direct</strong> iframe.</li>
              <li>• <strong>Completely Free Hosting:</strong> Ships with ready-made <code>vercel.json</code> + <code>api/*.js</code> serverless handlers for Vercel Hobby free tier.</li>
            </ul>
          </div>

          <div className="rounded-2xl p-5" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--warn)' }}>
              <AlertTriangle className="h-4 w-4" /> Honest Trade-Offs (Cons)
            </h3>
            <ul className="space-y-2 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <li>• <strong>No Persistent WebSockets on Vercel Free:</strong> Stateless serverless functions don&apos;t hold open WS upgrades (apps relying on live sockets need a stateful Node host like Render/self-host).</li>
              <li>• <strong>Serverless Response Limits:</strong> Vercel Hobby caps individual payloads (~4.5 MB) and execution time, so huge HD video streams won&apos;t pass through free serverless functions.</li>
              <li>• <strong>Anti-Bot &amp; DRM Sites:</strong> Sites using Cloudflare Turnstile, strict Google OAuth, or Widevine DRM can block any proxy server IP.</li>
              <li>• <strong>Single-Origin Threat Model:</strong> Because proxied pages run on the same origin as the shell, Hea virtualizes <code>localStorage</code>/<code>cookie</code> namespaces — still, <em>never enter banking or primary account passwords into any web proxy</em>.</li>
              <li>• <strong>Hard-Coded <code>location</code> Writes:</strong> Browsers forbid redefining <code>window.location</code>, so rare obfuscated scripts assigning directly to <code>location.href</code> without clicking a link can escape interception.</li>
            </ul>
          </div>
        </div>

        {/* Free Chromebook Zero-Linux Deploy Guide */}
        <section className="rounded-2xl p-5" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)' }}>
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
            <Laptop className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Run Completely Free on Your Chromebook (No Linux Required)
          </h2>
          <div className="grid gap-3 md:grid-cols-3 text-[12.5px]">
            <DeployCard
              step="Option 1 · Recommended"
              title="Vercel Hobby (Free)"
              body="Push this repo to GitHub, open vercel.com in Chrome, click Add New Project → Import Repo → Deploy. Zero config needed — vercel.json and /api/*.js are pre-wired. Open your free https://*.vercel.app URL on any Chromebook!"
            />
            <DeployCard
              step="Option 2 · Stateful Node"
              title="Render Free Web Service"
              body="Create a free Web Service from this GitHub repo on render.com with Build Command: npm install && npm run build and Start Command: npm start. Great for larger files and Referer fallback routing."
            />
            <DeployCard
              step="Option 3 · Test Now"
              title="Settings & Live Status"
              body="Hea also works as an installable Chromebook web app (manifest.json included with zero Service Workers). Configure URL encoding (XOR / Base64 / Plain), cloak title, and export backups in Settings."
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('about:settings')}
              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Open Settings
            </button>
            <button
              onClick={() => onNavigate('https://html.duckduckgo.com/html/')}
              className="flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{ background: 'var(--bg-surface-3)', color: 'var(--text)' }}
            >
              Test with DuckDuckGo Lite <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

const Badge: React.FC<{ icon: React.ReactNode; label: string }> = ({ icon, label }) => (
  <span
    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium tabular-nums"
    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text)' }}
  >
    {icon}
    {label}
  </span>
);

const StatusCell: React.FC<{ state: 'yes' | 'no' | 'warn'; note: string }> = ({ state, note }) => {
  const icon =
    state === 'yes' ? (
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--success)' }} />
    ) : state === 'no' ? (
      <XCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--danger)' }} />
    ) : (
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--warn)' }} />
    );
  return (
    <td className="px-4 py-2.5">
      <div className="flex items-center gap-1.5">
        {icon}
        <span style={{ color: 'var(--text-secondary)' }}>{note}</span>
      </div>
    </td>
  );
};

const CompRow: React.FC<{
  label: string;
  hea: 'yes' | 'no' | 'warn';
  heaNote: string;
  sw: 'yes' | 'no' | 'warn';
  swNote: string;
  pure: 'yes' | 'no' | 'warn';
  pureNote: string;
}> = ({ label, hea, heaNote, sw, swNote, pure, pureNote }) => (
  <tr>
    <td className="px-4 py-2.5 font-medium" style={{ color: 'var(--text)' }}>
      {label}
    </td>
    <StatusCell state={hea} note={heaNote} />
    <StatusCell state={sw} note={swNote} />
    <StatusCell state={pure} note={pureNote} />
  </tr>
);

const DeployCard: React.FC<{ step: string; title: string; body: string }> = ({ step, title, body }) => (
  <div className="rounded-xl p-3.5" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
    <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
      {step}
    </div>
    <div className="mt-1 font-semibold">{title}</div>
    <p className="mt-1.5 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
      {body}
    </p>
  </div>
);
