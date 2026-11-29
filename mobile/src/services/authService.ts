import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';
import type { AuthProfile } from '../types/auth';
import { copyProfilePhoto, discardProfilePhoto } from './profilePhotos';

type Account = { id: string; profile: AuthProfile; password: string; verified: boolean };

export const demoProfile: Readonly<AuthProfile> = { name: 'Maya Chen', email: 'maya@chronosapp.io' };
const demoAccount: Account = { id: 'demo', profile: { ...demoProfile }, password: 'Chronos123', verified: true };
const accounts = new Map<string, Account>([[demoProfile.email, demoAccount]]);
const savedProfiles = new Map<string, AuthProfile>();
const profileStorageKey = 'chronos.profiles.v1';
const credentialKey = (id: string) => `chronos.credential.${id}`;
const verificationCode = '482123';
let rememberedEmail = '';
let session: Account | null = null;
export const resendDelaySeconds = 42;

function normalizeEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Enter a valid email address.');
  }
  return normalized;
}

function readProfile(value: unknown): AuthProfile | undefined {
  if (!value || typeof value !== 'object') return;
  const profile = value as Partial<AuthProfile>;
  if (typeof profile.name !== 'string' || !profile.name.trim() || typeof profile.email !== 'string') return;
  const photo = typeof profile.photo === 'string' && /^chronos-avatar-[\w.-]+$/.test(profile.photo) ? profile.photo : undefined;
  try {
    return { name: profile.name.trim(), email: normalizeEmail(profile.email), photo };
  } catch {
    return undefined;
  }
}

export const authService = {
  async restoreProfile() {
    const saved = await AsyncStorage.getItem(profileStorageKey);
    if (!saved) return;
    const records: unknown = JSON.parse(saved);
    if (!records || typeof records !== 'object' || Array.isArray(records)) return;
    for (const [id, value] of Object.entries(records)) {
      if (id !== demoAccount.id && !/^account-[\w-]+$/.test(id)) continue;
      const profile = readProfile(value);
      if (profile) savedProfiles.set(id, profile);
    }
    const demo = savedProfiles.get(demoAccount.id);
    if (demo) {
      accounts.delete(demoAccount.profile.email);
      demoAccount.profile = demo;
      accounts.set(demo.email, demoAccount);
    }
    await Promise.allSettled([...savedProfiles].map(async ([id, profile]) => {
      if (id === demoAccount.id || profile.email === demoProfile.email || accounts.has(profile.email)) return;
      const password = await getItemAsync(credentialKey(id));
      if (password) accounts.set(profile.email, { id, profile, password, verified: true });
    }));
  },

  getRememberedEmail() {
    return rememberedEmail;
  },

  getSession() {
    return session?.profile ?? null;
  },

  signOut() {
    session = null;
  },

  async updateProfile(displayName: string, email: string, draftPhotoUri?: string) {
    const name = displayName.trim();
    if (!name) throw new Error('Enter a display name.');
    if (!session) throw new Error('Sign in to update your profile.');

    const account = session;
    const address = normalizeEmail(email);
    const other = accounts.get(address);
    if ((other && other !== account) || (address === demoProfile.email && account !== demoAccount)) {
      throw new Error('This email is already in use.');
    }
    const previous = account.profile;
    let photo: string | undefined;
    let savedCredential = false;
    try {
      if (draftPhotoUri) photo = await copyProfilePhoto(draftPhotoUri);
      const next = { name, email: address, photo: photo ?? previous.photo };
      if (account !== demoAccount && !savedProfiles.has(account.id)) {
        await setItemAsync(credentialKey(account.id), account.password);
        savedCredential = true;
      }
      const updatedProfiles = new Map(savedProfiles).set(account.id, next);
      await AsyncStorage.setItem(profileStorageKey, JSON.stringify(Object.fromEntries(updatedProfiles)));
      savedProfiles.set(account.id, next);
      accounts.delete(previous.email);
      account.profile = next;
      accounts.set(address, account);
      if (rememberedEmail === previous.email) rememberedEmail = address;
      if (photo) discardProfilePhoto(previous.photo);
      return next;
    } catch {
      discardProfilePhoto(photo);
      if (savedCredential) await deleteItemAsync(credentialKey(account.id)).catch(() => undefined);
      throw new Error('Couldn’t save your profile. Try again.');
    }
  },

  signIn(email: string, password: string, remember: boolean) {
    const address = normalizeEmail(email);
    const account = accounts.get(address);
    if (!account || account.password !== password) {
      throw new Error('The email or password is incorrect.');
    }
    rememberedEmail = remember ? address : '';
    session = account.verified ? account : null;
    return { email: address, verified: account.verified };
  },

  createAccount(name: string, email: string, password: string, agreed: boolean) {
    const address = normalizeEmail(email);
    if (!name.trim()) throw new Error('Enter your full name.');
    if (password.length < 8 || !/\d/.test(password)) {
      throw new Error('Use at least 8 characters, including a number.');
    }
    if (!agreed) throw new Error('Accept the Terms of Service and Privacy Policy to continue.');
    if (accounts.get(address)?.verified || address === demoProfile.email) throw new Error('This email already has an account. Sign in instead.');
    const id = `account-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    accounts.set(address, { id, profile: { name: name.trim(), email: address }, password, verified: false });
    return address;
  },

  verifyEmail(email: string, code: string) {
    const address = normalizeEmail(email);
    const account = accounts.get(address);
    if (!account || account.verified) throw new Error('There is no pending verification for this email.');
    if (code !== verificationCode) throw new Error('Enter the correct six-digit code.');
    account.verified = true;
    session = account;
    return account.profile.name.split(/\s+/)[0];
  },

  resendCode(email: string) {
    const account = accounts.get(normalizeEmail(email));
    if (!account || account.verified) throw new Error('There is no pending verification for this email.');
  },

  requestPasswordReset(email: string) {
    return normalizeEmail(email);
  },

  continueWithGoogle() {
    session = demoAccount;
    return session.profile.name.split(/\s+/)[0];
  },
};

export function authError(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
