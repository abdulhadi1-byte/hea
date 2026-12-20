import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Star,
  ShieldCheck,
  ShieldAlert,
  Shield,
  Search,
  History,
  Bookmark,
  Globe,
  Cpu,
  BookOpen,
  Radio,
  Minus,
  Plus,
} from 'lucide-react';
import type { BookmarkItem, BrowserSettings, BrowserTab, HistoryEntry, ViewMode } from '../types';
import { formatDisplayUrl, isInternalUrl, INTERNAL_PAGES, resolveOmniboxInput } from '../lib/url';
import { SiteInfoPopover } from './SiteInfoPopover';

interface OmniboxProps {
  tab: BrowserTab;
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  isBookmarked: boolean;
  focusTrigger: number;
  onNavigate: (url: string) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onHome: () => void;
  onToggleBookmark: () => void;
  onSwitchMode: (mode: ViewMode) => void;
  onToggleAdblock: () => void;
  onZoomChange: (next: number) => void;
}

interface Suggestion {
  kind: 'bookmark' | 'history' | 'internal' | 'search' | 'url';
  title: string;
  subtitle: string;
  value: string;
}

export const Omnibox: React.FC<OmniboxProps> = ({
  tab,
  settings,
  bookmarks,
  history,
  isBookmarked,
  focusTrigger,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onHome,
  onToggleBookmark,
  onSwitchMode,
  onToggleAdblock,
  onZoomChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatDisplayUrl(tab.url));
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const [remoteSuggest, setRemoteSuggest] = useState<string[]>([]);
  const [siteInfoOpen, setSiteInfoOpen] = useState(false);

  const internal = isInternalUrl(tab.url);
  const canBack = tab.historyIndex > 0;
  const canForward = tab.historyIndex < tab.history.length - 1;
  const isHttps = tab.url.startsWith('https://');

  useEffect(() => {
    if (!focused) setDraft(formatDisplayUrl(tab.url));
  }, [tab.id, tab.url, focused]);

  useEffect(() => {
    if (focusTrigger > 0) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusTrigger]);

  // Debounced live search suggestions via backend (gracefully [] if unreachable)
  useEffect(() => {
    if (!focused) return;
    const q = draft.trim();
    if (!q || q.length < 2 || /^https?:\/\//i.test(q) || q.startsWith('about:') || q.includes('.')) {
      setRemoteSuggest([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((list) => {
          if (Array.isArray(list)) setRemoteSuggest(list.slice(0, 4));
        })
        .catch(() => setRemoteSuggest([]));
    }, 220);
    return () => clearTimeout(timer);
  }, [draft, focused]);

  const suggestions: Suggestion[] = useMemo(() => {
    if (!focused) return [];
    const q = draft.trim().toLowerCase();
    const out: Suggestion[] = [];
    const seen = new Set<string>();

    if (q) {
      const resolved = resolveOmniboxInput(draft, settings.searchEngine);
      out.push({
        kind: resolved.startsWith('http') && draft.includes('.') && !draft.includes(' ') ? 'url' : 'search',
        title: draft.trim(),
        subtitle: resolved.startsWith('about:') ? 'Open internal page' : resolved,
        value: resolved,
      });
      seen.add(resolved);
    }

    // Matching bookmarks
    for (const bm of bookmarks) {
      if (out.length >= 8) break;
      if (!q || bm.title.toLowerCase().includes(q) || bm.url.toLowerCase().includes(q)) {
        if (seen.has(bm.url)) continue;
        seen.add(bm.url);
        out.push({ kind: 'bookmark', title: bm.title, subtitle: bm.url, value: bm.url });
      }
    }

    // Matching history
    for (const h of history) {
      if (out.length >= 9) break;
      if (q && (h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q))) {
        if (seen.has(h.url)) continue;
        seen.add(h.url);
        out.push({ kind: 'history', title: h.title || h.url, subtitle: h.url, value: h.url });
      }
    }

    // Internal about: pages
    if (q.startsWith('about') || q.startsWith('hea') || q === 'settings' || q === 'history' || q === 'arch') {
      for (const [url, label] of Object.entries(INTERNAL_PAGES)) {
        if (!seen.has(url) && (url.includes(q) || label.toLowerCase().includes(q))) {
          seen.add(url);
          out.push({ kind: 'internal', title: label, subtitle: url, value: url });
        }
      }
    }

    // Remote suggestions
    for (const s of remoteSuggest) {
      const target = resolveOmniboxInput(s, settings.searchEngine);
      if (!seen.has(target)) {
        seen.add(target);
        out.push({ kind: 'search', title: s, subtitle: `Search with ${settings.searchEngine.toUpperCase()}`, value: target });
      }
    }

    return out.slice(0, 8);
  }, [draft, focused, bookmarks, history, remoteSuggest, settings.searchEngine]);

  const submit = (raw: string) => {
    const dest = resolveOmniboxInput(raw, settings.searchEngine);
    setFocused(false);
    setSelectedIdx(-1);
    inputRef.current?.blur();
    onNavigate(dest);
  };

  return (
    <div
      className="relative flex h-[44px] items-center gap-1.5 px-2.5 shrink-0"
      style={{
        background: 'var(--bg-toolbar)',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      {/* Nav buttons */}
      <div className="flex items-center gap-0.5 shrink-0">
        <NavButton icon={<ArrowLeft className="h-4 w-4" />} title="Back (Alt+Left)" disabled={!canBack} onClick={onBack} />
        <NavButton icon={<ArrowRight className="h-4 w-4" />} title="Forward (Alt+Right)" disabled={!canForward} onClick={onForward} />
        <NavButton
          icon={<RotateCw className={`h-3.5 w-3.5 ${tab.loading ? 'animate-spin' : ''}`} />}
          title="Reload"
          onClick={onReload}
        />
        <NavButton icon={<Home className="h-3.5 w-3.5" />} title="New Tab" onClick={onHome} />
      </div>

      {/* Main Omnibox pill */}
      <div className="relative flex flex-1 items-center min-w-0">
        <div
          className="relative flex h-[32px] w-full items-center gap-1.5 rounded-full px-2 transition-all"
          style={{
            background: focused ? 'var(--bg-omnibox-focus)' : 'var(--bg-omnibox)',
            border: `1.5px solid ${focused ? (tab.privateMode ? 'var(--private)' : 'var(--accent)') : 'transparent'}`,
            boxShadow: focused ? '0 0 0 3px rgba(37,99,235,0.12)' : 'none',
          }}
        >
          {/* Connection / Proxy info button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setSiteInfoOpen((v) => !v)}
              title="Site & proxy connection info (0 Service Workers)"
              className="flex h-6 items-center gap-1 rounded-full px-1.5 text-[11px] font-medium transition hover:bg-black/6 cursor-pointer"
              style={{
                color: tab.privateMode
                  ? 'var(--private)'
                  : internal
                  ? 'var(--accent)'
                  : isHttps
                  ? 'var(--success)'
                  : 'var(--warn)',
              }}
            >
              {internal ? (
                <Cpu className="h-3.5 w-3.5" />
              ) : isHttps ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {tab.privateMode && <span className="hidden sm:inline">Private</span>}
            </button>

            {siteInfoOpen && (
              <SiteInfoPopover
                tab={tab}
                settings={settings}
                onClose={() => setSiteInfoOpen(false)}
                onSwitchMode={onSwitchMode}
                onReload={onReload}
                onToggleAdblock={onToggleAdblock}
              />
            )}
          </div>

          {/* Input */}
          <input
            ref={inputRef}
            value={draft}
            onFocus={() => {
              setFocused(true);
              setSelectedIdx(-1);
              setDraft(formatDisplayUrl(tab.url));
              setTimeout(() => inputRef.current?.select(), 0);
            }}
            onBlur={() => {
              setTimeout(() => {
                setFocused(false);
                setSelectedIdx(-1);
              }, 140);
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              setSelectedIdx(-1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(i + 1, suggestions.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(i - 1, -1));
              } else if (e.key === 'Escape') {
                setFocused(false);
                inputRef.current?.blur();
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (selectedIdx >= 0 && suggestions[selectedIdx]) {
                  const chosen = suggestions[selectedIdx];
                  setFocused(false);
                  inputRef.current?.blur();
                  onNavigate(chosen.value);
                } else {
                  submit(draft);
                }
              }
            }}
            placeholder="Search or enter website URL (try @wiki, @gh, about:architecture)…"
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            style={{ color: 'var(--text)' }}
          />

          {/* Right inline omnibox pills */}
          {!internal && (
            <div className="flex items-center gap-1 shrink-0">
              {tab.blockedCount > 0 && (
                <button
                  onClick={() => setSiteInfoOpen(true)}
                  title={`${tab.blockedCount} ad/tracker requests blocked`}
                  className="hidden sm:flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums cursor-pointer"
                  style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
                >
                  <Shield className="h-2.5 w-2.5" />
                  {tab.blockedCount}
                </button>
              )}

              {/* Mode switcher pill */}
              <div
                className="hidden md:flex items-center rounded-full p-0.5 text-[10.5px] font-semibold"
                style={{ background: 'var(--bg-surface-3)' }}
              >
                <ModeChip active={tab.mode === 'proxy'} label="Proxy" onClick={() => onSwitchMode('proxy')} title="Service-workerless rewriting proxy" />
                <ModeChip active={tab.mode === 'reader'} icon={<BookOpen className="h-2.5 w-2.5" />} label="Reader" onClick={() => onSwitchMode('reader')} title="Clean distraction-free Reader mode" />
                <ModeChip active={tab.mode === 'direct'} icon={<Radio className="h-2.5 w-2.5" />} label="Direct" onClick={() => onSwitchMode('direct')} title="Direct iframe (zero proxy bandwidth)" />
              </div>

              <button
                onClick={onToggleBookmark}
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-black/8 cursor-pointer"
                style={{ color: isBookmarked ? '#eab308' : 'var(--text-muted)' }}
              >
                <Star className="h-3.5 w-3.5" fill={isBookmarked ? '#eab308' : 'none'} />
              </button>
            </div>
          )}
        </div>

        {/* Autocomplete dropdown */}
        {focused && suggestions.length > 0 && (
          <div
            className="absolute left-0 right-0 top-[36px] z-50 overflow-hidden rounded-2xl py-1.5"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            {suggestions.map((s, idx) => {
              const active = idx === selectedIdx;
              const Icon =
                s.kind === 'bookmark'
                  ? Bookmark
                  : s.kind === 'history'
                  ? History
                  : s.kind === 'internal'
                  ? Cpu
                  : s.kind === 'url'
                  ? Globe
                  : Search;
              return (
                <button
                  key={`${s.kind}-${s.value}-${idx}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setFocused(false);
                    inputRef.current?.blur();
                    onNavigate(s.value);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12.5px] transition cursor-pointer"
                  style={{
                    background: active ? 'var(--accent-soft)' : 'transparent',
                    color: 'var(--text)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }} />
                  <span className="truncate font-medium">{s.title}</span>
                  <span className="truncate text-[11px] font-mono-url ml-auto max-w-[45%]" style={{ color: 'var(--text-muted)' }}>
                    {s.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact zoom pill (visible when zoomed or on desktop) */}
      {!internal && (
        <div className="hidden lg:flex items-center gap-0.5 rounded-full px-1 shrink-0" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
          <button
            onClick={() => onZoomChange(Math.max(0.6, +(tab.zoom - 0.1).toFixed(1)))}
            title="Zoom out"
            className="rounded-full p-1 hover:bg-black/8 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            onClick={() => onZoomChange(1)}
            title="Reset zoom"
            className="px-1 text-[10.5px] font-medium tabular-nums cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            {Math.round(tab.zoom * 100)}%
          </button>
          <button
            onClick={() => onZoomChange(Math.min(1.8, +(tab.zoom + 0.1).toFixed(1)))}
            title="Zoom in"
            className="rounded-full p-1 hover:bg-black/8 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Animated loading progress line */}
      {tab.loading && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden" style={{ background: 'transparent' }}>
          <div
            key={tab.loadSeq}
            className="px-loading-bar h-full w-full"
            style={{ background: tab.privateMode ? 'var(--private)' : 'var(--accent)' }}
          />
        </div>
      )}
    </div>
  );
};

const NavButton: React.FC<{
  icon: React.ReactNode;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}> = ({ icon, title, disabled, onClick }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={title}
    className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-black/8 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
    style={{ color: 'var(--text-secondary)' }}
  >
    {icon}
  </button>
);

const ModeChip: React.FC<{
  active: boolean;
  label: string;
  title: string;
  icon?: React.ReactNode;
  onClick: () => void;
}> = ({ active, label, title, icon, onClick }) => (
  <button
    onClick={onClick}
    title={title}
    className="flex items-center gap-1 rounded-full px-2 py-0.5 transition cursor-pointer"
    style={{
      background: active ? 'var(--bg-surface)' : 'transparent',
      color: active ? 'var(--accent)' : 'var(--text-muted)',
      boxShadow: active ? 'var(--shadow-sm)' : 'none',
    }}
  >
    {icon}
    <span>{label}</span>
  </button>
);
