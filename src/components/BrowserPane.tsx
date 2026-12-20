import React, { useEffect, useMemo, useRef } from 'react';
import type { BookmarkItem, BrowserSettings, BrowserTab, HistoryEntry, SearchEngineId, ViewMode } from '../types';
import { buildProxyEndpoint } from '../lib/codec';
import { isInternalUrl } from '../lib/url';
import { NewTabPage } from './NewTabPage';
import { ReaderView } from './ReaderView';
import { SettingsPage } from './SettingsPage';
import { HistoryPage } from './HistoryPage';
import { BookmarksPage } from './BookmarksPage';
import { ArchitecturePage } from './ArchitecturePage';

interface BrowserPaneProps {
  tab: BrowserTab;
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  isVisible: boolean;
  findCommand: { seq: number; query: string; backwards: boolean } | null;
  onNavigate: (url: string, opts?: { newTab?: boolean; replace?: boolean; fromShell?: boolean }) => void;
  onShimPageInfo: (info: { url?: string; title?: string; favicon?: string; blockedCount?: number }) => void;
  onShimBlocked: (url: string, count: number) => void;
  onShimLoading: (loading: boolean) => void;
  onSwitchMode: (mode: ViewMode) => void;
  onFindResult: (found: boolean) => void;
  onForwardedKey: (payload: { key: string; ctrl: boolean; alt: boolean; shift: boolean }) => void;
  onUpdateSettings: (patch: Partial<BrowserSettings>) => void;
  onChangeEngine: (engine: SearchEngineId) => void;
  onAddBookmark: (title: string, url: string) => void;
  onRemoveBookmark: (id: string) => void;
  onReplaceBookmarks: (items: BookmarkItem[]) => void;
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
  onGoHome: () => void;
}

