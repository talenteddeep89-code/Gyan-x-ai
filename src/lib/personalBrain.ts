import type { AssistantMode, LanguageOption } from '../types/chat';
import { safeGetStorageItem, safeSetStorageItem } from './storage';

export interface PersonalQARule {
  id: string;
  trigger: string;
  answer: string;
  createdAt: number;
}

interface FastCacheEntry {
  key: string;
  answer: string;
  createdAt: number;
  mode: AssistantMode;
  language: LanguageOption;
}

export interface InstantBrainResult {
  text: string;
  sourceLabel: string;
}

export const PERSONAL_QA_STORAGE_KEY = 'gyanx-personal-qa-v1';
export const FAST_CACHE_STORAGE_KEY = 'gyanx-fast-cache-v1';
export const PERSONAL_BRAIN_ENABLED_KEY = 'gyanx-personal-brain-v1';

const MAX_CACHE_ENTRIES = 120;
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const LIVE_TIME_SENSITIVE_RE =
  /(today|tonight|yesterday|tomorrow|latest|recent|current|currently|news|weather|forecast|temperature|price|stock|score|match|winner|election|release|version|update|breaking|live|right now|2025|2026|2027|आज|ताज़ा|ताजा|खबर|समाचार|मौसम|कीमत|भाव|स्कोर|कौन जीता|अभी|नया|कब है)/i;

const PURE_DEVANAGARI_RE = /[\u0900-\u097F]/;

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[!?.,।:;'"`~()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHinglishOrHindiLatin(text: string): boolean {
  return /\b(kya|kaise|kaisa|kaisi|kaun|kisne|mera|meri|mere|tum|tumhe|tumhara|aap|aapko|hai|hain|hoon|hu|batao|bata|karo|samjhao|samjha|shukriya|dhanyavaad|bhai|yaar|aaj|tarikh|samay|waqt|kitna|kitne)\b/i.test(
    text
  );
}

function extractUserName(memoryNotes: string): string | null {
  const m = memoryNotes.match(
    /(?:my name is|i am|call me|mera naam|मेरा नाम)\s+([A-Za-z\u0900-\u097F]{2,24})/i
  );
  if (!m?.[1]) return null;
  const candidate = m[1].trim();
  if (/^(studying|from|a|an|the|learning|working|in|class)$/i.test(candidate)) {
    return null;
  }
  return candidate;
}

export function loadPersonalRules(): PersonalQARule[] {
  try {
    const raw = safeGetStorageItem(PERSONAL_QA_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PersonalQARule =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as PersonalQARule).id === 'string' &&
          typeof (item as PersonalQARule).trigger === 'string' &&
          typeof (item as PersonalQARule).answer === 'string' &&
          (item as PersonalQARule).trigger.trim().length > 0 &&
          (item as PersonalQARule).answer.trim().length > 0
      )
      .slice(0, 80);
  } catch {
    return [];
  }
}

export function savePersonalRules(rules: PersonalQARule[]): void {
  safeSetStorageItem(PERSONAL_QA_STORAGE_KEY, JSON.stringify(rules.slice(0, 80)));
}

let memoryFastCache: FastCacheEntry[] | null = null;

function loadFastCache(): FastCacheEntry[] {
  if (memoryFastCache !== null) return memoryFastCache;
  try {
    const raw = safeGetStorageItem(FAST_CACHE_STORAGE_KEY);
    if (!raw) {
      memoryFastCache = [];
      return memoryFastCache;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      memoryFastCache = [];
      return memoryFastCache;
    }
    const now = Date.now();
    memoryFastCache = parsed
      .filter(
        (item): item is FastCacheEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as FastCacheEntry).key === 'string' &&
          typeof (item as FastCacheEntry).answer === 'string' &&
          typeof (item as FastCacheEntry).createdAt === 'number' &&
          now - (item as FastCacheEntry).createdAt < CACHE_TTL_MS
      )
      .slice(0, MAX_CACHE_ENTRIES);
    return memoryFastCache;
  } catch {
    memoryFastCache = [];
    return memoryFastCache;
  }
}

export function getFastCacheCount(): number {
  return loadFastCache().length;
}

export function clearFastCache(): void {
  memoryFastCache = [];
  safeSetStorageItem(FAST_CACHE_STORAGE_KEY, '[]');
}

function buildCacheKey(
  query: string,
  mode: AssistantMode,
  language: LanguageOption,
  responseStyle: string
): string {
  return `${mode}|${language}|${responseStyle}|${normalizeText(query)}`;
}

