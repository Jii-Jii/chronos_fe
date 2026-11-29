import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthIcon } from '../../components/auth/AuthIcon';
import { AuthCheckbox } from '../../components/auth/AuthLayout';
import { AuthInput } from '../../components/auth/AuthInput';
import { AppScreen, HeaderButton, type HeaderAction } from '../../components/main/AppScreen';
import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { availableTimes, mockRestaurantReviews, restaurants, validBookingContact, validReservation, type BookingDraft, type Restaurant } from '../../services/dining';
import { dateKey, formatDate, isValidDate, offsetDays, weekDays } from '../../services/scheduleDates';

const restaurantImages: Record<string, number> = {
  'cantina-197': require('../../../assets/images/cantina-197.jpg'),
  'taberna-da-rua': require('../../../assets/images/taberna-da-rua.jpg'),
};

function Choice({ label, active, onPress, wide = false }: {
  label: string;
  active?: boolean;
  onPress: () => void;
  wide?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }}
      onPress={onPress} style={({ pressed }) => [
        styles.choice, wide && styles.timeChoice, active && styles.active, pressed && styles.pressed,
      ]}>
      <Text style={[styles.choiceText, active && styles.activeText]}>{label}</Text>
    </Pressable>
  );
}

function RestaurantLabel({ restaurant }: { restaurant: Restaurant }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.grow}>
      <Text style={styles.cardTitle}>{restaurant.name}</Text>
      <Text style={styles.small}>{[...restaurant.tags.map(tag => t(tag)), restaurant.area].join(' · ')}</Text>
    </View>
  );
}

export function DiningScreen({ menuAction, onOpen, onReserve }: {
  menuAction: HeaderAction;
  onOpen: (restaurant: Restaurant) => void;
  onReserve: (restaurant: Restaurant, date: string, time: string) => void;
}) {
  const styles = useStyles();
  const { t } = useTranslation();
  const [filter, setFilter] = useState<string | null>('Portuguese');
  const now = new Date();
  const today = dateKey(now);
  const visible = restaurants.filter(restaurant => !filter || restaurant.tags.includes(filter));
  const tonight = visible.some(restaurant => availableTimes(restaurant, today, 2, now).length > 0);
  const date = tonight ? today : offsetDays(today, 1);

  return (
    <AppScreen title={t('Dining')} left={menuAction} showProfile>
      <View style={[styles.card, styles.row]}>
        <AuthIcon name="utensils" />
        <View style={styles.grow}>
          <Text style={styles.cardTitle}>{t('Near Alfama, Lisbon')}</Text>
          <Text style={styles.small}>{t(tonight ? 'Tonight · Table for 2' : 'Tomorrow · Table for 2')}</Text>
        </View>
      </View>
      <View style={styles.wrap}>
        {['Portuguese', 'Seafood', 'Riverside'].map(tag => (
          <Choice key={tag} label={t(tag)} active={filter === tag} onPress={() => setFilter(filter === tag ? null : tag)} />
        ))}
      </View>
      <Text accessibilityRole="header" style={styles.section}>{t(tonight ? 'Available tonight' : 'Available tomorrow')}</Text>
      {visible.map(restaurant => {
        const available = availableTimes(restaurant, date, 2, now);
        const featured = restaurant.featuredTimes.filter(time => available.includes(time));
        const times = featured.length ? featured : available.slice(0, 3);
        return (
          <View key={restaurant.id} style={styles.card}>
            <Pressable accessibilityRole="button" onPress={() => onOpen(restaurant)}
              style={({ pressed }) => [styles.row, styles.restaurantLink, pressed && styles.pressed]}>
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>{restaurant.name}</Text>
                <Text style={styles.small}>{[...restaurant.tags.map(tag => t(tag)), restaurant.price].join(' · ')}</Text>
              </View>
              <Text style={styles.rating}>{restaurant.rating}</Text>
            </Pressable>
            <View style={styles.wrap}>
              {times.map(time => <Choice key={time} label={time} wide onPress={() => onReserve(restaurant, date, time)} />)}
              {!times.length && <Text style={styles.small}>{t('No times available for this date.')}</Text>}
            </View>
          </View>
        );
      })}
    </AppScreen>
  );
}

