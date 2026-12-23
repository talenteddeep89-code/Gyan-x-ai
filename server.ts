import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type Part,
} from '@google/genai';
import {
  CREATOR_IDENTITY_INSTRUCTION,
  attachLiveWebSocket,
  buildLiveSystemInstruction,
  sanitizeVoiceName,
  type LiveHistoryItem,
} from './server/liveEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const aiClientCache = new Map<string, GoogleGenAI>();

function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  const cacheKey = `${apiVersion || 'default'}:${apiKey.slice(-6)}`;
  const cached = aiClientCache.get(cacheKey);
  if (cached) return cached;

  const client = new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      timeout: 10000,
      retryOptions: {
        attempts: 1,
      },
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  aiClientCache.set(cacheKey, client);
  return client;
}

interface IncomingAttachment {
  mimeType: string;
  data: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
  attachment?: IncomingAttachment;
  attachments?: IncomingAttachment[];
}

interface WebSource {
  title: string;
  uri: string;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
]);

const MODE_INSTRUCTIONS: Record<string, string> = {
  general:
    'You excel at General Knowledge (history, geography, science, technology, sports, world affairs), everyday reasoning, and crisp, direct answers.',
  homework:
    'You are in Homework Helper mode: guide the student step-by-step across Maths, Science, English, Social Studies, and other subjects. Explain the core concept clearly, walk through each step, and verify the final answer.',
  math:
    'You are in Math Solver mode: solve mathematical equations and word problems systematically. Format inline math with $...$ and display equations with $$...$$. Show every intermediate step and verify arithmetic.',
  coding:
    'You are in Coding Assistant mode: write clean, idiomatic, bug-free code with fenced language code blocks, explain how it works concisely, and pinpoint root causes when debugging.',
  writing:
    'You are in AI Writing mode: craft compelling stories, essays, scripts, letters, speeches, and creative prose with strong structure, vivid clarity, and appropriate tone.',
};

const LANGUAGE_MAP: Record<string, string> = {
  auto: 'Automatically reply in the exact language used by the user (e.g., Hindi if they write in Devanagari or ask for Hindi, Hinglish if they use Hinglish, English if English, or any other language they address you in).',
  hi: 'Respond clearly in Hindi (हिन्दी, Devanagari script). Keep code snippets and standard technical terms accurate.',
  en: 'Respond clearly in English.',
  hinglish: 'Respond in natural conversational Hinglish (Hindi written in Roman script mixed with English terms).',
  bn: 'Respond clearly in Bengali (বাংলা).',
  ta: 'Respond clearly in Tamil (தமிழ்).',
  te: 'Respond clearly in Telugu (తెలుగు).',
  mr: 'Respond clearly in Marathi (मराठी).',
  gu: 'Respond clearly in Gujarati (ગુજરાતી).',
  es: 'Respond clearly in Spanish.',
  fr: 'Respond clearly in French.',
};

const RESPONSE_STYLE_MAP: Record<string, string> = {
  fast: 'RESPONSE STYLE (Ultra Fast): Give crisp, concise, bullet-pointed answers immediately. Omit long intros.',
  balanced:
    'Respond fast, clearly, and directly without filler. Format cleanly in Markdown (headings, bullet lists, tables, fenced code blocks, and LaTeX $...$ / $$...$$ for math).',
  deep: 'RESPONSE STYLE (Deep Expert): Provide thorough, well-structured, expert-level depth with edge cases, concrete examples, and clear headings.',
  bilingual:
    'RESPONSE STYLE (Dual HI + EN): Structure every answer into two clear sections — first "## English" with a crisp explanation, followed by "## हिन्दी (Hindi)" with the full natural Hindi explanation.',
};