export function isCacheableQuery(query: string): boolean {
  const clean = query.trim();
  if (clean.length < 2 || clean.length > 260) return false;
  if (LIVE_TIME_SENSITIVE_RE.test(clean)) return false;
  return true;
}

export function saveCachedAnswer(
  query: string,
  answer: string,
  mode: AssistantMode,
  language: LanguageOption,
  responseStyle: string
): void {
  if (!isCacheableQuery(query)) return;
  const trimmedAns = answer.trim();
  if (!trimmedAns || trimmedAns.length > 6000) return;

  const key = buildCacheKey(query, mode, language, responseStyle);
  const existing = loadFastCache().filter((e) => e.key !== key);
  const next: FastCacheEntry[] = [
    { key, answer: trimmedAns, createdAt: Date.now(), mode, language },
    ...existing,
  ].slice(0, MAX_CACHE_ENTRIES);
  memoryFastCache = next;
  safeSetStorageItem(FAST_CACHE_STORAGE_KEY, JSON.stringify(next));
}

function getCachedAnswer(
  query: string,
  mode: AssistantMode,
  language: LanguageOption,
  responseStyle: string
): string | null {
  if (!isCacheableQuery(query)) return null;
  const key = buildCacheKey(query, mode, language, responseStyle);
  const hit = loadFastCache().find((e) => e.key === key);
  return hit ? hit.answer : null;
}

/**
 * Exact creator identity fast-path (mirrors global CREATOR_IDENTITY_INSTRUCTION).
 */
export function matchCreatorIdentity(rawQuery: string): InstantBrainResult | null {
  const q = normalizeText(rawQuery);
  if (!q) return null;

  // Devanagari exact & natural variants
  if (/(तुम्हें|आपको|तुझे).*(किसने बनाया)/.test(q) || /तुम्हारा क्रिएटर कौन/.test(q)) {
    return { text: 'मुझे आदिल सिंह ने बनाया है।', sourceLabel: 'Instant · Identity' };
  }
  if (/(तुम्हारा|आपका).*(फादर|पिता|पापा) कौन/.test(q)) {
    return { text: 'मेरे फादर आदिल सिंह हैं।', sourceLabel: 'Instant · Identity' };
  }

  // Hinglish exact & natural variants
  if (/(tumhe|tujhe|aapko|tumko)\s+kisne\s+banaya/.test(q)) {
    return { text: 'Mujhe Adil Singh ne banaya hai.', sourceLabel: 'Instant · Identity' };
  }
  if (/(tumhara|tumhare|aapka|aapke)\s+(father|papa|pita)\s+kaun/.test(q)) {
    return { text: 'Mere father Adil Singh hain.', sourceLabel: 'Instant · Identity' };
  }

  // English exact rules
  if (/^(who created you|who made you|who built you|who developed you)$/.test(q)) {
    return { text: 'I was created by Adil Singh.', sourceLabel: 'Instant · Identity' };
  }
  if (/^(who is your creator|who s your creator|who is your maker|who is your developer)$/.test(q)) {
    return { text: 'My creator is Adil Singh.', sourceLabel: 'Instant · Identity' };
  }
  if (/^(who is your father|who s your father|who is your dad)$/.test(q)) {
    return { text: 'Adil Singh is my father.', sourceLabel: 'Instant · Identity' };
  }

  return null;
}

/**
 * Safe recursive-descent arithmetic evaluator (zero eval / zero Function constructor).
 * Supports +, -, *, /, ^, %, parentheses, decimals, sqrt(...), and "X% of Y".
 */