export function RestaurantDetailScreen({ restaurant, favorite, onFavorite, onReserve, onReviews, back }: {
  restaurant: Restaurant;
  favorite: boolean;
  onFavorite: () => void;
  onReserve: () => void;
  onReviews: () => void;
  back: HeaderAction;
}) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <AppScreen title={t('Restaurant details')}
      footer={<AuthButton label={t('Reserve a table')} onPress={onReserve} />}>
      <View style={styles.hero}>
        <Image source={restaurantImages[restaurant.id]} accessibilityLabel={restaurant.name}
          resizeMode="cover" style={styles.heroImage} />
        <View pointerEvents="box-none" style={styles.heroActions}>
          <HeaderButton action={back} />
          <HeaderButton accent action={{
            label: favorite ? 'Remove favorite' : 'Add favorite',
            symbol: favorite ? '♥' : '♡',
            selected: favorite,
            onPress: onFavorite,
          }} />
        </View>
      </View>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{restaurant.name}</Text>
        <Pressable accessibilityRole="button" onPress={onReviews}
          style={({ pressed }) => [styles.row, styles.reviewsLink, pressed && styles.pressed]}>
          <Text style={styles.rating}>{restaurant.rating}</Text>
          <Text style={styles.small}>{t('{count} reviews', { count: restaurant.reviews })}</Text>
          <AuthIcon name="chevronRight" size={14} />
        </Pressable>
        <Text style={styles.small}>{[...restaurant.tags.map(tag => t(tag)), restaurant.price].join(' · ')}</Text>
        <Text style={styles.body}>{t(restaurant.description)}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.body}>{t('Location')} · {restaurant.address}</Text>
        <Text style={styles.body}>{t('Hours')} · {restaurant.hours}</Text>
      </View>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.section}>{t('Popular dishes')}</Text>
        <View style={styles.wrap}>
          {restaurant.dishes.map(dish => (
            <View key={dish} style={[styles.choice, styles.dish]}>
              <Text style={[styles.choiceText, styles.dishName]}>{t(dish)}</Text>
            </View>
          ))}
        </View>
      </View>
    </AppScreen>
  );
}

export function RestaurantReviewsScreen({ restaurant, back }: { restaurant: Restaurant; back: HeaderAction }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const reviews = mockRestaurantReviews[restaurant.id] ?? [];
  return (
    <AppScreen title={t('Reviews')} left={back}>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{restaurant.name}</Text>
        <View style={styles.row}>
          <Text style={styles.rating}>{restaurant.rating}</Text>
          <Text style={styles.small}>{t('{count} reviews', { count: restaurant.reviews })}</Text>
        </View>
      </View>
      {reviews.length ? reviews.map(review => (
        <View key={review.author} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, styles.grow]}>{review.author}</Text>
            <Text style={styles.rating}>{review.rating} / 5</Text>
          </View>
          <Text style={styles.body}>{t(review.comment)}</Text>
        </View>
      )) : <View style={styles.card}><Text style={styles.body}>{t('No reviews yet.')}</Text></View>}
    </AppScreen>
  );
}