function buildSystemInstruction(
  mode: string,
  language: string,
  memoryNotes: string,
  webSearchEnabled: boolean,
  liveWebContext?: string,
  responseStyle: string = 'balanced'
): string {
  const modeNote = MODE_INSTRUCTIONS[mode] || MODE_INSTRUCTIONS.general;
  const langNote = LANGUAGE_MAP[language] || LANGUAGE_MAP.auto;
  const styleNote = RESPONSE_STYLE_MAP[responseStyle] || RESPONSE_STYLE_MAP.balanced;

  const parts = [
    'You are Gyan X AI (ज्ञान X AI), an ultra-fast, accurate, helpful all-in-one AI assistant.',
    CREATOR_IDENTITY_INSTRUCTION,
    modeNote,
    responseStyle === 'bilingual' ? 'Always present both English and Hindi sections clearly.' : langNote,
    'HONESTY & ACCURACY RULE: Never pretend to know something when you do not know the answer. If a fact is uncertain, unverifiable, post-cutoff without search verification, or missing from an uploaded image, state clearly what you do not know or cannot verify instead of guessing or fabricating.',
    webSearchEnabled
      ? 'Live web search is enabled. Use verified web search results for current facts, dates, news, prices, and updates.'
      : liveWebContext
        ? 'Live web snippets fetched just now are provided below. Use them to give accurate, up-to-date facts while noting any gaps honestly.'
        : 'Use your verified knowledge and reasoning. If real-time current events are asked and web search is disabled, let the user know they can enable Web Search.',
    styleNote,
  ];

  const trimmedMemory = memoryNotes.trim();
  if (trimmedMemory) {
    parts.push(
      `USER MEMORY & PREFERENCES (apply naturally when relevant):\n${trimmedMemory.slice(0, 1500)}`
    );
  }

  if (liveWebContext) {
    parts.push(`LIVE INTERNET CONTEXT (fetched right now):\n${liveWebContext}`);
  }

  return parts.join('\n\n');
}

function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted for audio. ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' mathematical formula ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_`~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeFastKey(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[!?.,।:;'"`~()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchServerIdentityFastPath(rawQuery: string): string | null {
  const q = normalizeFastKey(rawQuery);
  if (!q) return null;
  if (/(तुम्हें|आपको|तुझे).*(किसने बनाया)/.test(q) || /तुम्हारा क्रिएटर कौन/.test(q)) {
    return 'मुझे आदिल सिंह ने बनाया है।';
  }
  if (/(तुम्हारा|आपका).*(फादर|पिता|पापा) कौन/.test(q)) {
    return 'मेरे फादर आदिल सिंह हैं।';
  }
  if (/(tumhe|tujhe|aapko|tumko)\s+kisne\s+banaya/.test(q)) {
    return 'Mujhe Adil Singh ne banaya hai.';
  }
  if (/(tumhara|tumhare|aapka|aapke)\s+(father|papa|pita)\s+kaun/.test(q)) {
    return 'Mere father Adil Singh hain.';
  }
  if (/^(who created you|who made you|who built you|who developed you)$/.test(q)) {
    return 'I was created by Adil Singh.';
  }
  if (/^(who is your creator|who s your creator|who is your maker|who is your developer)$/.test(q)) {
    return 'My creator is Adil Singh.';
  }
  if (/^(who is your father|who s your father|who is your dad)$/.test(q)) {
    return 'Adil Singh is my father.';
  }
  return null;
}

const LIVE_QUERY_RE =
  /(today|tonight|yesterday|tomorrow|latest|recent|current|currently|news|weather|forecast|temperature|price|stock|score|match|winner|election|release|version|update|breaking|live|2025|2026|2027|search|google|online|web|आज|ताज़ा|ताजा|खबर|समाचार|मौसम|कीमत|भाव|स्कोर|कौन जीता|अभी|नया|कब है|http)/i;

const SERVER_FAST_CACHE_MAX = 200;
const SERVER_FAST_CACHE_TTL_MS = 1000 * 60 * 30;
const serverFastCache = new Map<string, { text: string; createdAt: number }>();

function getServerFastCache(key: string): string | null {
  const hit = serverFastCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.createdAt > SERVER_FAST_CACHE_TTL_MS) {
    serverFastCache.delete(key);
    return null;
  }
  return hit.text;
}

function setServerFastCache(key: string, text: string): void {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 5000) return;
  if (serverFastCache.size >= SERVER_FAST_CACHE_MAX) {
    const oldestKey = serverFastCache.keys().next().value;
    if (oldestKey) serverFastCache.delete(oldestKey);
  }
  serverFastCache.set(key, { text: trimmed, createdAt: Date.now() });
}