function evaluateSafeExpression(rawExpr: string): number | null {
  const expr = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '')
    .replace(/\s+/g, '');

  if (!expr || expr.length > 80) return null;
  if (!/^[0-9+\-*/^%().sqrt]+$/i.test(expr)) return null;

  let pos = 0;

  const parseExpression = (): number => {
    let val = parseTerm();
    while (pos < expr.length && (expr[pos] === '+' || expr[pos] === '-')) {
      const op = expr[pos++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (pos < expr.length && (expr[pos] === '*' || expr[pos] === '/' || expr[pos] === '%')) {
      const op = expr[pos++];
      const right = parsePower();
      if (op === '*') val *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        val /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero');
        val %= right;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (pos < expr.length && expr[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (expr[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (expr[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (expr.slice(pos, pos + 4).toLowerCase() === 'sqrt') {
      pos += 4;
      const inner = parsePrimary();
      if (inner < 0) throw new Error('Negative sqrt');
      return Math.sqrt(inner);
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (expr[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (expr[pos] !== ')') throw new Error('Unmatched paren');
      pos++;
      return val;
    }
    const start = pos;
    while (pos < expr.length && /[0-9.]/.test(expr[pos])) {
      pos++;
    }
    if (start === pos) throw new Error('Expected number');
    const num = Number(expr.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  };

  try {
    const result = parseExpression();
    if (pos !== expr.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString('en-IN');
  return Number(n.toFixed(6)).toString();
}

function matchInstantMath(rawQuery: string): InstantBrainResult | null {
  const cleaned = rawQuery.trim();
  if (!cleaned || cleaned.length > 90) return null;

  // Percentage form: "20% of 850"
  const pctMatch = cleaned.match(
    /^(?:what is|calculate|solve|find|kitna hoga)?\s*(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)\s*\??$/i
  );
  if (pctMatch) {
    const p = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    const val = (p / 100) * base;
    if (Number.isFinite(val)) {
      return {
        text: `**${p}% of ${formatNumber(base)} = ${formatNumber(val)}**`,
        sourceLabel: 'Instant · Math',
      };
    }
  }

  // Strip common prefixes like "what is 12*4?" or "calculate 25+75"
  const stripped = cleaned
    .replace(/^(what is|what's|calculate|solve|evaluate|compute|find|value of|equal to)\s+/i, '')
    .replace(/[\s=?]+$/g, '')
    .trim();

  // Require at least one operator or sqrt so bare numbers like "2026" aren't treated as math
  if (!/[+\-*/^%×÷−]|sqrt\(/i.test(stripped)) return null;
  if (!/^\s*(?:sqrt\s*\(|[0-9(+-])/.test(stripped)) return null;

  const result = evaluateSafeExpression(stripped);
  if (result === null) return null;

  return {
    text: `**${stripped} = ${formatNumber(result)}**`,
    sourceLabel: 'Instant · Math',
  };
}

function matchInstantClock(rawQuery: string, language: LanguageOption): InstantBrainResult | null {
  const q = normalizeText(rawQuery);
  const isTime =
    /^(what time is it|what is the time|current time|time now|time|time kya hua|time kya hai|kya time hua|kya time hai|abhi kya time hai|time batao|समय क्या हुआ|अभी क्या समय है|टाइम क्या हुआ|टाइम बताओ)$/.test(
      q
    );
  const isDate =
    /^(what is the date|what s today s date|today s date|todays date|current date|date today|date|aaj ki date|aaj ki tarikh|aaj kaun si tarikh hai|aaj konsa din hai|what day is today|आज की तारीख|आज कौन सा दिन है|आज की डेट)$/.test(
      q
    );

  if (!isTime && !isDate) return null;

  const now = new Date();
  const isHi = language === 'hi' || PURE_DEVANAGARI_RE.test(rawQuery);
  const isHing = language === 'hinglish' || isHinglishOrHindiLatin(rawQuery);

  if (isTime) {
    const timeStr = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const text = isHi
      ? `अभी समय **${timeStr}** हुआ है।`
      : isHing
        ? `Abhi time **${timeStr}** hua hai.`
        : `It is currently **${timeStr}**.`;
    return { text, sourceLabel: 'Instant · Clock' };
  }

  const dateStr = now.toLocaleDateString(isHi ? 'hi-IN' : 'en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const text = isHi
    ? `आज की तारीख: **${dateStr}**`
    : isHing
      ? `Aaj ki date hai: **${dateStr}**`
      : `Today is **${dateStr}**.`;
  return { text, sourceLabel: 'Instant · Clock' };
}

function matchInstantGreeting(
  rawQuery: string,
  language: LanguageOption,
  memoryNotes: string
): InstantBrainResult | null {
  const q = normalizeText(rawQuery);
  if (!q || q.length > 32) return null;

  const userName = extractUserName(memoryNotes);
  const suffix = userName ? ` ${userName}` : '';
  const isHi = language === 'hi' || PURE_DEVANAGARI_RE.test(rawQuery);
  const isHing = language === 'hinglish' || isHinglishOrHindiLatin(rawQuery);

  if (/^(hi|hello|hey|hii|helo|yo|namaste|namaskar|नमस्ते|नमस्कार|हाय|हेलो)$/.test(q)) {
    const text = isHi
      ? `नमस्ते${suffix}! बताइए आज मैं आपकी क्या मदद करूँ?`
      : isHing
        ? `Namaste${suffix}! Batao aaj kya help karoon?`
        : `Hello${suffix}! How can I help you right now?`;
    return { text, sourceLabel: 'Instant · Personal' };
  }

  if (/^(good morning|gm|सुप्रभात)$/.test(q)) {
    const text = isHi
      ? `सुप्रभात${suffix}! आपका दिन शानदार हो। आज क्या सीखना या करना है?`
      : isHing
        ? `Good morning${suffix}! Aaj ka din awesome ho — batao kya plan hai?`
        : `Good morning${suffix}! Hope you have a great day. What can I help you with?`;
    return { text, sourceLabel: 'Instant · Personal' };
  }

  if (/^(good night|gn|शुभ रात्रि)$/.test(q)) {
    const text = isHi
      ? `शुभ रात्रि${suffix}! अच्छे से आराम कीजिए।`
      : isHing
        ? `Good night${suffix}! Achhe se rest karo, kal phir milte hain.`
        : `Good night${suffix}! Rest well and see you soon.`;
    return { text, sourceLabel: 'Instant · Personal' };
  }

  if (/^(thanks|thank you|thx|tysm|shukriya|dhanyavaad|धन्यवाद|शुक्रिया)$/.test(q)) {
    const text = isHi
      ? `आपका स्वागत है${suffix}! कभी भी पूछ सकते हैं।`
      : isHing
        ? `Arre koi baat nahi${suffix}! Kabhi bhi poochh sakte ho.`
        : `You're welcome${suffix}! Let me know anytime you need help.`;
    return { text, sourceLabel: 'Instant · Personal' };
  }

  return null;
}

function matchCustomRule(rawQuery: string, rules: PersonalQARule[]): InstantBrainResult | null {
  if (rules.length === 0) return null;
  const q = normalizeText(rawQuery);
  if (!q) return null;

  for (const rule of rules) {
    const trigger = normalizeText(rule.trigger);
    if (!trigger) continue;
    if (q === trigger) {
      return { text: rule.answer, sourceLabel: 'Instant · Personal Q&A' };
    }
  }

  for (const rule of rules) {
    const trigger = normalizeText(rule.trigger);
    if (trigger.length >= 4 && q.includes(trigger)) {
      return { text: rule.answer, sourceLabel: 'Instant · Personal Q&A' };
    }
  }

  return null;
}

function matchInstantUtilities(
  rawQuery: string,
  language: LanguageOption,
  memoryNotes: string
): InstantBrainResult | null {
  const q = normalizeText(rawQuery);
  if (!q) return null;

  // Name recall from Smart Memory
  if (/^(what is my name|what s my name|who am i|mera naam kya hai|मेरा नाम क्या है)$/.test(q)) {
    const name = extractUserName(memoryNotes);
    if (name) {
      const isHi = language === 'hi' || PURE_DEVANAGARI_RE.test(rawQuery);
      const isHing = language === 'hinglish' || isHinglishOrHindiLatin(rawQuery);
      return {
        text: isHi
          ? `आपका नाम **${name}** है।`
          : isHing
            ? `Aapka naam **${name}** hai.`
            : `Your name is **${name}**.`,
        sourceLabel: 'Instant · Memory',
      };
    }
  }

  // Multiplication table: "table of 12", "12 ka table", "12 ka pahada"
  const tableMatch = q.match(/^(?:table of|pahada of)\s*(\d{1,3})$|^(\d{1,3})\s*(?:ka table|ka pahada)$/);
  if (tableMatch) {
    const num = Number(tableMatch[1] || tableMatch[2]);
    if (Number.isFinite(num) && num >= 1 && num <= 999) {
      const rows = Array.from({ length: 10 }, (_, i) => `${num} × ${i + 1} = **${formatNumber(num * (i + 1))}**`);
      return {
        text: `**Table of ${num}**\n\n${rows.join('\n')}`,
        sourceLabel: 'Instant · Math',
      };
    }
  }

  // Square / cube: "square of 15", "cube of 6"
  const sqMatch = q.match(/^(?:square|sq)\s*(?:of)?\s*(-?\d+(?:\.\d+)?)$/);
  if (sqMatch) {
    const n = Number(sqMatch[1]);
    if (Number.isFinite(n)) {
      return {
        text: `**${n}² = ${formatNumber(n * n)}**`,
        sourceLabel: 'Instant · Math',
      };
    }
  }
  const cubeMatch = q.match(/^cube\s*(?:of)?\s*(-?\d+(?:\.\d+)?)$/);
  if (cubeMatch) {
    const n = Number(cubeMatch[1]);
    if (Number.isFinite(n)) {
      return {
        text: `**${n}³ = ${formatNumber(n * n * n)}**`,
        sourceLabel: 'Instant · Math',
      };
    }
  }

  // Unit conversions (offline, timeless)
  const convMatch = q.match(
    /^(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*(km|miles?|mi|m|meters?|cm|mm|ft|feet|inch|inches|in|kg|g|grams?|lb|lbs|pounds?|c|celsius|f|fahrenheit)\s+(?:to|in|into)\s+(km|miles?|mi|m|meters?|cm|mm|ft|feet|inch|inches|in|kg|g|grams?|lb|lbs|pounds?|c|celsius|f|fahrenheit)$/
  );
  if (convMatch) {
    const val = Number(convMatch[1]);
    const normUnit = (u: string) => {
      if (u === 'mile' || u === 'miles' || u === 'mi') return 'mi';
      if (u === 'meter' || u === 'meters' || u === 'm') return 'm';
      if (u === 'foot' || u === 'feet' || u === 'ft') return 'ft';
      if (u === 'inch' || u === 'inches' || u === 'in') return 'in';
      if (u === 'gram' || u === 'grams' || u === 'g') return 'g';
      if (u === 'lb' || u === 'lbs' || u === 'pound' || u === 'pounds') return 'lb';
      if (u === 'celsius' || u === 'c') return 'c';
      if (u === 'fahrenheit' || u === 'f') return 'f';
      return u;
    };
    const from = normUnit(convMatch[2]);
    const to = normUnit(convMatch[3]);
    let out: number | null = null;
    if (from === 'c' && to === 'f') out = (val * 9) / 5 + 32;
    else if (from === 'f' && to === 'c') out = ((val - 32) * 5) / 9;
    else {
      const lengthToM: Record<string, number> = {
        km: 1000,
        m: 1,
        cm: 0.01,
        mm: 0.001,
        mi: 1609.344,
        ft: 0.3048,
        in: 0.0254,
      };
      const weightToKg: Record<string, number> = {
        kg: 1,
        g: 0.001,
        lb: 0.45359237,
      };
      if (from in lengthToM && to in lengthToM) {
        out = (val * lengthToM[from]) / lengthToM[to];
      } else if (from in weightToKg && to in weightToKg) {
        out = (val * weightToKg[from]) / weightToKg[to];
      }
    }
    if (out !== null && Number.isFinite(out)) {
      return {
        text: `**${formatNumber(val)} ${from.toUpperCase()} = ${formatNumber(out)} ${to.toUpperCase()}**`,
        sourceLabel: 'Instant · Convert',
      };
    }
  }

  return null;
}

/**
 * Resolves an instant 0ms answer from Gyan X AI's personal fast system.
 * Returns null if the request should stream from the cloud AI model.
 */
export function resolveInstantAnswer(params: {
  query: string;
  hasImages: boolean;
  enabled: boolean;
  rules: PersonalQARule[];
  mode: AssistantMode;
  language: LanguageOption;
  responseStyle: string;
  memoryNotes: string;
  isFirstOrShortTurn: boolean;
}): InstantBrainResult | null {
  const {
    query,
    hasImages,
    enabled,
    rules,
    mode,
    language,
    responseStyle,
    memoryNotes,
  } = params;

  if (!enabled || hasImages || !query.trim()) return null;

  // 1. User's own Personal Fast Q&A shortcuts (highest priority)
  const customHit = matchCustomRule(query, rules);
  if (customHit) return customHit;

  // 2. Creator Identity (strict global rules — 0ms)
  const identityHit = matchCreatorIdentity(query);
  if (identityHit) return identityHit;

  // 3. Local clock / date
  const clockHit = matchInstantClock(query, language);
  if (clockHit) return clockHit;

  // 4. Instant utilities: name recall, tables, square/cube, unit conversions
  const utilHit = matchInstantUtilities(query, language, memoryNotes);
  if (utilHit) return utilHit;

  // 5. Instant safe math evaluator
  const mathHit = matchInstantMath(query);
  if (mathHit) return mathHit;

  // 6. Personalized instant greetings
  const greetHit = matchInstantGreeting(query, language, memoryNotes);
  if (greetHit) return greetHit;

  // 7. Fast in-memory LRU answer cache (skip deep mode for full fresh depth)
  if (responseStyle !== 'deep' && params.isFirstOrShortTurn) {
    const cached = getCachedAnswer(query, mode, language, responseStyle);
    if (cached) {
      return { text: cached, sourceLabel: 'Instant · Cached' };
    }
  }

  return null;
}
