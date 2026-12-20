import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import type {
  BookmarkItem,
  BrowserSettings,
  BrowserTab,
  ClosedTabSnapshot,
  HistoryEntry,
  SearchEngineId,
  TabEventLog,
  ViewMode,
} from '../types';
import {
  applyTabCloak,
  loadBookmarks,
  loadHistory,
  loadSettings,
  saveBookmarks,
  saveHistory,
  saveSettings,
  uid,
} from '../lib/storage';
import { getHostLabel, getInternalTitle, isInternalUrl, safeUrlEquals } from '../lib/url';
import { TabBar } from './TabBar';
import { Omnibox } from './Omnibox';
import { BookmarkBar } from './BookmarkBar';
import { FindBar } from './FindBar';
import { DevDrawer } from './DevDrawer';
import { BrowserPane } from './BrowserPane';

function makeTab(url: string, mode: ViewMode, privateMode = false): BrowserTab {
  const internal = isInternalUrl(url);
  return {
    id: uid('tab'),
    title: internal ? getInternalTitle(url) : getHostLabel(url),
    url,
    mode,
    privateMode,
    pinned: false,
    favicon: '',
    loading: !internal,
    loadSeq: 1,
    history: [url],
    historyIndex: 0,
    zoom: 1,
    blockedCount: 0,
    logs: [{ id: uid('log'), time: Date.now(), type: 'info', message: `Opened ${url} (${mode}, service-workerless)` }],
  };
}

function appendLog(tab: BrowserTab, type: TabEventLog['type'], message: string): TabEventLog[] {
  const next = [...tab.logs, { id: uid('log'), time: Date.now(), type, message }];
  return next.length > 60 ? next.slice(next.length - 60) : next;
}

