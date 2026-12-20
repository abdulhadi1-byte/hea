import React, { useState } from 'react';
import { Bookmark, Plus, Trash2, ExternalLink, Search, Cpu } from 'lucide-react';
import type { BookmarkItem, SearchEngineId } from '../types';
import { buildFaviconEndpoint } from '../lib/codec';
import { isInternalUrl, resolveOmniboxInput } from '../lib/url';

interface BookmarksPageProps {
  bookmarks: BookmarkItem[];
  searchEngine: SearchEngineId;
  onOpen: (url: string, newTab?: boolean) => void;
  onAdd: (title: string, url: string) => void;
  onDelete: (id: string) => void;
}

export const BookmarksPage: React.FC<BookmarksPageProps> = ({ bookmarks, searchEngine, onOpen, onAdd, onDelete }) => {
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');

  const filtered = bookmarks.filter((b) => {
    const q = query.trim().toLowerCase();
    return !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q);
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const resolved = resolveOmniboxInput(url, searchEngine);
    onAdd(title.trim() || resolved, resolved);
    setTitle('');
    setUrl('');
  };

  return (
    <div className="h-full overflow-auto px-5 py-8" style={{ background: 'var(--bg-surface)' }}>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center gap-2.5">
          <Bookmark className="h-6 w-6" style={{ color: 'var(--accent)' }} />
          <div>
            <h1 className="text-xl font-bold tracking-tight">Bookmarks</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {bookmarks.length} saved bookmark{bookmarks.length === 1 ? '' : 's'} · Exportable from Settings
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAdd}
          className="flex flex-wrap items-center gap-2 rounded-2xl p-3"
          style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)' }}
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className="w-40 rounded-lg px-3 py-1.5 text-xs outline-none"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text)' }}
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            required
            className="flex-1 min-w-[180px] rounded-lg px-3 py-1.5 text-xs outline-none font-mono-url"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text)' }}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Plus className="h-3.5 w-3.5" /> Add Bookmark
          </button>
        </form>

        <div
          className="flex items-center gap-2 rounded-xl px-3 py-2"
          style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter bookmarks…"
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text)' }}
          />
        </div>

        <div className="divide-y rounded-2xl overflow-hidden" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No bookmarks found.
            </div>
          ) : (
            filtered.map((bm) => (
              <div
                key={bm.id}
                onClick={() => onOpen(bm.url)}
                className="group flex items-center gap-3 px-4 py-2.5 text-[13px] transition hover:bg-black/4 cursor-pointer"
              >
                {isInternalUrl(bm.url) ? (
                  <Cpu className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                ) : (
                  <img
                    src={buildFaviconEndpoint(bm.url)}
                    alt=""
                    className="h-4 w-4 shrink-0 rounded-sm object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/favicon.svg';
                    }}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{bm.title}</div>
                  <div className="truncate text-[11px] font-mono-url" style={{ color: 'var(--text-muted)' }}>
                    {bm.url}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen(bm.url, true);
                  }}
                  title="Open in new tab"
                  className="rounded p-1 opacity-0 group-hover:opacity-100 hover:bg-black/10 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(bm.id);
                  }}
                  title="Delete bookmark"
                  className="rounded p-1 opacity-0 group-hover:opacity-100 hover:bg-black/10 cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
