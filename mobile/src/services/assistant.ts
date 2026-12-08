import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** ISO time the message was sent or received. */
  sentAt: string;
};

/** Something Chronos AI wants to do (book, add, cancel) that waits for the user's OK. */
export type PendingAction = {
  actionId: string;
  type: string;
  summary: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'completed';
  expiresAt: string;
  /** The table on offer (restaurant bookings only). Servers before Dec 2026 send only `summary`. */
  details?: {
    restaurantName?: string;
    startTime?: string;
    partySize?: number;
    seating?: string | null;
    specialRequest?: string | null;
    guestPhone?: string | null;
  };
};

/** The table Chronos AI found, shown in the confirm bubble. */
export type TableOffer = {
  restaurant: string; date: string; time: string; guests: number; seating?: string; specialRequest?: string; phone?: string;
  /** Known when the server sends the start time, so the app can say "today" or "tomorrow". */
  start?: Date;
};

/** The restaurant, time and guests of a booking proposal, or null for other actions. */
export function tableOffer(action: PendingAction, locale?: string): TableOffer | null {
  if (action.type !== 'search_and_book_restaurant') return null;
  const extras = {
    seating: action.details?.seating?.trim() || undefined,
    specialRequest: action.details?.specialRequest?.trim() || undefined,
    phone: action.details?.guestPhone?.trim() || undefined,
  };
  const { restaurantName, startTime, partySize } = action.details ?? {};
  const start = startTime ? new Date(startTime) : null;
  if (restaurantName && partySize && start && !Number.isNaN(start.getTime())) {
    return {
      restaurant: restaurantName,
      date: start.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }),
      time: start.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      guests: partySize,
      start,
      ...extras,
    };
  }
  // Older servers send only the summary: "Book a table for 2 at Taberna da Rua on Sat 5 Dec 20:00".
  const match = /^Book a table for (\d+) at (.+) on (.+?),? (\d{1,2}:\d{2})$/.exec(action.summary.trim());
  if (!match) return null;
  return { restaurant: match[2], date: match[3], time: match[4], guests: Number(match[1]), ...extras };
}

export type ChatReply = { reply: string; pendingAction: PendingAction | null; suggestions: string[] };

/** The app keeps only the last 30 messages. */
export const HISTORY_LIMIT = 30;
/** The server reads only the last 6 messages for context. */
const CONTEXT_MESSAGES = 6;
const MAX_MESSAGE_CHARS = 500;
const MAX_HISTORY_CHARS = 1000;

// History lives on this device only, separately for each account.
const historyKey = (account: string) => `chronos.chatHistory.${account.trim().toLowerCase()}`;

function isMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && (item.role === 'user' || item.role === 'assistant')
    && typeof item.text === 'string' && typeof item.sentAt === 'string';
}

export async function loadHistory(account: string): Promise<ChatMessage[]> {
  if (!account) return [];
  const saved = await AsyncStorage.getItem(historyKey(account)).catch(() => null);
  if (!saved) return [];
  try {
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter(isMessage).slice(-HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

/** Adds messages to the end of the history and drops the oldest past the limit. */
export function appendMessages(history: ChatMessage[], ...messages: ChatMessage[]) {
  return [...history, ...messages].slice(-HISTORY_LIMIT);
}

export async function saveHistory(account: string, history: ChatMessage[]) {
  if (!account) return;
  await AsyncStorage.setItem(historyKey(account), JSON.stringify(history.slice(-HISTORY_LIMIT))).catch(() => undefined);
}

let counter = 0;
export function chatMessage(role: ChatMessage['role'], text: string): ChatMessage {
  counter += 1;
  return { id: `${Date.now().toString(36)}-${counter}`, role, text, sentAt: new Date().toISOString() };
}

export function sendChat(message: string, history: ChatMessage[]) {
  return api<ChatReply>('/ai/chat', {
    method: 'POST',
    timeoutMs: 30000,
    body: {
      message: message.slice(0, MAX_MESSAGE_CHARS),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      history: history.slice(-CONTEXT_MESSAGES).map(({ role, text }) => ({ role, text: text.slice(0, MAX_HISTORY_CHARS) })),
    },
  });
}

/**
 * The text to show for a reply. The app has no suggestion chips, so a reply that leads into its
 * suggestions ("Try one of these:") gets them written out instead of ending on a colon.
 */
export function replyText({ reply, suggestions }: ChatReply) {
  const text = reply.trim();
  if (!text.endsWith(':')) return text;
  if (suggestions.length === 0) return text.replace(/[^.!?]*:$/, '').trim() || text;
  const quoted = suggestions.map(suggestion => `“${suggestion}”`);
  const list = quoted.length > 1 ? `${quoted.slice(0, -1).join(', ')} or ${quoted[quoted.length - 1]}` : quoted[0];
  return `${text} ${list}`;
}

export function answerAction(actionId: string, confirm: boolean) {
  return api<{ message: string; action?: PendingAction }>('/ai/confirm', { method: 'POST', body: { actionId, confirm } });
}
