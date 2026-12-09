import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Linking, StyleSheet, View } from 'react-native';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { AllSetScreen } from '../screens/auth/AllSetScreen';
import { CreateAccountScreen } from '../screens/auth/CreateAccountScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { ResetLinkSentScreen } from '../screens/auth/ResetLinkSentScreen';
import { ResetPasswordScreen } from '../screens/auth/ResetPasswordScreen';
import { SignInScreen } from '../screens/auth/SignInScreen';
import { SplashScreen } from '../screens/auth/SplashScreen';
import { VerifyEmailScreen } from '../screens/auth/VerifyEmailScreen';
import { WelcomeScreen } from '../screens/auth/WelcomeScreen';
import { authService } from '../services/authService';
import { clearReminders } from '../services/reminders';
import { usePreferences, useTheme } from '../providers/AppPreferences';
import type { AuthNavigation, AuthProfile, AuthRoute } from '../types/auth';
import { MainNavigator } from './MainNavigator';

// The reset email links to <scheme>://reset-password?token=… (chronos:// in a build,
// exp://…/--/reset-password in Expo Go).
function resetToken(url: string | null | undefined) {
  if (!url || !/reset-password(?:[/?#]|$)/.test(url)) return null;
  const token = /[?&]token=([^&#]+)/.exec(url)?.[1];
  return token ? decodeURIComponent(token) : null;
}

export function AuthNavigator() {
  const { preferences } = usePreferences();
  const { colors } = useTheme();
  const [stack, setStack] = useState<AuthRoute[]>([{ name: 'Splash' }]);
  const current = stack[stack.length - 1].name;
  const darkScreen = current === 'Splash' || current === 'Welcome' || current === 'AllSet';
  const barStyle = preferences.appearance === 'dark' || darkScreen ? 'light' : 'dark';

  // Whatever shows behind the app's own views (such as the strip under Android's gesture bar) matches the screen.
  const background = current === 'Splash' ? colors.dark : darkScreen ? colors.darkBottom : colors.cream;
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(background).catch(() => undefined);
  }, [background]);
  const restoring = useRef<Promise<AuthProfile | null> | null>(null);
  const pendingReset = useRef<string | null>(null);

  const openReset = useCallback((token: string) => {
    Keyboard.dismiss();
    setStack([{ name: 'Welcome' }, { name: 'SignIn' }, { name: 'ResetPassword', token }]);
  }, []);

  // Restore the saved session while the splash screen is showing.
  if (restoring.current === null) restoring.current = authService.restoreSession();
  const leaveSplash = useCallback(async () => {
    const profile = await restoring.current;
    if (pendingReset.current) openReset(pendingReset.current);
    else setStack([{ name: profile ? 'Main' : 'Welcome' }]);
  }, [openReset]);

  useEffect(() => {
    void Linking.getInitialURL().then(url => { pendingReset.current = resetToken(url); }).catch(() => undefined);
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const token = resetToken(url);
      if (token) openReset(token);
    });
    return () => subscription.remove();
  }, [openReset]);

  // The server stopped accepting the token (expired after 7 days, or signed out everywhere).
  useEffect(() => authService.onSessionExpired(() => {
    void clearReminders();
    setStack([{ name: 'Welcome' }, { name: 'SignIn' }]);
  }), []);

  function signOut() {
    authService.signOut();
    void clearReminders();
    setStack([{ name: 'Welcome' }]);
  }
  const back = useCallback(() => {
    Keyboard.dismiss();
    setStack(routes => routes.length > 1 ? routes.slice(0, -1) : routes);
  }, []);

  const navigation: AuthNavigation = {
    back,
    push(route) {
      Keyboard.dismiss();
      setStack(routes => routes[routes.length - 1].name === route.name ? routes : [...routes, route]);
    },
    reset(route) {
      Keyboard.dismiss();
      setStack([route]);
    },
    toSignIn() {
      Keyboard.dismiss();
      setStack(routes => {
        const signIn = routes.findIndex(route => route.name === 'SignIn');
        return signIn >= 0 ? routes.slice(0, signIn + 1) : [{ name: 'Welcome' }, { name: 'SignIn' }];
      });
    },
  };

  useEffect(() => {
    if (current === 'Main') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length === 1) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back, current, stack.length]);

  function screen(route: AuthRoute) {
    switch (route.name) {
      case 'Splash': return <SplashScreen onReady={leaveSplash} />;
      case 'Welcome': return <WelcomeScreen navigation={navigation} />;
      case 'SignIn': return <SignInScreen navigation={navigation} />;
      case 'CreateAccount': return <CreateAccountScreen navigation={navigation} />;
      case 'ForgotPassword': return <ForgotPasswordScreen initialEmail={route.email} navigation={navigation} />;
      case 'ResetLinkSent': return <ResetLinkSentScreen email={route.email} navigation={navigation} />;
      case 'VerifyEmail': return <VerifyEmailScreen email={route.email} navigation={navigation} />;
      case 'ResetPassword': return <ResetPasswordScreen token={route.token} navigation={navigation} />;
      case 'AllSet': return <AllSetScreen firstName={route.firstName} navigation={navigation} />;
      case 'Main': return <MainNavigator profile={authService.getSession()} onSignOut={signOut} />;
    }
  }

  return (
    <View style={styles.fill}>
      <StatusBar style={barStyle} />
      <NavigationBar style={barStyle} />
      {stack.map((route, index) => (
        <View key={route.name + index} style={index === stack.length - 1 ? styles.fill : styles.hidden}>
          {screen(route)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
});
