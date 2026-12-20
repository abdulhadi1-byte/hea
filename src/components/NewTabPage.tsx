import React, { useState } from 'react';
import {
  Search,
  ShieldCheck,
  Zap,
  Globe,
  Cpu,
  Plus,
  X,
  ArrowRight,
  Lock,
  Laptop,
} from 'lucide-react';
import type { BookmarkItem, BrowserSettings, SearchEngineId } from '../types';
import { SEARCH_ENGINES, isInternalUrl, resolveOmniboxInput } from '../lib/url';
import { buildFaviconEndpoint } from '../lib/codec';

interface NewTabPageProps {
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  privateMode: boolean;
  onNavigate: (url: string) => void;
  onChangeEngine: (engine: SearchEngineId) => void;
  onAddBookmark: (title: string, url: string) => void;
  onRemoveBookmark: (id: string) => void;
}

export const NewTabPage: React.FC<NewTabPageProps> = ({
  settings,
  bookmarks,
  privateMode,
  onNavigate,
  onChangeEngine,
  onAddBookmark,
  onRemoveBookmark,
}) => {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');

  const shortcuts = bookmarks.slice(0, 10);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onNavigate(resolveOmniboxInput(query, settings.searchEngine));
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const resolved = resolveOmniboxInput(newUrl, settings.searchEngine);
    if (!newUrl.trim()) return;
    onAddBookmark(newTitle.trim() || resolved, resolved);
    setNewTitle('');
    setNewUrl('');
    setAdding(false);
  };

  return (
    <div
      className="flex h-full flex-col overflow-auto"
      style={{
        background: privateMode
          ? 'radial-gradient(ellipse at top, rgba(109,40,217,0.12), transparent 55%), var(--bg-surface)'
          : 'radial-gradient(ellipse at top, rgba(37,99,235,0.08), transparent 55%), var(--bg-surface)',
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-10">
        {/* Brand header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex items-center gap-2.5">
            <img src="/favicon.svg" alt="Hea Browser" className="h-10 w-10 rounded-xl shadow-sm" />
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text)' }}>
                  Hea Browser
                </h1>
                {privateMode && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                    style={{ background: 'var(--private-soft)', color: 'var(--private)' }}
                  >
                    <Lock className="h-2.5 w-2.5" /> Private Tab
                  </span>
                )}
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {privateMode
                  ? 'No history recorded · Isolated private cookie jar · Zero Service Workers'
                  : 'Service-workerless rewriting proxy · Free on Chromebook without Linux'}
              </p>
            </div>
          </div>
        </div>

        {/* Central search bar */}
        <form onSubmit={handleSearch} className="w-full max-w-xl">
          <div
            className="flex items-center gap-2 rounded-2xl px-4 py-2.5 transition focus-within:ring-2"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-md)',
              '--tw-ring-color': privateMode ? 'rgba(109,40,217,0.35)' : 'rgba(37,99,235,0.35)',
            } as React.CSSProperties}
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the web or enter a URL (e.g. wikipedia.org, @gh react)…"
              autoFocus
              className="flex-1 bg-transparent text-[14.5px] outline-none"
              style={{ color: 'var(--text)' }}
            />
            <select
              value={settings.searchEngine}
              onChange={(e) => onChangeEngine(e.target.value as SearchEngineId)}
              aria-label="Search engine"
              className="rounded-lg px-2 py-1 text-[11.5px] font-medium outline-none cursor-pointer"
              style={{
                background: 'var(--bg-surface-3)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {SEARCH_ENGINES.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              aria-label="Go"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white transition hover:opacity-90 cursor-pointer"
              style={{ background: privateMode ? 'var(--private)' : 'var(--accent)' }}
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Quick bang chips */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span className="mr-0.5">Quick bangs:</span>
          {[
            { label: '@ddg', hint: 'DuckDuckGo' },
            { label: '@wiki', hint: 'Wikipedia' },
            { label: '@gh', hint: 'GitHub' },
            { label: '@mdn', hint: 'MDN Docs' },
            { label: '@npm', hint: 'npm' },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => setQuery(b.label + ' ')}
              className="rounded-md px-1.5 py-0.5 font-mono-url transition hover:bg-black/6 cursor-pointer"
              style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
              title={b.hint}
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* Speed Dial Grid */}
        <div className="mt-8 w-full max-w-xl">
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
            {shortcuts.map((bm) => {
              const internal = isInternalUrl(bm.url);
              return (
                <div
                  key={bm.id}
                  onClick={() => onNavigate(bm.url)}
                  className="group relative flex flex-col items-center gap-2 rounded-2xl p-3 text-center transition hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveBookmark(bm.id);
                    }}
                    title="Remove shortcut"
                    className="absolute right-1.5 top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-black/10 group-hover:flex cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
                  >
                    {internal ? (
                      <Cpu className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <img
                        src={buildFaviconEndpoint(bm.url)}
                        alt=""
                        className="h-5 w-5 object-contain"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/favicon.svg';
                        }}
                      />
                    )}
                  </div>
                  <span className="w-full truncate text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {bm.title}
                  </span>
                </div>
              );
            })}

            {shortcuts.length < 10 && (
              <button
                onClick={() => setAdding(true)}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-3 text-center transition hover:opacity-80 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'var(--bg-surface-2)' }}>
                  <Plus className="h-5 w-5" />
                </div>
                <span className="text-[11.5px] font-medium">Add site</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline add shortcut form */}
        {adding && (
          <form
            onSubmit={handleAddShortcut}
            className="mt-4 flex w-full max-w-xl flex-wrap items-center gap-2 rounded-xl p-3"
            style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)' }}
          >
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Title (e.g. Wiki)"
              className="w-36 rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text)' }}
            />
            <input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="URL (e.g. en.wikipedia.org)"
              required
              className="flex-1 min-w-[160px] rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text)' }}
            />
            <button
              type="submit"
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="rounded-lg px-2 py-1.5 text-xs cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Cancel
            </button>
          </form>
        )}

        {/* Engine status strip */}
        <div className="mt-9 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-3">
          <StatusPill
            icon={<Zap className="h-3.5 w-3.5" style={{ color: 'var(--success)' }} />}
            title="Zero Service Workers"
            desc="Runs in Incognito & managed ChromeOS"
            onClick={() => onNavigate('about:architecture')}
          />
          <StatusPill
            icon={<ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
            title={`Codec: ${settings.codec.toUpperCase()} · ${settings.adblock ? 'Adblock ON' : 'Adblock OFF'}`}
            desc="Configure privacy & cloak"
            onClick={() => onNavigate('about:settings')}
          />
          <StatusPill
            icon={<Laptop className="h-3.5 w-3.5" style={{ color: 'var(--warn)' }} />}
            title="Free · Zero Linux"
            desc="1-click Vercel / Render deploy"
            onClick={() => onNavigate('about:architecture')}
          />
        </div>
      </div>

      {/* Subtle footer */}
      <div className="flex flex-wrap items-center justify-center gap-4 pb-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        <button onClick={() => onNavigate('about:architecture')} className="hover:underline cursor-pointer flex items-center gap-1">
          <Globe className="h-3 w-3" /> Proxy vs. Service-Workerless Analysis
        </button>
        <button onClick={() => onNavigate('about:bookmarks')} className="hover:underline cursor-pointer">
          Bookmarks
        </button>
        <button onClick={() => onNavigate('about:history')} className="hover:underline cursor-pointer">
          History
        </button>
        <button onClick={() => onNavigate('about:settings')} className="hover:underline cursor-pointer">
          Settings
        </button>
      </div>
    </div>
  );
};

const StatusPill: React.FC<{
  icon: React.ReactNode;
  title: string;
  desc: string;
  onClick: () => void;
}> = ({ icon, title, desc, onClick }) => (
  <button
    onClick={onClick}
    className="flex items-start gap-2.5 rounded-xl p-3 text-left transition hover:opacity-90 cursor-pointer"
    style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
  >
    <div className="mt-0.5 shrink-0">{icon}</div>
    <div className="min-w-0">
      <div className="truncate text-[12px] font-semibold" style={{ color: 'var(--text)' }}>
        {title}
      </div>
      <div className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
        {desc}
      </div>
    </div>
  </button>
);
