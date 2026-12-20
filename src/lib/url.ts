import type { SearchEngineId } from '../types';

export interface SearchEngineDef {
  id: SearchEngineId;
  name: string;
  bang: string;
  url: (q: string) => string;
  note: string;
}

export const SEARCH_ENGINES: SearchEngineDef[] = [
  {
    id: 'ddg',
    name: 'DuckDuckGo Lite',
    bang: '@ddg',
    url: (q) => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
    note: 'Best for proxy (zero JS)',
  },
  {
    id: 'brave',
    name: 'Brave Search',
    bang: '@brave',
    url: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
    note: 'Private independent index',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    bang: '@wiki',
    url: (q) => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,
    note: 'Encyclopedia lookup',
  },
  {
    id: 'mojeek',
    name: 'Mojeek',
    bang: '@mj',
    url: (q) => `https://www.mojeek.com/search?q=${encodeURIComponent(q)}`,
    note: 'Independent crawler',
  },
  {
    id: 'startpage',
    name: 'Startpage',
    bang: '@sp',
    url: (q) => `https://www.startpage.com/do/search?q=${encodeURIComponent(q)}`,
    note: 'Private web results',
  },
  {
    id: 'google',
    name: 'Google',
    bang: '@g',
    url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    note: 'May show captcha on proxy',
  },
  {
    id: 'bing',
    name: 'Bing',
    bang: '@b',
    url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
    note: 'Web search',
  },
];

const EXTRA_BANGS: Record<string, (q: string) => string> = {
  '@gh': (q) => `https://github.com/search?q=${encodeURIComponent(q)}`,
  '@hn': (q) => `https://hn.algolia.com/?q=${encodeURIComponent(q)}`,
  '@mdn': (q) => `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}`,
  '@npm': (q) => `https://www.npmjs.com/search?q=${encodeURIComponent(q)}`,
  '@yt': (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  '@rd': (q) => `https://old.reddit.com/search?q=${encodeURIComponent(q)}`,
};

export const INTERNAL_PAGES: Record<string, string> = {
  'about:newtab': 'New Tab',
  'about:settings': 'Settings',
  'about:history': 'History',
  'about:bookmarks': 'Bookmarks',
  'about:architecture': 'Proxy vs. Service-Workerless',
};

export function isInternalUrl(url: string): boolean {
  return url.startsWith('about:');
}

export function getInternalTitle(url: string): string {
  return INTERNAL_PAGES[url] || 'Hea Browser';
}

export function getHostLabel(url: string): string {
  if (isInternalUrl(url)) return url;
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function resolveOmniboxInput(input: string, defaultEngine: SearchEngineId = 'ddg'): string {
  const trimmed = input.trim();
  if (!trimmed) return 'about:newtab';

  const lower = trimmed.toLowerCase();
  if (lower in INTERNAL_PAGES) return lower;
  if (lower === 'about:home' || lower === 'hea://newtab') return 'about:newtab';
  if (lower === 'hea://settings') return 'about:settings';
  if (lower === 'hea://history') return 'about:history';
  if (lower === 'hea://bookmarks') return 'about:bookmarks';
  if (lower === 'hea://architecture' || lower === 'about:compare') return 'about:architecture';

  // Quick bangs: @ddg query, @wiki query, @gh query, etc.
  const bangMatch = trimmed.match(/^(@[a-z]+)\s+(.+)$/i);
  if (bangMatch) {
    const bang = bangMatch[1].toLowerCase();
    const query = bangMatch[2].trim();
    if (EXTRA_BANGS[bang]) return EXTRA_BANGS[bang](query);
    const engine = SEARCH_ENGINES.find((e) => e.bang === bang);
    if (engine) return engine.url(query);
  }

  // Full http(s) URL
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).href;
    } catch {
      // fall through to search
    }
  }

  // Bare domain or localhost:port (no spaces, has dot or localhost:port)
  if (
    !/\s/.test(trimmed) &&
    (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed) ||
      /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(trimmed))
  ) {
    const proto = /^localhost(:\d+)?/i.test(trimmed) ? 'http://' : 'https://';
    try {
      return new URL(proto + trimmed).href;
    } catch {
      // fall through
    }
  }

  // Default search engine query
  const engine = SEARCH_ENGINES.find((e) => e.id === defaultEngine) || SEARCH_ENGINES[0];
  return engine.url(trimmed);
}

export function formatDisplayUrl(url: string): string {
  if (isInternalUrl(url)) return '';
  return url;
}

export function safeUrlEquals(a: string, b: string): boolean {
  try {
    return new URL(a).href === new URL(b).href;
  } catch {
    return a === b;
  }
}