export const BrowserPane: React.FC<BrowserPaneProps> = ({
  tab,
  settings,
  bookmarks,
  history,
  isVisible,
  findCommand,
  onNavigate,
  onShimPageInfo,
  onShimBlocked,
  onShimLoading,
  onSwitchMode,
  onFindResult,
  onForwardedKey,
  onUpdateSettings,
  onChangeEngine,
  onAddBookmark,
  onRemoveBookmark,
  onReplaceBookmarks,
  onDeleteHistory,
  onClearHistory,
  onGoHome,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const internal = isInternalUrl(tab.url);

  // Only recompute iframe src when shell triggers navigation (loadSeq), mode, or privateMode changes.
  // Internal link clicks/SPA pushState update tab.url WITHOUT bumping loadSeq, preventing reload loops!
  const iframeSrc = useMemo(() => {
    if (internal || tab.mode === 'reader') return '';
    if (tab.mode === 'direct') return tab.url;
    return buildProxyEndpoint(tab.url, {
      codec: settings.codec,
      privateMode: tab.privateMode,
      adblock: settings.adblock,
      ua: settings.userAgent,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.loadSeq, tab.mode, tab.privateMode, internal, settings.codec, settings.adblock, settings.userAgent]);

  // Listen to postMessage from THIS pane's iframe only
  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      const win = iframeRef.current?.contentWindow;
      if (!win || ev.source !== win) return;
      const data = ev.data;
      if (!data || !data.__px) return;

      const p = data.payload || {};
      switch (data.type) {
        case 'ready':
          onShimLoading(false);
          if (typeof p.blockedCount === 'number') {
            onShimPageInfo({ url: p.url, blockedCount: p.blockedCount });
          }
          break;
        case 'page-info':
          onShimLoading(false);
          onShimPageInfo({
            url: p.url,
            title: p.title,
            favicon: p.favicon,
            blockedCount: typeof p.blockedCount === 'number' ? p.blockedCount : undefined,
          });
          break;
        case 'title':
          onShimPageInfo({ title: p.title, url: p.url });
          break;
        case 'history':
          if (p.url) {
            onNavigate(p.url, { fromShell: false });
          }
          if (p.title) onShimPageInfo({ title: p.title });
          break;
        case 'navigate-request':
          onShimLoading(true);
          if (p.url) onNavigate(p.url, { fromShell: false });
          break;
        case 'new-tab':
          if (p.url) onNavigate(p.url, { newTab: true });
          break;
        case 'blocked':
          if (p.url) onShimBlocked(p.url, p.count || 1);
          break;
        case 'switch-mode':
          if (p.mode) onSwitchMode(p.mode as ViewMode);
          break;
        case 'go-home':
          onGoHome();
          break;
        case 'find-result':
          onFindResult(Boolean(p.found));
          break;
        case 'keydown':
          onForwardedKey(p);
          break;
        default:
          break;
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onFindResult, onForwardedKey, onGoHome, onNavigate, onShimBlocked, onShimLoading, onShimPageInfo, onSwitchMode]);

  // Apply zoom inside proxied frame via postMessage
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (win && !internal && tab.mode === 'proxy') {
      win.postMessage({ __pxShell: true, type: 'zoom', value: tab.zoom }, '*');
    }
  }, [tab.zoom, internal, tab.mode]);

  // Forward Find-in-page queries into the proxied frame
  useEffect(() => {
    if (!findCommand || !findCommand.query) return;
    const win = iframeRef.current?.contentWindow;
    if (win && !internal && tab.mode === 'proxy') {
      win.postMessage(
        { __pxShell: true, type: 'find', query: findCommand.query, backwards: findCommand.backwards },
        '*'
      );
    }
  }, [findCommand, internal, tab.mode]);

  if (!isVisible && internal) {
    return null;
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ display: isVisible ? 'block' : 'none', background: 'var(--bg-surface)' }}
    >
      {internal ? (
        tab.url === 'about:settings' ? (
          <SettingsPage
            settings={settings}
            bookmarks={bookmarks}
            onUpdate={onUpdateSettings}
            onReplaceBookmarks={onReplaceBookmarks}
            onClearHistory={onClearHistory}
          />
        ) : tab.url === 'about:history' ? (
          <HistoryPage
            history={history}
            onOpen={(u, newTab) => onNavigate(u, { newTab })}
            onDelete={onDeleteHistory}
            onClearAll={onClearHistory}
          />
        ) : tab.url === 'about:bookmarks' ? (
          <BookmarksPage
            bookmarks={bookmarks}
            searchEngine={settings.searchEngine}
            onOpen={(u, newTab) => onNavigate(u, { newTab })}
            onAdd={onAddBookmark}
            onDelete={onRemoveBookmark}
          />
        ) : tab.url === 'about:architecture' ? (
          <ArchitecturePage onNavigate={(u) => onNavigate(u)} />
        ) : (
          <NewTabPage
            settings={settings}
            bookmarks={bookmarks}
            privateMode={tab.privateMode}
            onNavigate={(u) => onNavigate(u)}
            onChangeEngine={onChangeEngine}
            onAddBookmark={onAddBookmark}
            onRemoveBookmark={onRemoveBookmark}
          />
        )
      ) : tab.mode === 'reader' ? (
        <ReaderView
          url={tab.url}
          settings={settings}
          privateMode={tab.privateMode}
          loadSeq={tab.loadSeq}
          onNavigate={(u) => onNavigate(u)}
          onSwitchToProxy={() => onSwitchMode('proxy')}
          onTitleUpdate={(title) => onShimPageInfo({ title })}
          onLoadingChange={onShimLoading}
        />
      ) : (
        <iframe
          ref={iframeRef}
          key={`${tab.id}-${tab.loadSeq}-${tab.mode}-${tab.privateMode ? 'p' : 'n'}`}
          src={iframeSrc}
          title={tab.title || tab.url}
          onLoad={() => onShimLoading(false)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals allow-presentation"
          allow="fullscreen; clipboard-read; clipboard-write; autoplay; picture-in-picture"
          className="h-full w-full border-0 bg-white"
        />
      )}
    </div>
  );
};
