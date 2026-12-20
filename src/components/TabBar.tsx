import React, { useState } from 'react';
import {
  Plus,
  X,
  Pin,
  Shield,
  Columns2,
  Sun,
  Moon,
  RotateCcw,
  MoreVertical,
  History,
  Bookmark,
  Settings,
  Cpu,
  Terminal,
  Maximize2,
  Minimize2,
  Lock,
} from 'lucide-react';
import type { BrowserTab, ThemeMode } from '../types';
import { buildFaviconEndpoint } from '../lib/codec';
import { isInternalUrl } from '../lib/url';

interface TabBarProps {
  tabs: BrowserTab[];
  activeTabId: string;
  splitTabId: string | null;
  canReopenClosed: boolean;
  effectiveTheme: 'light' | 'dark';
  themeMode: ThemeMode;
  focusMode: boolean;
  devOpen: boolean;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: (privateMode?: boolean) => void;
  onPinTab: (id: string) => void;
  onDuplicateTab: (id: string) => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onReopenClosed: () => void;
  onToggleSplit: () => void;
  onCycleTheme: () => void;
  onToggleFocus: () => void;
  onToggleDev: () => void;
  onNavigateInternal: (url: string) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  splitTabId,
  canReopenClosed,
  effectiveTheme,
  focusMode,
  devOpen,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onPinTab,
  onDuplicateTab,
  onReorderTabs,
  onReopenClosed,
  onToggleSplit,
  onCycleTheme,
  onToggleFocus,
  onToggleDev,
  onNavigateInternal,
}) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className="flex h-[38px] items-end gap-1 px-2 pt-1 select-none shrink-0"
      style={{ background: 'var(--bg-chrome)', borderBottom: '1px solid var(--border-subtle)' }}
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget) onNewTab(false);
      }}
    >
      {/* Brand mark */}
      <button
        onClick={() => onNavigateInternal('about:newtab')}
        title="Hea Browser — New Tab"
        className="mb-1 mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:opacity-90 cursor-pointer"
      >
        <img src="/favicon.svg" alt="Hea" className="h-5 w-5" />
      </button>

      {/* Tabs strip */}
      <div className="flex flex-1 items-end gap-0.5 overflow-x-auto no-scrollbar min-w-0">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isSplit = tab.id === splitTabId;
          const internal = isInternalUrl(tab.url);
          const iconSrc = internal ? null : tab.favicon ? `/api/favicon?u=${encodeURIComponent(tab.favicon)}` : buildFaviconEndpoint(tab.url);

          return (
            <div
              key={tab.id}
              draggable
              onDragStart={() => setDragId(tab.id)}
              onDragOver={(e) => {
                if (dragId && dragId !== tab.id) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId && dragId !== tab.id) onReorderTabs(dragId, tab.id);
                setDragId(null);
              }}
              onDragEnd={() => setDragId(null)}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1 && !tab.pinned) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                onPinTab(tab.id);
              }}
              title={`${tab.title}${tab.pinned ? ' (Pinned — right-click to unpin)' : ' (Right-click to pin)'}`}
              className={`group relative flex h-[31px] shrink-0 items-center gap-2 rounded-t-[10px] px-2.5 text-[12px] font-medium transition-colors cursor-pointer ${
                tab.pinned ? 'w-[38px] justify-center px-0' : 'min-w-[110px] max-w-[210px] flex-1'
              }`}
              style={{
                background: isActive ? 'var(--bg-tab-active)' : 'transparent',
                color: isActive ? 'var(--text)' : 'var(--text-muted)',
                border: isActive ? '1px solid var(--border)' : '1px solid transparent',
                borderBottomColor: isActive ? 'var(--bg-tab-active)' : 'transparent',
                boxShadow: isActive ? '0 -1px 4px rgba(15,23,42,0.04)' : 'none',
                marginBottom: '-1px',
              }}
            >
              {/* Split indicator */}
              {isSplit && !isActive && (
                <span
                  className="absolute left-1.5 top-1 h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--accent)' }}
                  title="Visible in Split View"
                />
              )}

              {/* Favicon / spinner / private indicator */}
              {tab.loading ? (
                <span
                  className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-t-transparent"
                  style={{ borderColor: tab.privateMode ? 'var(--private)' : 'var(--accent)', borderTopColor: 'transparent' }}
                />
              ) : tab.privateMode ? (
                <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--private)' }} />
              ) : internal ? (
                <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }} />
              ) : (
                <img
                  src={iconSrc || '/favicon.svg'}
                  alt=""
                  className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/favicon.svg';
                  }}
                />
              )}

              {!tab.pinned && (
                <>
                  <span className="truncate flex-1">{tab.title || 'New Tab'}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    title="Close tab"
                    className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full opacity-0 transition hover:bg-black/10 group-hover:opacity-100 cursor-pointer"
                    style={{ opacity: isActive ? 0.7 : undefined }}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              )}

              {tab.pinned && (
                <Pin className="sr-only" />
              )}
            </div>
          );
        })}

        {/* New tab button */}
        <button
          onClick={() => onNewTab(false)}
          title="New Tab (Alt+T)"
          className="mb-1 ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:bg-black/8 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Right compact utility controls */}
      <div className="mb-1 flex items-center gap-0.5 shrink-0">
        {canReopenClosed && (
          <button
            onClick={onReopenClosed}
            title="Reopen closed tab (Ctrl+Shift+T)"
            className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-black/8 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          onClick={() => onNewTab(true)}
          title="New Private Tab (isolated cookies, no history)"
          className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-black/8 cursor-pointer"
          style={{ color: 'var(--private)' }}
        >
          <Shield className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onToggleSplit}
          title="Toggle Split View (two tabs side-by-side)"
          className="flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer"
          style={{
            color: splitTabId ? 'var(--accent)' : 'var(--text-secondary)',
            background: splitTabId ? 'var(--accent-soft)' : 'transparent',
          }}
        >
          <Columns2 className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onToggleDev}
          title="Proxy Inspector Drawer"
          className="flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer"
          style={{
            color: devOpen ? 'var(--accent)' : 'var(--text-secondary)',
            background: devOpen ? 'var(--accent-soft)' : 'transparent',
          }}
        >
          <Terminal className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onCycleTheme}
          title={`Switch theme (${effectiveTheme === 'dark' ? 'Dark' : 'Light'})`}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-black/8 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          {effectiveTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        {/* Overflow menu */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            title="Browser menu"
            className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-black/8 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div
                className="absolute right-0 top-8 z-50 w-56 rounded-xl p-1.5 text-[13px]"
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <MenuItem icon={<Plus className="h-3.5 w-3.5" />} label="New Tab" kbd="Alt+T" onClick={() => { setMenuOpen(false); onNewTab(false); }} />
                <MenuItem icon={<Shield className="h-3.5 w-3.5" />} label="New Private Tab" onClick={() => { setMenuOpen(false); onNewTab(true); }} />
                <MenuItem icon={<Pin className="h-3.5 w-3.5" />} label="Pin / Unpin Current Tab" onClick={() => { setMenuOpen(false); onPinTab(activeTabId); }} />
                <MenuItem icon={<Columns2 className="h-3.5 w-3.5" />} label="Duplicate Current Tab" onClick={() => { setMenuOpen(false); onDuplicateTab(activeTabId); }} />
                <div className="my-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                <MenuItem icon={<Bookmark className="h-3.5 w-3.5" />} label="Bookmarks" onClick={() => { setMenuOpen(false); onNavigateInternal('about:bookmarks'); }} />
                <MenuItem icon={<History className="h-3.5 w-3.5" />} label="History" onClick={() => { setMenuOpen(false); onNavigateInternal('about:history'); }} />
                <MenuItem icon={<Cpu className="h-3.5 w-3.5" />} label="Proxy vs. Service-Workerless" onClick={() => { setMenuOpen(false); onNavigateInternal('about:architecture'); }} />
                <MenuItem icon={<Settings className="h-3.5 w-3.5" />} label="Settings & Free Deploy" onClick={() => { setMenuOpen(false); onNavigateInternal('about:settings'); }} />
                <div className="my-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                <MenuItem
                  icon={focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  label={focusMode ? 'Exit Focus Mode' : 'Focus Mode (Hide Bar)'}
                  onClick={() => { setMenuOpen(false); onToggleFocus(); }}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const MenuItem: React.FC<{ icon: React.ReactNode; label: string; kbd?: string; onClick: () => void }> = ({
  icon,
  label,
  kbd,
  onClick,
}) => (
  <button
    onClick={onClick}
    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-black/6 cursor-pointer"
    style={{ color: 'var(--text)' }}
  >
    <span style={{ color: 'var(--text-muted)' }}>{icon}</span>
    <span className="flex-1 truncate">{label}</span>
    {kbd && (
      <span className="text-[10px] font-mono-url" style={{ color: 'var(--text-muted)' }}>
        {kbd}
      </span>
    )}
  </button>
);