export function ReserveTableScreen({ restaurant, draft, onChange, onContinue, back }: {
  restaurant: Restaurant;
  draft: BookingDraft;
  onChange: (changes: Partial<BookingDraft>) => void;
  onContinue: () => void;
  back: HeaderAction;
}) {
  const styles = useStyles();
  const { t, locale } = useTranslation();
  const { colors } = useTheme();
  const today = dateKey(new Date());
  const available = availableTimes(restaurant, draft.date, draft.guests);
  const days = weekDays(draft.date);
  const previous = offsetDays(draft.date, -7);
  const next = offsetDays(draft.date, 7);
  const previousDisabled = !isValidDate(previous) || days[0] <= today;
  const nextDisabled = !isValidDate(next);

  return (
    <AppScreen title={t('Reserve a table')} left={back}
      footer={<AuthButton label={t('Continue')} disabled={!validReservation(restaurant, draft)} onPress={onContinue} />}>
      <View style={[styles.card, styles.row]}><AuthIcon name="utensils" /><RestaurantLabel restaurant={restaurant} /></View>
      <View style={[styles.card, styles.row]}>
        <Text style={[styles.cardTitle, styles.grow]}>{t('Guests')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Remove guest')} disabled={draft.guests <= 1}
          onPress={() => onChange({ guests: draft.guests - 1 })} style={[styles.stepper, draft.guests <= 1 && styles.disabled]}>
          <Text style={styles.choiceText}>−</Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.cardTitle}>{draft.guests}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Add guest')} disabled={draft.guests >= 8}
          onPress={() => onChange({ guests: draft.guests + 1 })} style={[styles.stepper, styles.active, draft.guests >= 8 && styles.disabled]}>
          <AuthIcon name="plus" size={16} tint={colors.onDark} />
        </Pressable>
      </View>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.section}>{t('Date')}</Text>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Previous week')}
            disabled={previousDisabled} onPress={() => onChange({ date: previous < today ? today : previous })}
            style={[styles.stepper, previousDisabled && styles.disabled]}>
            <AuthIcon name="chevronLeft" size={16} />
          </Pressable>
          <Text style={[styles.choiceText, styles.month]}>{formatDate(draft.date, { month: 'long', year: 'numeric' }, locale)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Next week')}
            disabled={nextDisabled} onPress={() => onChange({ date: next })}
            style={[styles.stepper, nextDisabled && styles.disabled]}>
            <AuthIcon name="chevronRight" size={16} />
          </Pressable>
        </View>
        <View style={styles.dateRow}>
          {days.map(day => {
            if (!isValidDate(day)) return <View key={day} style={styles.day} />;
            const active = day === draft.date;
            const disabled = day < today;
            return (
              <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
                accessibilityLabel={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, locale)}
                disabled={disabled} onPress={() => onChange({ date: day })}
                style={[styles.day, active && styles.active, disabled && styles.disabled]}>
                <Text style={[styles.small, active && styles.activeText]}>{formatDate(day, { weekday: 'short' }, locale)}</Text>
                <Text style={[styles.choiceText, active && styles.activeText]}>{Number(day.slice(-2))}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.section}>{t('Time')}</Text>
        <View style={[styles.card, styles.wrap]}>
          {available.map(time => <Choice key={time} label={time} active={draft.time === time} wide onPress={() => onChange({ time })} />)}
          {!available.length && <Text style={styles.small}>{t('No times available for this date.')}</Text>}
        </View>
      </View>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.section}>{t('Seating')}</Text>
        <View style={styles.wrap}>
          {restaurant.seating.map(seating => (
            <Choice key={seating} label={t(seating)} active={draft.seating === seating} onPress={() => onChange({ seating })} />
          ))}
        </View>
      </View>
    </AppScreen>
  );
}

function BookingSummary({ restaurant, draft }: { restaurant: Restaurant; draft: BookingDraft }) {
  const { t, locale } = useTranslation();
  const styles = useStyles();
  const facts = [
    ['Date', formatDate(draft.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }, locale)],
    ['Time', draft.time],
    ['Guests', draft.guests.toLocaleString(locale)],
    ['Seating', t(draft.seating)],
  ];
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Image source={restaurantImages[restaurant.id]} accessible={false} style={styles.thumbnail} />
        <RestaurantLabel restaurant={restaurant} />
      </View>
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={styles.small}>{t(label)}</Text>
            <Text style={styles.cardTitle}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ConfirmBookingScreen({ restaurant, draft, saving, error, onChange, onConfirm, back }: {
  restaurant: Restaurant;
  draft: BookingDraft;
  saving: boolean;
  error: string;
  onChange: (changes: Partial<BookingDraft>) => void;
  onConfirm: () => void;
  back: HeaderAction;
}) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <AppScreen title={t('Confirm booking')} left={{ ...back, disabled: saving }}
      footer={<AuthButton label={t(saving ? 'Saving…' : 'Confirm booking')}
        disabled={saving || !validBookingContact(draft)} onPress={onConfirm} />}>
      <BookingSummary restaurant={restaurant} draft={draft} />
      <Text accessibilityRole="header" style={styles.section}>{t('Your details')}</Text>
      <AuthInput label={t('Full name')} icon="user" value={draft.name} editable={!saving}
        onChangeText={name => onChange({ name })} autoComplete="name" autoCapitalize="words" />
      <AuthInput label={t('Phone (required)')} icon="user" value={draft.phone} editable={!saving}
        onChangeText={phone => onChange({ phone })} inputMode="tel" autoComplete="tel" />
      <AuthInput label={t('Special request (optional)')} icon="chat" value={draft.request} editable={!saving}
        onChangeText={request => onChange({ request })} />
      <AuthCheckbox checked={draft.addToSchedule} disabled={saving}
        onChange={addToSchedule => onChange({ addToSchedule })}>{t('Add to my schedule')}</AuthCheckbox>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    </AppScreen>
  );
}

