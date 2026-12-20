import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  Trash2,
  BookOpen,
  ExternalLink,
  Cookie,
  Cpu,
  X,
} from 'lucide-react';
import type { BrowserSettings, BrowserTab, HostCookieInfo, ViewMode } from '../types';
import { getHostLabel, isInternalUrl } from '../lib/url';

interface SiteInfoPopoverProps {
  tab: BrowserTab;
  settings: BrowserSettings;
  onClose: () => void;
  onSwitchMode: (mode: ViewMode) => void;
  onReload: () => void;
  onToggleAdblock: () => void;
}

export const SiteInfoPopover: React.FC<SiteInfoPopoverProps> = ({
  tab,
  settings,
  onClose,
  onSwitchMode,
  onReload,
  onToggleAdblock,
}) => {
  const [cookies, setCookies] = useState<HostCookieInfo[]>([]);
  const [copied, setCopied] = useState(false);
  const [clearing, setClearing] = useState(false);

  const internal = isInternalUrl(tab.url);
  const host = getHostLabel(tab.url);
  const isHttps = tab.url.startsWith('https://');

  useEffect(() => {
    if (internal) return;
    fetch(`/api/cookies?action=list&host=${encodeURIComponent(host)}&p=${tab.privateMode ? '1' : '0'}`)
      .then((r) => r.json())
      .then((d) => setCookies(Array.isArray(d?.cookies) ? d.cookies : []))
      .catch(() => setCookies([]));
  }, [host, internal, tab.privateMode]);

  const clearSiteCookies = async () => {
    setClearing(true);
    try {
      await fetch(`/api/cookies?action=clear&scope=host&host=${encodeURIComponent(host)}&p=${tab.privateMode ? '1' : '0'}`, {
        method: 'POST',
      });
      setCookies([]);
      onReload();
    } finally {
      setClearing(false);
    }
  };

  const copyUrl = () => {
    navigator.clipboard?.writeText(tab.url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className="absolute left-0 top-10 z-50 w-[330px] rounded-2xl p-3.5 text-[12.5px]"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: internal || isHttps ? 'var(--success-soft)' : 'var(--warn-soft)',
                color: internal || isHttps ? 'var(--success)' : 'var(--warn)',
              }}
            >
              {internal ? <Cpu className="h-4 w-4" /> : isHttps ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold" style={{ color: 'var(--text)' }}>
                {internal ? 'Internal Hea Page' : host}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {internal
                  ? 'Local browser interface'
                  : `${isHttps ? 'Upstream HTTPS' : 'Upstream HTTP'} · ${tab.mode.toUpperCase()} mode`}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-black/8 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-1.5 rounded-xl p-2.5 text-[11.5px]" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
          <InfoRow label="Engine" value="Service-Workerless Proxy" accent="success" />
          <InfoRow label="Service Workers" value="0 registered" />
          <InfoRow label="URL Codec" value={settings.codec.toUpperCase()} />
          <InfoRow label="User-Agent" value={settings.userAgent} />
          <InfoRow label="Cookie Scope" value={tab.privateMode ? 'Private (isolated)' : 'Normal (per-host)'} />
          {!internal && <InfoRow label="Trackers Blocked" value={String(tab.blockedCount)} accent={tab.blockedCount > 0 ? 'accent' : undefined} />}
        </div>

        {!internal && (
          <>
            <div className="mt-2.5 flex items-center justify-between rounded-xl px-2.5 py-2" style={{ background: 'var(--bg-surface-2)' }}>
              <span className="font-medium">Ad &amp; Tracker Blocker</span>
              <button
                onClick={onToggleAdblock}
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer"
                style={{
                  background: settings.adblock ? 'var(--success-soft)' : 'var(--bg-surface-3)',
                  color: settings.adblock ? 'var(--success)' : 'var(--text-muted)',
                }}
              >
                {settings.adblock ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between px-1 text-[11.5px]">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <Cookie className="h-3.5 w-3.5" />
                {cookies.length} scoped cookie{cookies.length === 1 ? '' : 's'}
              </span>
              <button
                onClick={clearSiteCookies}
                disabled={clearing || cookies.length === 0}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition hover:bg-black/6 disabled:opacity-40 cursor-pointer"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="h-3 w-3" />
                {clearing ? 'Clearing…' : 'Clear'}
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <button
                onClick={copyUrl}
                className="flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition hover:opacity-90 cursor-pointer"
                style={{ background: 'var(--bg-surface-3)', color: 'var(--text)' }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy URL'}
              </button>
              <button
                onClick={() => {
                  onSwitchMode(tab.mode === 'reader' ? 'proxy' : 'reader');
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition hover:opacity-90 cursor-pointer"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <BookOpen className="h-3.5 w-3.5" />
                {tab.mode === 'reader' ? 'Proxy View' : 'Reader View'}
              </button>
            </div>
            <a
              href={tab.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition hover:bg-black/5"
              style={{ color: 'var(--text-muted)' }}
            >
              <ExternalLink className="h-3 w-3" />
              Open directly in Chrome tab
            </a>
          </>
        )}
      </div>
    </>
  );
};

const InfoRow: React.FC<{ label: string; value: string; accent?: 'success' | 'accent' }> = ({ label, value, accent }) => (
  <div className="flex items-center justify-between gap-2">
    <span style={{ color: 'var(--text-muted)' }}>{label}</span>
    <span
      className="font-medium tabular-nums truncate"
      style={{
        color: accent === 'success' ? 'var(--success)' : accent === 'accent' ? 'var(--accent)' : 'var(--text)',
      }}
    >
      {value}
    </span>
  </div>
);
