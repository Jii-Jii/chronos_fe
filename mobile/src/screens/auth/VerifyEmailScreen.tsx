import { useTheme, useTranslation } from '../../providers/AppPreferences';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import {
  AuthLayout,
  AuthLink,
  AuthMessage,
  Heading,
  IconTile,
  authStyles,
} from '../../components/auth/AuthLayout';
import { OTPInput } from '../../components/auth/OTPInput';
import {
  authError,
  authService,
  resendDelaySeconds,
} from '../../services/authService';
import type { AuthNavigation } from '../../types/auth';

const styles = StyleSheet.create({
  centeredText: { textAlign: 'center' },
});

export function VerifyEmailScreen({
  email,
  navigation,
}: {
  email: string;
  navigation: AuthNavigation;
}) {
  const { t } = useTranslation();
  const { typography } = useTheme();
  const [code, setCode] = useState('');
  const [deadline, setDeadline] = useState(
    () => Date.now() + resendDelaySeconds * 1000,
  );
  const [remaining, setRemaining] = useState(resendDelaySeconds);
  const [feedback, setFeedback] = useState({ text: '', error: false });

  useEffect(() => {
    const timer = setInterval(
      () =>
        setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      250,
    );
    return () => clearInterval(timer);
  }, [deadline]);

  function verify() {
    try {
      const firstName = authService.verifyEmail(email, code);
      Keyboard.dismiss();
      navigation.reset({ name: 'AllSet', firstName });
    } catch (reason) {
      setFeedback({ text: authError(reason), error: true });
    }
  }

  function resend() {
    if (Date.now() < deadline) return;
    try {
      authService.resendCode(email);
      setDeadline(Date.now() + resendDelaySeconds * 1000);
      setRemaining(resendDelaySeconds);
      setFeedback({
        text: 'A new verification code was requested.',
        error: false,
      });
    } catch (reason) {
      setFeedback({ text: authError(reason), error: true });
    }
  }

  return (
    <AuthLayout
      onBack={navigation.back}
      footer={
        <>
          <AuthButton
            label={t("Verify & continue")}
            disabled={code.length !== 6}
            onPress={verify}
          />
          <AuthLink
            before={t("Wrong email?")}
            label={t("Change it")}
            onPress={navigation.back}
          />
        </>
      }
    >
      <View style={authStyles.group}>
        <IconTile name="mailCheck" />
        <Heading title={t("Verify your email")}>{t("Enter the 6-digit code we sent to")}{' '}
          <Text style={typography.strong}>{email}</Text>
        </Heading>
        <OTPInput
          value={code}
          onChange={value => {
            setCode(value);
            setFeedback({ text: '', error: false });
          }}
        />
        {remaining > 0 ? (
          <Text style={[typography.small, styles.centeredText]}>
            {t('Didn’t get it? Resend in 0:{seconds}', { seconds: String(remaining).padStart(2, '0') })}
          </Text>
        ) : (
          <AuthLink
            before={t("Didn’t get it?")}
            label={t("Resend code")}
            onPress={resend}
          />
        )}
        {feedback.text !== '' && (
          <AuthMessage error={feedback.error}>{feedback.text}</AuthMessage>
        )}
      </View>
    </AuthLayout>
  );
}
