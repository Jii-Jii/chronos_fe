import { useTranslation } from '../../providers/AppPreferences';
import { useEffect, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthInput } from '../../components/auth/AuthInput';
import { AuthLayout, AuthLink, AuthMessage, Heading, IconTile, authStyles } from '../../components/auth/AuthLayout';
import { authError, authService } from '../../services/authService';
import type { AuthNavigation } from '../../types/auth';

// The server sends a new code at most once a minute, so ask again only after that.
const RESEND_SECONDS = 60;

/** Asks for the 6-digit code that was emailed when the account was created. */
export function VerifyEmailScreen({ email, navigation }: { email: string; navigation: AuthNavigation }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(seconds => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function verify(value: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const firstName = await authService.verifyEmail(email, value);
      Keyboard.dismiss();
      navigation.reset({ name: 'AllSet', firstName });
    } catch (reason) {
      setError(authError(reason));
    } finally {
      setBusy(false);
    }
  }

  function change(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setError('');
    setNotice('');
    // The last digit sends the code, so there is nothing else to tap.
    if (digits.length === 6) void verify(digits);
  }

  async function resend() {
    if (wait > 0 || busy) return;
    setError('');
    try {
      await authService.resendVerificationCode(email);
      setWait(RESEND_SECONDS);
      setCode('');
      setNotice('We sent a new code.');
    } catch (reason) {
      setError(authError(reason));
    }
  }

  return (
    <AuthLayout onBack={navigation.back} footer={
      <>
        <AuthButton label={t(busy ? 'Verifying…' : 'Verify')} onPress={() => verify(code)} disabled={busy} />
        <AuthLink before={t("Didn’t get it?")} disabled={wait > 0}
          label={wait > 0 ? t('Resend code in {seconds}s', { seconds: wait }) : t('Resend code')} onPress={resend} />
        <AuthLink before={t("Wrong email?")} label={t("Go back")} onPress={navigation.back} />
      </>
    }>
      <View style={authStyles.group}>
        <IconTile name="mailCheck" />
        <Heading title={t("Check your email")}>
          {t('We sent a 6-digit code to {email}. It expires in 15 minutes.', { email })}
        </Heading>
        <AuthInput label={t("Verification code")} icon="lock" value={code} onChangeText={change} placeholder="123456"
          inputMode="numeric" maxLength={6} autoComplete="sms-otp" textContentType="oneTimeCode" autoCorrect={false}
          editable={!busy} onSubmitEditing={() => verify(code)} />
        {error !== '' && <AuthMessage error>{error}</AuthMessage>}
        {notice !== '' && <AuthMessage>{notice}</AuthMessage>}
      </View>
    </AuthLayout>
  );
}