function isSimpleGreeting(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[!?.,।]/g, '');
  return /^(hi|hello|hey|namaste|नमस्ते|हाय|हेलो|good morning|good evening|good afternoon|thanks|thank you|ok|okay|bye)$/.test(
    clean
  );
}

function shouldUseWebSearch(
  modeSetting: unknown,
  latestUserText: string,
  assistantMode: string = 'general'
): boolean {
  if (modeSetting === false || modeSetting === 'off') return false;
  const q = latestUserText.trim().toLowerCase();
  if (!q) return false;
  if (isSimpleGreeting(q) || matchServerIdentityFastPath(q)) return false;

  const isLive = LIVE_QUERY_RE.test(q);
  // Skip slow web grounding for pure coding/math/writing unless explicitly asking for live info
  if ((assistantMode === 'math' || assistantMode === 'coding' || assistantMode === 'writing') && !isLive) {
    return false;
  }
  if (modeSetting === true || modeSetting === 'on') return true;
  return isLive || /(who is|what happened|where is|क्या है|कौन है)/i.test(q);
}

/**
 * Fast, real-time internet context fallback (Wikipedia + DuckDuckGo Instant Answer API)
 * used only when Gemini's built-in Google Search grounding is unavailable/quota-limited.
 */
async function fetchLiveWebFallback(query: string): Promise<{
  contextText: string;
  sources: WebSource[];
}> {
  const trimmed = query.trim().slice(0, 220);
  if (!trimmed) return { contextText: '', sources: [] };

  const snippets: string[] = [];
  const sources: WebSource[] = [];
  const seenUris = new Set<string>();

  const addSource = (title: string, uri: string) => {
    if (!uri || seenUris.has(uri)) return;
    seenUris.add(uri);
    sources.push({ title: title || uri, uri });
  };

  await Promise.allSettled([
    (async () => {
      const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(trimmed)}&format=json&no_html=1&skip_disambig=1`;
      const resp = await fetch(ddgUrl, { signal: AbortSignal.timeout(1800) });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        Heading?: string;
        AbstractText?: string;
        AbstractURL?: string;
        AbstractSource?: string;
        Answer?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      if (data.Answer) {
        snippets.push(`Instant Answer: ${data.Answer}`);
      }
      if (data.AbstractText) {
        snippets.push(
          `${data.Heading || 'Summary'} (${data.AbstractSource || 'Web'}): ${data.AbstractText}`
        );
        if (data.AbstractURL) {
          addSource(data.Heading || data.AbstractSource || 'DuckDuckGo Reference', data.AbstractURL);
        }
      }
      if (Array.isArray(data.RelatedTopics)) {
        for (const item of data.RelatedTopics.slice(0, 3)) {
          if (item?.Text) snippets.push(`Related: ${item.Text}`);
          if (item?.FirstURL) addSource(item.Text?.slice(0, 50) || 'Reference', item.FirstURL);
        }
      }
    })(),
    (async () => {
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(trimmed)}&utf8=&format=json&srlimit=3`;
      const resp = await fetch(wikiUrl, { signal: AbortSignal.timeout(1800) });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        query?: {
          search?: Array<{ title: string; snippet: string; pageid: number }>;
        };
      };
      const results = data.query?.search || [];
      for (const r of results) {
        const cleanSnippet = r.snippet.replace(/<[^>]+>/g, '').trim();
        if (cleanSnippet) {
          snippets.push(`Wikipedia - ${r.title}: ${cleanSnippet}`);
          addSource(
            `${r.title} - Wikipedia`,
            `https://en.wikipedia.org/?curid=${r.pageid}`
          );
        }
      }
    })(),
  ]);

  return {
    contextText: snippets.join('\n'),
    sources: sources.slice(0, 5),
  };
}

interface ParsedGeminiError {
  statusCode: number;
  isRetryable: boolean;
  userMessage: string;
}

