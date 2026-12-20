import React, { useEffect, useRef } from 'react';
import { ChevronUp, ChevronDown, X, Search } from 'lucide-react';

interface FindBarProps {
  query: string;
  found: boolean | null;
  onChange: (q: string) => void;
  onFind: (q: string, backwards: boolean) => void;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ query, found, onChange, onFind, onClose }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <div
      className="absolute right-4 top-2 z-40 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => {
          onChange(e.target.value);
          if (e.target.value) onFind(e.target.value, false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'Enter') onFind(query, e.shiftKey);
        }}
        placeholder="Find in page…"
        className="w-48 bg-transparent text-[12.5px] outline-none"
        style={{ color: 'var(--text)' }}
      />
      {query && found === false && (
        <span className="text-[11px] font-medium" style={{ color: 'var(--danger)' }}>
          No match
        </span>
      )}
      <button
        onClick={() => onFind(query, true)}
        title="Previous match (Shift+Enter)"
        className="rounded p-1 hover:bg-black/8 cursor-pointer"
        style={{ color: 'var(--text-secondary)' }}
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={() => onFind(query, false)}
        title="Next match (Enter)"
        className="rounded p-1 hover:bg-black/8 cursor-pointer"
        style={{ color: 'var(--text-secondary)' }}
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onClose}
        title="Close (Esc)"
        className="rounded p-1 hover:bg-black/8 cursor-pointer"
        style={{ color: 'var(--text-muted)' }}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
