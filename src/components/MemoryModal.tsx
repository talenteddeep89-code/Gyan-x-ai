import React, { useEffect, useState } from 'react';
import { Brain, Plus, Trash2, X, Zap } from 'lucide-react';
import {
  clearFastCache,
  getFastCacheCount,
  type PersonalQARule,
} from '../lib/personalBrain';
import { triggerHaptic } from '../lib/haptics';

interface MemoryModalProps {
  isOpen: boolean;
  memoryNotes: string;
  personalBrainEnabled: boolean;
  personalRules: PersonalQARule[];
  onClose: () => void;
  onSave: (notes: string) => void;
  onTogglePersonalBrain: (enabled: boolean) => void;
  onSaveRules: (rules: PersonalQARule[]) => void;
}

export const MemoryModal: React.FC<MemoryModalProps> = ({
  isOpen,
  memoryNotes,
  personalBrainEnabled,
  personalRules,
  onClose,
  onSave,
  onTogglePersonalBrain,
  onSaveRules,
}) => {
  const [draft, setDraft] = useState(memoryNotes);
  const [tab, setTab] = useState<'memory' | 'fast'>('memory');
  const [triggerDraft, setTriggerDraft] = useState('');
  const [answerDraft, setAnswerDraft] = useState('');
  const [cacheCount, setCacheCount] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setDraft(memoryNotes);
      setCacheCount(getFastCacheCount());
    }
  }, [isOpen, memoryNotes]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = () => {
    triggerHaptic(8);
    onSave(draft.trim());
    onClose();
  };

  const handleAddRule = () => {
    const t = triggerDraft.trim();
    const a = answerDraft.trim();
    if (!t || !a) return;
    triggerHaptic(8);
    const next: PersonalQARule[] = [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        trigger: t,
        answer: a,
        createdAt: Date.now(),
      },
      ...personalRules,
    ];
    onSaveRules(next);
    setTriggerDraft('');
    setAnswerDraft('');
  };

  const handleDeleteRule = (id: string) => {
    triggerHaptic(6);
    onSaveRules(personalRules.filter((r) => r.id !== id));
  };

  const handleClearCache = () => {
    triggerHaptic(8);
    clearFastCache();
    setCacheCount(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl border border-indigo-500/20 dark:border-cyan-400/25 bg-white/95 dark:bg-[#080D1F]/95 backdrop-blur-xl p-5 sm:p-6 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-cyan-300 border border-sky-500/25">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="memory-modal-title"
                className="text-base font-semibold text-slate-950 dark:text-white"
              >
                Personal Brain & Fast Answers
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                0ms instant local system + personal memory on your device
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Close memory settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Tab Switcher */}
        <div className="mt-4 flex gap-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1 shrink-0">
          <button
            type="button"
            onClick={() => setTab('memory')}
            className={`flex-1 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'memory'
                ? 'bg-white dark:bg-[#131C38] text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Memory & Speed
          </button>
          <button
            type="button"
            onClick={() => setTab('fast')}
            className={`flex-1 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'fast'
                ? 'bg-white dark:bg-[#131C38] text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
            <span>Custom Fast Q&amp;A ({personalRules.length})</span>
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-0.5">
          {tab === 'memory' ? (
            <>
              {/* Instant Personal System Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-amber-200">
                    <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                    <span>Instant Personal Fast System</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300/80">
                    Answers math, clock, identity, greetings, custom Q&amp;A &amp; repeat queries in 0ms.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={personalBrainEnabled}
                  onClick={() => {
                    triggerHaptic(8);
                    onTogglePersonalBrain(!personalBrainEnabled);
                  }}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    personalBrainEnabled
                      ? 'bg-amber-500'
                      : 'bg-slate-300 dark:bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      personalBrainEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label
                  htmlFor="memory-notes-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2"
                >
                  Personal context &amp; learning preferences
                </label>
                <textarea
                  id="memory-notes-input"
                  rows={5}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Example: My name is Aarav. I am studying Class 11 Physics and Maths. Explain tough concepts with simple daily-life examples in Hindi and English."
                  className="w-full rounded-xl border border-slate-900/12 dark:border-white/12 bg-slate-50 dark:bg-[#03050C] p-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Stored privately on your device and shared only with your active chat requests.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 dark:border-white/10 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  Fast answer cache: <strong className="text-slate-900 dark:text-white">{cacheCount}</strong> saved
                </span>
                <button
                  type="button"
                  onClick={handleClearCache}
                  disabled={cacheCount === 0}
                  className="font-medium text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  Clear cache
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add your own instant Q&amp;A shortcuts. Whenever you ask them, Gyan X AI answers immediately with zero waiting.
              </p>
              <div className="space-y-2 rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <input
                  type="text"
                  value={triggerDraft}
                  onChange={(e) => setTriggerDraft(e.target.value)}
                  placeholder="Trigger phrase (e.g. my exam date)"
                  className="w-full rounded-xl border border-slate-900/10 dark:border-white/12 bg-white dark:bg-[#03050C] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400/60 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={answerDraft}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  placeholder="Instant answer (e.g. Physics exam is on 15 March at 9:30 AM.)"
                  className="w-full rounded-xl border border-slate-900/10 dark:border-white/12 bg-white dark:bg-[#03050C] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-400/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddRule}
                  disabled={!triggerDraft.trim() || !answerDraft.trim()}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 px-3 py-2 text-xs font-semibold text-white hover:opacity-92 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Instant Rule</span>
                </button>
              </div>

              {personalRules.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                  No custom Q&amp;A shortcuts yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {personalRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="flex items-start justify-between gap-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-sky-700 dark:text-cyan-300 truncate">
                          {rule.trigger}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 break-words">
                          {rule.answer}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(rule.id)}
                        className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                        aria-label={`Delete rule ${rule.trigger}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 shrink-0 pt-3 border-t border-slate-900/10 dark:border-white/10">
          {tab === 'memory' ? (
            <button
              type="button"
              onClick={() => setDraft('')}
              className="min-h-[40px] rounded-xl border border-slate-900/12 dark:border-white/12 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Clear Notes
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Saved automatically</span>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Close
            </button>
            {tab === 'memory' && (
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:opacity-92 transition-opacity cursor-pointer"
              >
                Save Memory
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
