import React, { useEffect, useState } from 'react';
import { X, RefreshCw, ShieldCheck, Cookie, Trash2, Terminal } from 'lucide-react';
import type { BrowserSettings, BrowserTab, HealthInfo, HostCookieInfo } from '../types';
import { buildProxyEndpoint } from '../lib/codec';
import { getHostLabel, isInternalUrl } from '../lib/url';

interface DevDrawerProps {
  tab: BrowserTab;
  settings: BrowserSettings;
  onClose: () => void;
}

export const DevDrawer: React.FC<DevDrawerProps> = ({ tab, settings, onClose }) => {
  const [section, setSection] = useState<'overview' | 'cookies' | 'log'>('overview');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [swCount, setSwCount] = useState<number>(0);
  const [cookies, setCookies] = useState<HostCookieInfo[]>([]);
  const [probeUrl, setProbeUrl] = useState('');

  const internal = isInternalUrl(tab.url);
  const host = getHostLabel(tab.url);

  const refresh = () => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => setSwCount(regs.length))
        .catch(() => setSwCount(0));
    }
    if (!internal) {
      fetch(`/api/cookies?action=list&host=${encodeURIComponent(host)}&p=${tab.privateMode ? '1' : '0'}`)
        .then((r) => r.json())
        .then((d) => setCookies(Array.isArray(d?.cookies) ? d.cookies : []))
        .catch(() => setCookies([]));
      setProbeUrl(
        buildProxyEndpoint(tab.url, {
          codec: settings.codec,
          privateMode: tab.privateMode,
          adblock: settings.adblock,
          ua: settings.userAgent,
        })
      );
    } else {
      setCookies([]);
      setProbeUrl('');
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.url, tab.privateMode, settings.codec]);

  const clearPrivate = async () => {
    await fetch('/api/cookies?action=clear&scope=private', { method: 'POST' });
    refresh();
  };

  return (
    <div
      className="flex h-[220px] shrink-0 flex-col border-t text-[12px]"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Header tabs */}
      <div
        className="flex h-[34px] items-center justify-between px-3 border-b"
        style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1">
          <Terminal className="mr-1.5 h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          <span className="mr-2 font-semibold">Proxy Inspector</span>
          {(['overview', 'cookies', 'log'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setSection(k)}
              className="rounded-md px-2 py-0.5 text-[11.5px] font-medium capitalize transition cursor-pointer"
              style={{
                background: section === k ? 'var(--accent-soft)' : 'transparent',
                color: section === k ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {k === 'log' ? `Events (${tab.logs.length})` : k === 'cookies' ? `Cookies (${cookies.length})` : 'Overview'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={refresh}
            title="Refresh inspector"
            className="rounded p-1 hover:bg-black/8 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onClose}
            title="Close inspector"
            className="rounded p-1 hover:bg-black/8 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto p-3">
        {section === 'overview' && (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5 rounded-xl p-2.5" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--success)' }}>
                <ShieldCheck className="h-3.5 w-3.5" />
                Service-Workerless Verification
              </div>
              <div className="grid grid-cols-2 gap-y-1 text-[11.5px]">
                <span style={{ color: 'var(--text-muted)' }}>Registered SWs</span>
                <span className="font-mono-url font-semibold tabular-nums">{swCount} (verified)</span>
                <span style={{ color: 'var(--text-muted)' }}>Backend Runtime</span>
                <span className="font-mono-url">{health?.runtime || 'Checking…'}</span>
                <span style={{ color: 'var(--text-muted)' }}>SSRF Guard</span>
                <span>{health ? (health.ssrfProtection ? 'Enabled' : 'Dev (private allowed)') : '…'}</span>
                <span style={{ color: 'var(--text-muted)' }}>Blocklist Size</span>
                <span className="tabular-nums">
                  {health ? `${health.blocklist.domains} domains · ${health.blocklist.pathRules} rules` : '…'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl p-2.5" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
              <div className="font-semibold">Active Tab Route</div>
              <div className="space-y-1 text-[11.5px]">
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Target URL: </span>
                  <span className="font-mono-url break-all">{tab.url}</span>
                </div>
                {probeUrl && (
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>Proxied Endpoint: </span>
                    <span className="font-mono-url break-all opacity-80">{probeUrl}</span>
                  </div>
                )}
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Mode / Blocked: </span>
                  <span className="tabular-nums font-medium">
                    {tab.mode.toUpperCase()} · {tab.blockedCount} blocked · {tab.privateMode ? 'Private jar' : 'Normal jar'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'cookies' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium">
                <Cookie className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                Scoped Cookies for <span className="font-mono-url">{host}</span>
              </span>
              <button
                onClick={clearPrivate}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium hover:bg-black/6 cursor-pointer"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="h-3 w-3" /> Purge All Private Cookies
              </button>
            </div>
            {cookies.length === 0 ? (
              <div className="rounded-lg p-3 text-center text-[11.5px]" style={{ background: 'var(--bg-surface-2)', color: 'var(--text-muted)' }}>
                No scoped cookies stored for this host in the current jar.
              </div>
            ) : (
              <div className="overflow-auto rounded-lg border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-left text-[11px]">
                  <thead style={{ background: 'var(--bg-surface-2)', color: 'var(--text-muted)' }}>
                    <tr>
                      <th className="px-2.5 py-1.5 font-medium">Name</th>
                      <th className="px-2.5 py-1.5 font-medium">Domain</th>
                      <th className="px-2.5 py-1.5 font-medium">Path</th>
                      <th className="px-2.5 py-1.5 font-medium">Flags</th>
                      <th className="px-2.5 py-1.5 font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cookies.map((c) => (
                      <tr key={c.proxyName} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="px-2.5 py-1 font-mono-url font-medium">{c.name}</td>
                        <td className="px-2.5 py-1 font-mono-url">{c.domain}</td>
                        <td className="px-2.5 py-1 font-mono-url">{c.path}</td>
                        <td className="px-2.5 py-1">
                          {[c.httpOnly && 'HttpOnly', c.secure && 'Secure'].filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className="px-2.5 py-1 font-mono-url opacity-80">{c.preview}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'log' && (
          <div className="space-y-1 font-mono-url text-[11px]">
            {tab.logs.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>No events logged for this tab yet.</div>
            ) : (
              tab.logs
                .slice()
                .reverse()
                .map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-2 rounded px-2 py-0.5"
                    style={{ background: log.type === 'blocked' ? 'var(--warn-soft)' : log.type === 'error' ? 'var(--danger-soft)' : 'transparent' }}
                  >
                    <span className="shrink-0 opacity-60 tabular-nums">
                      {new Date(log.time).toLocaleTimeString([], { hour12: false })}
                    </span>
                    <span
                      className="shrink-0 uppercase font-semibold w-14"
                      style={{
                        color:
                          log.type === 'blocked'
                            ? 'var(--warn)'
                            : log.type === 'error'
                            ? 'var(--danger)'
                            : log.type === 'nav'
                            ? 'var(--accent)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {log.type}
                    </span>
                    <span className="break-all">{log.message}</span>
                  </div>
                ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
