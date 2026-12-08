import { useEffect, useId, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { ApiError } from '../../services/api';
import { authService } from '../../services/authService';
import type { AuthProfile } from '../../types/auth';
import { AuthMessage } from './AuthLayout';
import './GoogleButton.web.css';

type CredentialResponse = { credential?: string; state?: string };
type GoogleButtonTheme = 'outline' | 'outline_dark';
type GoogleIdentity = {
  initialize(options: { client_id: string; callback: (response: CredentialResponse) => void }): void;
  renderButton(container: HTMLElement, options: {
    type: 'standard'; shape: 'pill'; theme: GoogleButtonTheme; text: 'continue_with';
    locale: 'en'; state: string; click_listener: () => void; size: 'large'; width: number; logo_alignment: 'center';
  }): void;
};

function debug(message: string) {
  if (__DEV__) console.info(`[Chronos Google] ${message}`);
}

const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const handlers = new Map<string, { isVisible: () => boolean; submit: (credential?: string) => void }>();
let identityPromise: Promise<GoogleIdentity> | undefined;
let exchangingCredential = false;

function loadGoogleIdentity(webClientId: string) {
  identityPromise ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = window.setTimeout(fail, 15000);

    function fail() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('Could not load Google sign-in. Reload the page and try again.'));
    }

    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      window.clearTimeout(timeout);
      const identity = (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id;
      if (!identity) return fail();
      try {
        identity.initialize({ client_id: webClientId, callback: ({ credential, state }) => {
          debug(credential ? 'Callback received a credential' : 'Callback received without a credential');
          if (state !== undefined) {
            const handler = handlers.get(state);
            if (handler) handler.submit(credential);
            else debug('Callback ignored: button is no longer mounted');
            return;
          }
          // The navigator can keep both auth screens mounted. With no button state,
          // only use the callback if one visible screen can receive it.
          const visible = [...handlers.values()].filter(handler => handler.isVisible());
          if (visible.length === 1) visible[0].submit(credential);
          else debug('Callback ignored: no unique visible sign-in form');
        } });
        resolve(identity);
      } catch {
        fail();
      }
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    identityPromise = undefined;
    throw error;
  });
  return identityPromise;
}

type Props = {
  matchCreateAccount?: boolean;
  disabled?: boolean;
  onBusyChange: (busy: boolean) => void;
  onSignedIn: (profile: AuthProfile) => void;
  onError: (message: string) => void;
};

export function GoogleSignIn(props: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const { preferences } = usePreferences();
  const buttonTheme = preferences.appearance === 'dark' ? 'outline_dark' : 'outline';
  const buttonBackground = buttonTheme === 'outline_dark' ? '#131314' : '#FFFFFF';
  const button = useRef<HTMLDivElement>(null);
  const buttonRow = useRef<HTMLDivElement>(null);
  const state = useId();
  const current = useRef(props);
  current.current = props;
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const container = button.current;
    const row = buttonRow.current;
    if (!container || !row || !clientId?.endsWith('.apps.googleusercontent.com')) return;
    let active = true;
    let completed = false;
    let observer: ResizeObserver | undefined;
    const isVisible = () => active && container.getClientRects().length > 0;
    async function submit(credential?: string) {
      if (!isVisible() || current.current.disabled || exchangingCredential || completed) {
        debug('Callback ignored: form hidden, disabled, or already submitting or signed in');
        return;
      }
      if (!credential) {
        current.current.onError('Google did not return a sign-in credential. Try again.');
        return;
      }
      exchangingCredential = true;
      setBusy(true);
      current.current.onBusyChange(true);
      current.current.onError('');
      try {
        const profile = await authService.signInWithGoogle(credential);
        completed = true;
        if (active) current.current.onSignedIn(profile);
      } catch (error) {
        if (active) current.current.onError(error instanceof ApiError && error.status === 0
          ? 'Could not reach Chronos. Check your connection and try again.'
          : 'Chronos could not complete Google sign-in. Try again or contact your team.');
      } finally {
        exchangingCredential = false;
        if (active) {
          setBusy(false);
          current.current.onBusyChange(false);
        }
      }
    }
    handlers.set(state, { isVisible, submit });

    loadGoogleIdentity(clientId).then(identity => {
      if (!active) return;
      let renderedWidth = 0;
      observer = new ResizeObserver(([entry]) => {
        const width = Math.min(400, Math.floor(entry.contentRect.width));
        if (width <= 0 || width === renderedWidth) return;
        renderedWidth = width;
        container.replaceChildren();
        identity.renderButton(container, {
          type: 'standard', shape: 'pill', theme: buttonTheme, text: 'continue_with', locale: 'en', size: 'large', width, state,
          logo_alignment: 'center',
          click_listener: () => debug('Google button clicked; waiting for callback'),
        });
        setReady(true);
      });
      observer.observe(row);
    }).catch(() => {
      debug('Google Identity Services failed to load or render');
      if (active) setLoadError('Could not load Google sign-in. Reload the page and try again.');
    });

    return () => {
      active = false;
      observer?.disconnect();
      handlers.delete(state);
      container.replaceChildren();
    };
  }, [buttonTheme, state]);

  useEffect(() => {
    if (buttonRow.current) {
      buttonRow.current.style.opacity = props.disabled || busy ? '0.65' : '1';
    }
  }, [props.disabled, busy]);

  const setupError = !clientId?.endsWith('.apps.googleusercontent.com')
    ? 'Google sign-in requires a Web OAuth client ID in EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.'
    : loadError;

  return (
    <>
      <View style={styles.divider}>
        <View style={styles.line} /><Text style={styles.caption}>{t('OR CONTINUE WITH')}</Text><View style={styles.line} />
      </View>
      {setupError ? <AuthMessage error>{setupError}</AuthMessage> : (
        <View style={styles.buttonRow}>
          <div ref={buttonRow} className="chronos-google-button" inert={props.disabled || busy}
            style={{ backgroundColor: buttonBackground, borderColor: colors.border }}>
            <div className="chronos-google-control">
              <div ref={button} className="chronos-google-control-content" />
            </div>
          </div>
          {(!ready || busy) && <ActivityIndicator accessibilityLabel={t('Google sign-in')} />}
        </View>
      )}
    </>
  );
}

const useStyles = themedStyles(colors => StyleSheet.create({
  buttonRow: { alignItems: 'center', gap: 8 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  line: { height: 1, flex: 1, backgroundColor: colors.border },
  caption: { fontSize: 11, letterSpacing: 0.8, color: colors.muted },
}));
