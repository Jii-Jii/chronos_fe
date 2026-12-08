import { useTheme, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthLayout, AuthLink, AuthMessage, Heading, IconTile, authStyles } from '../../components/auth/AuthLayout';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { PasswordRules } from '../../components/auth/PasswordRules';
import { authError, authService } from '../../services/authService';
import type { AuthNavigation } from '../../types/auth';

export function ResetPasswordScreen({ token, navigation }: { token: string; navigation: AuthNavigation }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function submit() {
    if (saving) return;
    if (password !== confirm) {
      setError('The passwords don’t match.');
      return;
    }
    setSaving(true);
    try {
      await authService.resetPassword(token, password);
      Keyboard.dismiss();
      setError('');
      setDone(true);
    } catch (reason) {
      setError(authError(reason));
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <AuthLayout footer={<AuthButton label={t("Back to sign in")} onPress={navigation.toSignIn} />}>
        <View style={authStyles.hero}>
          <IconTile name="check" />
          <Heading title={t("Password updated")} center>
            {t("You can now sign in with your new password. For your security, you’ve been signed out on all devices.")}
          </Heading>
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout onBack={navigation.back} footer={
      <>
        <AuthButton label={t(saving ? 'Saving…' : 'Reset password')} onPress={submit} disabled={saving || !password || !confirm} />
        <AuthLink before={t("Remembered it?")} label={t("Back to sign in")} onPress={navigation.toSignIn} />
      </>
    }>
      <View style={authStyles.group}>
        <IconTile name="lock" />
        <Heading title={t("Set a new password")}>{t("Choose a new password for your account.")}</Heading>
        <View style={authStyles.actions}>
          <PasswordInput label={t("New password")} value={password} onChangeText={text => { setPassword(text); setError(''); }}
            placeholder="••••••••••" placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus
            autoComplete="new-password" editable={!saving} />
          <PasswordRules password={password} />
        </View>
        <PasswordInput label={t("Confirm new password")} value={confirm} onChangeText={text => { setConfirm(text); setError(''); }}
          placeholder="••••••••••" placeholderTextColor={colors.placeholder} hidePlaceholderOnFocus
          autoComplete="new-password" editable={!saving} onSubmitEditing={submit} />
        {error !== '' && <AuthMessage error>{error}</AuthMessage>}
      </View>
    </AuthLayout>
  );
}
