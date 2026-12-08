import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  themedStyles,
  useTheme,
  useTranslation,
} from '../../providers/AppPreferences';
import { ApiError } from '../../services/api';
import { authService } from '../../services/authService';
import { signInWithGoogleBrowser } from '../../services/googleBrowserSignIn';
import {
  canUseBrowserGoogleSignIn,
  canUseNativeGoogleSignIn,
  requestNativeGoogleIdToken,
} from '../../services/googleSignIn';
import type { AuthProfile } from '../../types/auth';
import { AuthButton } from './AuthButton';
import { AuthLink, AuthMessage } from './AuthLayout';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();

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
  const useBrowser = canUseBrowserGoogleSignIn();
  if (!useBrowser && !canUseNativeGoogleSignIn()) return null;

  return (
    <>
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.caption}>{t('OR CONTINUE WITH')}</Text>
        <View style={styles.line} />
      </View>
      <GoogleButton {...props} useBrowser={useBrowser} />
    </>
  );
}

async function signInWithNativeGoogle(signal: AbortSignal) {
  if (!webClientId)
    throw new Error(
      'Google sign-in is missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.',
    );
  const idToken = await requestNativeGoogleIdToken(webClientId);
  if (!idToken || signal.aborted) return null;
  try {
    return await authService.signInWithGoogle(idToken);
  } catch (error) {
    throw new Error(error instanceof ApiError && error.status === 0
      ? 'Could not reach Chronos. Check your connection and try again.'
      : 'Chronos could not complete Google sign-in. Try again or contact your team.');
  }
}

function GoogleButton({
  disabled = false,
  onBusyChange,
  onSignedIn,
  onError,
  useBrowser,
}: Props & { useBrowser: boolean }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<(() => void) | null>(null);
  const attempt = useRef<AbortController | null>(null);
  useEffect(() => () => {
    const controller = attempt.current;
    attempt.current = null;
    controller?.abort();
  }, []);

  async function signIn() {
    if (disabled || attempt.current) return;
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true);
    onBusyChange(true);
    onError('');
    Keyboard.dismiss();
    try {
      const profile = useBrowser
        ? await signInWithGoogleBrowser(controller.signal, action => {
          if (attempt.current === controller) setCheck(() => action);
        }, onError)
        : await signInWithNativeGoogle(controller.signal);
      if (profile && !controller.signal.aborted) onSignedIn(profile);
    } catch (error) {
      if (!controller.signal.aborted) onError(error instanceof Error ? error.message : 'Google sign-in failed. Try again.');
    } finally {
      if (attempt.current === controller) {
        attempt.current = null;
        setCheck(null);
        setBusy(false);
        onBusyChange(false);
      }
    }
  }

  const unavailable = disabled || busy;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Continue with Google')}
        accessibilityState={{ disabled: unavailable, busy }}
        disabled={unavailable}
        onPress={signIn}
        style={({ pressed }) => [
          styles.button,
          Platform.OS === 'android' && styles.androidButton,
          (pressed || unavailable) && styles.pressed,
        ]}
      >
        {busy && !check ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <>
            <Image accessible={false} source={require('../../../assets/icons/google.png')} style={styles.icon} />
            {Platform.OS === 'android' && <Text style={styles.label}>{t('Continue with Google')}</Text>}
          </>
        )}
      </Pressable>
      {check && (
        <>
          <AuthMessage>{'Return here after the browser shows “Sign-in complete.”'}</AuthMessage>
          <AuthButton label={t('Check sign-in status')} onPress={check} variant="outline" />
          <AuthLink label={t('Cancel Google sign-in')} onPress={() => {
            onError('');
            attempt.current?.abort();
          }} />
        </>
      )}
    </>
  );
}

const useStyles = themedStyles(colors =>
  StyleSheet.create({
    button: {
      minHeight: 58,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    androidButton: { width: '100%', padding: 12, flexDirection: 'row', gap: 10 },
    pressed: { opacity: 0.65 },
    icon: { width: 22, height: 22 },
    label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
    divider: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginVertical: 4,
    },
    line: { height: 1, flex: 1, backgroundColor: colors.border },
    caption: { fontSize: 11, letterSpacing: 0.8, color: colors.muted },
  }),
);
