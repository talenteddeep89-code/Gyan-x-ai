import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Brain,
  Camera,
  GraduationCap,
  MessageSquare,
  Moon,
  Search,
  SquarePen,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { triggerHaptic } from '../lib/haptics';
import type { Conversation } from '../types/chat';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: Conversation[];
  theme: 'light' | 'dark';
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onOpenLive: () => void;
  onOpenCamera: () => void;
  onOpenStudyStudio: () => void;
  onOpenMemory: () => void;
  onToggleTheme: () => void;
}

interface QuickAction {
  id: string;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
  onRun: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = memo(
  ({
    isOpen,
    onClose,
    conversations,
    theme,
    onSelectConversation,
    onNewChat,
    onOpenLive,
    onOpenCamera,
    onOpenStudyStudio,
    onOpenMemory,
    onToggleTheme,
  }) => {
    const [query, setQuery] = useState('');
    const debouncedQuery = useDebouncedValue(query, 120);
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      if (!isOpen) {
        setQuery('');
        return;
      }
      const focusTimer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.clearTimeout(focusTimer);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, [isOpen, onClose]);

    const actions = useMemo<QuickAction[]>(
      () => [
        {
          id: 'new-chat',
          label: 'New Chat',
          hint: 'Start a fresh conversation',
          icon: SquarePen,
          onRun: onNewChat,
        },
        {
          id: 'live-voice',
          label: 'GYAN X LIVE',
          hint: 'Real-time voice friend in Hindi, Hinglish & English',
          icon: AudioLines,
          onRun: onOpenLive,
        },
        {
          id: 'camera-scan',
          label: 'Live Camera Scanner',
          hint: 'Capture homework or notes directly',
          icon: Camera,
          onRun: onOpenCamera,
        },
        {
          id: 'study-studio',
          label: 'Study Studio',
          hint: 'Generate flashcards & quizzes',
          icon: GraduationCap,
          onRun: onOpenStudyStudio,
        },
        {
          id: 'memory',
          label: 'Smart Memory',
          hint: 'Manage personal context & preferences',
          icon: Brain,
          onRun: onOpenMemory,
        },
        {
          id: 'theme',
          label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to OLED Dark Mode',
          hint: 'Toggle visual theme',
          icon: theme === 'dark' ? Sun : Moon,
          onRun: onToggleTheme,
        },
      ],
      [theme, onNewChat, onOpenLive, onOpenCamera, onOpenStudyStudio, onOpenMemory, onToggleTheme]
    );

    const filteredActions = useMemo(() => {
      const q = debouncedQuery.trim().toLowerCase();
      if (!q) return actions;
      return actions.filter(
        (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
      );
    }, [actions, debouncedQuery]);

    const filteredChats = useMemo(() => {
      const q = debouncedQuery.trim().toLowerCase();
      const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
      if (!q) return sorted.slice(0, 6);
      return sorted
        .filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.text.toLowerCase().includes(q))
        )
        .slice(0, 12);
    }, [conversations, debouncedQuery]);

    const runAction = (fn: () => void) => {
      triggerHaptic(8);
      onClose();
      fn();
    };

    return (
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[88] flex items-start justify-center bg-black/65 backdrop-blur-sm px-3 pt-[10vh] pb-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Command and search palette"
          >
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-500/20 dark:border-cyan-400/25 holo-surface backdrop-blur-2xl"
            >
              {/* Search Bar */}
              <div className="flex items-center gap-2.5 border-b border-slate-900/10 dark:border-white/10 px-4 py-3">
                <Search className="h-4 w-4 shrink-0 text-sky-600 dark:text-cyan-400" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search chats or jump to any tool..."
                  aria-label="Search chats or commands"
                  className="flex-1 min-w-0 bg-transparent text-sm text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Close search"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Results */}
              <div className="max-h-[60vh] overflow-y-auto custom-scrollbar p-2.5 space-y-3">
                {filteredActions.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Quick Actions
                    </div>
                    {filteredActions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={() => runAction(action.onRun)}
                          className="w-full min-h-[46px] flex items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-indigo-500/10 dark:hover:bg-white/[0.08] active:scale-[0.99] transition-transform cursor-pointer"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-cyan-300 border border-sky-500/20">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                              {action.label}
                            </span>
                            <span className="block text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                              {action.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredChats.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Conversations
                    </div>
                    {filteredChats.map((chat) => (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => runAction(() => onSelectConversation(chat.id))}
                        className="w-full min-h-[44px] flex items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-indigo-500/10 dark:hover:bg-white/[0.08] active:scale-[0.99] transition-transform cursor-pointer"
                      >
                        <MessageSquare className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                        <span className="min-w-0 flex-1 text-[13.5px] font-medium text-slate-800 dark:text-slate-200 truncate">
                          {chat.title}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {chat.messages.length} msg
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {filteredActions.length === 0 && filteredChats.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No matching chats or tools found.
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }
);

CommandPalette.displayName = 'CommandPalette';
