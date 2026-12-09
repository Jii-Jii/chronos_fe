import { Platform } from 'react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type { AuthProfile } from '../types/auth';
import { ApiError, api, apiUrl, authHeaders, clearToken, errorMessage, hasToken, loadToken, setSessionExpiredHandler, setToken } from './api';
import { passwordRules } from './passwordRules';

type ApiUser = { name: string | null; email: string; hasPassword?: boolean; avatarUrl?: string | null };

let session: AuthProfile | null = null;
let rememberedEmail = '';

function toProfile(user: ApiUser): AuthProfile {
  return {
    name: user.name?.trim() || user.email.split('@')[0],
    email: user.email,
    avatarUrl: user.avatarUrl ?? undefined,
    hasPassword: user.hasPassword !== false,
  };
}

function normalizeEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Enter a valid email address.');
  }
  return normalized;
}

function checkPassword(password: string) {
  if (!passwordRules.every(rule => rule.met(password))) {
    throw new Error('Your password doesn’t meet all the rules yet.');
  }
  if (password.length > 128) throw new Error('Use at most 128 characters.');
}

/** Signing in worked, but the account's email has not been confirmed yet; the server has emailed a code. */
export class EmailNotVerifiedError extends Error {
  constructor(public email: string) {
    super('Verify your email to continue.');
    this.name = 'EmailNotVerifiedError';
  }
}

const firstName = (profile: AuthProfile) => profile.name.split(/\s+/)[0];

async function loadProfile(timeoutMs?: number, onStatus?: (status: number) => void) {
  const { user } = await api<{ user: ApiUser }>('/users/me', { timeoutMs, onStatus });
  session = toProfile(user);
  return session;
}

// The API accepts JPEG, PNG or WebP up to 512 KB, so shrink the picked photo first.
async function uploadAvatar(uri: string) {
  const image = await manipulateAsync(uri, [{ resize: { width: 512 } }], { compress: 0.8, format: SaveFormat.JPEG });
  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('avatar', await (await fetch(image.uri)).blob(), 'avatar.jpg');
  } else {
    // React Native's FormData takes a file descriptor instead of a Blob.
    form.append('avatar', { uri: image.uri, name: 'avatar.jpg', type: 'image/jpeg' } as unknown as Blob);
  }
  const { user } = await api<{ user: ApiUser }>('/users/me/avatar', { method: 'PUT', form });
  return toProfile(user);
}

