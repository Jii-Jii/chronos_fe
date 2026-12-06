import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AppScreen, type HeaderAction } from '../../components/main/AppScreen';
import { groupBookings, type MyBooking } from '../../services/bookings';
import { confirmAction } from '../../services/confirm';
import { formatDate } from '../../services/scheduleDates';

function useBookingText() {
  const { t, locale } = useTranslation();
  return {
    day: (booking: MyBooking, long = false) => formatDate(
      booking.date,
      long ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' },
      locale,
    ),
    guests: (booking: MyBooking) => t(booking.guests === 1 ? '{count} guest' : '{count} guests', { count: booking.guests.toLocaleString(locale) }),
  };
}

function BookingCard({ booking, onPress }: { booking: MyBooking; onPress: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const text = useBookingText();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.cardText}>
        <Text style={styles.cardTitle}>{booking.restaurant}</Text>
        <Text style={styles.small}>{[text.day(booking), booking.time, text.guests(booking)].join(' · ')}</Text>
      </View>
      {booking.cancelled && <Text style={styles.chip}>{t('Cancelled')}</Text>}
    </Pressable>
  );
}

export function BookingsScreen({ bookings, error, onRetry, onOpen, onFindTable, back }: {
  /** null while loading. */
  bookings: MyBooking[] | null;
  error: string;
  onRetry: () => void;
  onOpen: (booking: MyBooking) => void;
  onFindTable: () => void;
  back: HeaderAction;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const { upcoming, earlier } = groupBookings(bookings ?? []);
  return (
    <AppScreen title={t('My bookings')} left={back}>
      {!bookings && !error && <ActivityIndicator accessibilityLabel={t('Loading bookings')} color={colors.primary} style={styles.loading} />}
      {!!error && (
        <View style={styles.stack}>
          <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>
          <AuthButton label={t('Try again')} variant="outline" onPress={onRetry} />
        </View>
      )}
      {bookings && bookings.length === 0 && (
        <View style={styles.stack}>
          <Text style={styles.body}>{t('You haven’t booked a table yet.')}</Text>
          <AuthButton label={t('Find a table')} onPress={onFindTable} />
        </View>
      )}
      {upcoming.length > 0 && (
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={styles.section}>{t('Upcoming')}</Text>
          {upcoming.map(booking => <BookingCard key={booking.id} booking={booking} onPress={() => onOpen(booking)} />)}
        </View>
      )}
      {earlier.length > 0 && (
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={styles.section}>{t('Earlier')}</Text>
          {earlier.map(booking => <BookingCard key={booking.id} booking={booking} onPress={() => onOpen(booking)} />)}
        </View>
      )}
    </AppScreen>
  );
}

export function BookingDetailsScreen({ booking, cancelling, error, onCancel, back }: {
  booking: MyBooking;
  cancelling: boolean;
  error: string;
  onCancel: () => void;
  back: HeaderAction;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const text = useBookingText();
  function confirmCancel() {
    confirmAction({
      title: t('Cancel this booking?'),
      message: t('Your table at {restaurant} will be released and removed from your schedule.', { restaurant: booking.restaurant }),
      cancelLabel: t('Keep'),
      confirmLabel: t('Cancel booking'),
      onConfirm: onCancel,
    });
  }
  const upcoming = !booking.cancelled && booking.canCancel;
  return (
    <AppScreen title={t('Booking details')} left={{ ...back, disabled: cancelling }}>
      <View style={styles.details}>
        <Text accessibilityRole="header" style={styles.title}>{booking.restaurant}</Text>
        {booking.cancelled && <Text style={[styles.chip, styles.chipStart]}>{t('Cancelled')}</Text>}
        <Detail first label={t('Confirmation')} value={booking.confirmationId} />
        <Detail label={t('Date')} value={text.day(booking, true)} />
        <Detail label={t('Time')} value={booking.time} />
        <Detail label={t('Guests')} value={booking.guests.toLocaleString()} />
        {!!booking.seating && <Detail label={t('Seating')} value={t(booking.seating)} />}
        {!!booking.name && <Detail label={t('Name')} value={booking.name} />}
        {!!booking.phone && <Detail label={t('Phone')} value={booking.phone} />}
        {!!booking.specialRequest && <Detail label={t('Special request')} value={booking.specialRequest} />}
        {!!booking.address && <Detail label={t('Location')} value={booking.address} />}
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
      {upcoming && (
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: cancelling }} disabled={cancelling}
          onPress={confirmCancel} style={styles.cancel}>
          <Text style={styles.cancelText}>{t(cancelling ? 'Cancelling…' : 'Cancel booking')}</Text>
        </Pressable>
      )}
      {!booking.cancelled && !booking.canCancel && (
        <Text style={styles.note}>{t('This booking can’t be cancelled within 1 hour of the reservation time.')}</Text>
      )}
    </AppScreen>
  );
}

function Detail({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.detail, first && styles.firstDetail]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  stack: { gap: 10 },
  loading: { marginTop: 24 },
  section: { ...typography.title, fontSize: 20, lineHeight: 25 },
  body: { ...typography.body },
  small: { ...typography.small, color: colors.muted },
  error: { ...typography.small, color: colors.error },
  card: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, padding: 14, borderRadius: 20, backgroundColor: colors.surface },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { ...typography.strong, color: colors.ink, fontSize: 15 },
  pressed: { opacity: 0.7 },
  chip: { color: colors.onPeach, backgroundColor: colors.peach, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, fontSize: 13, fontWeight: '600', overflow: 'hidden' },
  chipStart: { alignSelf: 'flex-start' },
  details: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 24, padding: 20, gap: 7 },
  title: { ...typography.title, fontSize: 28, lineHeight: 34 },
  detail: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 12, gap: 4 },
  firstDetail: { marginTop: 4 },
  detailLabel: { ...typography.strong },
  detailValue: { ...typography.body },
  cancel: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  cancelText: { color: colors.error, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  note: { ...typography.small, textAlign: 'center' },
}));