function parseGeminiError(err: unknown): ParsedGeminiError {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const errObj = err as { status?: number; code?: number } | null;
  let code = Number(errObj?.status || errObj?.code || 0);

  if (!code) {
    if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('"code":429') || rawMessage.includes('"code": 429')) {
      code = 429;
    } else if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('"code":403') || rawMessage.includes('"code": 403')) {
      code = 403;
    } else if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('"code":400') || rawMessage.includes('"code": 400')) {
      code = 400;
    } else if (rawMessage.includes('NOT_FOUND') || rawMessage.includes('"code":404') || rawMessage.includes('"code": 404')) {
      code = 404;
    } else if (rawMessage.includes('UNAVAILABLE') || rawMessage.includes('"code":503') || rawMessage.includes('"code": 503')) {
      code = 503;
    } else {
      code = 500;
    }
  }

  if (code === 429) {
    return {
      statusCode: 429,
      isRetryable: true,
      userMessage:
        'API quota or rate limit reached. Please wait a moment and try again, or select a billing-enabled API key in Settings > Secrets for higher limits.',
    };
  }
  if (code === 403 || code === 400) {
    return {
      statusCode: code,
      isRetryable: false,
      userMessage:
        'The Gemini API key appears invalid or lacks permission. Please verify your key in Settings > Secrets.',
    };
  }
  if (code === 404) {
    return {
      statusCode: 404,
      isRetryable: true,
      userMessage: 'The requested AI model is currently unavailable. Please try again.',
    };
  }
  if (code === 503 || code === 504 || code === 502 || code === 500) {
    const isTimeoutOrNet =
      /timeout|timed out|abort|deadline|fetch failed|econnreset|etimedout/i.test(rawMessage);
    if (code === 503 || code === 504 || code === 502 || isTimeoutOrNet) {
      return {
        statusCode: code === 500 ? 504 : code,
        isRetryable: true,
        userMessage: 'Gyan X AI is temporarily busy due to high demand. Please try again in a few seconds.',
      };
    }
  }

  return {
    statusCode: 500,
    isRetryable: /timeout|timed out|abort|deadline|overloaded|unavailable/i.test(rawMessage),
    userMessage: 'Unable to complete your request right now. Please try again.',
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MODEL_COOLDOWN_MS = 60_000;
const modelCooldownUntil = new Map<string, number>();

function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function markModelCooldown(model: string, statusCode: number): void {
  if (statusCode === 503 || statusCode === 429 || statusCode === 504 || statusCode === 502) {
    modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
  }
}

function orderModelsByHealth(models: readonly string[]): string[] {
  const healthy: string[] = [];
  const cooling: string[] = [];
  for (const m of models) {
    if (isModelCoolingDown(m)) cooling.push(m);
    else healthy.push(m);
  }
  return [...healthy, ...cooling];
}

function hasConfiguredApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.trim().length > 0);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      apiKeyConfigured: hasConfiguredApiKey(),
      serverTime: Date.now(),
    });
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body ?? {};
    const messages = Array.isArray(body.messages) ? (body.messages as IncomingMessage[]) : [];
    const mode = typeof body.mode === 'string' ? body.mode : 'general';
    const language = typeof body.language === 'string' ? body.language : 'auto';
    const responseStyle = typeof body.responseStyle === 'string' ? body.responseStyle : 'balanced';
    const rawWebSearch = body.webSearch ?? 'on';
    const memoryNotes = typeof body.memoryNotes === 'string' ? body.memoryNotes : '';

    if (messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getAiClient();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server AI configuration error.';
      res.status(500).json({ error: msg });
      return;
    }

    const recentMessages = messages.slice(-16);
    const contents: Content[] = [];
    let latestUserText = '';
    let hasImageAttachment = false;

    for (const msg of recentMessages) {
      if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue;
      const parts: Part[] = [];

      const incomingList: IncomingAttachment[] = [];
      if (Array.isArray(msg.attachments)) {
        for (const item of msg.attachments.slice(0, 8)) {
          if (item && typeof item.data === 'string') {
            incomingList.push(item);
          }
        }
      } else if (msg.attachment && typeof msg.attachment.data === 'string') {
        incomingList.push(msg.attachment);
      }

      for (const att of incomingList) {
        const mime = att.mimeType;
        if (!ALLOWED_IMAGE_MIMES.has(mime)) {
          res.status(400).json({ error: `Unsupported image type: ${mime}` });
          return;
        }
        hasImageAttachment = true;
        const cleanBase64 = att.data.replace(/^data:[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: mime,
            data: cleanBase64,
          },
        });
      }

      const textVal = typeof msg.text === 'string' ? msg.text.trim() : '';
      if (textVal) {
        if (msg.role === 'user') latestUserText = textVal;
        parts.push({ text: textVal });
      } else if (parts.length > 0) {
        parts.push({
          text:
            incomingList.length > 1
              ? 'Please analyze all of these images carefully and explain what you see.'
              : 'Please analyze this image carefully and explain what you see.',
        });
      }

      if (parts.length > 0) {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts,
        });
      }
    }

    if (contents.length === 0) {
      res.status(400).json({ error: 'No valid message content provided.' });
      return;
    }

    const webSearch = shouldUseWebSearch(rawWebSearch, latestUserText, mode);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    // Fast-path 1: Instant creator identity (<10ms)
    if (!hasImageAttachment && latestUserText) {
      const identityReply = matchServerIdentityFastPath(latestUserText);
      if (identityReply) {
        sendEvent({ type: 'delta', text: identityReply });
        sendEvent({ type: 'done', fastPath: 'identity' });
        res.end();
        return;
      }
    }

    // Fast-path 2: Server-side in-memory fast cache for repeated non-live text queries
    const canUseServerCache =
      !hasImageAttachment &&
      !webSearch &&
      responseStyle !== 'deep' &&
      contents.length <= 2 &&
      latestUserText.length >= 2 &&
      latestUserText.length <= 240 &&
      !LIVE_QUERY_RE.test(latestUserText);

    const serverCacheKey = canUseServerCache
      ? `${mode}|${language}|${responseStyle}|${memoryNotes.trim().slice(0, 80)}|${normalizeFastKey(latestUserText)}`
      : '';

    if (serverCacheKey) {
      const cachedReply = getServerFastCache(serverCacheKey);
      if (cachedReply) {
        sendEvent({ type: 'delta', text: cachedReply });
        sendEvent({ type: 'done', fastPath: 'cache' });
        res.end();
        return;
      }
    }

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    // Resilient streaming priority:
    // Use gemini-3.5-flash-lite (ThinkingLevel.MINIMAL) first for ultra-fast replies,
    // and gemini-4-hydrogen (ThinkingLevel.LOW) primary for images/math/coding (unless fast mode),
    // with gemini-helium as additional fallback on spikes.
    const preferHydrogen =
      hasImageAttachment ||
      (responseStyle !== 'fast' && (mode === 'math' || mode === 'coding'));
    const baseModels = preferHydrogen
      ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-helium']
      : ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'];
    const orderedModels = orderModelsByHealth(baseModels);

    const attempts: Array<{ model: string; useSearch: boolean; useWebFallback?: boolean }> =
      orderedModels.map((model) => ({ model, useSearch: webSearch }));
    if (webSearch) {
      for (const model of orderedModels) {
        attempts.push({ model, useSearch: false, useWebFallback: true });
      }
    } else {
      const backupNoSearch = orderedModels.find((m) => m !== orderedModels[0]) || 'gemini-4-hydrogen';
      attempts.push({ model: backupNoSearch, useSearch: false });
    }

    let lastErr: unknown = null;
    let firstErr: unknown = null;
    let streamedAnyChunk = false;
    let fallbackWebCache: { contextText: string; sources: WebSource[] } | null = null;
    let retry503Count = 0;

    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      if (clientClosed) break;

      if (i > 0 && lastErr) {
        const prevParsed = parseGeminiError(lastErr);
        if (prevParsed.statusCode === 503) {
          retry503Count += 1;
          await sleep(Math.min(1200, 350 * retry503Count));
        }
      }

      try {
        let liveContext = '';
        let fallbackSources: WebSource[] = [];

        if (attempt.useWebFallback && latestUserText) {
          if (!fallbackWebCache) {
            fallbackWebCache = await fetchLiveWebFallback(latestUserText);
          }
          liveContext = fallbackWebCache.contextText;
          fallbackSources = fallbackWebCache.sources;
        }

        const systemInstruction = buildSystemInstruction(
          mode,
          language,
          memoryNotes,
          attempt.useSearch,
          liveContext,
          responseStyle
        );

        const thinkingConfig =
          attempt.model === 'gemini-4-hydrogen'
            ? { thinkingLevel: ThinkingLevel.LOW }
            : { thinkingLevel: ThinkingLevel.MINIMAL };

        const responseStream = await ai.models.generateContentStream({
          model: attempt.model,
          contents,
          config: {
            systemInstruction,
            thinkingConfig,
            ...(attempt.useSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        });

        const sourceMap = new Map<string, WebSource>();
        for (const s of fallbackSources) {
          sourceMap.set(s.uri, s);
        }
        const searchQueries = new Set<string>();

        let fullReplyForCache = '';
        for await (const chunk of responseStream) {
          if (clientClosed) break;
          if (chunk.text) {
            streamedAnyChunk = true;
            if (serverCacheKey) fullReplyForCache += chunk.text;
            sendEvent({ type: 'delta', text: chunk.text });
          }

          const gm = chunk.candidates?.[0]?.groundingMetadata;
          if (gm?.webSearchQueries) {
            for (const q of gm.webSearchQueries) {
              if (q) searchQueries.add(q);
            }
          }
          if (gm?.groundingChunks) {
            for (const gc of gm.groundingChunks) {
              const uri = gc.web?.uri;
              if (uri && !sourceMap.has(uri)) {
                sourceMap.set(uri, {
                  uri,
                  title: gc.web?.title || uri,
                });
              }
            }
          }
        }

        if (serverCacheKey && fullReplyForCache && sourceMap.size === 0) {
          setServerFastCache(serverCacheKey, fullReplyForCache);
        }

        if (sourceMap.size > 0 || searchQueries.size > 0) {
          sendEvent({
            type: 'sources',
            sources: Array.from(sourceMap.values()),
            queries: Array.from(searchQueries),
          });
        }

        sendEvent({ type: 'done' });
        res.end();
        return;
      } catch (err: unknown) {
        lastErr = err;
        if (!firstErr) firstErr = err;
        const parsed = parseGeminiError(err);
        markModelCooldown(attempt.model, parsed.statusCode);
        if (parsed.isRetryable && i < attempts.length - 1 && !streamedAnyChunk) {
          console.log(
            `[${attempt.model} search=${attempt.useSearch}] ${parsed.statusCode} — cooldown active, switching to healthy fallback`
          );
        } else if (!parsed.isRetryable || i === attempts.length - 1) {
          const snippet = err instanceof Error ? err.message.slice(0, 120) : String(err).slice(0, 120);
          console.warn(`[${attempt.model} search=${attempt.useSearch}] ${parsed.statusCode}: ${snippet}`);
        }
        if (streamedAnyChunk || !parsed.isRetryable) {
          break;
        }
      }
    }

    const finalParsed = parseGeminiError(lastErr || firstErr);
    console.warn(`Chat request stopped (${finalParsed.statusCode}): ${finalParsed.userMessage}`);
    sendEvent({ type: 'error', error: finalParsed.userMessage });
    res.end();
  });

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const cleanText = stripMarkdownForSpeech(rawText).slice(0, 1400);

    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    try {
      const ttsClient = getAiClient('v1beta');
      const response = await ttsClient.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: 'Warm, clear, natural, helpful AI assistant',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'Audio generation returned empty output.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.warn(`TTS stopped (${parsed.statusCode}): ${parsed.userMessage}`);
      res.status(parsed.statusCode).json({ error: parsed.userMessage });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
    const baseMime = mimeType.split(';')[0].trim().toLowerCase();

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required.' });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      res.status(400).json({ error: `Unsupported audio format: ${baseMime}` });
      return;
    }

    try {
      const ai = getAiClient();
      const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: baseMime,
                data: cleanBase64,
              },
            },
            {
              text: 'Transcribe the spoken words accurately in their original language (Hindi, English, Hinglish, or other). Return only the transcribed text with no extra commentary.',
            },
          ],
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.warn(`Transcribe stopped (${parsed.statusCode}): ${parsed.userMessage}`);
      res.status(parsed.statusCode).json({ error: parsed.userMessage });
    }
  });

  app.post('/api/transform', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const action = typeof req.body?.action === 'string' ? req.body.action : 'simplify';

    if (!text) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const actionPrompts: Record<string, string> = {
      hindi:
        'Translate and adapt the following content cleanly into natural Hindi (हिन्दी, Devanagari script). Preserve all Markdown structure, math formulas ($...$), and code blocks accurately.',
      english:
        'Translate and polish the following content into clear, natural English. Preserve all Markdown structure, math formulas, and code blocks.',
      hinglish:
        'Rewrite the following content into clear conversational Hinglish (Hindi written in Roman script with English technical terms). Preserve Markdown formatting.',
      simplify:
        'Rewrite the following explanation in super simple, beginner-friendly language with short bullet points and an everyday example so anyone can understand it quickly.',
      deep:
        'Expand the following answer with deeper expert explanation, practical examples, edge cases, and structured Markdown headings. Never fabricate facts.',
      boost:
        'Rewrite and upgrade the following user question into a clear, detailed, well-structured prompt in the same language (Hindi, English, or Hinglish) so an AI gives the most accurate and comprehensive answer. Return ONLY the improved prompt text, nothing else.',
    };

    const instruction = actionPrompts[action] || actionPrompts.simplify;

    let ai: GoogleGenAI;
    try {
      ai = getAiClient();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server AI configuration error.';
      res.status(500).json({ error: msg });
      return;
    }

    let lastErr: unknown = null;
    for (const model of orderModelsByHealth(['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'])) {
      try {
        const thinkingConfig =
          model === 'gemini-4-hydrogen'
            ? { thinkingLevel: ThinkingLevel.LOW }
            : { thinkingLevel: ThinkingLevel.MINIMAL };

        const response = await ai.models.generateContent({
          model,
          contents: `${instruction}\n\n---\n${text.slice(0, 8000)}`,
          config: {
            thinkingConfig,
          },
        });
        const transformed = (response.text ?? '').trim();
        if (!transformed) {
          throw new Error('Empty transformation response.');
        }
        res.json({ text: transformed });
        return;
      } catch (err) {
        lastErr = err;
        const parsed = parseGeminiError(err);
        markModelCooldown(model, parsed.statusCode);
        if (!parsed.isRetryable) break;
      }
    }

    const parsed = parseGeminiError(lastErr);
    res.status(parsed.statusCode).json({ error: parsed.userMessage });
  });

  app.post('/api/quiz', async (req, res) => {
    const topicOrContent =
      typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'auto';

    if (!topicOrContent) {
      res.status(400).json({ error: 'Topic or message content is required.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getAiClient();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server AI configuration error.';
      res.status(500).json({ error: msg });
      return;
    }

    const langHint =
      language === 'hi'
        ? 'Write all questions, options, explanations, and flashcards in Hindi (Devanagari).'
        : language === 'hinglish'
          ? 'Write in clear Hinglish.'
          : 'Match the language of the input content (Hindi or English).';

    let lastErr: unknown = null;
    for (const model of orderModelsByHealth(['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'])) {
      try {
        const thinkingConfig =
          model === 'gemini-4-hydrogen'
            ? { thinkingLevel: ThinkingLevel.LOW }
            : { thinkingLevel: ThinkingLevel.MINIMAL };

        const response = await ai.models.generateContent({
          model,
          contents: `Create a high-accuracy interactive study deck (4 concise flashcards + 4 multiple-choice questions with 4 options each) based on this topic or material. ${langHint}\n\nMATERIAL:\n${topicOrContent.slice(0, 6000)}`,
          config: {
            thinkingConfig,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                flashcards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                    },
                    required: ['front', 'back'],
                  },
                },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                    },
                    required: ['question', 'options', 'correctIndex', 'explanation'],
                  },
                },
              },
              required: ['title', 'flashcards', 'questions'],
            },
          },
        });

        const parsedDeck = JSON.parse((response.text ?? '{}').trim());
        res.json(parsedDeck);
        return;
      } catch (err) {
        lastErr = err;
        const parsed = parseGeminiError(err);
        markModelCooldown(model, parsed.statusCode);
        if (!parsed.isRetryable) break;
      }
    }

    const parsed = parseGeminiError(lastErr);
    res.status(parsed.statusCode).json({ error: parsed.userMessage });
  });

  app.post('/api/live-turn', async (req, res) => {
    const body = req.body ?? {};
    const messages = Array.isArray(body.messages) ? (body.messages as LiveHistoryItem[]) : [];
    const language = typeof body.language === 'string' ? body.language : 'auto';
    const memoryNotes = typeof body.memoryNotes === 'string' ? body.memoryNotes : '';

    if (messages.length === 0) {
      res.status(400).json({ error: 'Conversation message is required.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getAiClient();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server AI configuration error.';
      res.status(500).json({ error: msg });
      return;
    }

    const recent = messages.slice(-14).filter((m) => m && typeof m.text === 'string' && m.text.trim());
    const contents: Content[] = recent.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text.trim().slice(0, 1200) }],
    }));

    const latestUserText =
      [...recent].reverse().find((m) => m.role === 'user')?.text.trim() || '';

    const systemInstruction =
      buildLiveSystemInstruction(language, memoryNotes, []) +
      '\n\nMOOD RULE: Detect whether the user is joking/casual or serious/emotional. Return natural spoken text only — zero markdown, zero emojis, zero lists.';

    const isSerious =
      /(sad|depress|cry|crying|heartbreak|breakup|stress|anxious|anxiety|worried|scared|death|died|hospital|sick|pain|hurt|lonely|alone|dukhi|udaas|pareshan|tention|tension|bimar|ro raha|ro rahi|dil toot|problem hai|help me please|serious)/i.test(
        latestUserText
      );

    const toneStyle = isSerious
      ? 'Calm, deeply warm, empathetic, gentle, comforting Indian friend speaking softly and patiently'
      : 'Energetic, hilarious, warm, expressive Indian best friend speaking naturally with playful charm and lively timing';

    let lastErr: unknown = null;
    for (const model of orderModelsByHealth(['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'])) {
      try {
        const thinkingConfig =
          model === 'gemini-4-hydrogen'
            ? { thinkingLevel: ThinkingLevel.LOW }
            : { thinkingLevel: ThinkingLevel.MINIMAL };

        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            thinkingConfig,
          },
        });

        const reply = (response.text ?? '')
          .replace(/```[\s\S]*?```/g, '')
          .replace(/[*_#`~]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (!reply) throw new Error('Empty live reply');
        res.json({
          text: reply,
          mood: isSerious ? 'calm' : 'playful',
          toneStyle,
        });
        return;
      } catch (err) {
        lastErr = err;
        const parsed = parseGeminiError(err);
        markModelCooldown(model, parsed.statusCode);
        if (!parsed.isRetryable) break;
      }
    }

    const parsed = parseGeminiError(lastErr);
    res.status(parsed.statusCode).json({ error: parsed.userMessage });
  });

  app.post('/api/live-tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const cleanText = stripMarkdownForSpeech(rawText).slice(0, 1200);
    const voiceName = sanitizeVoiceName(req.body?.voiceName);
    const mood = req.body?.mood === 'calm' ? 'calm' : 'playful';

    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const style =
      mood === 'calm'
        ? 'Warm, gentle, calm, comforting, natural Indian friend voice with soft pauses'
        : 'Energetic, friendly, natural, smiling Indian best-friend voice with expressive humorous timing and light warmth';

    try {
      const audioAi = getAiClient('v1beta');
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              voice: voiceName,
            },
          ],
        },
        store: false,
      });

      const base64Audio = interaction.output_audio?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Audio generation returned empty output.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: interaction.output_audio?.mime_type || 'audio/wav',
        voiceName,
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.warn(`Live TTS stopped (${parsed.statusCode}): ${parsed.userMessage}`);
      res.status(parsed.statusCode).json({ error: parsed.userMessage });
    }
  });

  app.get('/api/download-zip', (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'public', 'gyan-x-ai.zip'),
      path.resolve(__dirname, 'dist', 'gyan-x-ai.zip'),
    ];
    const zipPath = candidates.find((p) => fs.existsSync(p));
    if (!zipPath) {
      res.status(404).json({ error: 'ZIP package not found.' });
      return;
    }
    res.download(zipPath, 'Gyan-X-AI.zip');
  });

  const httpServer = http.createServer(app);
  attachLiveWebSocket(httpServer);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
import "/node_modules/vite/dist/client/env.mjs";
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Gyan X AI server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
