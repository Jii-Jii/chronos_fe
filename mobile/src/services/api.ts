import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

// The backend address comes from mobile/.env (see .env.example).
const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
if (!configuredUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not set. Copy mobile/.env.example to mobile/.env, then restart Expo.');
}
export const apiUrl = configuredUrl.replace(/\/+$/, '');

const tokenKey = 'chronos.token';
// SecureStore has no web implementation; the web build is only a development preview.
const store = Platform.OS === 'web'
  ? { get: () => AsyncStorage.getItem(tokenKey), set: (value: string) => AsyncStorage.setItem(tokenKey, value), remove: () => AsyncStorage.removeItem(tokenKey) }
  : { get: () => getItemAsync(tokenKey), set: (value: string) => setItemAsync(tokenKey, value), remove: () => deleteItemAsync(tokenKey) };

let token: string | null = null;
let onExpired: (() => void) | undefined;

/** `status` is 0 when the server could not be reached. The message is safe to show. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export async function loadToken() {
  token = await store.get().catch(() => null);
  return token;
}

/** `persist: false` keeps the session in memory only ("Remember me" off). */
export async function setToken(value: string, persist: boolean) {
  token = value;
  if (persist) await store.set(value).catch(() => undefined);
  else await store.remove().catch(() => undefined);
}

export async function clearToken() {
  token = null;
  await store.remove().catch(() => undefined);
}

export function hasToken() {
  return token !== null;
}

/** Called when the server rejects the saved token (expired, or signed out everywhere). */
export function setSessionExpiredHandler(handler: (() => void) | undefined) {
  onExpired = handler;
}

export function authHeaders(): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined>;
  /** Send the session token (default). Off for sign-in, register and password reset. */
  auth?: boolean;
  timeoutMs?: number;
  onStatus?: (status: number) => void;
};

export async function api<T>(path: string, { method = 'GET', body, form, query, auth = true, timeoutMs = 15000, onStatus }: Options = {}): Promise<T> {
  const search = Object.entries(query ?? {})
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  const sent = auth ? token : null;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (sent) headers.Authorization = `Bearer ${sent}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}${search ? `?${search}` : ''}`, {
      method, headers, signal: controller.signal,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    onStatus?.(0);
    throw new ApiError(0, 'Can’t reach the server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  onStatus?.(response.status);
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return data as T;

  if (response.status === 401 && sent) {
    // Only end the session if this is still the token that was rejected.
    if (token === sent) {
      await clearToken();
      onExpired?.();
    }
    throw new ApiError(401, 'Your session has expired. Sign in again.');
  }
  const message = data && typeof data === 'object' && 'message' in data && typeof data.message === 'string' ? data.message : '';
  if (response.status >= 500) throw new ApiError(response.status, 'Something went wrong on our side. Try again.');
  if (response.status === 429) throw new ApiError(429, message || 'Too many attempts. Try again later.');
  throw new ApiError(response.status, message || 'Something went wrong. Please try again.');
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.') {
  return error instanceof Error && error.message ? error.message : fallback;
}