export const BrowserShell: React.FC = () => {
  const [settings, setSettings] = useState<BrowserSettings>(() => loadSettings());
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => loadBookmarks());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [makeTab('about:newtab', loadSettings().defaultMode, false)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [closedTabs, setClosedTabs] = useState<ClosedTabSnapshot[]>([]);
  const [focusMode, setFocusMode] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findFound, setFindFound] = useState<boolean | null>(null);
  const [findCommand, setFindCommand] = useState<{ seq: number; query: string; backwards: boolean } | null>(null);
  const [omniboxFocusTrigger, setOmniboxFocusTrigger] = useState(0);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  const lastEscTimeRef = useRef<number>(0);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const splitTab = splitTabId && splitTabId !== activeTab.id ? tabs.find((t) => t.id === splitTabId) || null : null;

  // Theme resolution
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveTheme: 'light' | 'dark' =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
  }, [effectiveTheme]);

  // Tab cloak & title sync
  useEffect(() => {
    applyTabCloak(settings, activeTab?.url === 'about:newtab' ? '' : activeTab?.title);
  }, [settings, activeTab?.title, activeTab?.url]);

  // Persist settings, bookmarks, history
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveBookmarks(bookmarks), [bookmarks]);
  useEffect(() => saveHistory(history), [history]);

  const recordVisit = useCallback(
    (url: string, title: string, privateMode: boolean) => {
      if (privateMode || !settings.recordHistory || isInternalUrl(url)) return;
      setHistory((prev) => {
        const cleanTitle = title || getHostLabel(url);
        if (prev.length > 0 && safeUrlEquals(prev[0].url, url)) {
          if (prev[0].title === cleanTitle) return prev;
          const next = [...prev];
          next[0] = { ...prev[0], title: cleanTitle };
          return next;
        }
        return [{ id: uid('h'), url, title: cleanTitle, visitedAt: Date.now() }, ...prev].slice(0, 500);
      });
    },
    [settings.recordHistory]
  );

  const updateSettings = useCallback((patch: Partial<BrowserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const createTab = useCallback(
    (url = 'about:newtab', opts?: { privateMode?: boolean; activate?: boolean; mode?: ViewMode }) => {
      const next = makeTab(url, opts?.mode || settings.defaultMode, Boolean(opts?.privateMode));
      setTabs((prev) => [...prev, next]);
      if (opts?.activate !== false) {
        setActiveTabId(next.id);
      }
      return next.id;
    },
    [settings.defaultMode]
  );

  const closeTab = useCallback(
    (id: string) => {
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        if (idx === -1) return prev;
        const target = prev[idx];
        if (!target.privateMode && !isInternalUrl(target.url)) {
          setClosedTabs((c) => [{ title: target.title, url: target.url, mode: target.mode, privateMode: false }, ...c].slice(0, 15));
        }
        if (prev.length === 1) {
          const fresh = makeTab('about:newtab', settings.defaultMode, false);
          setActiveTabId(fresh.id);
          setSplitTabId(null);
          return [fresh];
        }
        const next = prev.filter((t) => t.id !== id);
        if (activeTabId === id) {
          const nextActive = next[Math.min(idx, next.length - 1)];
          setActiveTabId(nextActive.id);
        }
        if (splitTabId === id) {
          setSplitTabId(null);
        }
        return next;
      });
    },
    [activeTabId, splitTabId, settings.defaultMode]
  );

  const navigateTab = useCallback(
    (tabId: string, url: string, opts?: { newTab?: boolean; fromShell?: boolean }) => {
      if (opts?.newTab) {
        createTab(url, { privateMode: tabs.find((t) => t.id === tabId)?.privateMode });
        return;
      }
      const fromShell = opts?.fromShell !== false;
      const internal = isInternalUrl(url);

      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== tabId) return tab;
          const isSame = safeUrlEquals(tab.url, url);
          const nextHistory =
            isSame && !fromShell
              ? tab.history
              : [...tab.history.slice(0, tab.historyIndex + 1), url].slice(-80);
          const nextIndex = isSame && !fromShell ? tab.historyIndex : nextHistory.length - 1;

          return {
            ...tab,
            url,
            title: internal ? getInternalTitle(url) : fromShell ? getHostLabel(url) : tab.title,
            loading: !internal && fromShell,
            loadSeq: fromShell ? tab.loadSeq + 1 : tab.loadSeq,
            history: nextHistory,
            historyIndex: nextIndex,
            blockedCount: fromShell && !isSame ? 0 : tab.blockedCount,
            logs: appendLog(tab, 'nav', `${fromShell ? 'Go' : 'Link'} → ${url}`),
          };
        })
      );

      const targetTab = tabs.find((t) => t.id === tabId);
      if (targetTab && !internal && fromShell) {
        recordVisit(url, getHostLabel(url), targetTab.privateMode);
      }
    },
    [createTab, recordVisit, tabs]
  );

  const goBack = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId || t.historyIndex <= 0) return t;
        const nextIdx = t.historyIndex - 1;
        const nextUrl = t.history[nextIdx];
        const internal = isInternalUrl(nextUrl);
        return {
          ...t,
          url: nextUrl,
          title: internal ? getInternalTitle(nextUrl) : getHostLabel(nextUrl),
          historyIndex: nextIdx,
          loading: !internal,
          loadSeq: t.loadSeq + 1,
          logs: appendLog(t, 'nav', `Back → ${nextUrl}`),
        };
      })
    );
  }, []);

  const goForward = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId || t.historyIndex >= t.history.length - 1) return t;
        const nextIdx = t.historyIndex + 1;
        const nextUrl = t.history[nextIdx];
        const internal = isInternalUrl(nextUrl);
        return {
          ...t,
          url: nextUrl,
          title: internal ? getInternalTitle(nextUrl) : getHostLabel(nextUrl),
          historyIndex: nextIdx,
          loading: !internal,
          loadSeq: t.loadSeq + 1,
          logs: appendLog(t, 'nav', `Forward → ${nextUrl}`),
        };
      })
    );
  }, []);

  const reloadTab = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        if (isInternalUrl(t.url)) return t;
        return {
          ...t,
          loading: true,
          loadSeq: t.loadSeq + 1,
          blockedCount: 0,
          logs: appendLog(t, 'nav', `Reload ${t.url}`),
        };
      })
    );
  }, []);

  const switchMode = useCallback((tabId: string, mode: ViewMode) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              mode,
              loading: !isInternalUrl(t.url),
              loadSeq: t.loadSeq + 1,
              logs: appendLog(t, 'mode', `Switched mode → ${mode.toUpperCase()}`),
            }
          : t
      )
    );
  }, []);

  const reopenClosed = useCallback(() => {
    setClosedTabs((prev) => {
      if (!prev.length) return prev;
      const [first, ...rest] = prev;
      createTab(first.url, { mode: first.mode, privateMode: first.privateMode });
      return rest;
    });
  }, [createTab]);

  const toggleSplit = useCallback(() => {
    if (splitTabId) {
      setSplitTabId(null);
      return;
    }
    const other = tabs.find((t) => t.id !== activeTabId);
    if (other) {
      setSplitTabId(other.id);
    } else {
      const newId = createTab('about:architecture', { activate: false });
      setSplitTabId(newId);
    }
  }, [activeTabId, createTab, splitTabId, tabs]);

  const handleReorderTabs = useCallback((fromId: string, toId: string) => {
    setTabs((prev) => {
      const fromIdx = prev.findIndex((t) => t.id === fromId);
      const toIdx = prev.findIndex((t) => t.id === toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }, []);

  const toggleBookmark = useCallback(
    (tab: BrowserTab) => {
      if (isInternalUrl(tab.url)) return;
      setBookmarks((prev) => {
        const exists = prev.find((b) => safeUrlEquals(b.url, tab.url));
        if (exists) return prev.filter((b) => b.id !== exists.id);
        return [...prev, { id: uid('bm'), title: tab.title || getHostLabel(tab.url), url: tab.url, createdAt: Date.now() }];
      });
    },
    []
  );

  const addBookmark = useCallback((title: string, url: string) => {
    setBookmarks((prev) => {
      if (prev.some((b) => safeUrlEquals(b.url, url))) return prev;
      return [...prev, { id: uid('bm'), title, url, createdAt: Date.now() }];
    });
  }, []);

  const triggerPanic = useCallback(() => {
    if (settings.panicHotkey === 'off') return;
    const dest = settings.panicUrl || 'about:newtab';
    if (/^https?:\/\//i.test(dest)) {
      window.location.href = dest;
    } else {
      navigateTab(activeTabId, dest, { fromShell: true });
    }
  }, [activeTabId, navigateTab, settings.panicHotkey, settings.panicUrl]);

  const handleKeyShortcut = useCallback(
    (key: string, ctrl: boolean, alt: boolean, shift: boolean) => {
      const k = key.toLowerCase();
      if (k === 'escape') {
        if (findOpen) {
          setFindOpen(false);
          return;
        }
        if (settings.panicHotkey === 'double-esc') {
          const now = Date.now();
          if (now - lastEscTimeRef.current < 450) {
            triggerPanic();
            lastEscTimeRef.current = 0;
          } else {
            lastEscTimeRef.current = now;
          }
        }
        return;
      }
      if (settings.panicHotkey === 'alt-shift-p' && alt && shift && k === 'p') {
        triggerPanic();
        return;
      }
      if (ctrl && !shift && k === 'k') {
        setOmniboxFocusTrigger((n) => n + 1);
      } else if (ctrl && !shift && k === 'f') {
        setFindOpen(true);
      } else if (ctrl && shift && k === 'b') {
        updateSettings({ showBookmarkBar: !settings.showBookmarkBar });
      } else if (ctrl && shift && k === 't') {
        reopenClosed();
      } else if (alt && k === 't') {
        createTab('about:newtab');
      } else if (alt && k === 'w') {
        closeTab(activeTabId);
      } else if (alt && k === 'l') {
        setOmniboxFocusTrigger((n) => n + 1);
      } else if (alt && k === 'arrowleft') {
        goBack(activeTabId);
      } else if (alt && k === 'arrowright') {
        goForward(activeTabId);
      }
    },
    [activeTabId, closeTab, createTab, findOpen, goBack, goForward, reopenClosed, settings.panicHotkey, settings.showBookmarkBar, triggerPanic, updateSettings]
  );

  // Global keyboard shortcuts (Chromebook-safe!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (
        (ctrl && (k === 'k' || k === 'f')) ||
        (ctrl && e.shiftKey && (k === 'b' || k === 't')) ||
        (e.altKey && (k === 't' || k === 'w' || k === 'l' || k === 'arrowleft' || k === 'arrowright')) ||
        (e.altKey && e.shiftKey && k === 'p') ||
        k === 'escape'
      ) {
        if ((ctrl && (k === 'k' || k === 'f')) || (e.altKey && (k === 't' || k === 'w' || k === 'l'))) {
          e.preventDefault();
        }
        handleKeyShortcut(e.key, ctrl, e.altKey, e.shiftKey);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyShortcut]);

  const isActiveBookmarked = bookmarks.some((b) => safeUrlEquals(b.url, activeTab.url));

  const handleFind = (q: string, backwards: boolean) => {
    setFindCommand((prev) => ({ seq: (prev?.seq || 0) + 1, query: q, backwards }));
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden" style={{ background: 'var(--bg-surface)', color: 'var(--text)' }}>
      {/* Top browser chrome */}
      {!focusMode && (
        <>
          <TabBar
            tabs={tabs}
            activeTabId={activeTab.id}
            splitTabId={splitTab?.id || null}
            canReopenClosed={closedTabs.length > 0}
            effectiveTheme={effectiveTheme}
            themeMode={settings.theme}
            focusMode={focusMode}
            devOpen={devOpen}
            onSelectTab={(id) => {
              if (splitTab && id === splitTab.id) {
                setActiveTabId(id);
                setSplitTabId(activeTab.id);
              } else {
                setActiveTabId(id);
              }
            }}
            onCloseTab={closeTab}
            onNewTab={(priv) => createTab('about:newtab', { privateMode: priv })}
            onPinTab={(id) =>
              setTabs((prev) => {
                const updated = prev.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t));
                return [...updated.filter((t) => t.pinned), ...updated.filter((t) => !t.pinned)];
              })
            }
            onDuplicateTab={(id) => {
              const src = tabs.find((t) => t.id === id);
              if (src) createTab(src.url, { privateMode: src.privateMode, mode: src.mode });
            }}
            onReorderTabs={handleReorderTabs}
            onReopenClosed={reopenClosed}
            onToggleSplit={toggleSplit}
            onCycleTheme={() =>
              updateSettings({ theme: effectiveTheme === 'dark' ? 'light' : 'dark' })
            }
            onToggleFocus={() => setFocusMode(true)}
            onToggleDev={() => setDevOpen((o) => !o)}
            onNavigateInternal={(u) => navigateTab(activeTab.id, u, { fromShell: true })}
          />

          <Omnibox
            tab={activeTab}
            settings={settings}
            bookmarks={bookmarks}
            history={history}
            isBookmarked={isActiveBookmarked}
            focusTrigger={omniboxFocusTrigger}
            onNavigate={(u) => navigateTab(activeTab.id, u, { fromShell: true })}
            onBack={() => goBack(activeTab.id)}
            onForward={() => goForward(activeTab.id)}
            onReload={() => reloadTab(activeTab.id)}
            onHome={() => navigateTab(activeTab.id, settings.homeUrl || 'about:newtab', { fromShell: true })}
            onToggleBookmark={() => toggleBookmark(activeTab)}
            onSwitchMode={(m) => switchMode(activeTab.id, m)}
            onToggleAdblock={() => {
              updateSettings({ adblock: !settings.adblock });
              reloadTab(activeTab.id);
            }}
            onZoomChange={(z) =>
              setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, zoom: z } : t)))
            }
          />

          {settings.showBookmarkBar && (
            <BookmarkBar
              bookmarks={bookmarks}
              onOpen={(u, newTab) => navigateTab(activeTab.id, u, { newTab, fromShell: true })}
              onRemove={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
              onAddCurrent={() => {
                if (!isInternalUrl(activeTab.url)) {
                  addBookmark(activeTab.title || getHostLabel(activeTab.url), activeTab.url);
                } else {
                  navigateTab(activeTab.id, 'about:bookmarks', { fromShell: true });
                }
              }}
            />
          )}
        </>
      )}

      {/* Viewport (supports Split View side-by-side!) */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {focusMode && (
          <button
            onClick={() => setFocusMode(false)}
            title="Exit Focus Mode"
            className="absolute right-3 top-3 z-50 flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md cursor-pointer"
            style={{ background: 'var(--bg-surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            <Minimize2 className="h-3.5 w-3.5" /> Show Bar
          </button>
        )}

        {findOpen && (
          <FindBar
            query={findQuery}
            found={findFound}
            onChange={(q) => {
              setFindQuery(q);
              setFindFound(null);
            }}
            onFind={handleFind}
            onClose={() => {
              setFindOpen(false);
              setFindFound(null);
            }}
          />
        )}

        <div className={`grid flex-1 min-w-0 min-h-0 ${splitTab ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            const isSplit = splitTab?.id === tab.id;
            const visible = isActive || isSplit;
            return (
              <div
                key={tab.id}
                className="relative h-full w-full min-w-0 min-h-0"
                style={{
                  display: visible ? 'block' : 'none',
                  borderLeft: isSplit ? '1px solid var(--border)' : 'none',
                }}
              >
                <BrowserPane
                  tab={tab}
                  settings={settings}
                  bookmarks={bookmarks}
                  history={history}
                  isVisible={visible}
                  findCommand={isActive ? findCommand : null}
                  onNavigate={(u, opts) => navigateTab(tab.id, u, opts)}
                  onShimPageInfo={(info) => {
                    setTabs((prev) =>
                      prev.map((t) => {
                        if (t.id !== tab.id) return t;
                        return {
                          ...t,
                          url: info.url || t.url,
                          title: info.title || t.title,
                          favicon: info.favicon || t.favicon,
                          blockedCount: typeof info.blockedCount === 'number' ? Math.max(t.blockedCount, info.blockedCount) : t.blockedCount,
                        };
                      })
                    );
                    if (info.title && (info.url || tab.url)) {
                      const target = info.url || tab.url;
                      recordVisit(target, info.title, tab.privateMode);
                    }
                  }}
                  onShimBlocked={(blockedUrl, count) => {
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.id === tab.id
                          ? {
                              ...t,
                              blockedCount: Math.max(t.blockedCount + 1, count),
                              logs: appendLog(t, 'blocked', `Blocked tracker: ${blockedUrl}`),
                            }
                          : t
                      )
                    );
                  }}
                  onShimLoading={(loading) => {
                    setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, loading } : t)));
                  }}
                  onSwitchMode={(m) => switchMode(tab.id, m)}
                  onFindResult={(found) => {
                    if (isActive) setFindFound(found);
                  }}
                  onForwardedKey={(p) => handleKeyShortcut(p.key, p.ctrl, p.alt, p.shift)}
                  onUpdateSettings={updateSettings}
                  onChangeEngine={(eng: SearchEngineId) => updateSettings({ searchEngine: eng })}
                  onAddBookmark={addBookmark}
                  onRemoveBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
                  onReplaceBookmarks={setBookmarks}
                  onDeleteHistory={(id) => setHistory((prev) => prev.filter((h) => h.id !== id))}
                  onClearHistory={() => setHistory([])}
                  onGoHome={() => navigateTab(tab.id, 'about:newtab', { fromShell: true })}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional Proxy Inspector drawer */}
      {devOpen && !focusMode && (
        <DevDrawer tab={activeTab} settings={settings} onClose={() => setDevOpen(false)} />
      )}
    </div>
  );
};
