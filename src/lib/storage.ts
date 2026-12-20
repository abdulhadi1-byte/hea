import type { BookmarkItem, BrowserSettings, HistoryEntry } from '../types';

const KEYS = {
  settings: 'hea_browser_v1_settings',
  bookmarks: 'hea_browser_v1_bookmarks',
  history: 'hea_browser_v1_history',
};

export const DEFAULT_SETTINGS: BrowserSettings = {
  codec: 'xor',
  defaultMode: 'proxy',
  searchEngine: 'ddg',
  userAgent: 'chromeos',
  adblock: true,
  showBookmarkBar: true,
  theme: 'system',
  cloak: 'none',
  cloakCustomTitle: 'Untitled document - Google Docs',
  panicHotkey: 'off',
  panicUrl: 'about:newtab',
  recordHistory: true,
  homeUrl: 'about:newtab',
};

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  { id: 'bm-1', title: 'GitHub', url: 'https://github.com', pinnedToNewTab: true, createdAt: 1 },
  { id: 'bm-2', title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page', pinnedToNewTab: true, createdAt: 2 },
  { id: 'bm-3', title: 'DuckDuckGo', url: 'https://html.duckduckgo.com/html/', pinnedToNewTab: true, createdAt: 3 },
  { id: 'bm-4', title: 'Hacker News', url: 'https://news.ycombinator.com', pinnedToNewTab: true, createdAt: 4 },
  { id: 'bm-5', title: 'MDN Docs', url: 'https://developer.mozilla.org/en-US/', pinnedToNewTab: true, createdAt: 5 },
  { id: 'bm-6', title: 'npm', url: 'https://www.npmjs.com', pinnedToNewTab: true, createdAt: 6 },
  { id: 'bm-7', title: 'Archive.org', url: 'https://archive.org', pinnedToNewTab: true, createdAt: 7 },
  { id: 'bm-8', title: 'Architecture', url: 'about:architecture', pinnedToNewTab: true, createdAt: 8 },
];

export const CLOAK_PRESETS: Record<string, { label: string; title: string; icon: string }> = {
  none: { label: 'Default (Hea Browser)', title: 'Hea Browser', icon: '/favicon.svg' },
  docs: {
    label: 'Google Docs',
    title: 'Untitled document - Google Docs',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="6" y="3" width="20" height="26" rx="3" fill="#4285F4"/><path d="M10 11h12M10 16h12M10 21h8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>'),
  },
  drive: {
    label: 'Google Drive',
    title: 'My Drive - Google Drive',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M11 5h10l8 14-5 8H8L3 19z" fill="#34A853"/><path d="M11 5h10l8 14H19z" fill="#FBBC05"/><path d="M11 5L3 19l5 8 8-14z" fill="#4285F4"/></svg>'),
  },
  canvas: {
    label: 'Dashboard (Canvas)',
    title: 'Dashboard',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#E13F2B"/><circle cx="16" cy="16" r="6" fill="#fff"/></svg>'),
  },
  khan: {
    label: 'Khan Academy',
    title: 'Khan Academy | Free Online Courses',
    icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#14BF96"/><circle cx="16" cy="11" r="3" fill="#fff"/><path d="M16 15c-4 0-7 3-7 7 0 2 1 3 3 3 2 0 3-2 4-5 1 3 2 5 4 5 2 0 3-1 3-3 0-4-3-7-7-7z" fill="#fff"/></svg>'),
  },
  custom: { label: 'Custom Title', title: 'Untitled', icon: '/favicon.svg' },
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSettings(): BrowserSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<BrowserSettings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: BrowserSettings): void {
  writeJson(KEYS.settings, settings);
}

export function loadBookmarks(): BookmarkItem[] {
  const saved = readJson<BookmarkItem[] | null>(KEYS.bookmarks, null);
  return Array.isArray(saved) ? saved : DEFAULT_BOOKMARKS;
}

export function saveBookmarks(items: BookmarkItem[]): void {
  writeJson(KEYS.bookmarks, items);
}

export function loadHistory(): HistoryEntry[] {
  const saved = readJson<HistoryEntry[] | null>(KEYS.history, null);
  return Array.isArray(saved) ? saved : [];
}

export function saveHistory(entries: HistoryEntry[]): void {
  writeJson(KEYS.history, entries.slice(0, 500));
}

export function exportProfileJson(settings: BrowserSettings, bookmarks: BookmarkItem[]): string {
  return JSON.stringify(
    {
      app: 'hea-browser',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      bookmarks,
    },
    null,
    2
  );
}

export function importProfileJson(raw: string): { settings?: Partial<BrowserSettings>; bookmarks?: BookmarkItem[] } | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const out: { settings?: Partial<BrowserSettings>; bookmarks?: BookmarkItem[] } = {};
    if (parsed.settings && typeof parsed.settings === 'object') {
      out.settings = parsed.settings as Partial<BrowserSettings>;
    }
    if (Array.isArray(parsed.bookmarks)) {
      out.bookmarks = parsed.bookmarks.filter(
        (b: unknown): b is BookmarkItem =>
          Boolean(b && typeof b === 'object' && typeof (b as BookmarkItem).url === 'string' && typeof (b as BookmarkItem).title === 'string')
      );
    }
    return out;
  } catch {
    return null;
  }
}

export function applyTabCloak(settings: BrowserSettings, activeTitle?: string): void {
  const preset = CLOAK_PRESETS[settings.cloak] || CLOAK_PRESETS.none;
  if (settings.cloak === 'none') {
    document.title = activeTitle ? `${activeTitle} — Hea` : 'Hea Browser';
  } else if (settings.cloak === 'custom') {
    document.title = settings.cloakCustomTitle || 'Untitled';
  } else {
    document.title = preset.title;
  }
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (link) {
    link.href = settings.cloak === 'custom' ? '/favicon.svg' : preset.icon;
  }
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
