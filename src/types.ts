export type UrlCodec = 'xor' | 'b64' | 'plain';
export type ViewMode = 'proxy' | 'reader' | 'direct';
export type ThemeMode = 'system' | 'light' | 'dark';
export type SearchEngineId = 'ddg' | 'brave' | 'startpage' | 'wikipedia' | 'mojeek' | 'google' | 'bing';
export type UserAgentPreset = 'chromeos' | 'desktop' | 'firefox' | 'mobile' | 'lite';
export type CloakPreset = 'none' | 'docs' | 'drive' | 'canvas' | 'khan' | 'custom';
export type PanicHotkey = 'off' | 'double-esc' | 'alt-shift-p';

export interface BrowserSettings {
  codec: UrlCodec;
  defaultMode: ViewMode;
  searchEngine: SearchEngineId;
  userAgent: UserAgentPreset;
  adblock: boolean;
  showBookmarkBar: boolean;
  theme: ThemeMode;
  cloak: CloakPreset;
  cloakCustomTitle: string;
  panicHotkey: PanicHotkey;
  panicUrl: string;
  recordHistory: boolean;
  homeUrl: string;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  folder?: string;
  pinnedToNewTab?: boolean;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: number;
}

export interface TabEventLog {
  id: string;
  time: number;
  type: 'info' | 'nav' | 'blocked' | 'mode' | 'error';
  message: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string; // Real URL or about:newtab / about:settings / about:history / about:bookmarks / about:architecture
  mode: ViewMode;
  privateMode: boolean;
  pinned: boolean;
  favicon: string;
  loading: boolean;
  loadSeq: number;
  history: string[];
  historyIndex: number;
  zoom: number;
  blockedCount: number;
  error?: string;
  logs: TabEventLog[];
}

export interface ClosedTabSnapshot {
  title: string;
  url: string;
  mode: ViewMode;
  privateMode: boolean;
}

export interface HealthInfo {
  ok: boolean;
  name: string;
  mode: string;
  serviceWorker: boolean;
  runtime: string;
  ssrfProtection: boolean;
  maxResponseBytes: number;
  timeoutMs: number;
  blocklist: { domains: number; pathRules: number };
  uptimeSeconds: number;
}

export interface ReaderArticle {
  ok: boolean;
  url: string;
  host: string;
  title: string;
  byline: string;
  siteName: string;
  excerpt: string;
  content: string;
  wordCount: number;
  readingMinutes: number;
  error?: string;
}

export interface HostCookieInfo {
  proxyName: string;
  name: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  preview: string;
}
