import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Captions,
  CaptionsOff,
  Check,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LIVE_VOICE_OPTIONS,
  type LiveCaptionItem,
  type LiveConnectionState,
  type LiveEngineMode,
} from '../types/live';
import { useVoiceScreenWakeLock } from '../hooks/useVoiceScreenWakeLock';
import { LiveVoiceOrb } from './LiveVoiceOrb';

interface GyanXLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: string;
  memoryNotes: string;
  initialHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function downsampleTo16k(float32: Float32Array, inputRate: number): Int16Array {
  if (inputRate === 16000) {
    const out = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputRate / 16000;
  const newLength = Math.floor(float32.length / ratio);
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = Math.floor(i * ratio);
    const s = Math.max(-1, Math.min(1, float32[idx] || 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

const LIVE_LANG_OPTIONS = [
  { id: 'auto', label: 'Auto' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hi', label: 'Hindi' },
  { id: 'en', label: 'English' },
];

export const GyanXLiveModal: React.FC<GyanXLiveModalProps> = ({
  isOpen,
  onClose,
  language,
  memoryNotes,
  initialHistory = [],
}) => {
  const [connState, setConnState] = useState<LiveConnectionState>('connecting');
  const [engineMode, setEngineMode] = useState<LiveEngineMode>('realtime-ws');

  // Keep device screen awake only while a live voice session is active
  const isVoiceSessionActive = isOpen && connState !== 'error' && connState !== 'idle';
  useVoiceScreenWakeLock(isVoiceSessionActive);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.92);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [showVoicePicker, setShowVoicePicker] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('gyanx-live-voice-v1');
      if (saved && LIVE_VOICE_OPTIONS.some((v) => v.id === saved)) return saved;
    } catch {
      // Ignore storage errors
    }
    return 'Puck';
  });
  const [liveLang, setLiveLang] = useState<string>(
    ['auto', 'hinglish', 'hi', 'en'].includes(language) ? language : 'auto'
  );
  const [captions, setCaptions] = useState<LiveCaptionItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const audioLevelRef = useRef(0);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const selectedVoiceRef = useRef(selectedVoice);
  const liveLangRef = useRef(liveLang);
  const memoryNotesRef = useRef(memoryNotes);
  const engineModeRef = useRef<LiveEngineMode>('realtime-ws');
  const isOpenRef = useRef(isOpen);
  const connStateRef = useRef<LiveConnectionState>('connecting');
  const historyRef = useRef<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  // Audio / WS / Fallback refs
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const inputProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextStartTimeRef = useRef(0);
  const levelRafRef = useRef<number>(0);
  const turnEndTimerRef = useRef<number | null>(null);
  const fallbackRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const fallbackBusyRef = useRef(false);
  const fallbackModeActiveRef = useRef(false);
  const captionsEndRef = useRef<HTMLDivElement | null>(null);
  const userPartialIdRef = useRef<string | null>(null);
  const aiPartialIdRef = useRef<string | null>(null);
  const startRealtimeSessionRef = useRef<(greet?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    volumeRef.current = volume;
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = volume;
    }
  }, [volume]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
    try {
      localStorage.setItem('gyanx-live-voice-v1', selectedVoice);
    } catch {
      // Ignore
    }
  }, [selectedVoice]);

  useEffect(() => {
    liveLangRef.current = liveLang;
  }, [liveLang]);

  useEffect(() => {
    memoryNotesRef.current = memoryNotes;
  }, [memoryNotes]);

  useEffect(() => {
    connStateRef.current = connState;
  }, [connState]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (captionsOn) {
      captionsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [captions, captionsOn]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const ensureOutputAudio = useCallback(() => {
    if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 24000 });
      const gain = ctx.createGain();
      gain.gain.value = volumeRef.current;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      gain.connect(analyser);
      analyser.connect(ctx.destination);
      outputCtxRef.current = ctx;
      gainNodeRef.current = gain;
      outputAnalyserRef.current = analyser;
      nextStartTimeRef.current = ctx.currentTime;
    }
    if (outputCtxRef.current.state === 'suspended') {
      void outputCtxRef.current.resume().catch(() => {});
    }
    return outputCtxRef.current;
  }, []);

  const stopPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already ended
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    if (turnEndTimerRef.current !== null) {
      window.clearTimeout(turnEndTimerRef.current);
      turnEndTimerRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore
    }
  }, []);

  const appendOrUpdateCaption = useCallback(
    (role: 'user' | 'assistant', chunkText: string, append: boolean, finalize: boolean = false) => {
      const trimmed = chunkText;
      if (!trimmed.trim() && !finalize) return;
      const partialRef = role === 'user' ? userPartialIdRef : aiPartialIdRef;

      setCaptions((prev) => {
        const activeId = partialRef.current;
        if (activeId) {
          return prev.map((item) => {
            if (item.id !== activeId) return item;
            const nextText = finalize
              ? item.text
              : append
                ? `${item.text}${item.text && !trimmed.startsWith(' ') ? ' ' : ''}${trimmed.trim()}`
                : trimmed.trim();
            return {
              ...item,
              text: nextText,
              isPartial: !finalize,
            };
          });
        }
        if (finalize) return prev;
        const newId = `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        partialRef.current = newId;
        const nextList = [
          ...prev.slice(-19),
          {
            id: newId,
            role,
            text: trimmed.trim(),
            timestamp: Date.now(),
            isPartial: true,
          },
        ];
        return nextList;
      });

      if (finalize) {
        partialRef.current = null;
      }
    },
    []
  );

  const finalizeTurnToHistory = useCallback((role: 'user' | 'assistant', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    historyRef.current = [...historyRef.current.slice(-16), { role, text: clean }];
  }, []);

  const playPcm24kChunk = useCallback(
    (base64: string) => {
      const ctx = ensureOutputAudio();
      const gain = gainNodeRef.current;
      if (!gain) return;

      const float32 = base64ToFloat32Pcm(base64);
      if (float32.length === 0) return;

      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.getChannelData(0).set(float32);

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);

      const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
      src.start(startAt);
      nextStartTimeRef.current = startAt + buffer.duration;
      activeSourcesRef.current.push(src);

      src.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
        if (activeSourcesRef.current.length === 0 && isOpenRef.current) {
          if (turnEndTimerRef.current !== null) window.clearTimeout(turnEndTimerRef.current);
          turnEndTimerRef.current = window.setTimeout(() => {
            if (activeSourcesRef.current.length === 0 && connStateRef.current === 'speaking') {
              setConnState('listening');
            }
          }, 180);
        }
      };

      setConnState('speaking');
    },
    [ensureOutputAudio]
  );

  const teardownAll = useCallback(() => {
    fallbackModeActiveRef.current = false;
    fallbackBusyRef.current = false;
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = 0;
    }
    stopPlayback();

    try {
      fallbackRecRef.current?.abort();
    } catch {
      // Ignore
    }
    fallbackRecRef.current = null;

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    if (inputProcessorRef.current) {
      try {
        inputProcessorRef.current.disconnect();
        inputProcessorRef.current.onaudioprocess = null;
      } catch {
        // Ignore
      }
      inputProcessorRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }

    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      void inputCtxRef.current.close().catch(() => {});
    }
    inputCtxRef.current = null;
    inputAnalyserRef.current = null;

    if (outputCtxRef.current && outputCtxRef.current.state !== 'closed') {
      void outputCtxRef.current.close().catch(() => {});
    }
    outputCtxRef.current = null;
    gainNodeRef.current = null;
    outputAnalyserRef.current = null;
    audioLevelRef.current = 0;
  }, [stopPlayback]);

  // Continuous Real-Time Audio Level Meter for Orb Reactivity
  const startAudioLevelLoop = useCallback(() => {
    if (levelRafRef.current) cancelAnimationFrame(levelRafRef.current);
    const freqData = new Uint8Array(128);

    const tick = () => {
      if (!isOpenRef.current) return;

      const stateNow = connStateRef.current;
      let analyser: AnalyserNode | null = null;
      if (stateNow === 'speaking') {
        analyser = outputAnalyserRef.current;
      } else if (stateNow === 'listening' && !mutedRef.current) {
        analyser = inputAnalyserRef.current;
      }

      if (analyser) {
        analyser.getByteTimeDomainData(freqData);
        let sumSq = 0;
        for (let i = 0; i < freqData.length; i++) {
          const v = (freqData[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / freqData.length);
        audioLevelRef.current = Math.min(1, rms * 3.8);
      } else {
        audioLevelRef.current *= 0.85;
      }

      levelRafRef.current = requestAnimationFrame(tick);
    };
    levelRafRef.current = requestAnimationFrame(tick);
  }, []);

  // Seamless Turn-Based Streaming Voice Fallback (works even when WS proxy is blocked)
  const playWavBase64 = useCallback(
    async (audioBase64: string) => {
      const ctx = ensureOutputAudio();
      const gain = gainNodeRef.current;
      if (!gain) return;

      const binary = atob(audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      if (!isOpenRef.current) return;

      stopPlayback();
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      src.connect(gain);
      activeSourcesRef.current = [src];
      setConnState('speaking');

      await new Promise<void>((resolve) => {
        src.onended = () => {
          activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
          resolve();
        };
        try {
          src.start(0);
        } catch {
          resolve();
        }
      });
    },
    [ensureOutputAudio, stopPlayback]
  );

  const runFallbackTurn = useCallback(
    async (spokenText: string) => {
      if (!isOpenRef.current || fallbackBusyRef.current) return;
      const clean = spokenText.trim();
      if (!clean) return;

      fallbackBusyRef.current = true;
      stopPlayback();
      userPartialIdRef.current = null;
      aiPartialIdRef.current = null;

      setCaptions((prev) => [
        ...prev.slice(-19),
        { id: `u-${Date.now()}`, role: 'user', text: clean, timestamp: Date.now() },
      ]);
      finalizeTurnToHistory('user', clean);
      setConnState('thinking');

      try {
        const res = await fetch('/api/live-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: historyRef.current,
            language: liveLangRef.current,
            memoryNotes: memoryNotesRef.current,
          }),
        });
        const data = (await res.json()) as {
          text?: string;
          mood?: 'calm' | 'playful';
          error?: string;
        };
        if (!res.ok || !data.text) {
          throw new Error(data.error || 'Could not reach GYAN X LIVE right now.');
        }

        const aiText = data.text;
        finalizeTurnToHistory('assistant', aiText);
        setCaptions((prev) => [
          ...prev.slice(-19),
          { id: `a-${Date.now()}`, role: 'assistant', text: aiText, timestamp: Date.now() },
        ]);

        // Fetch expressive Gemini TTS voice
        const ttsRes = await fetch('/api/live-tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: aiText,
            voiceName: selectedVoiceRef.current,
            mood: data.mood || 'playful',
          }),
        });

        if (ttsRes.ok) {
          const ttsData = (await ttsRes.json()) as { audioBase64?: string };
          if (ttsData.audioBase64 && isOpenRef.current) {
            await playWavBase64(ttsData.audioBase64);
          }
        } else if ('speechSynthesis' in window && isOpenRef.current) {
          await new Promise<void>((resolve) => {
            const u = new SpeechSynthesisUtterance(aiText);
            u.volume = volumeRef.current;
            u.lang = liveLangRef.current === 'en' ? 'en-IN' : 'hi-IN';
            u.onstart = () => setConnState('speaking');
            u.onend = () => resolve();
            u.onerror = () => resolve();
            window.speechSynthesis.speak(u);
          });
        }

        if (isOpenRef.current) setConnState('listening');
      } catch (err) {
        if (isOpenRef.current) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Network error. Please try again.'
          );
          setConnState('listening');
        }
      } finally {
        fallbackBusyRef.current = false;
      }
    },
    [finalizeTurnToHistory, playWavBase64, stopPlayback]
  );

  const startFallbackRecognition = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setErrorMessage('Voice recognition is not supported on this browser. Please try Chrome.');
      setConnState('error');
      return;
    }

    fallbackModeActiveRef.current = true;
    engineModeRef.current = 'turn-stream';
    setEngineMode('turn-stream');
    setConnState('listening');

    const spawn = () => {
      if (!isOpenRef.current || !fallbackModeActiveRef.current) return;
      try {
        const rec = new Rec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = liveLangRef.current === 'en' ? 'en-IN' : 'hi-IN';
        fallbackRecRef.current = rec;

        rec.onresult = (event) => {
          if (mutedRef.current) return;
          let interim = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalText += res[0].transcript;
            } else {
              interim += res[0].transcript;
            }
          }
          if (interim.trim()) {
            // Instant barge-in if user starts speaking over AI
            if (connStateRef.current === 'speaking') {
              stopPlayback();
              setConnState('listening');
            }
            appendOrUpdateCaption('user', interim, false, false);
          }
          if (finalText.trim() && !fallbackBusyRef.current) {
            void runFallbackTurn(finalText);
          }
        };

        rec.onerror = (ev) => {
          if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
            setErrorMessage('Microphone permission denied. Please allow mic access to talk.');
            setConnState('error');
            fallbackModeActiveRef.current = false;
          }
        };

        rec.onend = () => {
          if (isOpenRef.current && fallbackModeActiveRef.current) {
            window.setTimeout(spawn, 260);
          }
        };

        rec.start();
      } catch {
        // Retry gracefully
      }
    };

    spawn();
  }, [appendOrUpdateCaption, runFallbackTurn, stopPlayback]);

  // Primary Real-Time Gemini 4 Live WebSocket Session
  const startRealtimeSession = useCallback(
    async (greetUser: boolean = true) => {
      teardownAll();
      setErrorMessage(null);
      setConnState('connecting');
      engineModeRef.current = 'realtime-ws';
      setEngineMode('realtime-ws');

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage('Microphone is unavailable in this browser.');
        setConnState('error');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow mic access in your browser settings and tap Retry.'
            : 'Could not access microphone. Check that no other app is using it.';
        setErrorMessage(msg);
        setConnState('error');
        return;
      }

      if (!isOpenRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = stream;

      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const inputCtx = new AudioCtx({ sampleRate: 16000 });
        if (inputCtx.state === 'suspended') {
          await inputCtx.resume().catch(() => {});
        }
        inputCtxRef.current = inputCtx;

        const source = inputCtx.createMediaStreamSource(stream);
        const analyser = inputCtx.createAnalyser();
        analyser.fftSize = 256;
        inputAnalyserRef.current = analyser;
        source.connect(analyser);

        const processor = inputCtx.createScriptProcessor(2048, 1, 1);
        inputProcessorRef.current = processor;
        source.connect(processor);
        processor.connect(inputCtx.destination);

        ensureOutputAudio();
        startAudioLevelLoop();

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/api/live-ws`);
        wsRef.current = ws;

        let opened = false;
        let switchedFallback = false;
        let userTurnBuffer = '';
        let aiTurnBuffer = '';

        const fallbackToTurnMode = () => {
          if (switchedFallback || !isOpenRef.current) return;
          switchedFallback = true;
          try {
            ws.close();
          } catch {
            // Ignore
          }
          wsRef.current = null;
          if (inputProcessorRef.current) {
            inputProcessorRef.current.onaudioprocess = null;
          }
          startFallbackRecognition();
        };

        const openTimeout = window.setTimeout(() => {
          if (!opened && isOpenRef.current) {
            fallbackToTurnMode();
          }
        }, 4800);

        ws.onopen = () => {
          if (!isOpenRef.current) return;
          ws.send(
            JSON.stringify({
              type: 'start',
              voiceName: selectedVoiceRef.current,
              language: liveLangRef.current,
              memoryNotes: memoryNotesRef.current,
              history: historyRef.current.slice(-12),
              greetUser,
            })
          );
        };

        ws.onmessage = (event) => {
          if (!isOpenRef.current) return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data as string) as Record<string, unknown>;
          } catch {
            return;
          }

          if (msg.type === 'ready') {
            opened = true;
            window.clearTimeout(openTimeout);
            setConnState('listening');
            setErrorMessage(null);
          } else if (msg.type === 'audio' && typeof msg.data === 'string') {
            playPcm24kChunk(msg.data);
          } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
            const textChunk = msg.text;
            userTurnBuffer = `${userTurnBuffer} ${textChunk}`.trim();
            aiPartialIdRef.current = null;
            appendOrUpdateCaption('user', textChunk, true, false);
          } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
            const textChunk = msg.text;
            if (userTurnBuffer) {
              finalizeTurnToHistory('user', userTurnBuffer);
              appendOrUpdateCaption('user', '', false, true);
              userTurnBuffer = '';
            }
            aiTurnBuffer = `${aiTurnBuffer} ${textChunk}`.trim();
            appendOrUpdateCaption('assistant', textChunk, true, false);
          } else if (msg.type === 'interrupted') {
            stopPlayback();
            if (aiTurnBuffer) {
              finalizeTurnToHistory('assistant', aiTurnBuffer);
              appendOrUpdateCaption('assistant', '', false, true);
              aiTurnBuffer = '';
            }
            setConnState('listening');
          } else if (msg.type === 'turnComplete') {
            if (userTurnBuffer) {
              finalizeTurnToHistory('user', userTurnBuffer);
              appendOrUpdateCaption('user', '', false, true);
              userTurnBuffer = '';
            }
            if (aiTurnBuffer) {
              finalizeTurnToHistory('assistant', aiTurnBuffer);
              appendOrUpdateCaption('assistant', '', false, true);
              aiTurnBuffer = '';
            }
            if (activeSourcesRef.current.length === 0) {
              setConnState('listening');
            }
          } else if (msg.type === 'error') {
            if (msg.fallbackAllowed) {
              fallbackToTurnMode();
            } else {
              window.clearTimeout(openTimeout);
              setErrorMessage(
                typeof msg.message === 'string'
                  ? msg.message
                  : 'Unable to start voice session.'
              );
              setConnState('error');
            }
          }
        };

        ws.onerror = () => {
          window.clearTimeout(openTimeout);
          if (!opened) {
            fallbackToTurnMode();
          }
        };

        ws.onclose = () => {
          window.clearTimeout(openTimeout);
          if (!opened && isOpenRef.current && !switchedFallback) {
            fallbackToTurnMode();
          }
        };

        processor.onaudioprocess = (ev) => {
          if (
            !isOpenRef.current ||
            mutedRef.current ||
            switchedFallback ||
            !wsRef.current ||
            wsRef.current.readyState !== WebSocket.OPEN ||
            !opened
          ) {
            return;
          }
          const samples = ev.inputBuffer.getChannelData(0);
          const pcm16 = downsampleTo16k(samples, inputCtx.sampleRate);
          const base64 = int16ToBase64(pcm16);
          wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
        };
      } catch (err) {
        console.warn('GYAN X LIVE audio setup fallback:', err);
        startFallbackRecognition();
      }
    },
    [
      appendOrUpdateCaption,
      ensureOutputAudio,
      finalizeTurnToHistory,
      playPcm24kChunk,
      startAudioLevelLoop,
      startFallbackRecognition,
      stopPlayback,
      teardownAll,
    ]
  );

  useEffect(() => {
    startRealtimeSessionRef.current = startRealtimeSession;
  }, [startRealtimeSession]);

  // Open / close lifecycle
  useEffect(() => {
    if (isOpen) {
      historyRef.current = initialHistory.slice(-10);
      setCaptions([]);
      userPartialIdRef.current = null;
      aiPartialIdRef.current = null;
      setMuted(false);
      void startRealtimeSessionRef.current(true);
    } else {
      teardownAll();
    }
    return () => {
      teardownAll();
    };
  }, [isOpen, teardownAll]);

  const handleVoiceChange = (voiceId: string) => {
    setSelectedVoice(voiceId);
    setShowVoicePicker(false);
    const chosen = LIVE_VOICE_OPTIONS.find((v) => v.id === voiceId);
    showToast(`Voice switched to ${chosen?.name || voiceId}`);
    if (
      engineModeRef.current === 'realtime-ws' &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN
    ) {
      stopPlayback();
      wsRef.current.send(
        JSON.stringify({
          type: 'voice',
          voiceName: voiceId,
          language: liveLangRef.current,
          memoryNotes: memoryNotesRef.current,
          history: historyRef.current.slice(-12),
        })
      );
      setConnState('connecting');
    }
  };

  const handleLangChange = (langId: string) => {
    setLiveLang(langId);
    showToast(`Language: ${LIVE_LANG_OPTIONS.find((l) => l.id === langId)?.label || langId}`);
    if (
      engineModeRef.current === 'realtime-ws' &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN
    ) {
      stopPlayback();
      wsRef.current.send(
        JSON.stringify({
          type: 'voice',
          voiceName: selectedVoiceRef.current,
          language: langId,
          memoryNotes: memoryNotesRef.current,
          history: historyRef.current.slice(-12),
        })
      );
      setConnState('connecting');
    }
  };

  const handleClearConversation = () => {
    historyRef.current = [];
    userPartialIdRef.current = null;
    aiPartialIdRef.current = null;
    setCaptions([]);
    stopPlayback();
    showToast('Live conversation cleared');
    if (
      engineModeRef.current === 'realtime-ws' &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN
    ) {
      wsRef.current.send(
        JSON.stringify({
          type: 'voice',
          voiceName: selectedVoiceRef.current,
          language: liveLangRef.current,
          memoryNotes: memoryNotesRef.current,
          history: [],
        })
      );
      setConnState('connecting');
    }
  };

  const handleOrbTap = () => {
    if (connState === 'speaking') {
      stopPlayback();
      setConnState('listening');
      showToast('Interrupted — go ahead!');
    } else if (connState === 'error') {
      void startRealtimeSession(false);
    } else {
      setMuted((m) => !m);
    }
  };

  const handleEndCall = () => {
    setConnState('idle');
    teardownAll();
    onClose();
  };

  const activeVoiceObj =
    LIVE_VOICE_OPTIONS.find((v) => v.id === selectedVoice) || LIVE_VOICE_OPTIONS[0];

  const statusLabel =
    connState === 'connecting'
      ? 'Connecting...'
      : connState === 'speaking'
        ? `${activeVoiceObj.name.split(' ')[0]} is speaking · tap orb to interrupt`
        : connState === 'thinking'
          ? 'Thinking of a clever reply...'
          : connState === 'error'
            ? 'Connection paused'
            : muted
              ? 'Microphone muted'
              : 'Listening... speak naturally';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.985 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-[#030614] text-white select-none"
          role="dialog"
          aria-modal="true"
          aria-label="GYAN X LIVE Real-Time Voice Conversation"
        >
          {/* Ambient Neon Blue & Purple Futuristic Stage */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 52% at 50% 42%, rgba(56,189,248,0.16), transparent 62%), radial-gradient(ellipse 52% 45% at 15% 18%, rgba(99,102,241,0.22), transparent 60%), radial-gradient(ellipse 52% 45% at 85% 80%, rgba(168,85,247,0.24), transparent 60%)',
            }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(56,189,248,0.24) 1px, transparent 0)',
              backgroundSize: '36px 36px',
            }}
            aria-hidden="true"
          />

          {/* Top Bar */}
          <header className="relative z-20 flex items-center justify-between gap-2 px-4 sm:px-6 pt-safe py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-400 via-indigo-500 to-purple-500 shadow-[0_0_20px_rgba(56,189,248,0.5)]">
                <Sparkles className="w-4 h-4 text-white" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold tracking-[0.12em] bg-gradient-to-r from-cyan-200 via-sky-200 to-purple-300 bg-clip-text text-transparent truncate">
                  GYAN X LIVE
                </h2>
                <p className="text-[11px] text-sky-200/65 truncate">
                  {activeVoiceObj.name} · {engineMode === 'realtime-ws' ? 'Real-Time' : 'Smart Voice'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Language Switcher */}
              <div className="hidden sm:flex items-center rounded-xl border border-white/12 bg-white/[0.06] backdrop-blur-md p-0.5">
                {LIVE_LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleLangChange(opt.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      liveLang === opt.id
                        ? 'bg-gradient-to-r from-cyan-500/80 to-purple-500/80 text-white shadow-xs'
                        : 'text-sky-100/70 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowVoicePicker(true)}
                className="min-h-[40px] rounded-xl border border-cyan-400/30 bg-white/[0.07] hover:bg-white/[0.14] backdrop-blur-md px-3 text-xs font-medium text-cyan-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Voice
              </button>

              <button
                type="button"
                onClick={handleClearConversation}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] hover:bg-white/[0.14] text-sky-100/80 transition-colors cursor-pointer"
                aria-label="Clear live conversation"
                title="Clear conversation"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleEndCall}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] hover:bg-white/[0.14] text-sky-100/80 transition-colors cursor-pointer"
                aria-label="Close GYAN X LIVE"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Mobile Language Strip */}
          <div className="sm:hidden relative z-20 flex items-center justify-center gap-1 px-4 pb-1">
            {LIVE_LANG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleLangChange(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  liveLang === opt.id
                    ? 'bg-gradient-to-r from-cyan-500/80 to-purple-500/80 text-white'
                    : 'bg-white/[0.05] text-sky-100/65'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Center Orb Stage */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 min-h-0 overflow-hidden">
            <motion.div
              initial={{ scale: 0.72, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center"
            >
              <LiveVoiceOrb
                state={connState}
                audioLevelRef={audioLevelRef}
                muted={muted}
                onTap={handleOrbTap}
              />

              <p className="mt-2 text-center text-sm sm:text-[15px] font-medium text-sky-100/90 tracking-wide">
                {statusLabel}
              </p>

              {errorMessage && (
                <div className="mt-3 max-w-sm rounded-2xl border border-rose-400/35 bg-rose-950/60 backdrop-blur-md px-4 py-2.5 text-center text-xs text-rose-100 flex flex-col items-center gap-2">
                  <span>{errorMessage}</span>
                  <button
                    type="button"
                    onClick={() => void startRealtimeSession(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              )}
            </motion.div>

            {/* Live Rolling Captions */}
            <AnimatePresence>
              {captionsOn && captions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="mt-4 w-full max-w-xl max-h-[24vh] overflow-y-auto custom-scrollbar rounded-2xl border border-white/10 bg-[#080F29]/65 backdrop-blur-xl px-4 py-3 space-y-2.5"
                >
                  {captions.slice(-6).map((item) => (
                    <div
                      key={item.id}
                      className={`text-xs sm:text-[13.5px] leading-relaxed ${
                        item.role === 'user'
                          ? 'text-right text-cyan-200/90'
                          : 'text-left text-white/95'
                      }`}
                    >
                      <span className="text-[10px] uppercase tracking-wider font-semibold opacity-55 mr-2">
                        {item.role === 'user' ? 'You' : 'GYAN X'}
                      </span>
                      <span>{item.text}</span>
                    </div>
                  ))}
                  <div ref={captionsEndRef} />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* Subtle Toast Notice */}
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-30 rounded-xl border border-cyan-400/30 bg-[#0A1330]/90 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-cyan-100 shadow-lg whitespace-nowrap"
              >
                {toast}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bottom Ergonomic Voice Control Dock */}
          <footer className="relative z-20 flex flex-col items-center gap-3 px-4 pb-6 pb-safe pt-2">
            {/* Expandable Speaker Volume Slider */}
            <AnimatePresence>
              {showVolumeSlider && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  className="flex items-center gap-3 rounded-2xl border border-white/15 bg-[#0A1230]/90 backdrop-blur-xl px-4 py-2.5 shadow-xl"
                >
                  <VolumeX className="w-4 h-4 text-sky-200/60" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Speaker volume"
                    className="w-36 accent-cyan-400 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-cyan-200 w-9 text-right">
                    {Math.round(volume * 100)}%
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center justify-center gap-3 sm:gap-4 rounded-3xl border border-white/12 bg-[#09112B]/78 backdrop-blur-2xl px-4 sm:px-6 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.55),0_0_30px_-8px_rgba(56,189,248,0.28)]">
              {/* Mic Mute / Unmute */}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className={`min-h-[52px] min-w-[52px] flex items-center justify-center rounded-2xl border transition-all cursor-pointer active:scale-95 ${
                  muted
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.28)] hover:bg-cyan-500/30'
                }`}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Captions Toggle */}
              <button
                type="button"
                onClick={() => setCaptionsOn((v) => !v)}
                className={`min-h-[52px] min-w-[52px] flex items-center justify-center rounded-2xl border transition-all cursor-pointer active:scale-95 ${
                  captionsOn
                    ? 'border-indigo-400/45 bg-indigo-500/22 text-indigo-100'
                    : 'border-white/12 bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                }`}
                aria-label={captionsOn ? 'Turn captions off' : 'Turn captions on'}
                title={captionsOn ? 'Captions On' : 'Captions Off'}
              >
                {captionsOn ? <Captions className="w-5 h-5" /> : <CaptionsOff className="w-5 h-5" />}
              </button>

              {/* Volume Control */}
              <button
                type="button"
                onClick={() => setShowVolumeSlider((v) => !v)}
                className={`min-h-[52px] min-w-[52px] flex items-center justify-center rounded-2xl border transition-all cursor-pointer active:scale-95 ${
                  showVolumeSlider || volume === 0
                    ? 'border-purple-400/50 bg-purple-500/22 text-purple-100'
                    : 'border-white/12 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                }`}
                aria-label="Adjust speaker volume"
                title="Volume"
              >
                {volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>

              {/* End Conversation */}
              <button
                type="button"
                onClick={handleEndCall}
                className="min-h-[52px] px-5 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-600 text-white font-semibold text-sm shadow-[0_0_24px_rgba(244,63,94,0.45)] hover:opacity-92 transition-opacity cursor-pointer active:scale-95"
                aria-label="End live voice conversation"
              >
                <PhoneOff className="w-5 h-5" />
                <span className="hidden sm:inline">End</span>
              </button>
            </div>
          </footer>

          {/* Voice Selection Glass Sheet */}
          <AnimatePresence>
            {showVoicePicker && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-6"
                onClick={() => setShowVoicePicker(false)}
              >
                <motion.div
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 30, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-md rounded-3xl border border-cyan-400/25 bg-[#08102A]/95 backdrop-blur-2xl p-5 shadow-2xl space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white">Choose AI Voice</h3>
                      <p className="text-xs text-sky-200/70">
                        Pick your favorite male or female friend vibe
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowVoicePicker(false)}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/[0.06] text-slate-300 hover:text-white cursor-pointer"
                      aria-label="Close voice selector"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 max-h-[55vh] overflow-y-auto custom-scrollbar pr-1">
                    {LIVE_VOICE_OPTIONS.map((v) => {
                      const isActive = v.id === selectedVoice;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleVoiceChange(v.id)}
                          className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                            isActive
                              ? 'border-cyan-400/60 bg-gradient-to-r from-cyan-500/20 via-indigo-500/18 to-purple-500/20'
                              : 'border-white/10 bg-white/[0.04] hover:border-white/25'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-white">{v.name}</span>
                              <span className="text-[11px] font-medium text-cyan-200/80">
                                {v.gender === 'male' ? 'Male' : 'Female'} · {v.vibe}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300/80 mt-0.5">{v.description}</p>
                          </div>
                          {isActive && (
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-400 text-slate-950">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
