import React, { useEffect, useState } from 'react';
import {
  Shield,
  Palette,
  Download,
  Upload,
  Trash2,
  RotateCcw,
  CheckCircle2,
  Activity,
  EyeOff,
  Search,
} from 'lucide-react';
import type {
  BookmarkItem,
  BrowserSettings,
  CloakPreset,
  HealthInfo,
  PanicHotkey,
  SearchEngineId,
  ThemeMode,
  UrlCodec,
  UserAgentPreset,
  ViewMode,
} from '../types';
import { CLOAK_PRESETS, DEFAULT_SETTINGS, exportProfileJson, importProfileJson } from '../lib/storage';
import { SEARCH_ENGINES } from '../lib/url';

interface SettingsPageProps {
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  onUpdate: (patch: Partial<BrowserSettings>) => void;
  onReplaceBookmarks: (items: BookmarkItem[]) => void;
  onClearHistory: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  bookmarks,
  onUpdate,
  onReplaceBookmarks,
  onClearHistory,
}) => {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  const clearCookies = async (scope: 'private' | 'all') => {
    try {
      const r = await fetch(`/api/cookies?action=clear&scope=${scope}`, { method: 'POST' });
      const d = await r.json();
      flash(`Cleared ${d.cleared ?? 0} ${scope} proxy cookie(s).`);
    } catch {
      flash('Could not clear cookies.');
    }
  };

  const handleExport = () => {
    const json = exportProfileJson(settings, bookmarks);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hea-browser-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Exported profile JSON.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      const parsed = importProfileJson(text);
      if (!parsed) {
        flash('Invalid profile JSON file.');
        return;
      }
      if (parsed.settings) onUpdate(parsed.settings);
      if (parsed.bookmarks) onReplaceBookmarks(parsed.bookmarks);
      flash('Profile imported successfully.');
    });
    e.target.value = '';
  };

  return (
    <div className="h-full overflow-auto px-5 py-8" style={{ background: 'var(--bg-surface)' }}>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Stored locally in your Chromebook browser. Export a JSON backup anytime.
            </p>
          </div>
          {statusMsg && (
            <div
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
              style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> {statusMsg}
            </div>
          )}
        </div>

        {/* Live Health */}
        <Card icon={<Activity className="h-4 w-4" style={{ color: 'var(--success)' }} />} title="Proxy Backend Health">
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <Metric label="Status" value={health?.ok ? 'Online' : 'Unavailable'} good={health?.ok} />
            <Metric label="Architecture" value="Service-Workerless" good />
            <Metric label="Runtime" value={health?.runtime || '—'} />
            <Metric label="SSRF Protection" value={health?.ssrfProtection ? 'Active' : 'Dev Override'} good={health?.ssrfProtection} />
          </div>
        </Card>

        {/* Proxy & Privacy */}
        <Card icon={<Shield className="h-4 w-4" style={{ color: 'var(--accent)' }} />} title="Proxy Engine & Privacy">
          <Row label="URL Encoding Codec" desc="XOR obfuscates destination URLs in proxy query strings.">
            <select
              value={settings.codec}
              onChange={(e) => onUpdate({ codec: e.target.value as UrlCodec })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              <option value="xor">XOR + Base64URL (Recommended)</option>
              <option value="b64">Base64URL</option>
              <option value="plain">Plain (Debug readable)</option>
            </select>
          </Row>
          <Row label="Default Browsing Mode" desc="Proxy strips framing headers; Reader extracts clean text.">
            <select
              value={settings.defaultMode}
              onChange={(e) => onUpdate({ defaultMode: e.target.value as ViewMode })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              <option value="proxy">Proxy (Service-Workerless)</option>
              <option value="reader">Reader Mode</option>
              <option value="direct">Direct Frame</option>
            </select>
          </Row>
          <Row label="Upstream User-Agent" desc="Header sent by the proxy server to target websites.">
            <select
              value={settings.userAgent}
              onChange={(e) => onUpdate({ userAgent: e.target.value as UserAgentPreset })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              <option value="chromeos">ChromeOS Desktop</option>
              <option value="desktop">Windows Chrome</option>
              <option value="firefox">Linux Firefox</option>
              <option value="mobile">Mobile iPhone Safari</option>
              <option value="lite">Lite (curl / minimal HTML)</option>
            </select>
          </Row>
          <Row label="Ad & Tracker Blocker" desc="Drops ads/trackers server-side for faster Chromebook loading.">
            <Toggle checked={settings.adblock} onChange={(v) => onUpdate({ adblock: v })} />
          </Row>
          <Row label="Record Browsing History" desc="Private tabs never record history regardless of this setting.">
            <Toggle checked={settings.recordHistory} onChange={(v) => onUpdate({ recordHistory: v })} />
          </Row>
        </Card>

        {/* Search */}
        <Card icon={<Search className="h-4 w-4" style={{ color: 'var(--accent)' }} />} title="Search Engine">
          <Row label="Default Search Engine" desc="DuckDuckGo Lite works best through proxies because it uses zero JS.">
            <select
              value={settings.searchEngine}
              onChange={(e) => onUpdate({ searchEngine: e.target.value as SearchEngineId })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              {SEARCH_ENGINES.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.name} — {eng.note}
                </option>
              ))}
            </select>
          </Row>
        </Card>

        {/* Appearance */}
        <Card icon={<Palette className="h-4 w-4" style={{ color: 'var(--accent)' }} />} title="Appearance">
          <Row label="Theme" desc="Follow ChromeOS system appearance or force Light/Dark.">
            <select
              value={settings.theme}
              onChange={(e) => onUpdate({ theme: e.target.value as ThemeMode })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              <option value="system">System Default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </Row>
          <Row label="Show Bookmark Bar" desc="Toggle the compact 29px quick-access bar below the address bar.">
            <Toggle checked={settings.showBookmarkBar} onChange={(v) => onUpdate({ showBookmarkBar: v })} />
          </Row>
        </Card>

        {/* Tab Cloak & Panic Key */}
        <Card icon={<EyeOff className="h-4 w-4" style={{ color: 'var(--private)' }} />} title="Tab Cloak & Panic Key">
          <Row label="Outer Tab Disguise" desc="Change the Chrome tab title and icon shown on your tab strip.">
            <select
              value={settings.cloak}
              onChange={(e) => onUpdate({ cloak: e.target.value as CloakPreset })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              {Object.entries(CLOAK_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </Row>
          {settings.cloak === 'custom' && (
            <Row label="Custom Tab Title" desc="Shown when Tab Disguise is set to Custom.">
              <input
                value={settings.cloakCustomTitle}
                onChange={(e) => onUpdate({ cloakCustomTitle: e.target.value })}
                className="w-56 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                style={inputStyle}
              />
            </Row>
          )}
          <Row label="Quick-Exit Panic Hotkey" desc="Instantly redirects the active tab to the configured safe URL.">
            <select
              value={settings.panicHotkey}
              onChange={(e) => onUpdate({ panicHotkey: e.target.value as PanicHotkey })}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={inputStyle}
            >
              <option value="off">Disabled</option>
              <option value="double-esc">Double-tap Escape</option>
              <option value="alt-shift-p">Alt + Shift + P</option>
            </select>
          </Row>
          {settings.panicHotkey !== 'off' && (
            <Row label="Panic Destination" desc="Internal page (about:newtab) or URL to open.">
              <input
                value={settings.panicUrl}
                onChange={(e) => onUpdate({ panicUrl: e.target.value })}
                placeholder="about:newtab"
                className="w-56 rounded-lg px-2.5 py-1.5 text-xs outline-none font-mono-url"
                style={inputStyle}
              />
            </Row>
          )}
        </Card>

        {/* Data & Backup */}
        <Card icon={<Download className="h-4 w-4" style={{ color: 'var(--accent)' }} />} title="Data, Cookies & Profile Backup">
          <div className="flex flex-wrap gap-2">
            <button onClick={handleExport} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white cursor-pointer" style={{ background: 'var(--accent)' }}>
              <Download className="h-3.5 w-3.5" /> Export Profile JSON
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer" style={btnSecondary}>
              <Upload className="h-3.5 w-3.5" /> Import Profile JSON
              <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
            </label>
            <button onClick={() => clearCookies('private')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer" style={btnSecondary}>
              <Trash2 className="h-3.5 w-3.5" /> Clear Private Cookies
            </button>
            <button onClick={() => clearCookies('all')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer" style={{ ...btnSecondary, color: 'var(--danger)' }}>
              <Trash2 className="h-3.5 w-3.5" /> Clear All Proxy Cookies
            </button>
            <button
              onClick={() => {
                onClearHistory();
                flash('History cleared.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
              style={{ ...btnSecondary, color: 'var(--danger)' }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear History
            </button>
            <button
              onClick={() => {
                onUpdate(DEFAULT_SETTINGS);
                flash('Settings reset to defaults.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
              style={btnSecondary}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Settings
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
  color: 'var(--text)',
};

const btnSecondary: React.CSSProperties = {
  background: 'var(--bg-surface-3)',
  color: 'var(--text)',
  border: '1px solid var(--border-subtle)',
};

const Card: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <section className="rounded-2xl p-5 space-y-3" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
    <h2 className="flex items-center gap-2 text-sm font-bold">
      {icon}
      <span>{title}</span>
    </h2>
    <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
      {children}
    </div>
  </section>
);

const Row: React.FC<{ label: string; desc: string; children: React.ReactNode }> = ({ label, desc, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0">
    <div className="min-w-[200px] flex-1">
      <div className="text-[13px] font-medium">{label}</div>
      <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
        {desc}
      </div>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const Metric: React.FC<{ label: string; value: string; good?: boolean }> = ({ label, value, good }) => (
  <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
      {label}
    </div>
    <div className="mt-0.5 truncate font-semibold" style={{ color: good ? 'var(--success)' : 'var(--text)' }}>
      {value}
    </div>
  </div>
);

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="relative h-6 w-10 rounded-full transition cursor-pointer"
    style={{ background: checked ? 'var(--accent)' : 'var(--bg-surface-3)', border: '1px solid var(--border)' }}
  >
    <span
      className="absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-all"
      style={{ left: checked ? '18px' : '2px' }}
    />
  </button>
);
