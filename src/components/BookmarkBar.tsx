import React from 'react';
import { Globe, Cpu, Plus, X } from 'lucide-react';
import type { BookmarkItem } from '../types';
import { buildFaviconEndpoint } from '../lib/codec';
import { isInternalUrl } from '../lib/url';

interface BookmarkBarProps {
  bookmarks: BookmarkItem[];
  onOpen: (url: string, newTab?: boolean) => void;
  onRemove: (id: string) => void;
  onAddCurrent: () => void;
}

export const BookmarkBar: React.FC<BookmarkBarProps> = ({ bookmarks, onOpen, onRemove, onAddCurrent }) => {
  return (
    <div
      className="flex h-[29px] items-center gap-1 overflow-x-auto no-scrollbar px-2.5 text-[11.5px] shrink-0"
      style={{
        background: 'var(--bg-toolbar)',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      {bookmarks.slice(0, 14).map((bm) => {
        const internal = isInternalUrl(bm.url);
        return (
          <div
            key={bm.id}
            className="group flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 transition hover:bg-black/6 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            onClick={(e) => onOpen(bm.url, e.ctrlKey || e.metaKey)}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                onOpen(bm.url, true);
              }
            }}
            title={`${bm.title} — ${bm.url}`}
          >
            {internal ? (
              <Cpu className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
            ) : (
              <img
                src={buildFaviconEndpoint(bm.url)}
                alt=""
                className="h-3 w-3 shrink-0 rounded-sm object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            )}
            <span className="max-w-[120px] truncate font-medium">{bm.title}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRemove(bm.id);
              }}
              title="Remove bookmark"
              className="hidden h-3.5 w-3.5 items-center justify-center rounded-full hover:bg-black/12 group-hover:flex cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        );
      })}
      <button
        onClick={onAddCurrent}
        title="Bookmark current page"
        className="ml-auto flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition hover:bg-black/6 cursor-pointer"
        style={{ color: 'var(--text-muted)' }}
      >
        <Plus className="h-3 w-3" />
        <span>Add</span>
      </button>
      {bookmarks.length === 0 && (
        <span className="flex items-center gap-1 px-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <Globe className="h-3 w-3" /> No bookmarks yet
        </span>
      )}
    </div>
  );
};