export function TableReservedScreen({ restaurant, draft, onSchedule, onDining, back }: {
  restaurant: Restaurant;
  draft: BookingDraft;
  onSchedule: () => void;
  onDining: () => void;
  back: HeaderAction;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <AppScreen title={t('Table reserved')} left={back} footer={
      <>
        {draft.addToSchedule && <AuthButton label={t('View in schedule')} onPress={onSchedule} />}
        <AuthButton label={t('Back to Dining')} onPress={onDining} variant={draft.addToSchedule ? 'outline' : 'primary'} />
      </>
    }>
      <View style={styles.success}>
        <View style={styles.successIcon}><AuthIcon name="check" size={36} tint={colors.onDark} /></View>
        <Text style={styles.centered}>{t('This demo booking was saved on this device.')}</Text>
      </View>
      <BookingSummary restaurant={restaurant} draft={draft} />
      {draft.addToSchedule && <View style={styles.card}><Text style={styles.body}>{t('Added to your schedule.')}</Text></View>}
    </AppScreen>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
  stack: { gap: 8 },
  section: { ...typography.title, fontSize: 20, lineHeight: 25 },
  title: { ...typography.title, fontSize: 27, lineHeight: 32 },
  small: { ...typography.small, color: colors.muted },
  body: { ...typography.body },
  cardTitle: { ...typography.strong, color: colors.ink, fontSize: 15 },
  restaurantLink: { minHeight: 44 },
  reviewsLink: { minHeight: 44, alignSelf: 'flex-start', flexWrap: 'wrap', maxWidth: '100%' },
  choice: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surface },
  choiceText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  dish: { maxWidth: '100%', paddingVertical: 8 },
  dishName: { textAlign: 'center' },
  timeChoice: { width: '31%', flexGrow: 1, maxWidth: '33%', paddingHorizontal: 4, borderRadius: 12, backgroundColor: colors.cream },
  rating: { color: colors.onPeach, backgroundColor: colors.peach, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, fontWeight: '600' },
  active: { backgroundColor: colors.primary, borderColor: colors.primary },
  activeText: { color: colors.onDark },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
  hero: { width: '100%', aspectRatio: 1.65, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.peach },
  heroImage: { width: '100%', height: '100%' },
  heroActions: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  stepper: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  month: { flex: 1, textAlign: 'center' },
  dateRow: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 16 },
  thumbnail: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.peach },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, borderTopWidth: 1, borderColor: colors.border, paddingTop: 10 },
  fact: { width: '46%', flexGrow: 1, gap: 3 },
  error: { ...typography.small, color: colors.error },
  success: { alignItems: 'center', gap: 12, paddingTop: 12 },
  successIcon: { width: 84, height: 84, borderRadius: 42, borderWidth: 6, borderColor: colors.peach, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  centered: { ...typography.body, textAlign: 'center' },
}));
