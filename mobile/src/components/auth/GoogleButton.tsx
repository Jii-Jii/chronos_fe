import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import {
  canUseNativeGoogleSignIn,
  requestNativeGoogleIdToken,
} from '../../services/googleSignIn';
import type { AuthProfile } from '../../types/auth';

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
  if (!canUseNativeGoogleSignIn()) return null;

  return (
    <>
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.caption}>{t('OR CONTINUE WITH')}</Text>
        <View style={styles.line} />
      </View>
      <GoogleButton {...props} requestIdToken={requestGoogleIdToken} />
    </>
  );
}

async function requestGoogleIdToken() {
  if (!webClientId)
    throw new Error(
      'Google sign-in is missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.',
    );
  return requestNativeGoogleIdToken(webClientId);
}

function GoogleButton({
  disabled = false,
  onBusyChange,
  onSignedIn,
  onError,
  requestIdToken,
}: Props & { requestIdToken: () => Promise<string | null> }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const inProgress = useRef(false);

  async function signIn() {
    if (disabled || inProgress.current) return;
    inProgress.current = true;
    setBusy(true);
    onBusyChange(true);
    onError('');
    try {
      let idToken: string | null;
      try {
        idToken = await requestIdToken();
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : 'Google sign-in failed. Try again.',
        );
        return;
      }
      if (!idToken) return;
      try {
        onSignedIn(await authService.signInWithGoogle(idToken));
      } catch (error) {
        onError(
          error instanceof ApiError && error.status === 0
            ? 'Could not reach Chronos. Check your connection and try again.'
            : 'Chronos could not complete Google sign-in. Try again or contact your team.',
        );
      }
    } finally {
      inProgress.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  const unavailable = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Continue with Google')}
      accessibilityState={{ disabled: unavailable, busy }}
      disabled={unavailable}
      onPress={signIn}
      style={({ pressed }) => [
        styles.button,
        (pressed || unavailable) && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.ink} />
      ) : (
        <Image
          source={require('../../../assets/icons/google.png')}
          style={styles.icon}
        />
      )}
    </Pressable>
  );
}

const useStyles = themedStyles(colors =>
  StyleSheet.create({
    button: {
      height: 58,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: { opacity: 0.65 },
    icon: { width: 22, height: 22 },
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
