import { AppState, Linking } from 'react-native';
import { ApiError, api } from './api';
import { authService } from './authService';

const base64urlAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
let attemptInProgress = false;

function encodeVerifier(bytes: Uint8Array) {
  let result = '';
  for (let offset = 0; offset < bytes.length; offset += 3) {
    const triple = bytes[offset] * 65536 + (bytes[offset + 1] ?? 0) * 256 + (bytes[offset + 2] ?? 0);
    const characters = Math.min(4, bytes.length - offset + 1);
    for (let index = 0; index < characters; index++) {
      result += base64urlAlphabet[Math.floor(triple / 2 ** (18 - index * 6)) % 64];
    }
  }
  return result;
}

type ShowCheck = (check: (() => void) | null) => void;

function waitForCheck(signal: AbortSignal, showCheck: ShowCheck, url?: string) {
  return new Promise<boolean>((resolve, reject) => {
    let leftApp = AppState.currentState === 'background';
    let settled = false;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') {
        leftApp = true;
      } else if (state === 'active' && leftApp) {
        check();
      }
    });

    function cleanup() {
      settled = true;
      subscription.remove();
      signal.removeEventListener('abort', cancel);
      showCheck(null);
    }

    function check() {
      if (settled) return;
      cleanup();
      resolve(true);
    }

    function cancel() {
      cleanup();
      resolve(false);
    }

    function failedToOpen() {
      if (settled) return;
      cleanup();
      reject(new Error('Could not open the browser for Google sign-in. Check your default browser and try again.'));
    }

    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) {
      cancel();
    } else if (url) {
      Linking.openURL(url).then(() => {
        if (!settled) showCheck(check);
      }, failedToOpen);
    } else {
      showCheck(check);
    }
  });
}

async function browserAuthPost<T>(step: 'start' | 'claim', body: object) {
  try {
    return await api<T>(`/auth/google/browser/${step}`, { method: 'POST', body, auth: false, timeoutMs: 45000 });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404 || error.status === 405 || error.status === 501) {
        throw new Error('Browser sign-in is unavailable on the Chronos server. Try email sign-in or try again later.');
      }
      if (step === 'claim' && (error.status === 409 || error.status === 0)) throw error;
      if (error.status === 0) {
        throw new Error('Could not reach Chronos. Check your connection, then tap Continue with Google to start again.');
      }
    }
    throw new Error('Chronos could not complete Google sign-in. Please try again.');
  }
}

export async function signInWithGoogleBrowser(
  signal: AbortSignal,
  showCheck: ShowCheck,
  onError: (message: string) => void,
) {
  if (attemptInProgress) throw new Error('Google sign-in is already in progress. Return to the screen where you started.');
  attemptInProgress = true;
  try {
    const { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytesAsync } = await import('expo-crypto').catch(() => {
      throw new Error('Secure Google sign-in could not start. Force-stop Expo Go and reopen Chronos. If this continues, update Expo Go and try again.');
    });
    if (signal.aborted) return null;
    const verifier = encodeVerifier(await getRandomBytesAsync(32));
    const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier, { encoding: CryptoEncoding.BASE64 });
    const challenge = digest.replace(/\+/g, '-').replace(/\//g, '_').split('=')[0];
    if (signal.aborted) return null;
    const attempt = await browserAuthPost<{ state: string; authorizationUrl: string }>('start', { challenge });
    if (typeof attempt?.state !== 'string' || !attempt.state.trim() ||
      typeof attempt.authorizationUrl !== 'string' || !/^https:\/\/[^\s/]+/i.test(attempt.authorizationUrl)) {
      throw new Error('Chronos returned an invalid Google sign-in link. Please try again.');
    }
    let browserUrl: string | undefined = attempt.authorizationUrl;
    let result: { token: string };
    while (true) {
      if (!(await waitForCheck(signal, showCheck, browserUrl)) || signal.aborted) return null;
      browserUrl = undefined;
      onError('');
      try {
        result = await browserAuthPost<{ token: string }>('claim', { state: attempt.state, verifier });
        break;
      } catch (error) {
        if (signal.aborted) return null;
        if (!(error instanceof ApiError)) throw error;
        if (error.status === 409) {
          onError('Google sign-in is incomplete or expired. Check again after the browser confirms sign-in, or cancel and start again.');
        } else if (error.status === 0) {
          onError('Could not reach Chronos. Check your connection and try again.');
        } else {
          throw error;
        }
      }
    }
    if (signal.aborted) return null;
    try {
      return await authService.completeGoogleBrowserSignIn(result?.token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        throw new Error('Could not load your Chronos profile. Check your connection and sign in again.');
      }
      throw new Error('Chronos could not load your signed-in session. Please try again.');
    }
  } finally {
    attemptInProgress = false;
  }
}
