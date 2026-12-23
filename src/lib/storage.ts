import type { AssistantMode, ChatMessage, Conversation, ImageAttachment, WebSource } from '../types/chat';

const VALID_MODES = new Set<AssistantMode>(['general', 'homework', 'math', 'coding', 'writing']);

const IDB_NAME = 'gyanx_ai_store_v1';
const IDB_STORE = 'conversations';
const IDB_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidAttachment(value: unknown): value is ImageAttachment {
  return (
    isRecord(value) &&
    typeof value.mimeType === 'string' &&
    typeof value.data === 'string' &&
    value.data.length > 0
  );
}

function isValidSource(value: unknown): value is WebSource {
  return isRecord(value) && typeof value.title === 'string' && typeof value.uri === 'string';
}

export function isValidMessage(value: unknown): value is ChatMessage {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || !value.id) return false;
  if (value.role !== 'user' && value.role !== 'assistant') return false;
  if (typeof value.text !== 'string') return false;
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) return false;
  return true;
}

function normalizeMessage(raw: unknown): ChatMessage | null {
  if (!isValidMessage(raw)) return null;
  const r = raw as unknown as Record<string, unknown>;
  const attachments = Array.isArray(r.attachments)
    ? r.attachments.filter(isValidAttachment).slice(0, 8)
    : undefined;
  const attachment = isValidAttachment(r.attachment) ? r.attachment : undefined;
  const sources = Array.isArray(r.sources)
    ? r.sources.filter(isValidSource).slice(0, 12)
    : undefined;
  const queries = Array.isArray(r.queries)
    ? r.queries.filter((q): q is string => typeof q === 'string').slice(0, 12)
    : undefined;
  const msgMode =
    typeof r.mode === 'string' && VALID_MODES.has(r.mode as AssistantMode)
      ? (r.mode as AssistantMode)
      : undefined;
  return {
    id: raw.id,
    role: raw.role,
    text: raw.text,
    createdAt: raw.createdAt,
    ...(attachment ? { attachment } : {}),
    ...(attachments && attachments.length > 0 ? { attachments } : {}),
    ...(sources && sources.length > 0 ? { sources } : {}),
    ...(queries && queries.length > 0 ? { queries } : {}),
    ...(msgMode ? { mode: msgMode } : {}),
    ...(typeof r.isError === 'boolean' ? { isError: r.isError } : {}),
    ...(typeof r.instantLabel === 'string' && r.instantLabel.trim()
      ? { instantLabel: r.instantLabel.trim().slice(0, 48) }
      : {}),
  };
}

export function normalizeConversation(raw: unknown): Conversation | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const now = Date.now();
  const mode = typeof raw.mode === 'string' && VALID_MODES.has(raw.mode as AssistantMode)
    ? (raw.mode as AssistantMode)
    : 'general';
  const messages = Array.isArray(raw.messages)
    ? raw.messages.map(normalizeMessage).filter((m): m is ChatMessage => m !== null)
    : [];

  return {
    id: raw.id,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'New chat',
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
    mode,
    messages,
  };
}

export function safeGetStorageItem(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

export function safeSetStorageItem(key: string, value: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeLoadConversations(key: string): Conversation[] {
  try {
    const raw = safeGetStorageItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeConversation)
      .filter((c): c is Conversation => c !== null)
      .slice(0, 120);
  } catch {
    return [];
  }
}

export function safeSaveConversations(key: string, conversations: Conversation[]): void {
  const compact = conversations.slice(0, 80).map((c) => ({
    ...c,
    messages: c.messages.slice(-120).map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      createdAt: m.createdAt,
      ...(m.sources ? { sources: m.sources } : {}),
      ...(m.queries ? { queries: m.queries } : {}),
      ...(m.mode ? { mode: m.mode } : {}),
      ...(m.isError ? { isError: m.isError } : {}),
      ...(m.instantLabel ? { instantLabel: m.instantLabel } : {}),
      // Keep thumbnail-safe persistence under quota
      ...(m.attachment && m.attachment.data.length < 180_000 ? { attachment: m.attachment } : {}),
    })),
  }));
  safeSetStorageItem(key, JSON.stringify(compact));
  void saveConversationsToIDB(conversations);
}

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveConversationsToIDB(conversations: Conversation[]): Promise<void> {
  const db = await openIDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      for (const conv of conversations.slice(0, 100)) {
        store.put(conv);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Graceful no-op on restricted WebViews
  } finally {
    db.close();
  }
}

export async function loadConversationsFromIDB(): Promise<Conversation[]> {
  const db = await openIDB();
  if (!db) return [];
  try {
    return await new Promise<Conversation[]>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? req.result : [];
        const valid = raw
          .map(normalizeConversation)
          .filter((c): c is Conversation => c !== null)
          .sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(valid);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  } finally {
    db.close();
  }
}
