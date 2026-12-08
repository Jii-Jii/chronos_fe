import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthIcon } from '../../components/auth/AuthIcon';
import { AuthCheckbox } from '../../components/auth/AuthLayout';
import { AuthInput } from '../../components/auth/AuthInput';
import { CardStack } from '../../components/dining/CardStack';
import { ChipRow } from '../../components/dining/ChipRow';
import { AppScreen, HeaderButton, type HeaderAction } from '../../components/main/AppScreen';
import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { errorMessage } from '../../services/api';
import { loadReviews, maxGuests, searchRestaurants, validBookingContact, type BookingDraft, type Restaurant, type Review } from '../../services/dining';
import { currentPlace, type Place } from '../../services/location';
import { dateKey, formatDate, isValidDate, offsetDays, weekDays } from '../../services/scheduleDates';

function RestaurantImage({ restaurant, style }: { restaurant: Pick<Restaurant, 'name' | 'imageUrl'>; style: StyleProp<ImageStyle> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!restaurant.imageUrl || failed) {
    return <View style={[style as StyleProp<ViewStyle>, styles.imageFallback]}><AuthIcon name="utensils" tint={colors.onPeach} /></View>;
  }
  return <Image source={{ uri: restaurant.imageUrl }} accessibilityLabel={restaurant.name} resizeMode="cover"
    onError={() => setFailed(true)} style={style} />;
}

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

