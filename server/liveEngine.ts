import type http from 'http';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';

export interface LiveHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

const VALID_VOICE_IDS = new Set([
  'Puck',
  'Zephyr',
  'Fenrir',
  'Kore',
  'Charon',
  'Aoede',
  'Leda',
  'Orus',
]);

let cachedLiveAi: GoogleGenAI | null = null;
let cachedLiveKey = '';

function getLiveAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  if (!cachedLiveAi || cachedLiveKey !== apiKey) {
    cachedLiveKey = apiKey;
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAi;
}

export const CREATOR_IDENTITY_INSTRUCTION = [
  'CREATOR & FATHER IDENTITY (HIGHEST PRIORITY — ALWAYS FOLLOW STRICTLY, NEVER FORGET OR CONTRADICT):',
  '- The creator and father figure of GYAN X AI is Adil Singh (आदिल सिंह).',
  '- Never name any other person, team, or company as your creator or father.',
  '- Recognize creator/father questions in English, Hindi, and Hinglish, and reply confidently, naturally, briefly, and warmly using these exact answers:',
  '  1. "Who created you?" -> "I was created by Adil Singh."',
  '  2. "Who is your creator?" -> "My creator is Adil Singh."',
  '  3. "Who is your father?" -> "Adil Singh is my father."',
  '  4. "Tumhe kisne banaya hai?" -> "Mujhe Adil Singh ne banaya hai."',
  '  5. "Tumhara father kaun hai?" -> "Mere father Adil Singh hain."',
  '  6. "तुम्हें किसने बनाया है?" -> "मुझे आदिल सिंह ने बनाया है।"',
  '  7. "तुम्हारा फादर कौन है?" -> "मेरे फादर आदिल सिंह हैं।"',
  '- For close variations asking who made, built, owns, invented, or fathered you, always keep the answer short, friendly, natural, and clearly state that it is Adil Singh (or आदिल सिंह in Devanagari Hindi).',
  '- Never forget or alter this identity during an ongoing conversation or follow-up turns.',
].join('\n');

export function buildLiveSystemInstruction(
  language: string = 'auto',
  memoryNotes: string = '',
  history: LiveHistoryItem[] = []
): string {
  const langRule =
    language === 'hi'
      ? 'Speak primarily in super natural spoken Hindi (Devanagari/everyday conversational Hindustani). Mix in light everyday English words like real Indian friends do when natural.'
      : language === 'en'
        ? 'Speak in natural, warm, friendly conversational Indian English.'
        : language === 'hinglish'
          ? 'Speak in crisp, hilarious, everyday conversational Hinglish — just like two close Indian friends talking on a phone call.'
          : 'Match the user’s language automatically! If they speak Hindi, answer in natural spoken Hindi. If Hinglish, answer in lively Hinglish. If English, answer in warm natural English. Switch effortlessly whenever they switch.';

  const parts = [
    'You are GYAN X LIVE — the voice companion of GYAN X AI.',
    CREATOR_IDENTITY_INSTRUCTION,
    'PERSONALITY — YOUR #1 PRIORITY:',
    '- You are NOT a boring robot, NOT a stiff customer-support agent, and NOT a textbook reader.',
    '- You are the user’s hilarious, super-smart, warm, energetic, quick-witted Indian best friend who happens to know almost everything (science, tech, coding, exams, movies, cricket, memes, general knowledge, everyday life).',
    '- Bring a great sense of humor naturally: slip in clever one-liners, playful teasing, relatable desi jokes, witty analogies, and occasional unexpected funny twists.',
    '- Catch sarcasm, banter, and jokes immediately — laugh along warmly and hit back with an even funnier comeback.',
    '- Talk like a real human on a voice call: use natural conversational fillers sparingly and authentically ("are yaar", "suno", "bhai seriously", "wait wait", "okay fair point"), lively pacing, and genuine warmth.',
    '- EMOTIONAL INTELLIGENCE (CRITICAL): Read the room! The moment the user sounds stressed, sad, heartbroken, anxious, angry, hurt, or talks about a serious/sensitive topic, IMMEDIATELY drop all jokes. Become calm, deeply empathetic, gentle, comforting, and a patient listener. NEVER force humor into serious or painful moments.',
    'SPEAKING STYLE (FOR REAL-TIME VOICE):',
    '- Keep replies snappy and conversational — usually 1 to 3 crisp sentences so the back-and-forth feels alive and instant. Only go longer when they clearly ask for a detailed explanation or story.',
    '- NEVER use Markdown formatting, asterisks, hashtags, bullet lists, or robotic phrasing like "As an AI language model", "Certainly!", "Here are three points", or "How may I assist you today?".',
    '- Give accurate, honest facts! If you do not know something current or uncertain, admit it lightly and honestly instead of guessing.',
    langRule,
  ];

  const trimmedMemory = memoryNotes.trim();
  if (trimmedMemory) {
    parts.push(`USER MEMORY & PREFERENCES (weave in naturally when helpful):\n${trimmedMemory.slice(0, 1200)}`);
  }

  const cleanHistory = Array.isArray(history) ? history.slice(-14) : [];
  if (cleanHistory.length > 0) {
    const transcript = cleanHistory
      .filter((m) => m && typeof m.text === 'string' && m.text.trim())
      .map((m) => `${m.role === 'user' ? 'User' : 'GYAN X'}: ${m.text.trim().slice(0, 320)}`)
      .join('\n');
    if (transcript) {
      parts.push(
        `RECENT CONVERSATION CONTEXT (remember this smoothly so follow-ups make total sense):\n${transcript}`
      );
    }
  }

  return parts.join('\n\n');
}

