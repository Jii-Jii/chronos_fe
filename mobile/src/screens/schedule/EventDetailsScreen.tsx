import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AppScreen } from '../../components/main/AppScreen';
import { confirmAction } from '../../services/confirm';
import { bookingOnDelete } from '../../services/events';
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
  // Deleting an event with an upcoming booking cancels the booking, which is blocked in the last hour before it.
  const effect = bookingOnDelete(event);
  const booked = effect !== 'none';
  const locked = effect === 'closed';
  function confirmDelete() {
    confirmAction(booked ? {
      title: t('Delete event and cancel booking?'),
      message: t('If you delete this event, your booking will be canceled too. Are you sure you want to delete it?'),
      cancelLabel: t('Keep'),
      confirmLabel: t('Delete and cancel booking'),
      onConfirm: onDelete,
    } : {
      title: t('Delete event?'),
      message: t('“{title}” will be removed from your schedule.', { title: event.title }),
      cancelLabel: t('Cancel'),
      confirmLabel: t('Delete'),
      onConfirm: onDelete,
    });
  }

  return (
    <AppScreen title={t("Event details")} left={{ label: 'Go back', icon: 'back', onPress: onBack, disabled: deleting }}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{event.title}</Text>
        <Text style={styles.date}>{formatDate(event.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, locale)}</Text>
        <Text style={typography.body}>{event.startTime}–{event.endTime}</Text>
        {!!event.location && <Detail label={t("Location")} value={event.location} />}
        {event.booking && <Detail label={t("Guests")} value={event.booking.guests.toLocaleString(locale)} />}
        {!!event.booking?.seating && <Detail label={t("Seating")} value={t(event.booking.seating)} />}
        {!!event.booking?.phone && <Detail label={t("Phone")} value={event.booking.phone} />}
        {!!event.booking?.specialRequest && <Detail label={t("Special request")} value={event.booking.specialRequest} />}
        {!!event.notes && <Detail label={t("Notes")} value={event.notes} />}
      </View>
      {!!deleteError && <Text accessibilityRole="alert" style={styles.error}>{t(deleteError)}</Text>}
      <AuthButton label={t("Edit event")} onPress={onEdit} disabled={deleting} />
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: deleting || locked }} disabled={deleting || locked}
        onPress={confirmDelete} style={[styles.delete, locked && styles.locked]}>
        <Text style={styles.deleteText}>{t(deleting ? 'Deleting…' : booked ? 'Delete event and cancel booking' : 'Delete event')}</Text>
      </Pressable>
      {locked && <Text style={styles.lockedNote}>{t('This booking can’t be cancelled within 1 hour of the reservation time.')}</Text>}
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
  deleteText: { color: colors.error, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  locked: { opacity: 0.45 },
  lockedNote: { ...typography.small, textAlign: 'center' },
}));
