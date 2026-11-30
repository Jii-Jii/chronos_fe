import { themedStyles, useTranslation } from '../../providers/AppPreferences';
import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthInput } from '../../components/auth/AuthInput';
import { PasswordInput } from '../../components/auth/PasswordInput';
import { AppScreen } from '../../components/main/AppScreen';
import { ProfileAvatar } from '../../components/main/ProfileAvatar';
import { authError, avatarImage } from '../../services/authService';
import { spacing } from '../../theme/spacing';
import type { AuthProfile } from '../../types/auth';

export function EditProfileScreen({ profile, onBack, onSave }: {
  profile: AuthProfile | null;
  onBack: () => void;
  onSave: (name: string, email: string, photo?: string, currentPassword?: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [name, setName] = useState(profile?.name ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [draftPhoto, setDraftPhoto] = useState<string>();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'picking' | 'saving' | null>(null);
  const [error, setError] = useState('');
  const working = useRef(false);
  const photo = draftPhoto ? { uri: draftPhoto } : avatarImage(profile);
  // Google-only accounts have no password and cannot change their email.
  const canChangeEmail = profile?.hasPassword !== false;
  const emailChanged = email.trim().toLowerCase() !== (profile?.email ?? '').toLowerCase();

  async function pickPhoto() {
    if (working.current) return;
    working.current = true;
    setBusy('picking');
    Keyboard.dismiss();
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled) {
        setDraftPhoto(result.assets[0].uri);
        setError('');
      }
    } catch {
      setError('Couldn’t open your photo library. Try again.');
    } finally {
      working.current = false;
      setBusy(null);
    }
  }

  async function save() {
    if (working.current) return;
    working.current = true;
    setBusy('saving');
    try {
      await onSave(name, email, draftPhoto, emailChanged ? password : undefined);
    } catch (reason) {
      setError(authError(reason));
    } finally {
      working.current = false;
      setBusy(null);
    }
  }

  return (
    <AppScreen title={t('Edit Profile')} left={{ label: 'Go back', icon: 'back', onPress: onBack, disabled: !!busy }}>
      <View style={styles.photo}>
        <ProfileAvatar name={name.trim() || profile?.name || ''} image={photo} />
        <AuthButton label={t(photo ? 'Replace photo' : 'Add photo')} variant="outline" onPress={pickPhoto} disabled={!!busy} />
      </View>
      <AuthInput label={t("Display name")} icon="user" value={name} onChangeText={text => { setName(text); setError(''); }}
        editable={!busy} autoCapitalize="words" autoComplete="name" />
      <AuthInput label={t('Email address')} icon="mail" value={email} onChangeText={text => { setEmail(text); setError(''); }}
        editable={!busy && canChangeEmail} inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect={false}
        submitBehavior="submit" onSubmitEditing={save} />
      {!canChangeEmail && <Text style={styles.hint}>{t('You sign in with Google, so your email can’t be changed here.')}</Text>}
      {canChangeEmail && emailChanged && (
        <>
          <PasswordInput label={t('Current password')} value={password} onChangeText={text => { setPassword(text); setError(''); }}
            editable={!busy} autoComplete="current-password" onSubmitEditing={save} />
          <Text style={styles.hint}>{t('Enter your current password to change your email.')}</Text>
        </>
      )}
      {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{t(error)}</Text>}
      <AuthButton label={t(busy === 'saving' ? 'Saving…' : 'Save')} onPress={save} disabled={!!busy} />
      <AuthButton label={t('Cancel')} variant="outline" onPress={onBack} disabled={!!busy} />
    </AppScreen>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  error: { ...typography.small, color: colors.error, marginTop: -spacing.xs },
  hint: { ...typography.small, marginTop: -spacing.xs },
  photo: { alignItems: 'center', gap: spacing.sm },
}));
