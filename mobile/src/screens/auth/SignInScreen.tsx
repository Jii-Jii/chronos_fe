import { useTheme, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthInput } from '../../components/auth/AuthInput';
import { AuthCheckbox, AuthLayout, AuthLink, AuthMessage, Heading, authStyles } from '../../components/auth/AuthLayout';
import { GoogleSignIn } from '../../components/auth/GoogleButton';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { authError, authService } from '../../services/authService';
import type { AuthNavigation } from '../../types/auth';

export function SignInScreen({ navigation }: { navigation: AuthNavigation }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [email, setEmail] = useState(authService.getRememberedEmail);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await authService.signIn(email, password, remember);
      Keyboard.dismiss();
      navigation.reset({ name: 'Main' });
    } catch (reason) {
      setError(authError(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout onBack={navigation.back} showBrand footer={
      <AuthLink before={t("Don’t have an account?")} label={t("Create one")} onPress={() => navigation.push({ name: 'CreateAccount' })} />
    }>
      <View style={authStyles.group}>
        <Heading title={t("Welcome back")}>{t("Sign in to pick up your schedule, bookings and conversations right where you left off.")}</Heading>
        <AuthInput label={t("Email")} icon="mail" value={email} onChangeText={text => { setEmail(text); setError(''); }}
          placeholder="maya@chronosapp.io" placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus
          autoCapitalize="none" autoCorrect={false} autoComplete={remember ? 'email' : 'off'} inputMode="email" editable={!busy} />
        <PasswordInput value={password} onChangeText={text => { setPassword(text); setError(''); }}
          placeholder="••••••••••" placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus
          autoComplete={remember ? 'current-password' : 'off'} onSubmitEditing={submit} editable={!busy} />
        <View style={authStyles.row}>
          <AuthCheckbox checked={remember} onChange={setRemember}>{t("Remember me")}</AuthCheckbox>
          <AuthLink label={t("Forgot password?")} onPress={() => navigation.push({ name: 'ForgotPassword', email })} />
        </View>
        {error !== '' && <AuthMessage error>{error}</AuthMessage>}
        <AuthButton label={t(busy ? 'Signing in…' : 'Sign in')} onPress={submit} disabled={busy} />
        <GoogleSignIn disabled={busy} onError={setError}
          onSignedIn={() => { Keyboard.dismiss(); navigation.reset({ name: 'Main' }); }} />
      </View>
    </AuthLayout>
  );
}
