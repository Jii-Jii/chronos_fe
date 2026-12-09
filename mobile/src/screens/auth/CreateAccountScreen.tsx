import { useTheme, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthInput } from '../../components/auth/AuthInput';
import { AuthCheckbox, AuthLayout, AuthLink, AuthMessage, Heading, authStyles } from '../../components/auth/AuthLayout';
import { GoogleSignIn } from '../../components/auth/GoogleButton';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordRules } from '../../components/auth/PasswordRules';
import { authError, authService } from '../../services/authService';
import { canUseBrowserGoogleSignIn } from '../../services/googleSignIn';
import type { AuthNavigation } from '../../types/auth';

export function CreateAccountScreen({ navigation }: { navigation: AuthNavigation }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  async function submit() {
    if (busy || googleBusy) return;
    setBusy(true);
    setError('');
    try {
      const created = await authService.createAccount(name, email, password, agreed);
      Keyboard.dismiss();
      if ('verify' in created) navigation.push({ name: 'VerifyEmail', email: created.verify });
      else navigation.reset({ name: 'AllSet', firstName: created.firstName });
    } catch (reason) {
      setError(authError(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout onBack={navigation.back} footer={
      <AuthLink before={t("Already have an account?")} label={t("Sign in")}
        disabled={googleBusy && canUseBrowserGoogleSignIn()} onPress={navigation.toSignIn} />
    }>
      <View style={authStyles.group}>
        <Heading title={t("Create your account")}>{t("One place for your calendar and your restaurant bookings.")}</Heading>
        <AuthInput label={t("Full name")} icon="user" value={name} onChangeText={text => { setName(text); setError(''); }}
          placeholder="Maya Chen" placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus
          autoComplete="name" autoCapitalize="words" />
        <AuthInput label={t("Email")} icon="mail" value={email} onChangeText={text => { setEmail(text); setError(''); }} placeholder="maya@chronosapp.io"
          placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus
          inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
        <View style={authStyles.actions}>
          <PasswordInput value={password} onChangeText={text => { setPassword(text); setError(''); }}
            placeholder="••••••••••" placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus autoComplete="new-password" />
          <PasswordRules password={password} />
        </View>
        <AuthCheckbox checked={agreed} onChange={value => { setAgreed(value); setError(''); }} disabled={busy}>{t("I agree to the Terms of Service and Privacy Policy")}</AuthCheckbox>
        {error !== '' && <AuthMessage error>{error}</AuthMessage>}
        <AuthButton label={t(busy ? 'Creating account…' : 'Create account')} onPress={submit} disabled={busy || googleBusy} />
        <GoogleSignIn matchCreateAccount disabled={busy} onBusyChange={setGoogleBusy} onError={setError}
          onSignedIn={profile => {
            Keyboard.dismiss();
            navigation.reset(Platform.OS === 'web' || canUseBrowserGoogleSignIn()
              ? { name: 'Main' }
              : { name: 'AllSet', firstName: profile.name.split(/\s+/)[0] });
          }} />
      </View>
    </AuthLayout>
  );
}