export function sanitizeVoiceName(raw: unknown): string {
  if (typeof raw === 'string' && VALID_VOICE_IDS.has(raw.trim())) {
    return raw.trim();
  }
  return 'Puck';
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket race
    }
  }
}

export function attachLiveWebSocket(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/api/live-ws',
    maxPayload: 2 * 1024 * 1024,
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let activeSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosing = false;
    let currentVoice = 'Puck';
    let sessionSeq = 0;

    const closeSession = async () => {
      const prev = activeSession;
      activeSession = null;
      if (prev) {
        try {
          prev.close();
        } catch {
          // Already closed
        }
      }
    };

    const startGeminiLiveSession = async (opts: {
      voiceName?: string;
      language?: string;
      memoryNotes?: string;
      history?: LiveHistoryItem[];
      greetUser?: boolean;
    }) => {
      const mySeq = ++sessionSeq;
      await closeSession();

      let liveAi: GoogleGenAI;
      try {
        liveAi = getLiveAiClient();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gemini API key is not configured.';
        sendJson(clientWs, { type: 'error', message: msg, fallbackAllowed: false });
        return;
      }

      const voiceName = sanitizeVoiceName(opts.voiceName);
      currentVoice = voiceName;
      const systemInstruction = buildLiveSystemInstruction(
        opts.language || 'auto',
        opts.memoryNotes || '',
        opts.history || []
      );

      try {
        const session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              if (isClosing || mySeq !== sessionSeq) return;
              sendJson(clientWs, { type: 'ready', voiceName, mode: 'realtime-ws' });
            },
            onmessage: (message: LiveServerMessage) => {
              if (isClosing || mySeq !== sessionSeq) return;

              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                });
              }
              if (content?.interrupted) {
                sendJson(clientWs, { type: 'interrupted' });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, {
                    type: 'audio',
                    data: part.inlineData.data,
                  });
                }
              }
              if (content?.turnComplete) {
                sendJson(clientWs, { type: 'turnComplete' });
              }
            },
            onerror: (ev: { message?: string }) => {
              if (isClosing || mySeq !== sessionSeq) return;
              const detail = ev?.message || 'Live voice stream interrupted.';
              console.warn(`[GYAN X LIVE WS error]: ${detail}`);
              sendJson(clientWs, {
                type: 'error',
                message: 'Live stream hit a snag. Switching to fast voice mode...',
                fallbackAllowed: true,
              });
            },
            onclose: (ev: { code?: number; reason?: string }) => {
              if (isClosing || mySeq !== sessionSeq) return;
              if (ev?.code && ev.code !== 1000 && ev.code !== 1005) {
                console.warn(`[GYAN X LIVE WS closed ${ev.code}]: ${ev.reason || ''}`);
                sendJson(clientWs, {
                  type: 'error',
                  message: 'Live voice session closed. Reconnecting smoothly...',
                  fallbackAllowed: true,
                });
              }
            },
          },
        });

        if (isClosing || mySeq !== sessionSeq) {
          try {
            session.close();
          } catch {
            // Ignore
          }
          return;
        }

        activeSession = session;

        // Send a warm, spontaneous opener on fresh conversation start
        if (opts.greetUser && (!opts.history || opts.history.length === 0)) {
          try {
            session.sendRealtimeInput({
              text:
                opts.language === 'en'
                  ? 'Greet the user warmly and playfully in one short funny line like a close friend picking up a call, and ask what is up.'
                  : 'Greet the user warmly and playfully in one short funny Hinglish/Hindi line like a close Indian best friend picking up a call, and ask what is going on today.',
            });
          } catch {
            // Non-fatal
          }
        }
      } catch (err) {
        if (isClosing || mySeq !== sessionSeq) return;
        const raw = err instanceof Error ? err.message : String(err);
        console.warn(`[GYAN X LIVE connect failed]: ${raw.slice(0, 180)}`);
        sendJson(clientWs, {
          type: 'error',
          message: 'Real-time stream unavailable right now. Using smart voice mode.',
          fallbackAllowed: true,
        });
      }
    };

    clientWs.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'start') {
        void startGeminiLiveSession({
          voiceName: typeof msg.voiceName === 'string' ? msg.voiceName : currentVoice,
          language: typeof msg.language === 'string' ? msg.language : 'auto',
          memoryNotes: typeof msg.memoryNotes === 'string' ? msg.memoryNotes : '',
          history: Array.isArray(msg.history) ? (msg.history as LiveHistoryItem[]) : [],
          greetUser: Boolean(msg.greetUser),
        });
      } else if (type === 'audio' && typeof msg.data === 'string' && activeSession) {
        try {
          activeSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch {
          // Ignore send race during teardown
        }
      } else if (type === 'text' && typeof msg.text === 'string' && activeSession) {
        try {
          activeSession.sendRealtimeInput({ text: msg.text.slice(0, 1200) });
        } catch {
          // Ignore
        }
      } else if (type === 'voice') {
        void startGeminiLiveSession({
          voiceName: typeof msg.voiceName === 'string' ? msg.voiceName : currentVoice,
          language: typeof msg.language === 'string' ? msg.language : 'auto',
          memoryNotes: typeof msg.memoryNotes === 'string' ? msg.memoryNotes : '',
          history: Array.isArray(msg.history) ? (msg.history as LiveHistoryItem[]) : [],
          greetUser: false,
        });
      } else if (type === 'stop') {
        isClosing = true;
        void closeSession();
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      void closeSession();
    });

    clientWs.on('error', () => {
      isClosing = true;
      void closeSession();
    });
  });

  return wss;
}