export const authService = {
  /** Signs back in with the saved token. Returns null when there is none or it no longer works. */
  async restoreSession() {
    if (!(await loadToken())) return null;
    try {
      // Long enough for a sleeping server to wake up, so a returning user isn't sent to Welcome.
      return await loadProfile(45000);
    } catch {
      // An expired token was already cleared by the API client; when the server is just
      // unreachable the token is kept for the next launch.
      session = null;
      return null;
    }
  },

  getSession() {
    return session;
  },

  getRememberedEmail() {
    return rememberedEmail;
  },

  onSessionExpired(listener: () => void) {
    setSessionExpiredHandler(() => {
      session = null;
      listener();
    });
    return () => setSessionExpiredHandler(undefined);
  },

  signOut() {
    session = null;
    // The server keeps no session for a single device, so signing out is discarding the token.
    void clearToken();
  },

  async signIn(email: string, password: string, remember: boolean) {
    const address = normalizeEmail(email);
    if (!password) throw new Error('Enter your password.');
    let token: string;
    try {
      ({ token } = await api<{ token: string }>('/auth/login', { method: 'POST', auth: false, body: { email: address, password } }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) throw new EmailNotVerifiedError(address);
      throw error;
    }
    await setToken(token, remember);
    rememberedEmail = remember ? address : '';
    return loadProfile();
  },

  async completeGoogleBrowserSignIn(sessionToken: string | undefined) {
    if (typeof sessionToken !== 'string' || !sessionToken.trim()) {
      throw new Error('Chronos did not return a valid session.');
    }
    await setToken(sessionToken, true);
    try {
      return await loadProfile();
    } catch (error) {
      await clearToken();
      throw error;
    }
  },

  /** Exchange Google's ID token for a Chronos session. */
  async signInWithGoogle(idToken: string) {
    const trace = __DEV__ && Platform.OS === 'web';
    const reportStatus = (step: string) => trace ? (status: number) => {
      console.info(`[Chronos Google] ${step}: ${status ? `HTTP ${status}` : 'no HTTP response available'}`);
    } : undefined;
    if (trace) console.info('[Chronos Google] Starting POST /auth/google');
    const result = await api<{ success?: boolean; token: string }>('/auth/google', {
      method: 'POST', auth: false, body: { tokenId: idToken },
      onStatus: reportStatus('POST /auth/google'),
    });
    if (!result || (result.success !== true && !(Platform.OS === 'web' && result.success === undefined))
      || typeof result.token !== 'string' || !result.token.trim()) {
      if (trace) console.info('[Chronos Google] Session response rejected: invalid session payload');
      throw new Error('Chronos did not return a valid session.');
    }
    await setToken(result.token, true);
    try {
      if (trace) console.info('[Chronos Google] Starting GET /users/me');
      return await loadProfile(undefined, reportStatus('GET /users/me'));
    } catch (error) {
      if (trace) console.info('[Chronos Google] Profile load failed');
      await clearToken();
      throw error;
    }
  },

  /**
   * Creates the account. The server emails a code and the person confirms it with verifyEmail
   * (`verify` is the address it was sent to). A server that doesn't ask for a code signs in at once.
   */
  async createAccount(name: string, email: string, password: string, agreed: boolean): Promise<{ verify: string } | { firstName: string }> {
    if (!name.trim()) throw new Error('Enter your full name.');
    const address = normalizeEmail(email);
    checkPassword(password);
    if (!agreed) throw new Error('Accept the Terms of Service and Privacy Policy to continue.');
    const { token } = await api<{ token?: string }>('/auth/register', {
      method: 'POST', auth: false, body: { name: name.trim(), email: address, password },
    });
    if (!token) return { verify: address };
    await setToken(token, true);
    return { firstName: firstName(await loadProfile()) };
  },

  /** Confirms the emailed 6-digit code, signs in and returns the first name for the welcome screen. */
  async verifyEmail(email: string, code: string) {
    const digits = code.trim();
    if (!/^\d{6}$/.test(digits)) throw new Error('Enter the 6-digit code.');
    let token: string;
    try {
      ({ token } = await api<{ token: string }>('/auth/verify-email', { method: 'POST', auth: false, body: { email, code: digits } }));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 400 && /expired/i.test(error.message)) throw new Error('This code has expired. Tap Resend code to get a new one.');
        if (error.status === 400) throw new Error('That code isn’t right. Check it and try again.');
        if (error.status === 429 && /wrong codes/i.test(error.message)) throw new Error('Too many wrong codes. Tap Resend code to get a new one.');
        if (error.status === 409) throw new Error('This email is already verified. Sign in instead.');
      }
      throw error;
    }
    await setToken(token, true);
    return firstName(await loadProfile());
  },

  /** Emails a new code. The server answers the same way whether or not the email has an account. */
  async resendVerificationCode(email: string) {
    await api('/auth/resend-verification', { method: 'POST', auth: false, body: { email } });
  },

  /** The server answers the same way whether or not the email has an account. */
  async requestPasswordReset(email: string) {
    const address = normalizeEmail(email);
    await api('/auth/forgot-password', { method: 'POST', auth: false, body: { email: address } });
    return address;
  },

  /** `token` comes from the link in the reset email. Signs the account out everywhere. */
  async resetPassword(token: string, password: string) {
    checkPassword(password);
    try {
      await api('/auth/reset-password', { method: 'POST', auth: false, body: { token, password } });
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) throw new Error('This reset link is invalid or has expired.');
      throw error;
    }
    if (hasToken()) {
      session = null;
      await clearToken();
    }
  },

  /** `currentPassword` is required by the server when the email changes. */
  async updateProfile(displayName: string, email: string, photoUri?: string, currentPassword?: string) {
    if (!session) throw new Error('Sign in to update your profile.');
    const name = displayName.trim();
    if (!name) throw new Error('Enter a display name.');
    const address = normalizeEmail(email);

    const changes: { name?: string; email?: string; currentPassword?: string } = {};
    if (name !== session.name) changes.name = name;
    if (address !== session.email) {
      if (!session.hasPassword) throw new Error('Accounts that sign in with Google can’t change their email.');
      if (!currentPassword) throw new Error('Enter your current password to change your email.');
      changes.email = address;
      changes.currentPassword = currentPassword;
    }
    if (changes.name || changes.email) {
      const { user } = await api<{ user: ApiUser }>('/users/me', { method: 'PATCH', body: changes });
      session = toProfile(user);
      if (rememberedEmail) rememberedEmail = session.email;
    }
    if (photoUri) {
      try {
        session = await uploadAvatar(photoUri);
      } catch (error) {
        throw new Error(error instanceof ApiError ? error.message : 'Couldn’t upload your photo. Try again.');
      }
    }
    return session;
  },
};

/** Image source for a profile picture; the API only serves it with the session token. */
export function avatarImage(profile: AuthProfile | null) {
  return profile?.avatarUrl ? { uri: `${apiUrl}${profile.avatarUrl}`, headers: authHeaders() } : undefined;
}

export type AvatarImage = ReturnType<typeof avatarImage>;

export const authError = (error: unknown) => errorMessage(error);
