import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { authError, authService } from '../../services/authService';
import type { AuthProfile } from '../../types/auth';

// Lets the sign-in popup hand its result back to the app in a browser.
WebBrowser.maybeCompleteAuthSession();

// OAuth client IDs from mobile/.env. They are public by design; the web one must match the backend's GOOGLE_CLIENT_ID.
const clientIds = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
};

/** Google sign-in needs a client ID for the platform the app is running on. */
export const googleSignInAvailable = !!Platform.select({
  web: clientIds.webClientId,
  ios: clientIds.iosClientId,
  android: clientIds.androidClientId,
});

type Props = {
  disabled?: boolean;
  onSignedIn: (profile: AuthProfile) => void;
  onError: (message: string) => void;
};

/** The "or continue with" divider and the Google button; renders nothing when Google sign-in isn't set up. */
export function GoogleSignIn(props: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  if (!googleSignInAvailable) return null;
  return (
    <>
      <View style={styles.divider}>
        <View style={styles.line} /><Text style={styles.caption}>{t("OR CONTINUE WITH")}</Text><View style={styles.line} />
      </View>
      <GoogleButton {...props} />
    </>
  );
}

function GoogleButton({ disabled = false, onSignedIn, onError }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest(clientIds);
  const [busy, setBusy] = useState(false);
  const handlers = useRef({ onSignedIn, onError });
  handlers.current = { onSignedIn, onError };

  // Google answers with an ID token, which the backend checks and exchanges for a Chronos session.
  useEffect(() => {
    if (!response || response.type === 'cancel' || response.type === 'dismiss') return;
    const idToken = response.type === 'success' ? response.params.id_token : undefined;
    if (!idToken) {
      handlers.current.onError('Google sign-in didn’t finish. Try again.');
      return;
    }
    let active = true;
    setBusy(true);
    authService.signInWithGoogle(idToken).then(
      profile => { if (active) handlers.current.onSignedIn(profile); },
      reason => { if (active) handlers.current.onError(authError(reason)); },
    ).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [response]);

  const unavailable = disabled || busy || !request;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("Continue with Google")} accessibilityState={{ disabled: unavailable, busy }}
      disabled={unavailable} onPress={() => { void promptAsync(); }}
      style={({ pressed }) => [styles.button, (pressed || unavailable) && styles.pressed]}>
      {busy ? <ActivityIndicator color={colors.ink} />
        : <Image source={require('../../../assets/icons/google.png')} style={styles.icon} />}
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => StyleSheet.create({
  button: { height: 58, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  icon: { width: 22, height: 22 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  line: { height: 1, flex: 1, backgroundColor: colors.border },
  caption: { fontSize: 11, letterSpacing: 0.8, color: colors.muted },
}));
