import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  Layers,
  Loader2,
  RotateCw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { LanguageOption, StudyDeck } from '../types/chat';

interface StudyQuizModalProps {
  isOpen: boolean;
  initialContent: string;
  language: LanguageOption;
  onClose: () => void;
}

export const StudyQuizModal: React.FC<StudyQuizModalProps> = ({
  isOpen,
  initialContent,
  language,
  onClose,
}) => {
  const [topicInput, setTopicInput] = useState(initialContent);
  const [deck, setDeck] = useState<StudyDeck | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'flashcards' | 'quiz'>('flashcards');
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const generateDeck = async (sourceText: string) => {
    const clean = sourceText.trim();
    if (!clean) {
      setErrorMsg('Enter a topic or generate an AI answer first.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setFlippedMap({});
    setAnswers({});

    try {
      const res = await fetch('/api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: clean, language }),
      });
      const data = (await res.json()) as StudyDeck & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not build study deck.');
      }
      setDeck(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate study deck right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setTopicInput(initialContent);
      setDeck(null);
      setErrorMsg(null);
      setActiveTab('flashcards');
      if (initialContent.trim()) {
        generateDeck(initialContent);
      }
    }
  }, [isOpen, initialContent]);

  if (!isOpen) return null;

  const totalQuestions = deck?.questions?.length || 0;
  const answeredCount = Object.keys(answers).length;
  const scoreCount = deck?.questions
    ? deck.questions.reduce(
        (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
        0
      )
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="study-quiz-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-900/12 dark:border-white/12 bg-white/95 dark:bg-[#0E1525]/95 backdrop-blur-xl text-slate-900 dark:text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="study-quiz-title" className="text-sm sm:text-base font-semibold truncate">
                {deck?.title || 'Gyan X Study Studio'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Interactive Flashcards & Practice Quiz
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Close Study Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Topic Input Bar */}
        <div className="border-b border-slate-900/10 dark:border-white/10 px-5 py-3 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') generateDeck(topicInput);
            }}
            placeholder="Enter any topic (e.g., Solar System, Photosynthesis, Python Loops)..."
            aria-label="Study topic"
            className="flex-1 min-h-[42px] rounded-xl border border-slate-900/12 dark:border-white/12 bg-slate-50 dark:bg-[#070B14] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500/50 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => generateDeck(topicInput)}
            disabled={loading || !topicInput.trim()}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 dark:bg-sky-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Building...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate Deck</span>
              </>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-sky-600 dark:text-sky-400" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Creating interactive flashcards & practice questions...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="rounded-xl border border-rose-300/60 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          ) : !deck ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Type any school subject, coding concept, or exam topic above to create instant flashcards and an interactive quiz.
              </p>
            </div>
          ) : (
            <>
              {/* Segmented Tab Switch */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('flashcards')}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'flashcards'
                        ? 'bg-white dark:bg-sky-500 text-slate-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Flashcards ({deck.flashcards?.length || 0})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('quiz')}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'quiz'
                        ? 'bg-white dark:bg-sky-500 text-slate-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Quiz ({totalQuestions})</span>
                  </button>
                </div>

                {activeTab === 'quiz' && answeredCount > 0 && (
                  <span className="text-xs font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    Score: {scoreCount} / {totalQuestions}
                  </span>
                )}
              </div>

              {activeTab === 'flashcards' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {deck.flashcards?.map((card, idx) => {
                    const flipped = Boolean(flippedMap[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setFlippedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className={`min-h-[140px] flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                          flipped
                            ? 'border-sky-500/40 bg-sky-500/10 dark:bg-sky-500/15'
                            : 'border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] hover:border-sky-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                          <span className="tabular-nums">
                            {flipped ? 'ANSWER' : `CARD 0${idx + 1}`}
                          </span>
                          <RotateCw className="w-3.5 h-3.5" />
                        </div>
                        <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100 py-2">
                          {flipped ? card.back : card.front}
                        </p>
                        <span className="text-[11px] text-sky-600 dark:text-sky-400">
                          Tap to {flipped ? 'see question' : 'reveal answer'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  {deck.questions?.map((q, qIdx) => {
                    const selected = answers[qIdx];
                    const hasAnswered = selected !== undefined;
                    return (
                      <div
                        key={qIdx}
                        className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3"
                      >
                        <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="grid grid-cols-1 gap-2">
                          {q.options?.map((opt, oIdx) => {
                            const isPicked = selected === oIdx;
                            const isCorrect = oIdx === q.correctIndex;
                            let btnStyle =
                              'border-slate-900/10 dark:border-white/10 bg-white dark:bg-[#0B1120] hover:border-sky-500/40';
                            if (hasAnswered) {
                              if (isCorrect) {
                                btnStyle =
                                  'border-emerald-500/60 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200';
                              } else if (isPicked) {
                                btnStyle =
                                  'border-rose-500/60 bg-rose-500/15 text-rose-900 dark:text-rose-200';
                              }
                            }
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={hasAnswered}
                                onClick={() =>
                                  setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                }
                                className={`min-h-[42px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
                              >
                                <span>{opt}</span>
                                {hasAnswered && isCorrect && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                )}
                                {hasAnswered && isPicked && !isCorrect && (
                                  <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {hasAnswered && q.explanation && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
