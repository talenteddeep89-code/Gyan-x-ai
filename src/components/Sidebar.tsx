import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  Brain,
  FileArchive,
  GraduationCap,
  Info,
  Loader2,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Search,
  SquarePen,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { triggerHaptic } from '../lib/haptics';
import type { Conversation } from '../types/chat';
import { GyanXLogo } from './GyanXLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  isOpen: boolean;
  isDesktopOpen: boolean;
  onClose: () => void;
  onToggleDesktop: () => void;
  conversations: Conversation[];
  activeId: string;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onOpenMemory: () => void;
  onOpenStudyStudio: () => void;
  hasMemory: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

function getDateBucket(timestamp: number): 'Today' | 'Yesterday' | 'Previous 7 Days' {
  const now = new Date();
  const target = new Date(timestamp);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86400000;

  if (target.getTime() >= startToday) return 'Today';
  if (target.getTime() >= startYesterday) return 'Yesterday';
  return 'Previous 7 Days';
}

export const Sidebar: React.FC<SidebarProps> = memo(({
  isOpen,
  isDesktopOpen,
  onClose,
  onToggleDesktop,
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onOpenMemory,
  onOpenStudyStudio,
  hasMemory,
  theme,
  onToggleTheme,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 120);
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  useEffect(() => {
    if (!isOpen && !showAbout) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showAbout) setShowAbout(false);
        else if (isOpen) onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showAbout, onClose]);

  const handleDownloadZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    try {
      const endpoints = ['/api/download-zip', '/gyan-x-ai.zip'];
      let validBlob: Blob | null = null;

      for (const url of endpoints) {
        try {
          const res = await fetch(url, { credentials: 'same-origin' });
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          const header = new Uint8Array(buf.slice(0, 2));
          if (header[0] === 0x50 && header[1] === 0x4b) {
            validBlob = new Blob([buf], { type: 'application/zip' });
            break;
          }
        } catch {
          // Try next endpoint
        }
      }

      if (!validBlob) {
        throw new Error('Could not verify ZIP file.');
      }

      const blobUrl = URL.createObjectURL(validBlob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'Gyan-X-AI.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
    } catch {
      const fallback = document.createElement('a');
      fallback.href = '/api/download-zip';
      fallback.download = 'Gyan-X-AI.zip';
      document.body.appendChild(fallback);
      fallback.click();
      document.body.removeChild(fallback);
    } finally {
      setDownloadingZip(false);
    }
  };

  const { grouped, totalFiltered } = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const filtered = q
      ? conversations.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.text.toLowerCase().includes(q))
        )
      : conversations;

    const sorted = [...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
    const paged = sorted.slice(0, visibleLimit);

    const buckets: Record<'Today' | 'Yesterday' | 'Previous 7 Days', Conversation[]> = {
      Today: [],
      Yesterday: [],
      'Previous 7 Days': [],
    };

    for (const conv of paged) {
      buckets[getDateBucket(conv.updatedAt)].push(conv);
    }
    return { grouped: buckets, totalFiltered: sorted.length };
  }, [conversations, debouncedSearch, visibleLimit]);

  const bucketOrder: Array<'Today' | 'Yesterday' | 'Previous 7 Days'> = [
    'Today',
    'Yesterday',
    'Previous 7 Days',
  ];

  const content = (
    <div className="flex h-full flex-col glass-sidebar backdrop-blur-2xl border-r border-indigo-500/12 dark:border-sky-400/15 text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-3 border-b border-indigo-500/10 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0 pl-1">
          <GyanXLogo
            size={30}
            className="shrink-0 ring-1 ring-cyan-400/40 rounded-[26%] shadow-[0_0_16px_rgba(56,189,248,0.28)]"
          />
          <span className="text-sm font-bold tracking-wide bg-gradient-to-r from-sky-700 via-indigo-700 to-purple-700 dark:from-cyan-300 dark:via-sky-200 dark:to-purple-300 bg-clip-text text-transparent truncate">
            Gyan X AI
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleDesktop}
            className="hidden lg:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Collapse sidebar"
            title="Close sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Primary New Chat + Search */}
      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onClose();
          }}
          className="w-full min-h-[42px] flex items-center justify-between gap-2.5 rounded-xl border border-sky-500/30 dark:border-cyan-400/30 bg-gradient-to-r from-sky-500/12 via-indigo-500/12 to-purple-500/12 dark:from-sky-500/18 dark:via-indigo-500/16 dark:to-purple-500/16 px-3.5 py-2 text-sm font-semibold text-slate-900 dark:text-white hover:border-sky-500/55 dark:hover:border-cyan-400/55 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shadow-[0_6px_18px_-10px_rgba(99,102,241,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]"
        >
          <span className="flex items-center gap-2.5">
            <SquarePen className="w-4 h-4 text-sky-600 dark:text-cyan-300 shrink-0" />
            <span>New chat</span>
          </span>
          <span className="text-[11px] font-mono text-indigo-700 dark:text-purple-300 opacity-85">
            +
          </span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full min-h-[38px] rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-100/70 dark:bg-white/[0.04] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500/45 focus:ring-2 focus:ring-sky-500/15"
          />
        </div>
      </div>

      {/* Scrollable History List */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4 custom-scrollbar">
        {conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No conversations yet.
          </p>
        ) : (
          bucketOrder.map((bucket) => {
            const list = grouped[bucket];
            if (list.length === 0) return null;
            return (
              <div key={bucket} className="space-y-1">
                <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {bucket}
                </div>
                {list.map((conv) => {
                  const isActive = conv.id === activeId;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center gap-1 rounded-xl border transition-all ${
                        isActive
                          ? 'border-sky-500/35 dark:border-cyan-400/35 bg-gradient-to-r from-sky-500/12 via-indigo-500/10 to-purple-500/10 dark:from-sky-400/15 dark:via-indigo-500/12 dark:to-purple-500/12 text-slate-950 dark:text-white shadow-xs'
                          : 'border-transparent hover:bg-indigo-500/[0.05] dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          onClose();
                        }}
                        className="flex-1 min-w-0 min-h-[38px] flex items-center gap-2.5 px-2.5 py-1.5 text-left cursor-pointer"
                      >
                        {isActive ? (
                          <span
                            className="h-4 w-1 rounded-full bg-gradient-to-b from-cyan-400 via-indigo-500 to-purple-500 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-55" />
                        )}
                        <span className="truncate text-[13px] font-medium">
                          {conv.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteConversation(conv.id);
                        }}
                        aria-label={`Delete ${conv.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 opacity-70 lg:opacity-0 lg:group-hover:opacity-100 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
        {totalFiltered > visibleLimit && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setVisibleLimit((n) => n + 24);
            }}
            className="w-full min-h-[38px] rounded-xl border border-indigo-500/15 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            Load more ({totalFiltered - visibleLimit} earlier)
          </button>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="border-t border-slate-900/[0.06] dark:border-white/[0.06] p-2.5 space-y-1.5 pb-safe">
        <button
          type="button"
          onClick={() => {
            onOpenStudyStudio();
            onClose();
          }}
          className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 truncate">
            <GraduationCap className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <span className="truncate">Study Studio</span>
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
            Quiz
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenMemory}
          className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Brain className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="truncate">Smart Memory</span>
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
            {hasMemory ? 'Saved' : 'Add'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Moon className="w-4 h-4 text-sky-600 shrink-0" />
            )}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloadingZip}
          className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 truncate">
            {downloadingZip ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-500 dark:text-emerald-400 shrink-0" />
            ) : (
              <FileArchive className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
            )}
            <span className="truncate">
              {downloadingZip ? 'Preparing ZIP...' : 'Download App ZIP'}
            </span>
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
            .zip
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowAbout(true)}
          className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Info className="w-4 h-4 text-indigo-500 dark:text-purple-400 shrink-0" />
            <span className="truncate">About GYAN X AI</span>
          </span>
        </button>

        <PWAInstallButton />

        <p className="pt-1 pb-0.5 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
          GYAN X AI — Produced by Adil Singh.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {isDesktopOpen && (
        <aside className="hidden lg:block w-[268px] shrink-0 h-full">
          {content}
        </aside>
      )}

      {isOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[82vw] max-w-[300px] h-full shadow-2xl">
            {content}
          </div>
        </div>
      )}

      {showAbout && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowAbout(false)}
          role="dialog"
          aria-modal="true"
          aria-label="About GYAN X AI"
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-indigo-500/20 dark:border-cyan-400/25 holo-surface backdrop-blur-2xl p-6 text-center shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <div className="rounded-[26%] p-1 bg-gradient-to-tr from-cyan-400/70 via-indigo-500/70 to-purple-500/75 shadow-[0_0_28px_rgba(56,189,248,0.35)]">
                <GyanXLogo size={68} sweep />
              </div>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold tracking-wide bg-gradient-to-r from-sky-700 via-indigo-700 to-purple-700 dark:from-cyan-200 dark:via-sky-200 dark:to-purple-300 bg-clip-text text-transparent">
                GYAN X AI
              </h3>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Your Intelligent AI Companion
              </p>
              <p className="pt-2 text-sm font-semibold text-slate-900 dark:text-white">
                GYAN X AI — Produced by Adil Singh.
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                All-in-one AI assistant with real-time Hindi, English &amp; Hinglish voice conversation, live web search, coding, math, camera scanning, and Study Studio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAbout(false)}
              className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 text-sm font-semibold text-white hover:opacity-92 transition-opacity cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
});

Sidebar.displayName = 'Sidebar';
