import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import appConfig from '../../../app.json';
import { AuthIcon } from '../../components/auth/AuthIcon';
import { AppScreen, type HeaderAction } from '../../components/main/AppScreen';
import { enableReminders } from '../../services/reminders';
import { spacing } from '../../theme/spacing';
import type { AuthProfile } from '../../types/auth';

export function SettingsScreen({ profile, menuAction, onBack, onEditProfile }: {
  profile: AuthProfile | null;
  menuAction: HeaderAction;
  onBack: () => void;
  onEditProfile: () => void;
}) {
  const { t } = useTranslation();
  const { preferences, setPreferences, storageError } = usePreferences();
  const { colors } = useTheme();
  const styles = useStyles();
  const { typography } = useTheme();
  const [remindersBlocked, setRemindersBlocked] = useState(false);

  async function toggleReminders(on: boolean) {
    if (!on) {
      setRemindersBlocked(false);
      setPreferences({ reminders: false });
      return;
    }
    // Turning reminders on asks the phone for permission to show notifications.
    const allowed = await enableReminders();
    setRemindersBlocked(!allowed);
    setPreferences({ reminders: allowed });
  }

  return (
    <AppScreen title={t("Settings")} left={{ label: 'Go back', icon: 'back', onPress: onBack }} right={menuAction}>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{t("Account")}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t("Profile")} onPress={onEditProfile}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
          <View style={styles.tile}><AuthIcon name="user" tint={colors.onPeach} size={20} /></View>
          <View style={styles.copy}>
            <Text style={styles.label}>{t("Profile")}</Text>
            {!!profile?.name && <Text style={typography.small}>{profile.name}</Text>}
          </View>
          <AuthIcon name="chevronRight" size={18} />
        </Pressable>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{t('Appearance')}</Text>
        <View style={styles.choices}>
          <Choice label={t('Light')} selected={preferences.appearance === 'light'} onPress={() => setPreferences({ appearance: 'light' })} />
          <Choice label={t('Dark')} selected={preferences.appearance === 'dark'} onPress={() => setPreferences({ appearance: 'dark' })} />
        </View>
        <View style={styles.card}>
          <View style={styles.copy}>
            <Text style={styles.label}>{t('Color-blind friendly')}</Text>
            <Text style={typography.small}>{t('Uses blue and orange instead of red and green.')}</Text>
          </View>
          <Switch accessibilityLabel={t('Color-blind friendly')} value={preferences.colorBlind}
            onValueChange={value => setPreferences({ colorBlind: value })}
            trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.onDark} />
        </View>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{t('Notifications')}</Text>
        <View style={styles.card}>
          <View style={styles.copy}>
            <Text style={styles.label}>{t('Schedule reminders')}</Text>
            <Text style={typography.small}>{t('A notification 1 hour before an event or a table booking.')}</Text>
          </View>
          <Switch accessibilityLabel={t('Schedule reminders')} value={preferences.reminders}
            onValueChange={value => void toggleReminders(value)}
            trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.onDark} />
        </View>
        {remindersBlocked && <Text accessibilityRole="alert" style={styles.error}>{t('Notifications are blocked. Allow them for Chronos in your phone settings.')}</Text>}
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{t('Language')}</Text>
        <View style={styles.choices}>
          <Choice label={t('English')} selected={preferences.language === 'en'} onPress={() => setPreferences({ language: 'en' })} />
          <Choice label={t('Thai')} selected={preferences.language === 'th'} onPress={() => setPreferences({ language: 'th' })} />
        </View>
      </View>
      {storageError && <Text accessibilityRole="alert" style={styles.error}>{t('Couldn’t save your preferences. Change a setting to try again.')}</Text>}
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{t("About Chronos")}</Text>
        <View style={styles.card}>
          <Text style={[styles.label, styles.copy]}>{t("App version")}</Text>
          <Text style={typography.body}>{appConfig.expo.version}</Text>
        </View>
      </View>
    </AppScreen>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
      style={[styles.choice, selected && styles.activeChoice]}>
      <Text style={[styles.label, selected && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  section: { gap: spacing.xs },
  heading: { ...typography.title, fontSize: 22, lineHeight: 28 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, minHeight: 58, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18 },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.peach },
  copy: { flex: 1 },
  label: { ...typography.body, ...typography.strong },
  pressed: { opacity: 0.76 },
  choices: { flexDirection: 'row', gap: spacing.xs },
  choice: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: spacing.xs, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  activeChoice: { backgroundColor: colors.peach, borderColor: colors.peach },
  activeLabel: { color: colors.onPeach },
  error: { ...typography.small, color: colors.error },
}));
