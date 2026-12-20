import React, { useMemo, useState } from 'react';
import { History, Search, Trash2, ExternalLink } from 'lucide-react';
import type { HistoryEntry } from '../types';
import { buildFaviconEndpoint } from '../lib/codec';

interface HistoryPageProps {
  history: HistoryEntry[];
  onOpen: (url: string, newTab?: boolean) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ history, onOpen, onDelete, onClearAll }) => {
  const [query, setQuery] = useState('');

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? history.filter((h) => h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q))
      : history;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today.getTime() - 86400000);

    const groups: { label: string; items: HistoryEntry[] }[] = [
      { label: 'Today', items: [] },
      { label: 'Yesterday', items: [] },
      { label: 'Earlier', items: [] },
    ];

    for (const item of filtered) {
      if (item.visitedAt >= today.getTime()) groups[0].items.push(item);
      else if (item.visitedAt >= yesterday.getTime()) groups[1].items.push(item);
      else groups[2].items.push(item);
    }

    return groups.filter((g) => g.items.length > 0);
  }, [history, query]);

  return (
    <div className="h-full overflow-auto px-5 py-8" style={{ background: 'var(--bg-surface)' }}>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="h-6 w-6" style={{ color: 'var(--accent)' }} />
            <div>
              <h1 className="text-xl font-bold tracking-tight">History</h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {history.length} saved visit{history.length === 1 ? '' : 's'} (Private tabs are never recorded)
              </p>
            </div>
          </div>
          {history.length > 0 && (
            <button
              onClick={onClearAll}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear All
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-2 rounded-xl px-3 py-2"
          style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter history by title or URL…"
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text)' }}
          />
        </div>

        {grouped.length === 0 ? (
          <div className="rounded-2xl p-10 text-center text-sm" style={{ background: 'var(--bg-surface-2)', color: 'var(--text-muted)' }}>
            {query ? 'No matching history entries.' : 'Your browsing history is empty.'}
          </div>
        ) : (
          grouped.map((group) => (
            <section key={group.label} className="space-y-1.5">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {group.label}
              </h2>
              <div className="divide-y rounded-2xl overflow-hidden" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-center gap-3 px-3.5 py-2.5 text-[13px] transition hover:bg-black/4 cursor-pointer"
                    onClick={() => onOpen(item.url)}
                  >
                    <img
                      src={buildFaviconEndpoint(item.url)}
                      alt=""
                      className="h-4 w-4 shrink-0 rounded-sm object-contain"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/favicon.svg';
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.title || item.url}</div>
                      <div className="truncate text-[11px] font-mono-url" style={{ color: 'var(--text-muted)' }}>
                        {item.url}
                      </div>
                    </div>
                    <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {new Date(item.visitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(item.url, true);
                      }}
                      title="Open in new tab"
                      className="rounded p-1 opacity-0 group-hover:opacity-100 hover:bg-black/10 cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(item.id);
                      }}
                      title="Remove"
                      className="rounded p-1 opacity-0 group-hover:opacity-100 hover:bg-black/10 cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
};
