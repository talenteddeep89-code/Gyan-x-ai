import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  BookOpen,
  Calculator,
  Camera,
  Code2,
  Download,
  Gauge,
  Globe,
  GraduationCap,
  ImagePlus,
  Languages,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Moon,
  PanelLeft,
  PenTool,
  Power,
  Search,
  Sparkles,
  Square,
  SquarePen,
  Sun,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AdSlotContainer } from './components/AdSlotContainer';
import { CommandPalette } from './components/CommandPalette';
import { FuturisticBackground } from './components/FuturisticBackground';
import { GyanXLogo } from './components/GyanXLogo';
import { MessageBubble } from './components/MessageBubble';
import { ModalFallback } from './components/ModalFallback';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Sidebar } from './components/Sidebar';
import { StartupSplash } from './components/StartupSplash';
import { useWakeLock } from './hooks/useWakeLock';
import { triggerHaptic } from './lib/haptics';
import {
  PERSONAL_BRAIN_ENABLED_KEY,
  loadPersonalRules,
  resolveInstantAnswer,
  saveCachedAnswer,
  savePersonalRules,
  type PersonalQARule,
} from './lib/personalBrain';
import {
  loadConversationsFromIDB,
  safeGetStorageItem,
  safeLoadConversations,
  safeSaveConversations,
  safeSetStorageItem,
} from './lib/storage';
import {
  LANGUAGE_OPTIONS,
  MODE_OPTIONS,
  RESPONSE_DEPTH_OPTIONS,
  WELCOME_MESSAGE,
  type AssistantMode,
  type ChatMessage,
  type Conversation,
  type ImageAttachment,
  type LanguageOption,
  type ResponseDepth,
  type WebSource,
} from './types/chat';

const CameraModal = lazy(() =>
  import('./components/CameraModal').then((m) => ({ default: m.CameraModal }))
);
const MemoryModal = lazy(() =>
  import('./components/MemoryModal').then((m) => ({ default: m.MemoryModal }))
);
const StudyQuizModal = lazy(() =>
  import('./components/StudyQuizModal').then((m) => ({ default: m.StudyQuizModal }))
);
const GyanXLiveModal = lazy(() =>
  import('./components/GyanXLiveModal').then((m) => ({ default: m.GyanXLiveModal }))
);

const MESSAGE_PAGE_SIZE = 40;

const STORAGE_KEYS = {
  conversations: 'gyanx-conversations-v1',
  activeId: 'gyanx-active-chat-v1',
  theme: 'gyanx-theme-v3',
  memory: 'gyanx-memory-v1',
  language: 'gyanx-language-v1',
  webSearch: 'gyanx-websearch-v2',
  autoSpeak: 'gyanx-autospeak-v1',
  depth: 'gyanx-depth-v1',
};

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultItem;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResult;
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createEmptyConversation(mode: AssistantMode = 'general'): Conversation {
  const now = Date.now();
  return {
    id: createId(),
    title: 'New chat',
    createdAt: now,
    updatedAt: now,
    mode,
    messages: [],
  };
}

function loadConversations(): Conversation[] {
  const loaded = safeLoadConversations(STORAGE_KEYS.conversations);
  if (loaded.length > 0) {
    return loaded.map((c) => ({
      ...c,
      messages: c.messages.filter((m) => !m.isError),
    }));
  }
  return [createEmptyConversation()];
}

async function compressImageFile(file: File): Promise<ImageAttachment> {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/gif' || file.size < 450 * 1024) {
    const mimeType = allowedMimes.includes(file.type) ? file.type : 'image/jpeg';
    return {
      mimeType,
      data: rawDataUrl.split(',')[1] || '',
      name: file.name,
    };
  }

  return new Promise<ImageAttachment>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          mimeType: allowedMimes.includes(file.type) ? file.type : 'image/jpeg',
          data: rawDataUrl.split(',')[1] || '',
          name: file.name,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressed = canvas.toDataURL(outMime, 0.85);
      resolve({
        mimeType: outMime,
        data: compressed.split(',')[1] || '',
        name: file.name,
      });
    };
    img.onerror = () => {
      resolve({
        mimeType: allowedMimes.includes(file.type) ? file.type : 'image/jpeg',
        data: rawDataUrl.split(',')[1] || '',
        name: file.name,
      });
    };
    img.src = rawDataUrl;
  });
}

