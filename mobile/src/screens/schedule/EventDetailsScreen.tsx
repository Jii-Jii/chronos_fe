import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AppScreen } from '../../components/main/AppScreen';
import { formatDate } from '../../services/scheduleDates';
import type { ScheduleEvent } from '../../types/schedule';

export function EventDetailsScreen({ event, deleting, deleteError, onBack, onEdit, onDelete }: {
  event: ScheduleEvent;
  deleting: boolean;
  deleteError: string;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, locale } = useTranslation();
  const styles = useStyles();
  const { typography } = useTheme();
  function confirmDelete() {
    Alert.alert(t('Delete event?'), t('“{title}” will be removed from your schedule.', { title: event.title }), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Delete'), style: 'destructive', onPress: onDelete },
    ], { cancelable: true });
  }

  return (
    <AppScreen title={t("Event details")} left={{ label: 'Go back', icon: 'back', onPress: onBack, disabled: deleting }}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{event.title}</Text>
        <Text style={styles.date}>{formatDate(event.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, locale)}</Text>
        <Text style={typography.body}>{event.startTime}–{event.endTime}</Text>
        {!!event.location && <Detail label={t("Location")} value={event.location} />}
        {!!event.notes && <Detail label={t("Notes")} value={event.notes} />}
      </View>
      {!!deleteError && <Text accessibilityRole="alert" style={styles.error}>{t(deleteError)}</Text>}
      <AuthButton label={t("Edit event")} onPress={onEdit} disabled={deleting} />
      <Pressable accessibilityRole="button" disabled={deleting} onPress={confirmDelete} style={styles.delete}>
        <Text style={styles.deleteText}>{t(deleting ? 'Deleting…' : 'Delete event')}</Text>
      </Pressable>
    </AppScreen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  const { typography } = useTheme();
  return (
    <View style={styles.detail}>
      <Text style={typography.strong}>{label}</Text>
      <Text style={typography.body}>{value}</Text>
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 24, padding: 20, gap: 7 },
  title: { ...typography.title, fontSize: 28, lineHeight: 34 },
  date: { ...typography.body, fontWeight: '600' },
  detail: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 12, gap: 4 },
  error: { ...typography.small, color: colors.error },
  delete: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  deleteText: { color: colors.error, fontSize: 16, fontWeight: '600' },
}));
