import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, Globe, AlertCircle, RefreshCw, ArrowUpRight } from 'lucide-react';
import type { BrowserSettings, ReaderArticle } from '../types';

interface ReaderViewProps {
  url: string;
  settings: BrowserSettings;
  privateMode: boolean;
  loadSeq: number;
  onNavigate: (url: string) => void;
  onSwitchToProxy: () => void;
  onTitleUpdate: (title: string) => void;
  onLoadingChange: (loading: boolean) => void;
}

export const ReaderView: React.FC<ReaderViewProps> = ({
  url,
  settings,
  privateMode,
  loadSeq,
  onNavigate,
  onSwitchToProxy,
  onTitleUpdate,
  onLoadingChange,
}) => {
  const [article, setArticle] = useState<ReaderArticle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<'paper' | 'sepia' | 'slate'>('paper');
  const [font, setFont] = useState<'serif' | 'sans' | 'mono'>('serif');
  const [fontSize, setFontSize] = useState(17);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    onLoadingChange(true);

    const params = new URLSearchParams({
      u: url,
      codec: settings.codec,
      p: privateMode ? '1' : '0',
      ab: settings.adblock ? '1' : '0',
      ua: settings.userAgent,
    });

    fetch('/api/reader?' + params.toString())
      .then((r) => r.json())
      .then((data: ReaderArticle) => {
        if (!active) return;
        if (!data.ok) {
          setError(data.error || 'Could not extract readable content.');
          setArticle(null);
        } else {
          setArticle(data);
          onTitleUpdate(data.title || url);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Network error while extracting article.');
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        onLoadingChange(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, loadSeq, privateMode, settings.userAgent]);

  const palette =
    theme === 'sepia'
      ? { bg: '#f6efdf', fg: '#2f2518', muted: '#75644a', border: '#e2d4ba' }
      : theme === 'slate'
      ? { bg: '#11151d', fg: '#e5e9f0', muted: '#8b95a7', border: '#242b38' }
      : { bg: '#fcfcfd', fg: '#151921', muted: '#5e6a7c', border: '#e6eaf0' };

  const fontFamily =
    font === 'serif'
      ? 'Georgia, "Charter", "Iowan Old Style", Cambria, serif'
      : font === 'mono'
      ? 'ui-monospace, "JetBrains Mono", SFMono-Regular, Menlo, monospace'
      : '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-8" style={{ background: 'var(--bg-surface)' }}>
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-t-transparent" style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }} />
          <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            Extracting clean article…
          </div>
          <div className="text-xs font-mono-url" style={{ color: 'var(--text-muted)' }}>
            {url}
          </div>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="flex h-full items-center justify-center p-8" style={{ background: 'var(--bg-surface)' }}>
        <div
          className="max-w-md rounded-2xl p-6 text-center"
          style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)' }}
        >
          <AlertCircle className="mx-auto mb-3 h-8 w-8" style={{ color: 'var(--warn)' }} />
          <h2 className="text-base font-semibold">Reader Mode unavailable</h2>
          <p className="mt-1.5 text-sm" style={{ color: 'var(--text-muted)' }}>
            {error || 'This page does not have enough article text to format.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              onClick={onSwitchToProxy}
              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              Open in Proxy Mode
            </button>
            <button
              onClick={() => onNavigate(url)}
              className="flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{ background: 'var(--bg-surface-3)', color: 'var(--text)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto transition-colors" style={{ background: palette.bg, color: palette.fg }}>
      {/* Floating toolbar */}
      <div
        className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-2 backdrop-blur-md"
        style={{ background: palette.bg + 'e6', borderBottom: `1px solid ${palette.border}` }}
      >
        <div className="flex items-center gap-2 text-xs" style={{ color: palette.muted }}>
          <BookOpen className="h-3.5 w-3.5" />
          <span className="font-semibold">Reader Mode</span>
          <span>·</span>
          <span className="flex items-center gap-1 tabular-nums">
            <Clock className="h-3 w-3" /> {article.readingMinutes} min read ({article.wordCount.toLocaleString()} words)
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11.5px]">
          {(['paper', 'sepia', 'slate'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className="rounded-md px-2 py-0.5 capitalize cursor-pointer"
              style={{
                border: `1px solid ${theme === t ? '#2563eb' : palette.border}`,
                fontWeight: theme === t ? 600 : 400,
              }}
            >
              {t}
            </button>
          ))}
          <span className="mx-1 opacity-30">|</span>
          {(['serif', 'sans', 'mono'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFont(f)}
              className="rounded-md px-2 py-0.5 capitalize cursor-pointer"
              style={{
                border: `1px solid ${font === f ? '#2563eb' : palette.border}`,
                fontWeight: font === f ? 600 : 400,
              }}
            >
              {f}
            </button>
          ))}
          <span className="mx-1 opacity-30">|</span>
          <button
            onClick={() => setFontSize((s) => Math.max(13, s - 2))}
            className="rounded-md px-2 py-0.5 cursor-pointer"
            style={{ border: `1px solid ${palette.border}` }}
          >
            A−
          </button>
          <button
            onClick={() => setFontSize((s) => Math.min(25, s + 2))}
            className="rounded-md px-2 py-0.5 cursor-pointer"
            style={{ border: `1px solid ${palette.border}` }}
          >
            A+
          </button>
          <button
            onClick={() => setWide((w) => !w)}
            className="rounded-md px-2 py-0.5 cursor-pointer"
            style={{ border: `1px solid ${palette.border}` }}
          >
            {wide ? 'Narrow' : 'Wide'}
          </button>
          <button
            onClick={onSwitchToProxy}
            className="ml-1 flex items-center gap-1 rounded-md px-2.5 py-0.5 font-semibold text-white cursor-pointer"
            style={{ background: '#2563eb' }}
          >
            Proxy View <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Article body */}
      <article
        className="mx-auto px-6 py-10"
        style={{
          maxWidth: wide ? '900px' : '680px',
          fontFamily,
          fontSize: `${fontSize}px`,
        }}
      >
        <div className="mb-3 flex items-center gap-2 text-xs font-sans" style={{ color: palette.muted }}>
          <Globe className="h-3.5 w-3.5" />
          <span>{article.siteName || article.host}</span>
          {article.byline && (
            <>
              <span>·</span>
              <span>{article.byline}</span>
            </>
          )}
        </div>
        <h1 className="mb-6 text-3xl font-bold leading-tight tracking-tight">{article.title}</h1>
        <div
          className="reader-prose"
          dangerouslySetInnerHTML={{ __html: article.content }}
          onClick={(e) => {
            const target = (e.target as HTMLElement).closest('a[data-px-link]') as HTMLAnchorElement | null;
            if (target && target.href) {
              e.preventDefault();
              onNavigate(target.getAttribute('href') || target.href);
            }
          }}
        />
      </article>
    </div>
  );
};