const QUICK_LAUNCH_CARDS: Array<{
  title: string;
  subtitle: string;
  prompt: string;
  mode: AssistantMode;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}> = [
  {
    title: 'Live Internet Search',
    subtitle: 'Latest news, science & world updates',
    prompt: 'What are the latest major science and technology news updates today?',
    mode: 'general',
    icon: Globe,
    accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  {
    title: 'Homework Helper',
    subtitle: 'Step-by-step in Hindi or English',
    prompt: 'प्रकाश संश्लेषण (Photosynthesis) क्या है? इसे सरल हिंदी में step-by-step समझाएं।',
    mode: 'homework',
    icon: BookOpen,
    accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    title: 'Math Solver',
    subtitle: 'Equations, proofs & clear steps',
    prompt: 'Solve the quadratic equation 2x^2 - 7x + 3 = 0 step by step and verify the roots.',
    mode: 'math',
    icon: Calculator,
    accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  {
    title: 'Coding Assistant',
    subtitle: 'Write, explain & debug any code',
    prompt: 'Write a clean Python function to check if a string is a palindrome and explain its time complexity.',
    mode: 'coding',
    icon: Code2,
    accentClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    title: 'AI Creative Writing',
    subtitle: 'Stories, essays, scripts & letters',
    prompt: 'Write an inspiring short story in Hindi about a student from a small village building a solar robot.',
    mode: 'writing',
    icon: PenTool,
    accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  {
    title: 'General Knowledge',
    subtitle: 'History, geography, sports & tech',
    prompt: 'Explain the history and key milestones of Indian classical music and its major instruments.',
    mode: 'general',
    icon: Sparkles,
    accentClass: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  },
];

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [activeId, setActiveId] = useState<string>(() => {
    const saved = safeGetStorageItem(STORAGE_KEYS.activeId);
    const initialList = loadConversations();
    if (saved && initialList.some((c) => c.id === saved)) return saved;
    return initialList[0]?.id || '';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = safeGetStorageItem(STORAGE_KEYS.theme);
    if (saved === 'light') return 'light';
    return 'dark';
  });

  const [mode, setMode] = useState<AssistantMode>('general');
  const [responseStyle, setResponseStyle] = useState<ResponseDepth>(() => {
    const saved = safeGetStorageItem(STORAGE_KEYS.depth) as ResponseDepth | null;
    return saved && RESPONSE_DEPTH_OPTIONS.some((d) => d.id === saved) ? saved : 'balanced';
  });
  const [language, setLanguage] = useState<LanguageOption>(() => {
    const saved = safeGetStorageItem(STORAGE_KEYS.language) as LanguageOption | null;
    return saved && LANGUAGE_OPTIONS.some((l) => l.id === saved) ? saved : 'auto';
  });
  const [webSearch, setWebSearch] = useState<'auto' | 'on' | 'off'>(() => {
    const saved = safeGetStorageItem(STORAGE_KEYS.webSearch);
    if (saved === 'on' || saved === 'off' || saved === 'auto') return saved;
    return 'auto';
  });
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    return safeGetStorageItem(STORAGE_KEYS.autoSpeak) === 'true';
  });
  const [memoryNotes, setMemoryNotes] = useState<string>(() => {
    return safeGetStorageItem(STORAGE_KEYS.memory) || '';
  });
  const [personalBrainEnabled, setPersonalBrainEnabled] = useState<boolean>(() => {
    return safeGetStorageItem(PERSONAL_BRAIN_ENABLED_KEY) !== 'false';
  });
  const [personalRules, setPersonalRules] = useState<PersonalQARule[]>(loadPersonalRules);

  const [keepOn, setKeepOn] = useState<boolean>(false);
  const [handsFreeVoice, setHandsFreeVoice] = useState<boolean>(true);
  const { isWakeLockActive } = useWakeLock(keepOn);

  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [visibleMsgCount, setVisibleMsgCount] = useState(MESSAGE_PAGE_SIZE);
  const [quizSeedText, setQuizSeedText] = useState('');
  const [isBoostingPrompt, setIsBoostingPrompt] = useState(false);
  const [uiNotice, setUiNotice] = useState<string | null>(null);

  const [showSplash, setShowSplash] = useState(true);
  const [isLiveOpen, setIsLiveOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const idbHydratedRef = useRef(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const voiceTranscriptRef = useRef<string>('');

  const keepOnRef = useRef(keepOn);
  const handsFreeVoiceRef = useRef(handsFreeVoice);
  const autoSpeakRef = useRef(autoSpeak);
  const isStreamingRef = useRef(isStreaming);
  const isListeningRef = useRef(isListening);
  const languageRef = useRef(language);

  useEffect(() => {
    keepOnRef.current = keepOn;
  }, [keepOn]);
  useEffect(() => {
    handsFreeVoiceRef.current = handsFreeVoice;
  }, [handsFreeVoice]);
  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);
  useEffect(() => {
    isStreamingRef.current = isStreaming;
  }, [isStreaming]);
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const activeConversation = useMemo(() => {
    return conversations.find((c) => c.id === activeId) || conversations[0];
  }, [conversations, activeId]);

  useEffect(() => {
    if (activeConversation && activeConversation.id !== activeId) {
      setActiveId(activeConversation.id);
    }
  }, [activeConversation, activeId]);

  useEffect(() => {
    if (activeConversation) {
      setMode(activeConversation.mode);
    }
  }, [activeConversation?.id]);

  // One-time IndexedDB hydration fallback if localStorage is empty
  useEffect(() => {
    if (idbHydratedRef.current) return;
    idbHydratedRef.current = true;
    const hasLocalMessages = conversations.some((c) => c.messages.length > 0);
    if (hasLocalMessages) return;
    let cancelled = false;
    loadConversationsFromIDB().then((idbList) => {
      if (cancelled || idbList.length === 0) return;
      const cleaned = idbList.map((c) => ({
        ...c,
        messages: c.messages.filter((m) => !m.isError),
      }));
      if (cleaned.some((c) => c.messages.length > 0)) {
        setConversations(cleaned);
        setActiveId(cleaned[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset message pagination window when switching threads
  useEffect(() => {
    setVisibleMsgCount(MESSAGE_PAGE_SIZE);
  }, [activeId]);

  // Global Ctrl/Cmd+K shortcut for Command & Search Palette
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        triggerHaptic(8);
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Pre-warm server connection and lazy modal bundles during browser idle time
  useEffect(() => {
    const warm = () => {
      void fetch('/api/health', { method: 'GET' }).catch(() => {});
      void import('./components/MemoryModal');
      void import('./components/GyanXLiveModal');
      void import('./components/CameraModal');
      void import('./components/StudyQuizModal');
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 2200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 1400);
    return () => window.clearTimeout(timer);
  }, []);

  // Debounced persistence: never serialize all chats + write IndexedDB on every streaming token
  useEffect(() => {
    if (isStreaming) return;
    const timer = window.setTimeout(() => {
      safeSaveConversations(STORAGE_KEYS.conversations, conversations);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [conversations, isStreaming]);

  useEffect(() => {
    if (activeId) {
      safeSetStorageItem(STORAGE_KEYS.activeId, activeId);
    }
  }, [activeId]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.language, language);
  }, [language]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.webSearch, webSearch);
  }, [webSearch]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.autoSpeak, String(autoSpeak));
  }, [autoSpeak]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.memory, memoryNotes);
  }, [memoryNotes]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.depth, responseStyle);
  }, [responseStyle]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    safeSetStorageItem(STORAGE_KEYS.theme, theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#03050C' : '#FFFFFF');
    }
  }, [theme]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [activeConversation?.messages.length, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [inputText]);

  const showNotice = useCallback((msg: string) => {
    setUiNotice(msg);
    setTimeout(() => {
      setUiNotice((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.src = '';
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
    setLoadingTtsId(null);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    setIsListening(false);
  }, []);

  const startListeningRef = useRef<() => void>(() => {});

  const speakMessage = useCallback(
    async (message: ChatMessage, onFinishLoop?: () => void) => {
      if (!message.text.trim()) {
        onFinishLoop?.();
        return;
      }
      stopSpeaking();
      setLoadingTtsId(message.id);

      const handleFinished = () => {
        setSpeakingMessageId(null);
        setLoadingTtsId(null);
        onFinishLoop?.();
      };

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: message.text,
            language: languageRef.current,
          }),
        });

        if (!res.ok) {
          throw new Error('TTS API failed');
        }

        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (!data.audioBase64) {
          throw new Error('Empty audio response');
        }

        const audio = new Audio(
          `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
        );
        audioPlayerRef.current = audio;
        setLoadingTtsId(null);
        setSpeakingMessageId(message.id);

        audio.onended = () => {
          audioPlayerRef.current = null;
          handleFinished();
        };
        audio.onerror = () => {
          audioPlayerRef.current = null;
          handleFinished();
        };
        await audio.play();
      } catch {
        setLoadingTtsId(null);
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const clean = message.text
            .replace(/```[\s\S]*?```/g, ' Code snippet. ')
            .replace(/[#*_`~$]/g, ' ')
            .slice(0, 1200);
          const utterance = new SpeechSynthesisUtterance(clean);
          const langMeta = LANGUAGE_OPTIONS.find((l) => l.id === languageRef.current);
          utterance.lang = langMeta?.speechLang || 'hi-IN';
          setSpeakingMessageId(message.id);
          utterance.onend = handleFinished;
          utterance.onerror = handleFinished;
          window.speechSynthesis.speak(utterance);
        } else {
          showNotice('Could not play voice response on this device.');
          handleFinished();
        }
      }
    },
    [showNotice, stopSpeaking]
  );

  const sendMessage = useCallback(
    async (
      overrideText?: string,
      overrideAttachments?: ImageAttachment[] | null,
      overrideMode?: AssistantMode
    ) => {
      const textToSend = (overrideText !== undefined ? overrideText : inputText).trim();
      const imagesToSend =
        overrideAttachments !== undefined
          ? overrideAttachments || []
          : attachments;
      const activeMode = overrideMode || mode;

      if (
        (!textToSend && imagesToSend.length === 0) ||
        isStreamingRef.current ||
        !activeConversation
      ) {
        return;
      }

      stopListening();
      stopSpeaking();

      const convId = activeConversation.id;
      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        text: textToSend,
        createdAt: Date.now(),
        attachments: imagesToSend.length > 0 ? imagesToSend : undefined,
        mode: activeMode,
      };

      const historyBefore = activeConversation.messages.filter((m) => !m.isError);
      const computedTitle =
        activeConversation.messages.length === 0
          ? (
              textToSend ||
              (imagesToSend.length > 1
                ? `${imagesToSend.length} Photos Question`
                : 'Image Question')
            ).slice(0, 44)
          : activeConversation.title;

      // Personal Fast Answer System: resolve 0ms local reply before hitting network
      const instantHit = resolveInstantAnswer({
        query: textToSend,
        hasImages: imagesToSend.length > 0,
        enabled: personalBrainEnabled,
        rules: personalRules,
        mode: activeMode,
        language,
        responseStyle,
        memoryNotes,
        isFirstOrShortTurn: historyBefore.length <= 2,
      });

      if (instantHit) {
        const instantAssistantMsg: ChatMessage = {
          id: createId(),
          role: 'assistant',
          text: instantHit.text,
          createdAt: Date.now(),
          mode: activeMode,
          instantLabel: instantHit.sourceLabel,
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  title: computedTitle,
                  mode: activeMode,
                  updatedAt: Date.now(),
                  messages: [...c.messages, userMsg, instantAssistantMsg],
                }
              : c
          )
        );
        if (overrideText === undefined) setInputText('');
        if (overrideAttachments === undefined) setAttachments([]);

        const shouldSpeakInstant =
          autoSpeakRef.current || (keepOnRef.current && handsFreeVoiceRef.current);
        if (shouldSpeakInstant && instantHit.text.trim()) {
          void speakMessage(instantAssistantMsg, () => {
            if (keepOnRef.current && handsFreeVoiceRef.current && !isStreamingRef.current) {
              setTimeout(() => {
                if (keepOnRef.current && handsFreeVoiceRef.current) {
                  startListeningRef.current();
                }
              }, 300);
            }
          });
        }
        return;
      }

      const assistantMsgId = createId();
      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        text: '',
        createdAt: Date.now(),
        mode: activeMode,
      };

      const nextMessages = [...historyBefore, userMsg];

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: computedTitle,
                mode: activeMode,
                updatedAt: Date.now(),
                messages: [...c.messages, userMsg, assistantPlaceholder],
              }
            : c
        )
      );

      if (overrideText === undefined) setInputText('');
      if (overrideAttachments === undefined) setAttachments([]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let accumulatedText = '';
      let collectedSources: WebSource[] = [];
      let collectedQueries: string[] = [];

      try {
        // Keep base64 images only on the latest 2 messages that carry images to keep uploads fast
        const imageMsgIndices: number[] = [];
        nextMessages.forEach((m, idx) => {
          if ((m.attachments && m.attachments.length > 0) || m.attachment) {
            imageMsgIndices.push(idx);
          }
        });
        const keepImagesSet = new Set(imageMsgIndices.slice(-2));

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: nextMessages.map((m, idx) => ({
              role: m.role,
              text: m.text,
              attachments: keepImagesSet.has(idx)
                ? m.attachments && m.attachments.length > 0
                  ? m.attachments.map((a) => ({ mimeType: a.mimeType, data: a.data }))
                  : m.attachment
                    ? [{ mimeType: m.attachment.mimeType, data: m.attachment.data }]
                    : undefined
                : undefined,
            })),
            mode: activeMode,
            language,
            responseStyle,
            webSearch,
            memoryNotes,
          }),
        });

        if (!response.ok) {
          let errText = `Server error (${response.status})`;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson.error) errText = errJson.error;
          } catch {
            // Ignore JSON parse error
          }
          throw new Error(errText);
        }

        if (!response.body) {
          throw new Error('Streaming response body unavailable.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let rafFlushId = 0;

        const flushStreamText = () => {
          rafFlushId = 0;
          const snapshot = accumulatedText;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    updatedAt: Date.now(),
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, text: snapshot } : m
                    ),
                  }
                : c
            )
          );
        };

        const scheduleFlush = () => {
          if (rafFlushId) return;
          if (typeof requestAnimationFrame === 'function') {
            rafFlushId = requestAnimationFrame(flushStreamText);
          } else {
            flushStreamText();
          }
        };

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payloadRaw = trimmed.slice(5).trim();
              if (!payloadRaw) continue;

              try {
                const event = JSON.parse(payloadRaw) as {
                  type: string;
                  text?: string;
                  sources?: WebSource[];
                  queries?: string[];
                  error?: string;
                  message?: string;
                };

                if (event.type === 'notice' && event.message) {
                  showNotice(event.message);
                } else if (event.type === 'delta' && event.text) {
                  accumulatedText += event.text;
                  scheduleFlush();
                } else if (event.type === 'sources') {
                  collectedSources = event.sources || [];
                  collectedQueries = event.queries || [];
                  setConversations((prev) =>
                    prev.map((c) =>
                      c.id === convId
                        ? {
                            ...c,
                            messages: c.messages.map((m) =>
                              m.id === assistantMsgId
                                ? {
                                    ...m,
                                    sources: collectedSources,
                                    queries: collectedQueries,
                                  }
                                : m
                            ),
                          }
                        : c
                    )
                  );
                } else if (event.type === 'error') {
                  throw new Error(event.error || 'AI response error.');
                }
              } catch (parseErr) {
                if (
                  parseErr instanceof Error &&
                  parseErr.message !== 'Unexpected end of JSON input'
                ) {
                  throw parseErr;
                }
              }
            }
          }
        } finally {
          if (rafFlushId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafFlushId);
            rafFlushId = 0;
          }
          if (accumulatedText) {
            flushStreamText();
          }
        }

        const finalMessage: ChatMessage = {
          id: assistantMsgId,
          role: 'assistant',
          text: accumulatedText,
          createdAt: Date.now(),
          sources: collectedSources,
          queries: collectedQueries,
          mode: activeMode,
        };

        // Store non-image, non-live answers in the Personal Fast Cache for 0ms repeat answers
        if (
          personalBrainEnabled &&
          imagesToSend.length === 0 &&
          collectedSources.length === 0 &&
          historyBefore.length <= 2 &&
          responseStyle !== 'deep' &&
          accumulatedText.trim()
        ) {
          saveCachedAnswer(textToSend, accumulatedText, activeMode, language, responseStyle);
        }

        setIsStreaming(false);
        abortControllerRef.current = null;

        const shouldSpeak =
          autoSpeakRef.current || (keepOnRef.current && handsFreeVoiceRef.current);

        if (shouldSpeak && accumulatedText.trim()) {
          await speakMessage(finalMessage, () => {
            if (keepOnRef.current && handsFreeVoiceRef.current && !isStreamingRef.current) {
              setTimeout(() => {
                if (keepOnRef.current && handsFreeVoiceRef.current) {
                  startListeningRef.current();
                }
              }, 350);
            }
          });
        } else if (keepOnRef.current) {
          textareaRef.current?.focus();
        }
      } catch (err: unknown) {
        setIsStreaming(false);
        abortControllerRef.current = null;

        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }

        const errorMsg =
          err instanceof Error
            ? err.message
            : 'Unable to reach Gyan X AI right now. Please try again.';

        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, text: errorMsg, isError: true }
                      : m
                  ),
                }
              : c
          )
        );
      }
    },
    [
      activeConversation,
      attachments,
      inputText,
      language,
      memoryNotes,
      mode,
      personalBrainEnabled,
      personalRules,
      responseStyle,
      showNotice,
      speakMessage,
      stopListening,
      stopSpeaking,
      webSearch,
    ]
  );

  const startListening = useCallback(async () => {
    if (isListeningRef.current || isStreamingRef.current) return;
    stopSpeaking();

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        const langEntry = LANGUAGE_OPTIONS.find((l) => l.id === languageRef.current);
        recognition.lang = langEntry?.speechLang || 'hi-IN';
        recognition.continuous = false;
        recognition.interimResults = true;

        voiceTranscriptRef.current = '';
        recognitionRef.current = recognition;
        setIsListening(true);

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0]?.transcript || '';
          }
          voiceTranscriptRef.current = combined.trim();
          setInputText(combined);
        };

        recognition.onerror = (event) => {
          setIsListening(false);
          recognitionRef.current = null;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            showNotice('Microphone permission denied. Please allow mic access in browser settings.');
          } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
            showNotice(`Voice input paused (${event.error}).`);
          }
        };

        recognition.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
          const spoken = voiceTranscriptRef.current.trim();
          voiceTranscriptRef.current = '';
          if (spoken) {
            sendMessage(spoken);
          }
        };

        recognition.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showNotice('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      setIsListening(true);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsListening(false);
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 300) return;

        setIsTranscribingAudio(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Failed to read audio'));
            reader.readAsDataURL(blob);
          });

          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: recorder.mimeType || 'audio/webm',
              language: languageRef.current,
            }),
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Transcription failed');
          if (data.text) {
            sendMessage(data.text);
          }
        } catch (err) {
          showNotice(
            err instanceof Error ? err.message : 'Could not transcribe voice recording.'
          );
        } finally {
          setIsTranscribingAudio(false);
        }
      };

      recorder.start();
    } catch {
      setIsListening(false);
      showNotice('Please allow microphone permission to use Voice Assistant.');
    }
  }, [sendMessage, showNotice, stopSpeaking]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const handleToggleKeepOn = useCallback(() => {
    triggerHaptic(10);
    if (keepOn) {
      setKeepOn(false);
      stopListening();
      stopSpeaking();
      showNotice('Keep On turned off.');
    } else {
      setKeepOn(true);
      setAutoSpeak(true);
      showNotice('Keep On activated — Ready for continuous conversation.');
    }
  }, [keepOn, showNotice, stopListening, stopSpeaking]);

  const handleNewChat = useCallback(() => {
    triggerHaptic(8);
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    stopListening();
    stopSpeaking();
    const fresh = createEmptyConversation(mode);
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setInputText('');
    setAttachments([]);
  }, [mode, stopListening, stopSpeaking]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      triggerHaptic(10);
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyConversation(mode);
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeId, mode]
  );

  const addImageFiles = async (files: File[]) => {
    const validImages = files.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) {
      showNotice('Please select valid image files (PNG, JPG, WebP).');
      return;
    }
    const maxAllowed = 8;
    try {
      const compressedList = await Promise.all(
        validImages.slice(0, maxAllowed).map((f) => compressImageFile(f))
      );
      setAttachments((prev) => {
        const combined = [...prev, ...compressedList];
        if (combined.length > maxAllowed) {
          showNotice(`Maximum ${maxAllowed} photos can be sent together.`);
          return combined.slice(0, maxAllowed);
        }
        return combined;
      });
    } catch {
      showNotice('Could not load one or more selected images.');
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;
    await addImageFiles(fileList);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      await addImageFiles(pastedFiles);
    }
  };

  const handleRetryLast = useCallback(() => {
    if (!activeConversation) return;
    triggerHaptic(8);
    const msgs = activeConversation.messages;
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              messages: c.messages.filter((m) => !m.isError),
            }
          : c
      )
    );
    const retryImages =
      lastUser.attachments && lastUser.attachments.length > 0
        ? lastUser.attachments
        : lastUser.attachment
          ? [lastUser.attachment]
          : null;
    sendMessage(lastUser.text, retryImages, lastUser.mode || mode);
  }, [activeConversation, mode, sendMessage]);

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleOpenQuiz = useCallback((seed = '') => {
    setQuizSeedText(seed);
    setIsQuizOpen(true);
  }, []);

  const handleBoostPrompt = useCallback(async () => {
    const raw = inputText.trim();
    if (raw.length < 3 || isBoostingPrompt || isStreamingRef.current) return;
    setIsBoostingPrompt(true);
    try {
      const res = await fetch('/api/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: raw, action: 'boost' }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || 'Could not enhance prompt.');
      }
      setInputText(data.text);
      showNotice('Prompt enhanced for best AI answer');
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Prompt enhancer unavailable right now.'
      );
    } finally {
      setIsBoostingPrompt(false);
    }
  }, [inputText, isBoostingPrompt, showNotice]);

  const handleCapturePhoto = useCallback(
    (img: ImageAttachment) => {
      const maxAllowed = 8;
      setAttachments((prev) => {
        if (prev.length >= maxAllowed) {
          showNotice(`Maximum ${maxAllowed} photos can be sent together.`);
          return prev;
        }
        return [...prev, img];
      });
    },
    [showNotice]
  );

  const handleExportChatMd = useCallback(() => {
    if (!activeConversation || activeConversation.messages.length === 0) return;
    const lines: string[] = [
      `# ${activeConversation.title || 'Gyan X AI Conversation'}`,
      `GYAN X AI — Produced by Adil Singh.`,
      '',
    ];
    for (const msg of activeConversation.messages) {
      if (msg.isError) continue;
      const roleLabel = msg.role === 'user' ? '## You' : '## Gyan X AI';
      lines.push(roleLabel);
      if (msg.text) lines.push(msg.text);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gyan-x-chat-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice('Chat exported as Markdown (.md)');
  }, [activeConversation, showNotice]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      triggerHaptic(6);
      abortControllerRef.current?.abort();
      setIsStreaming(false);
      stopListening();
      stopSpeaking();
      setActiveId(id);
    },
    [stopListening, stopSpeaking]
  );

  const handleCloseSidebar = useCallback(() => setIsSidebarOpen(false), []);
  const handleToggleDesktopSidebar = useCallback(
    () => setIsDesktopSidebarOpen((v) => !v),
    []
  );
  const handleOpenMemory = useCallback(() => {
    triggerHaptic(6);
    setIsMemoryOpen(true);
  }, []);
  const handleOpenCamera = useCallback(() => {
    triggerHaptic(6);
    setIsCameraOpen(true);
  }, []);
  const handleOpenStudyStudio = useCallback(() => {
    triggerHaptic(6);
    handleOpenQuiz('');
  }, [handleOpenQuiz]);
  const handleToggleTheme = useCallback(() => {
    triggerHaptic(8);
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);
  const handleOpenLive = useCallback(() => {
    triggerHaptic(10);
    stopListening();
    stopSpeaking();
    setIsLiveOpen(true);
  }, [stopListening, stopSpeaking]);
  const handleSpeakMessage = useCallback(
    (m: ChatMessage) => {
      triggerHaptic(6);
      void speakMessage(m);
    },
    [speakMessage]
  );

  const allMessages = activeConversation?.messages || [];
  const hiddenMsgCount = Math.max(0, allMessages.length - visibleMsgCount);
  const visibleMessages = useMemo(
    () => (hiddenMsgCount > 0 ? allMessages.slice(hiddenMsgCount) : allMessages),
    [allMessages, hiddenMsgCount]
  );

  const liveInitialHistory = useMemo(
    () =>
      allMessages
        .filter((m) => !m.isError && Boolean(m.text?.trim()))
        .slice(-10)
        .map((m) => ({
          role: m.role,
          text: m.text.slice(0, 400),
        })),
    [allMessages]
  );

  const hasMessages = allMessages.length > 0;

  const composerElement = (
    <div className="w-full max-w-3xl mx-auto space-y-2">
      {attachments.length > 0 && (
        <div className="rounded-2xl border border-sky-500/25 bg-white/90 dark:bg-[#0E1525]/90 backdrop-blur-md p-2.5 shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {attachments.length} {attachments.length === 1 ? 'photo' : 'photos'} ready to send
            </span>
            <button
              type="button"
              onClick={() => setAttachments([])}
              className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 custom-scrollbar">
            {attachments.map((img, idx) => (
              <div key={`${img.name || 'photo'}-${idx}`} className="relative shrink-0">
                <img
                  src={`data:${img.mimeType};base64,${img.data}`}
                  alt={img.name || `Selected upload ${idx + 1}`}
                  className="h-16 w-16 rounded-xl object-cover border border-slate-900/10 dark:border-white/15"
                />
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="absolute -top-1.5 -right-1.5 h-5 w-5 flex items-center justify-center rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm hover:opacity-90 cursor-pointer"
                  aria-label={`Remove photo ${idx + 1}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {(isListening || isTranscribingAudio) && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/40 bg-sky-50/88 dark:bg-[#0D1634]/88 backdrop-blur-xl px-4 py-2.5 text-xs text-sky-950 dark:text-sky-100 shadow-[0_0_24px_-8px_rgba(56,189,248,0.45)]">
          <div className="flex items-center gap-2.5 font-medium">
            {isTranscribingAudio ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0 text-sky-600 dark:text-cyan-400" />
                <span>Transcribing your voice...</span>
              </>
            ) : (
              <>
                <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-rose-500/15 shrink-0">
                  <span className="absolute inset-0 rounded-full bg-rose-500/35 voice-halo-ring" aria-hidden="true" />
                  <Mic className="relative w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                </span>
                <div className="flex items-center gap-0.5 h-4" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5].map((bar) => (
                    <span
                      key={bar}
                      className="w-0.5 h-3.5 rounded-full bg-gradient-to-t from-cyan-400 via-indigo-400 to-purple-400 voice-wave-bar"
                      style={{ animationDelay: `${bar * 95}ms` }}
                    />
                  ))}
                </div>
                <span>Listening... Speak in Hindi or English</span>
              </>
            )}
          </div>
          {isListening && (
            <button
              type="button"
              onClick={stopListening}
              className="rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 dark:from-cyan-400 dark:to-purple-400 px-3 py-1 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 cursor-pointer"
            >
              Done
            </button>
          )}
        </div>
      )}

      {/* Futuristic Holographic Command Bar */}
      <div
        className={`rounded-[24px] border holo-composer backdrop-blur-2xl px-3.5 sm:px-4 pt-3 pb-2.5 transition-all focus-within:border-sky-500/65 dark:focus-within:border-cyan-400/65 focus-within:ring-4 focus-within:ring-sky-500/15 dark:focus-within:ring-purple-500/15 ${
          isStreaming
            ? 'composer-receive-glow border-cyan-400/50'
            : isListening
              ? 'border-rose-400/55 ring-4 ring-rose-500/15'
              : 'border-indigo-500/18 dark:border-cyan-400/22'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleImageSelect}
          className="hidden"
          aria-label="Upload photos or images"
        />

        <textarea
          ref={textareaRef}
          rows={1}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Ask Gyan X AI anything in Hindi or English..."
          aria-label="Ask Gyan X AI"
          className="w-full max-h-44 min-h-[38px] resize-none bg-transparent px-1 py-1 text-[15.5px] text-slate-950 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2">
          {/* Left Composer Controls */}
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isStreaming}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors disabled:opacity-40 cursor-pointer shrink-0"
              aria-label="Upload photos or images"
              title="Upload photos (up to 8)"
            >
              <ImagePlus className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              disabled={isStreaming}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors disabled:opacity-40 cursor-pointer shrink-0"
              aria-label="Live Camera Scanner"
              title="Scan with Camera"
            >
              <Camera className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() =>
                setWebSearch((v) => (v === 'auto' ? 'on' : v === 'on' ? 'off' : 'auto'))
              }
              aria-pressed={webSearch !== 'off'}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                webSearch !== 'off'
                  ? 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300'
                  : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10'
              }`}
              title="Toggle live internet search"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>
                {webSearch === 'on' ? 'Web Search' : webSearch === 'auto' ? 'Auto Web' : 'Offline'}
              </span>
            </button>

            <div className="flex items-center gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 px-2.5 py-1 hover:bg-slate-900/5 dark:hover:bg-white/10 shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <select
                aria-label="Assistant mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as AssistantMode)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {MODE_OPTIONS.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-white dark:bg-[#0E1525] text-slate-900 dark:text-slate-100"
                  >
                    {m.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 px-2.5 py-1 hover:bg-slate-900/5 dark:hover:bg-white/10 shrink-0">
              <Gauge className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <select
                aria-label="Response style"
                value={responseStyle}
                onChange={(e) => setResponseStyle(e.target.value as ResponseDepth)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {RESPONSE_DEPTH_OPTIONS.map((d) => (
                  <option
                    key={d.id}
                    value={d.id}
                    className="bg-white dark:bg-[#0E1525] text-slate-900 dark:text-slate-100"
                  >
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 px-2.5 py-1 hover:bg-slate-900/5 dark:hover:bg-white/10 shrink-0">
              <Languages className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <select
                aria-label="Response language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageOption)}
                className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[105px]"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option
                    key={l.id}
                    value={l.id}
                    className="bg-white dark:bg-[#0E1525] text-slate-900 dark:text-slate-100"
                  >
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              aria-pressed={autoSpeak}
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
                autoSpeak
                  ? 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300'
                  : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10'
              }`}
              aria-label={autoSpeak ? 'Disable automatic voice reply' : 'Enable automatic voice reply'}
              title={autoSpeak ? 'Voice Reply: On' : 'Voice Reply: Off'}
            >
              {autoSpeak ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          </div>

          {/* Right Controls: Prompt Boost + Mic + Futuristic Action Orb */}
          <div className="flex items-center gap-1.5 shrink-0">
            {inputText.trim().length >= 3 && !isStreaming && (
              <button
                type="button"
                onClick={handleBoostPrompt}
                disabled={isBoostingPrompt}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 transition-colors disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="Enhance prompt"
                title="Magic Prompt Boost"
              >
                {isBoostingPrompt ? (
                  <Loader2 className="w-[17px] h-[17px] animate-spin" />
                ) : (
                  <Wand2 className="w-[17px] h-[17px]" />
                )}
              </button>
            )}

            <div className="relative shrink-0">
              {isListening && (
                <span
                  className="pointer-events-none absolute inset-0 rounded-xl bg-rose-500/45 voice-halo-ring"
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  if (isListening) stopListening();
                  else startListening();
                }}
                disabled={isStreaming || isTranscribingAudio}
                className={`relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-all disabled:opacity-40 cursor-pointer shrink-0 ${
                  isListening
                    ? 'bg-gradient-to-tr from-rose-600 to-purple-600 text-white shadow-[0_0_20px_rgba(244,63,94,0.5)]'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 dark:hover:bg-white/10'
                }`}
                aria-label={isListening ? 'Stop microphone' : 'Start voice assistant'}
                title={isListening ? 'Stop listening' : 'Speak question'}
              >
                {isListening ? (
                  <MicOff className="w-[18px] h-[18px]" />
                ) : (
                  <Mic className="w-[18px] h-[18px]" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenLive}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-500/18 via-indigo-500/18 to-purple-500/22 border border-cyan-400/40 text-sky-700 dark:text-cyan-200 hover:border-purple-400/60 transition-colors cursor-pointer shrink-0"
              aria-label="Open GYAN X LIVE voice conversation"
              title="GYAN X LIVE — Talk in real time"
            >
              <AudioLines className="w-[18px] h-[18px]" />
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  handleStopStreaming();
                }}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-gradient-to-tr from-slate-900 to-indigo-900 dark:from-cyan-300 dark:to-purple-300 text-white dark:text-slate-950 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                aria-label="Stop generating"
                title="Stop generating"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  sendMessage();
                }}
                disabled={!inputText.trim() && attachments.length === 0}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-purple-600 dark:from-cyan-400 dark:via-indigo-400 dark:to-purple-400 text-white dark:text-slate-950 hover:opacity-92 disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 dark:disabled:from-white/10 dark:disabled:to-white/10 dark:disabled:text-slate-600 transition-opacity cursor-pointer shrink-0"
                aria-label="Send message"
                title="Send"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#f7faff] dark:bg-[#03050c] text-[#0F172A] dark:text-[#F1F5F9] futuristic-canvas">
      <AnimatePresence>
        {showSplash && <StartupSplash onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      <Sidebar
        isOpen={isSidebarOpen}
        isDesktopOpen={isDesktopSidebarOpen}
        onClose={handleCloseSidebar}
        onToggleDesktop={handleToggleDesktopSidebar}
        conversations={conversations}
        activeId={activeConversation?.id || ''}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onOpenMemory={handleOpenMemory}
        onOpenStudyStudio={handleOpenStudyStudio}
        hasMemory={Boolean(memoryNotes.trim())}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <div className="flex flex-1 flex-col min-w-0 h-full relative bg-transparent overflow-hidden">
        <FuturisticBackground theme={theme} />

        {/* Futuristic Glassmorphic Top Header */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-indigo-500/12 dark:border-sky-400/18 glass-header backdrop-blur-2xl px-3 sm:px-5 pt-safe">
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent"
            aria-hidden="true"
          />
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            {!isDesktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setIsDesktopSidebarOpen(true)}
                className="hidden lg:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <PanelLeft className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleNewChat}
              className="flex items-center gap-2.5 rounded-xl px-2 py-1 hover:bg-indigo-500/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer min-w-0"
              title="Gyan X AI"
            >
              <GyanXLogo
                size={28}
                state={
                  isListening
                    ? 'listening'
                    : speakingMessageId
                      ? 'speaking'
                      : isStreaming
                        ? 'responding'
                        : 'idle'
                }
              />
              <span className="text-[16px] font-bold tracking-tight bg-gradient-to-r from-sky-700 via-indigo-700 to-purple-700 dark:from-cyan-200 dark:via-sky-200 dark:to-purple-300 bg-clip-text text-transparent whitespace-nowrap truncate">
                Gyan X AI
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                ज्ञान X AI
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setIsCommandOpen(true);
              }}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] sm:px-2.5 text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-cyan-400/40 transition-colors cursor-pointer shrink-0"
              aria-label="Search chats and commands"
              title="Search & Commands (Ctrl+K)"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline text-[11px] font-medium text-slate-400 dark:text-slate-400">
                ⌘K
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenLive}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 px-3 sm:px-3.5 py-1.5 text-xs font-bold tracking-wide text-white hover:opacity-92 active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 cursor-pointer"
              title="Launch GYAN X LIVE real-time voice friend"
            >
              <AudioLines className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">GYAN X LIVE</span>
              <span className="sm:hidden">LIVE</span>
            </button>

            <button
              type="button"
              onClick={handleOpenStudyStudio}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-sky-400/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Open Study Quiz & Flashcards Studio"
            >
              <GraduationCap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>Study Studio</span>
            </button>

            {hasMessages && (
              <button
                type="button"
                onClick={handleExportChatMd}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-sky-400/40 transition-colors cursor-pointer shrink-0"
                aria-label="Export chat as Markdown"
                title="Export chat (.md)"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleKeepOn}
              aria-pressed={keepOn}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                keepOn
                  ? 'border-amber-400/60 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-sky-400/40'
              }`}
            >
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {keepOn ? 'Keep On: Active' : 'Keep On'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-sky-400/40 transition-colors cursor-pointer shrink-0"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-sky-600" />
              )}
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-sky-400/40 transition-colors cursor-pointer shrink-0"
              aria-label="New chat"
              title="New chat"
            >
              <SquarePen className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Keep On Active Strip */}
        <AnimatePresence>
          {keepOn && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 backdrop-blur-md px-3 sm:px-5 py-2"
            >
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium">
                  <Power className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    Keep On active
                    {isWakeLockActive ? ' · Screen awake' : ' · Ready for continuous chat'}
                    {isListening ? ' · Listening' : ''}
                    {speakingMessageId ? ' · Speaking' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHandsFreeVoice((v) => !v)}
                    className={`rounded-xl px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      handsFreeVoice
                        ? 'bg-amber-500/25 text-amber-950 dark:text-amber-100'
                        : 'bg-white/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {handsFreeVoice ? 'Hands-Free Voice: On' : 'Hands-Free Voice: Off'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleKeepOn}
                    className="rounded-xl bg-slate-900 dark:bg-white px-3 py-1 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Turn Off
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Transient UI Notice */}
        <AnimatePresence>
          {uiNotice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mx-auto mt-2 max-w-md px-4"
            >
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/90 dark:bg-[#0E1525]/90 backdrop-blur-md px-4 py-2 text-xs text-slate-900 dark:text-slate-100 shadow-sm">
                <span>{uiNotice}</span>
                <button
                  type="button"
                  onClick={() => setUiNotice(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Dismiss notice"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty State (Futuristic Spatial Home) vs Active Thread */}
        {!hasMessages ? (
          <main className="relative z-10 flex-1 overflow-y-auto px-4 py-6 flex flex-col items-center justify-center custom-scrollbar">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="w-full max-w-3xl flex flex-col items-center space-y-6"
            >
              {/* Emblem & Greeting */}
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="relative flex items-center justify-center p-4 splash-3d-stage">
                  {/* Soft Radial Aura Glow */}
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full blur-2xl opacity-65 dark:opacity-80"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(56,189,248,0.42) 0%, rgba(99,102,241,0.3) 48%, rgba(168,85,247,0.22) 78%, transparent 100%)',
                    }}
                    aria-hidden="true"
                  />

                  <div className="relative splash-logo-float rounded-[28%] p-1.5 bg-gradient-to-tr from-cyan-400/75 via-indigo-500/70 to-purple-500/80 shadow-[0_0_50px_rgba(56,189,248,0.35),0_0_80px_rgba(168,85,247,0.25)]">
                    <GyanXLogo
                      size={104}
                      state={
                        isListening
                          ? 'listening'
                          : speakingMessageId
                            ? 'speaking'
                            : isStreaming
                              ? 'thinking'
                              : 'idle'
                      }
                      showRings
                      sweep
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs sm:text-sm font-bold tracking-[0.2em] uppercase bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 dark:from-cyan-300 dark:via-indigo-300 dark:to-purple-300 bg-clip-text text-transparent">
                    GYAN X AI · Your Intelligent AI Companion
                  </div>
                  <h1 className="text-xl sm:text-[28px] font-semibold tracking-tight leading-snug text-slate-950 dark:text-white max-w-2xl text-balance">
                    {WELCOME_MESSAGE}
                  </h1>
                  <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
                    GYAN X AI — Produced by Adil Singh.
                  </p>
                </div>
              </div>

              {/* Centered Futuristic Command Composer */}
              {composerElement}

              {/* Futuristic Glassmorphic Quick-Launch Grid */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {QUICK_LAUNCH_CARDS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => {
                        setMode(item.mode);
                        sendMessage(item.prompt, null, item.mode);
                      }}
                      className="group flex items-start gap-3 rounded-2xl border border-indigo-500/12 dark:border-cyan-400/18 holo-surface backdrop-blur-xl p-3.5 text-left hover:-translate-y-0.5 hover:border-indigo-500/45 dark:hover:border-purple-400/50 hover:shadow-[0_12px_28px_-12px_rgba(99,102,241,0.32)] transition-all cursor-pointer"
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${item.accentClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Featured GYAN X LIVE Real-Time Voice Friend Banner */}
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  stopSpeaking();
                  setIsLiveOpen(true);
                }}
                className="group relative w-full overflow-hidden flex items-center justify-between gap-4 rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-[#07122E] via-[#13184A] to-[#26114A] px-4 sm:px-5 py-3.5 text-left text-white shadow-[0_12px_36px_-12px_rgba(99,102,241,0.55)] hover:-translate-y-0.5 hover:border-cyan-300/70 transition-all cursor-pointer"
              >
                <span
                  className="pointer-events-none absolute -left-10 -top-10 h-32 w-32 rounded-full bg-cyan-400/20 blur-2xl group-hover:bg-cyan-400/30 transition-colors"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute -right-10 -bottom-10 h-32 w-32 rounded-full bg-purple-500/25 blur-2xl group-hover:bg-purple-500/35 transition-colors"
                  aria-hidden="true"
                />
                <div className="relative flex items-center gap-3.5 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-400 via-indigo-500 to-purple-500 shadow-[0_0_22px_rgba(56,189,248,0.5)]">
                    <AudioLines className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-[15px] font-bold tracking-wide bg-gradient-to-r from-cyan-200 via-sky-100 to-purple-200 bg-clip-text text-transparent truncate">
                      GYAN X LIVE · Real-Time Voice Friend
                    </div>
                    <div className="text-[11.5px] sm:text-xs text-sky-100/75 truncate">
                      Talk naturally in Hindi, Hinglish or English — funny, smart & interruptible
                    </div>
                  </div>
                </div>
                <span className="relative shrink-0 rounded-xl border border-cyan-300/40 bg-white/10 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-cyan-100 whitespace-nowrap group-hover:bg-white/20 transition-colors">
                  Talk Live
                </span>
              </button>

              {/* Signature Interactive Tools Bar */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-sky-500/28 dark:border-cyan-400/28 holo-surface backdrop-blur-xl px-4 py-3 text-left hover:-translate-y-0.5 hover:border-cyan-400/60 hover:shadow-[0_12px_28px_-12px_rgba(56,189,248,0.35)] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-cyan-300">
                      <Camera className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                        Live Camera Scanner
                      </div>
                      <div className="text-[11.5px] text-slate-600 dark:text-slate-300 truncate">
                        Snap homework, notes or up to 8 photos directly
                      </div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenQuiz('')}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-purple-500/28 dark:border-purple-400/28 holo-surface backdrop-blur-xl px-4 py-3 text-left hover:-translate-y-0.5 hover:border-purple-400/60 hover:shadow-[0_12px_28px_-12px_rgba(168,85,247,0.35)] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-300">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                        Interactive Study Studio
                      </div>
                      <div className="text-[11.5px] text-slate-600 dark:text-slate-300 truncate">
                        Instant flashcards & practice quizzes on any topic
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </main>
        ) : (
          <>
            <main className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-5 custom-scrollbar">
              <div className="mx-auto max-w-3xl space-y-6 pb-4">
                {hiddenMsgCount > 0 && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setVisibleMsgCount((c) => c + MESSAGE_PAGE_SIZE);
                      }}
                      className="rounded-xl border border-cyan-400/25 bg-white/80 dark:bg-white/[0.05] px-4 py-1.5 text-xs font-medium text-sky-700 dark:text-cyan-300 hover:border-cyan-400/50 transition-colors cursor-pointer"
                    >
                      Show earlier messages ({hiddenMsgCount})
                    </button>
                  </div>
                )}

                {visibleMessages.map((msg, index) => {
                  const isLastAssistant =
                    msg.role === 'assistant' && index === visibleMessages.length - 1;
                  return (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isStreaming={isStreaming && isLastAssistant}
                      isSearchingWeb={webSearch !== 'off'}
                      isSpeakingThis={speakingMessageId === msg.id}
                      isLoadingTts={loadingTtsId === msg.id}
                      onSpeak={handleSpeakMessage}
                      onStopSpeak={stopSpeaking}
                      onRetry={isLastAssistant && msg.isError ? handleRetryLast : undefined}
                    />
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            </main>

            <footer className="relative z-10 shrink-0 bg-gradient-to-t from-[#f7faff] via-[#f7faff]/90 to-transparent dark:from-[#03050c] dark:via-[#03050c]/92 px-3 sm:px-6 pt-2 pb-2 pb-safe">
              {composerElement}
              <AdSlotContainer slotId="below-chat-optional" heightPx={0} className="mt-2" />
              <p className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                GYAN X AI — Produced by Adil Singh. · Verify important details.
              </p>
            </footer>
          </>
        )}

        {!hasMessages && (
          <footer className="relative z-10 shrink-0 px-4 pb-2 pb-safe">
            <AdSlotContainer slotId="home-footer-optional" heightPx={0} className="mb-1.5" />
            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
              GYAN X AI — Produced by Adil Singh. · Verify important details.
            </p>
          </footer>
        )}
      </div>

      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        conversations={conversations}
        theme={theme}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onOpenLive={handleOpenLive}
        onOpenCamera={handleOpenCamera}
        onOpenStudyStudio={handleOpenStudyStudio}
        onOpenMemory={handleOpenMemory}
        onToggleTheme={handleToggleTheme}
      />

      {isMemoryOpen && (
        <Suspense fallback={<ModalFallback />}>
          <MemoryModal
            isOpen={isMemoryOpen}
            memoryNotes={memoryNotes}
            personalBrainEnabled={personalBrainEnabled}
            personalRules={personalRules}
            onClose={() => setIsMemoryOpen(false)}
            onSave={setMemoryNotes}
            onTogglePersonalBrain={(enabled) => {
              setPersonalBrainEnabled(enabled);
              safeSetStorageItem(PERSONAL_BRAIN_ENABLED_KEY, String(enabled));
            }}
            onSaveRules={(nextRules) => {
              setPersonalRules(nextRules);
              savePersonalRules(nextRules);
            }}
          />
        </Suspense>
      )}

      {isCameraOpen && (
        <Suspense fallback={<ModalFallback />}>
          <CameraModal
            isOpen={isCameraOpen}
            onClose={() => setIsCameraOpen(false)}
            onCapture={handleCapturePhoto}
          />
        </Suspense>
      )}

      {isQuizOpen && (
        <Suspense fallback={<ModalFallback />}>
          <StudyQuizModal
            isOpen={isQuizOpen}
            initialContent={quizSeedText}
            language={language}
            onClose={() => setIsQuizOpen(false)}
          />
        </Suspense>
      )}

      {isLiveOpen && (
        <Suspense fallback={<ModalFallback />}>
          <GyanXLiveModal
            isOpen={isLiveOpen}
            onClose={() => setIsLiveOpen(false)}
            language={language}
            memoryNotes={memoryNotes}
            initialHistory={liveInitialHistory}
          />
        </Suspense>
      )}

      <OfflineIndicator />
    </div>
  );
}