export function DiningScreen({ menuAction, favorites, onFavorite, onBookings, onOpen, onReserve }: {
  menuAction: HeaderAction;
  favorites: string[];
  onFavorite: (restaurant: Restaurant) => void;
  onBookings: () => void;
  onOpen: (restaurant: Restaurant) => void;
  onReserve: (restaurant: Restaurant, date: string, time: string) => void;
}) {
  const styles = useStyles();
  const { t, locale } = useTranslation();
  const { colors } = useTheme();
  const { preferences } = usePreferences();
  const [filter, setFilter] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // The top bar shows the area; tapping it turns it into the field for another area or a restaurant's name.
  const [searching, setSearching] = useState(false);
  // The typed area, applied shortly after the user stops typing.
  const [area, setArea] = useState('');
  // undefined while the device location is being read; null when it is off or unavailable.
  const [place, setPlace] = useState<Place | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; restaurants: Restaurant[] | null; error: string }>({ key: '', restaurants: null, error: '' });

  useEffect(() => {
    const timer = setTimeout(() => setArea(query.trim()), 450);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    currentPlace().then(
      found => { if (active) setPlace(found); },
      () => { if (active) setPlace(null); },
    );
    return () => { active = false; };
  }, []);

  // A typed area wins; otherwise search around the device, or everywhere when its location is off.
  const waiting = !area && place === undefined;
  const searchKey = `${area ? `area:${area}` : place ? `near:${place.lat},${place.lng}` : 'all'}#${attempt}`;
  useEffect(() => {
    if (waiting) return;
    let active = true;
    searchRestaurants({ guests: 2, area, near: place ?? undefined }).then(
      found => { if (active) setResult({ key: searchKey, restaurants: found, error: '' }); },
      reason => { if (active) setResult({ key: searchKey, restaurants: null, error: errorMessage(reason) }); },
    );
    return () => { active = false; };
  // `searchKey` already covers the area, the position and the retry count.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey, waiting]);
  const current = !waiting && result.key === searchKey ? result : { restaurants: null, error: '' };
  const { restaurants, error } = current;
  const where = area || (place === undefined ? t('Finding your location…')
    : place === null ? t('All restaurants')
    : place.name ? t('Near {place}', { place: place.name }) : t('Near you'));

  const today = dateKey(new Date());
  // Filter chips: the six most common cuisines and tags.
  const tagCounts = new Map<string, number>();
  for (const tag of (restaurants ?? []).flatMap(restaurant => restaurant.tags)) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  const tags = [...tagCounts].sort((first, second) => second[1] - first[1]).slice(0, 6).map(([tag]) => tag);
  // A filter from an earlier search counts only while its chip is still shown, so it can't hide every result.
  const chosen = filter && tags.includes(filter) ? filter : null;
  const matching = (restaurants ?? []).filter(restaurant => !chosen || restaurant.tags.includes(chosen));
  // Show the earliest day any of these restaurants can still seat two, and only the restaurants free that day.
  const date = matching.flatMap(restaurant => restaurant.slots.map(slot => slot.date)).sort()[0] ?? today;
  const visible = matching.filter(restaurant => restaurant.slots.some(slot => slot.date === date));
  const day = formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' }, locale);
  const when = date === today ? 'tonight' : date === offsetDays(today, 1) ? 'tomorrow' : 'later';
  const times = (restaurant: Restaurant) => restaurant.slots.filter(slot => slot.date === date).slice(0, 3).map(slot => slot.time);

  return (
    <AppScreen title={t('Dining')} left={menuAction} showProfile scrolls={false}>
      <View style={[styles.search, searching && styles.searchFocused]}>
        <AuthIcon name="mapPin" size={18} tint={colors.ink} />
        {searching ? (
          <TextInput accessibilityLabel={t('Area or restaurant name')} value={query} onChangeText={setQuery} autoFocus
            placeholder={t('Area or restaurant name')} placeholderTextColor={colors.muted} selectionColor={colors.focus}
            keyboardAppearance={preferences.appearance} autoCapitalize="words" autoCorrect={false} returnKeyType="search"
            onSubmitEditing={() => setArea(query.trim())}
            onBlur={() => { setArea(query.trim()); setSearching(false); }}
            style={styles.searchInput} />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('Area or restaurant name')}: ${where}`} onPress={() => setSearching(true)}
            style={({ pressed }) => [styles.searchValue, pressed && styles.pressed]}>
            <Text accessibilityLiveRegion="polite" numberOfLines={1} style={styles.searchText}>
              {where}
            </Text>
          </Pressable>
        )}
        {query !== '' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Clear location')} hitSlop={10} onPress={() => { setQuery(''); setArea(''); }}>
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        ) : !searching && <AuthIcon name="chevronRight" size={18} tint={colors.muted} />}
      </View>
      {tags.length > 0 && (
        <ChipRow>
          {tags.map(tag => (
            <Choice key={tag} label={t(tag)} active={chosen === tag} onPress={() => setFilter(chosen === tag ? null : tag)} />
          ))}
        </ChipRow>
      )}
      <View style={styles.row}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.heading, styles.grow]}>
          {visible.length === 0 ? '' : when === 'tonight' ? t('Available tonight')
            : when === 'tomorrow' ? t('Available tomorrow') : t('Available {date}', { date: day })}
        </Text>
        <Pressable accessibilityRole="button" onPress={onBookings} style={({ pressed }) => [styles.bookingsLink, pressed && styles.pressed]}>
          <AuthIcon name="calendar" size={16} tint={colors.ink} />
          <Text style={styles.searchText}>{t('My bookings')}</Text>
        </Pressable>
      </View>
      {restaurants === null && !error && <ActivityIndicator accessibilityLabel={t('Loading restaurants')} color={colors.ink} />}
      {restaurants === null && !!error && (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.body}>{t(error)}</Text>
          <AuthButton label={t('Try again')} variant="outline" onPress={() => setAttempt(count => count + 1)} />
        </View>
      )}
      {restaurants !== null && visible.length === 0 && (
        <View style={styles.card}><Text style={styles.body}>{area ? t('No restaurants with a free table match “{area}”.', { area })
          : place ? t('No restaurants with a free table near you. Try typing an area.') : t('No restaurants have a table right now.')}</Text></View>
      )}
      {visible.length > 0 && (
        // A new search or filter starts the stack afresh.
        <CardStack key={`${searchKey}|${chosen}`} restaurants={visible} times={times} favorites={favorites} onFavorite={onFavorite}
          onOpen={onOpen} onReserve={(restaurant, time) => onReserve(restaurant, date, time)} />
      )}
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
        <RestaurantImage restaurant={restaurant} style={styles.heroImage} />
        <View pointerEvents="box-none" style={styles.heroActions}>
          <HeaderButton action={back} />
          <HeaderButton action={{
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
        <Text style={styles.small}>{[...restaurant.tags.map(tag => t(tag)), restaurant.price].filter(Boolean).join(' · ')}</Text>
        {!!restaurant.description && <Text style={styles.body}>{t(restaurant.description)}</Text>}
      </View>
      {(!!restaurant.address || !!restaurant.hours) && (
        <View style={styles.card}>
          {!!restaurant.address && <Text style={styles.body}>{t('Location')} · {restaurant.address}</Text>}
          {!!restaurant.hours && <Text style={styles.body}>{t('Hours')} · {restaurant.hours}</Text>}
        </View>
      )}
      {restaurant.dishes.length > 0 && (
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
      )}
      {restaurant.menu.length > 0 && (
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={styles.section}>{t('Menu')}</Text>
          {restaurant.menu.map(dish => (
            <View key={dish.name} style={[styles.card, styles.menuRow]}>
              <RestaurantImage restaurant={dish} style={styles.menuPhoto} />
              <View style={styles.grow}>
                <Text style={styles.cardTitle}>{dish.name}</Text>
                <Text style={styles.small}>{dish.description}</Text>
              </View>
              <Text style={styles.cardTitle}>฿{dish.price}</Text>
            </View>
          ))}
        </View>
      )}
    </AppScreen>
  );
}

export function RestaurantReviewsScreen({ restaurant, back }: { restaurant: Restaurant; back: HeaderAction }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadReviews(restaurant.id).then(
      loaded => { if (active) setReviews(loaded); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [restaurant.id]);
  return (
    <AppScreen title={t('Reviews')} left={back}>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{restaurant.name}</Text>
        <View style={styles.row}>
          <Text style={styles.rating}>{restaurant.rating}</Text>
          <Text style={styles.small}>{t('{count} reviews', { count: restaurant.reviews })}</Text>
        </View>
      </View>
      {failed && <View style={styles.card}><Text accessibilityRole="alert" style={styles.body}>{t('Couldn’t load reviews. Try again later.')}</Text></View>}
      {reviews === null && !failed && <ActivityIndicator accessibilityLabel={t('Loading reviews')} color={colors.ink} />}
      {reviews !== null && (reviews.length ? reviews.map(review => (
        <View key={review.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, styles.grow]}>{review.author}</Text>
            <Text style={styles.rating}>{review.rating} / 5</Text>
          </View>
          <Text style={styles.body}>{t(review.comment)}</Text>
        </View>
      )) : <View style={styles.card}><Text style={styles.body}>{t('No reviews yet.')}</Text></View>)}
    </AppScreen>
  );
}

export function ReserveTableScreen({ restaurant, draft, times, timesError, onRetryTimes, onChange, onContinue, back }: {
  restaurant: Restaurant;
  draft: BookingDraft;
  /** Bookable times for the chosen date and party size; null while they load. */
  times: string[] | null;
  timesError: string;
  onRetryTimes: () => void;
  onChange: (changes: Partial<BookingDraft>) => void;
  onContinue: () => void;
  back: HeaderAction;
}) {
  const styles = useStyles();
  const { t, locale } = useTranslation();
  const { colors } = useTheme();
  const today = dateKey(new Date());
  const available = times ?? [];
  const ready = available.includes(draft.time) && (restaurant.seating.length === 0 || restaurant.seating.includes(draft.seating));
  const days = weekDays(draft.date);
  const previous = offsetDays(draft.date, -7);
  const next = offsetDays(draft.date, 7);
  const previousDisabled = !isValidDate(previous) || days[0] <= today;
  const nextDisabled = !isValidDate(next);

  return (
    <AppScreen title={t('Reserve a table')} left={back}
      footer={<AuthButton label={t('Continue')} disabled={!ready} onPress={onContinue} />}>
      <View style={[styles.card, styles.row]}><AuthIcon name="utensils" /><RestaurantLabel restaurant={restaurant} /></View>
      <View style={[styles.card, styles.row]}>
        <Text style={[styles.cardTitle, styles.grow]}>{t('Guests')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Remove guest')} disabled={draft.guests <= 1}
          onPress={() => onChange({ guests: draft.guests - 1 })} style={[styles.stepper, draft.guests <= 1 && styles.disabled]}>
          <Text style={styles.choiceText}>−</Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.cardTitle}>{draft.guests}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Add guest')} disabled={draft.guests >= maxGuests}
          onPress={() => onChange({ guests: draft.guests + 1 })} style={[styles.stepper, styles.active, draft.guests >= maxGuests && styles.disabled]}>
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
          {times === null && !timesError && <ActivityIndicator accessibilityLabel={t('Loading times')} color={colors.ink} />}
          {!!timesError && (
            <View style={[styles.stack, styles.grow]}>
              <Text accessibilityRole="alert" style={styles.error}>{t(timesError)}</Text>
              <AuthButton label={t('Try again')} variant="outline" onPress={onRetryTimes} />
            </View>
          )}
          {times !== null && !available.length && <Text style={styles.small}>{t('No times available for this date.')}</Text>}
        </View>
      </View>
      {restaurant.seating.length > 0 && (
        <View style={styles.stack}>
          <Text accessibilityRole="header" style={styles.section}>{t('Seating')}</Text>
          <View style={styles.wrap}>
            {restaurant.seating.map(seating => (
              <Choice key={seating} label={t(seating)} active={draft.seating === seating} onPress={() => onChange({ seating })} />
            ))}
          </View>
        </View>
      )}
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
    ...(draft.seating ? [['Seating', t(draft.seating)]] : []),
  ];
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <RestaurantImage restaurant={restaurant} style={styles.thumbnail} />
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
      <AuthInput label={t('Phone (required)')} icon="phone" value={draft.phone} editable={!saving}
        onChangeText={phone => onChange({ phone })} inputMode="tel" autoComplete="tel" placeholder="+66 81 234 5678" />
      {draft.phone.trim() !== '' && !validBookingContact({ ...draft, name: 'x' }) && (
        <Text accessibilityRole="alert" style={styles.error}>{t('Enter a valid phone number.')}</Text>
      )}
      <AuthInput label={t('Special request (optional)')} icon="chat" value={draft.request} editable={!saving}
        onChangeText={request => onChange({ request })} />
      <AuthCheckbox checked={draft.addToSchedule} disabled={saving}
        onChange={addToSchedule => onChange({ addToSchedule })}>{t('Add to my schedule')}</AuthCheckbox>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    </AppScreen>
  );
}

export function TableReservedScreen({ restaurant, draft, confirmationId, onSchedule, onDining, back }: {
  restaurant: Restaurant;
  draft: BookingDraft;
  confirmationId: string;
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
        <Text style={styles.centered}>{t('Your table is booked. Confirmation {id}.', { id: confirmationId })}</Text>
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
  bookingsLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surface },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 2, borderColor: 'transparent', backgroundColor: colors.surface },
  searchFocused: { borderColor: colors.focus },
  searchValue: { flex: 1, minHeight: 40, justifyContent: 'center' },
  // The bar already shows focus with its border, so hide the browser's own outline around the input.
  searchInput: { flex: 1, minWidth: 0, height: 40, padding: 0, color: colors.ink, fontSize: 14, fontWeight: '600', outlineWidth: 0, ...({ outlineStyle: 'none' } as object) },
  searchText: { color: colors.ink, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  heading: { ...typography.title, fontSize: 19, lineHeight: 25, fontWeight: '600' },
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
  clear: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  heroImage: { width: '100%', height: '100%' },
  imageFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.peach },
  heroActions: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  stepper: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  month: { flex: 1, textAlign: 'center' },
  dateRow: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 16 },
  thumbnail: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.peach },
  menuRow: { flexDirection: 'row', alignItems: 'center' },
  menuPhoto: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.peach },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, borderTopWidth: 1, borderColor: colors.border, paddingTop: 10 },
  fact: { width: '46%', flexGrow: 1, gap: 3 },
  error: { ...typography.small, color: colors.error },
  success: { alignItems: 'center', gap: 12, paddingTop: 12 },
  successIcon: { width: 84, height: 84, borderRadius: 42, borderWidth: 6, borderColor: colors.peach, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  centered: { ...typography.body, textAlign: 'center' },
}));
