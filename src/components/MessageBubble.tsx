import React, { memo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  RotateCcw,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { triggerHaptic } from '../lib/haptics';
import type { ChatMessage } from '../types/chat';
import { GyanXLogo, type GyanXLogoState } from './GyanXLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  isSearchingWeb?: boolean;
  isSpeakingThis?: boolean;
  isLoadingTts?: boolean;
  onSpeak: (message: ChatMessage) => void;
  onStopSpeak: () => void;
  onRetry?: () => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = memo(({
  message,
  isStreaming = false,
  isSearchingWeb = false,
  isSpeakingThis = false,
  isLoadingTts = false,
  onSpeak,
  onStopSpeak,
  onRetry,
}) => {
  const [copied, setCopied] = useState(false);

  const isUser = message.role === 'user';

  const avatarState: GyanXLogoState = isSpeakingThis
    ? 'speaking'
    : isStreaming && !message.text
      ? 'thinking'
      : isStreaming
        ? 'responding'
        : 'idle';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      triggerHaptic(8);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadMd = () => {
    try {
      const content = `# Gyan X AI Note\n\n${message.text}\n`;
      const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gyan-x-note-${new Date(message.createdAt || Date.now())
        .toISOString()
        .slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failure
    }
  };

  if (isUser) {
    const userImages =
      message.attachments && message.attachments.length > 0
        ? message.attachments
        : message.attachment
          ? [message.attachment]
          : [];

    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="flex justify-end chat-message-item"
      >
        <div className="max-w-[85%] sm:max-w-[72%] space-y-2 flex flex-col items-end">
          {userImages.length > 0 && (
            <div
              className={`grid gap-2 ${
                userImages.length === 1
                  ? 'grid-cols-1'
                  : userImages.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {userImages.map((img, idx) => (
                <img
                  key={`${img.name || 'img'}-${idx}`}
                  src={`data:${img.mimeType};base64,${img.data}`}
                  alt={img.name || `Uploaded photo ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className={`${
                    userImages.length === 1 ? 'max-h-64' : 'h-28 w-28 sm:h-32 sm:w-32'
                  } rounded-2xl border border-sky-400/25 object-cover shadow-md`}
                />
              ))}
            </div>
          )}
          {message.text && (
            <div className="rounded-3xl rounded-tr-lg border border-sky-400/30 dark:border-indigo-400/35 bg-gradient-to-br from-sky-600 via-indigo-600 to-purple-600 dark:from-sky-500/25 dark:via-indigo-500/25 dark:to-purple-500/28 px-5 py-3 text-[15.5px] leading-relaxed text-white dark:text-slate-100 shadow-[0_8px_24px_-8px_rgba(99,102,241,0.45)] backdrop-blur-xl">
              <p className="whitespace-pre-wrap break-words">{message.text}</p>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-start gap-3 sm:gap-4 chat-message-item"
    >
      <div className="relative mt-1 shrink-0">
        {(isStreaming || isSpeakingThis) && (
          <span
            className="pointer-events-none absolute -inset-1.5 rounded-2xl bg-gradient-to-tr from-cyan-400/35 via-indigo-500/25 to-purple-500/35 blur-md voice-halo-ring"
            aria-hidden="true"
          />
        )}
        <div
          className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
            isStreaming || isSpeakingThis
              ? 'ring-2 ring-cyan-400/60 shadow-[0_0_20px_rgba(56,189,248,0.45)]'
              : 'ring-1 ring-indigo-500/25 dark:ring-cyan-400/30 shadow-xs'
          }`}
        >
          <GyanXLogo size={40} state={avatarState} sweep={isStreaming} />
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {message.isError ? (
          <div className="rounded-2xl border border-rose-300/70 dark:border-rose-500/35 bg-rose-50/90 dark:bg-rose-950/35 backdrop-blur-xl p-4 text-sm text-rose-800 dark:text-rose-200 shadow-sm">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
              <div className="space-y-2.5">
                <p className="leading-relaxed">{message.text}</p>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-sky-500 px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-950 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`relative rounded-2xl border holo-surface backdrop-blur-xl p-4 sm:p-5 transition-all ${
              isStreaming
                ? 'streaming-glow-card border-cyan-400/50 dark:border-cyan-400/45'
                : 'border-indigo-500/12 dark:border-sky-400/18 hover:border-sky-500/30 dark:hover:border-purple-400/35'
            }`}
          >
            {message.text ? (
              <MarkdownRenderer content={message.text} />
            ) : (
              <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 py-1.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)] typing-dot-1" />
                  <span className="h-2.5 w-2.5 rounded-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.85)] typing-dot-2" />
                  <span className="h-2.5 w-2.5 rounded-full bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.85)] typing-dot-3" />
                </div>
                <span className="font-medium bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 dark:from-cyan-300 dark:via-indigo-300 dark:to-purple-300 bg-clip-text text-transparent">
                  {isSearchingWeb ? 'Searching live web & thinking...' : 'Gyan X AI is thinking...'}
                </span>
              </div>
            )}

            {isStreaming && message.text && (
              <span
                className="inline-block ml-1 h-4 w-1.5 align-middle rounded-full bg-gradient-to-b from-cyan-400 to-purple-500 animate-pulse"
                aria-hidden="true"
              />
            )}

            {message.sources && message.sources.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Verified Web Sources</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {message.sources.map((src, idx) => (
                    <a
                      key={`${src.uri}-${idx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 max-w-full rounded-xl bg-slate-100/80 dark:bg-white/[0.06] border border-slate-900/[0.08] dark:border-white/[0.08] px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-purple-400/45 transition-colors"
                    >
                      <span className="truncate max-w-[200px] sm:max-w-[260px]">
                        {src.title}
                      </span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-65" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!isStreaming && !message.isError && message.text && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 pl-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-indigo-500/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Copy response"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {isSpeakingThis ? (
              <button
                type="button"
                onClick={onStopSpeak}
                className="inline-flex min-h-[34px] items-center gap-2 rounded-xl px-3 py-1 text-xs font-medium text-purple-700 dark:text-purple-200 bg-purple-500/15 border border-purple-500/30 hover:bg-purple-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="flex items-center gap-0.5 h-3" aria-hidden="true">
                  {[0, 1, 2].map((bar) => (
                    <span
                      key={bar}
                      className="w-0.5 h-3 rounded-full bg-purple-500 dark:bg-cyan-300 voice-wave-bar"
                      style={{ animationDelay: `${bar * 110}ms` }}
                    />
                  ))}
                </span>
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSpeak(message)}
                disabled={isLoadingTts}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-indigo-500/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                aria-label="Listen to response"
              >
                {isLoadingTts ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>Read aloud</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadMd}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-indigo-500/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Save answer as Markdown note (.md)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save .md</span>
            </button>

            {message.instantLabel && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-300/90 whitespace-nowrap shrink-0">
                <Zap className="w-3 h-3 shrink-0" />
                <span>{message.instantLabel}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
});

MessageBubble.displayName = 'MessageBubble';
