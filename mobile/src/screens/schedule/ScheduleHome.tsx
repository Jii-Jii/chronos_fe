import { useContext, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthIcon, type IconName } from '../../components/auth/AuthIcon';
import { HeaderProfileContext, type HeaderAction } from '../../components/main/AppScreen';
import { ChronosCharacter } from '../../components/main/ChronosCharacter';
import { ProfileAvatar } from '../../components/main/ProfileAvatar';
import { weekdays } from '../../components/schedule/MonthCalendar';
import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { dateKey, formatDate, isValidDate, offsetDays, weekDays } from '../../services/scheduleDates';
import { gradient } from '../../theme/gradient';
import type { ScheduleEvent } from '../../types/schedule';

type Translate = (message: string, values?: Record<string, string | number>) => string;

type Props = {
  selected: string;
  events: ScheduleEvent[] | null;
  eventsByDate: ReadonlyMap<string, readonly ScheduleEvent[]>;
  loadFailed: boolean;
  onRetry: () => void;
  onSelect: (date: string) => void;
  onAdd: () => void;
  onOpen: (event: ScheduleEvent) => void;
  menuAction: HeaderAction;
  onFullCalendar: () => void;
  onFindTable: () => void;
};

/** The Schedule tab (Figma 30 and 31): Rono, the week, and the chosen day's plans. */
export function ScheduleHome({ selected, events, eventsByDate, loadFailed, onRetry, onSelect, onAdd, onOpen, menuAction, onFullCalendar, onFindTable }: Props) {
  const { t, locale } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const profile = useContext(HeaderProfileContext);
  const now = useNow();
  const today = dateKey(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const agenda = eventsByDate.get(selected) ?? [];
  const free = events !== null && agenda.length === 0;
  // The plan shown large: what is on now or next today, or the first one of a later day.
  const next = selected === today ? agenda.find(event => event.endTime > time) : selected > today ? agenda[0] : undefined;
  // The large one leads the list. Once it ends it is no longer `next`, so it drops back into time order.
  const listed = next ? [next, ...agenda.filter(event => event !== next)] : agenda;
  const says = events === null ? '' : free ? t('Zzz…') : selected === today
    ? t(agenda.length === 1 ? '{count} plan today' : '{count} plans today', { count: agenda.length })
    : t(agenda.length === 1 ? '{count} plan' : '{count} plans', { count: agenda.length });
  const firstName = profile?.name.trim().split(/\s+/)[0];

  return (
    <View style={styles.screen}>
      {/* Carries the peach of the top area up behind the phone's status bar. */}
      <View style={[styles.statusBar, { top: -insets.top, height: insets.top }]} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.overscroll} />
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel={t(menuAction.label)} onPress={menuAction.onPress}
              style={({ pressed }) => [styles.menu, pressed && styles.pressed]}>
              <AuthIcon name={menuAction.icon ?? 'menu'} size={22} />
            </Pressable>
            <Text style={styles.date} numberOfLines={1}>{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' }, locale)}</Text>
            {profile ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Edit Profile')} disabled={!profile.onPress}
                onPress={profile.onPress} style={({ pressed }) => pressed && styles.pressed}>
                <ProfileAvatar name={profile.name} image={profile.image} size={44} />
              </Pressable>
            ) : <View style={styles.menuSpace} />}
          </View>
          <Text accessibilityRole="header" style={styles.hello}>{firstName ? t('Hi {name}!', { name: firstName }) : t('Hi!')}</Text>
          <View style={styles.companion}>
            <View style={styles.glow} />
            <ChronosCharacter face={events === null ? 'closed' : free ? 'blink' : 'happy'} speech={free ? '' : says} size={224} />
            {!!says && <View style={[styles.says, free && styles.saysAsleep]}><Text style={styles.saysText}>{says}</Text></View>}
          </View>
        </View>

        <WeekCard selected={selected} today={today} eventsByDate={eventsByDate} onSelect={onSelect} onFullCalendar={onFullCalendar} />

        {loadFailed ? (
          <View style={styles.section}>
            <Text accessibilityRole="alert" style={styles.note}>{t('Couldn’t load your saved events.')}</Text>
            <AuthButton label={t('Try again')} variant="outline" onPress={onRetry} />
          </View>
        ) : events === null ? (
          <ActivityIndicator style={styles.section} accessibilityLabel={t('Loading events')} color={colors.ink} />
        ) : free ? (
          <View style={styles.freeDay}>
            <Text accessibilityRole="header" style={styles.heading}>{t('A free day!')}</Text>
            <Text style={styles.note}>{t('Nothing planned, so Rono is napping. Add a plan or find somewhere nice for dinner.')}</Text>
            <View style={styles.freeActions}>
              <AuthButton label={t('Add a plan')} onPress={onAdd} />
              <AuthButton label={t('Find a table')} variant="outline" onPress={onFindTable} />
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.plansHeader}>
              <Text accessibilityRole="header" style={[styles.heading, styles.plansTitle]}>
                {selected === today ? t('Today’s plans') : formatDate(selected, { weekday: 'short', day: 'numeric', month: 'long' }, locale)}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Add event')} onPress={onAdd} hitSlop={8}
                style={({ pressed }) => [styles.addPill, pressed && styles.pressed]}>
                <AuthIcon name="plus" size={16} />
                <Text style={styles.addText}>{t('Add')}</Text>
              </Pressable>
            </View>
            {listed.map(event => event === next
              ? <NextPlan key={event.id} event={event} label={countdown(t, event, selected === today, time)} onPress={() => onOpen(event)} />
              : <PlanRow key={event.id} event={event} done={selected < today || (selected === today && event.endTime <= time)}
                  // Only one plan is shown large, so any other that is also on says so.
                  now={selected === today && event.startTime <= time && event.endTime > time} onPress={() => onOpen(event)} />)}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** The current time, refreshed often enough for "in 25 min" to stay right. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function minutesOf(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function countdown(t: Translate, event: ScheduleEvent, isToday: boolean, time: string) {
  if (!isToday) return t('First up');
  const wait = minutesOf(event.startTime) - minutesOf(time);
  if (wait <= 0) return t('Now');
  const hours = Math.floor(wait / 60);
  const minutes = wait % 60;
  const left = [hours && t('{count} h', { count: hours }), minutes && t('{count} min', { count: minutes })].filter(Boolean).join(' ');
  return t('Next · in {time}', { time: left });
}

/** "Table for 2 · Riverside" for a booked table, otherwise where the plan is. */
function details(t: Translate, event: ScheduleEvent) {
  if (!event.booking) return event.location ?? '';
  const table = t('Table for {count}', { count: event.booking.guests });
  return event.booking.seating ? `${table} · ${t(event.booking.seating)}` : table;
}

function NextPlan({ event, label, onPress }: { event: ScheduleEvent; label: string; onPress: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const where = details(t, event);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.next, pressed && styles.pressed]}>
      <View style={styles.planCopy}>
        <Text style={styles.nextLabel}>{label}</Text>
        <Text style={styles.nextTitle} numberOfLines={2}>{event.title}</Text>
        <Text style={styles.nextMeta} numberOfLines={1}>{`${event.startTime} – ${event.endTime}${where ? ` · ${where}` : ''}`}</Text>
      </View>
      <View style={styles.nextOpen}>
        <AuthIcon name="chevronRight" size={20} />
      </View>
    </Pressable>
  );
}

function planIcon(event: ScheduleEvent): IconName {
  if (event.category === 'DINING' || event.bookingId) return 'utensils';
  return event.category === 'FLIGHT' ? 'plane' : 'calendarClock';
}

function PlanRow({ event, done, now, onPress }: { event: ScheduleEvent; done: boolean; now: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const where = details(t, event);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.plan, done && styles.done, pressed && styles.pressed]}>
      <View style={styles.planIcon}>
        <AuthIcon name={planIcon(event)} size={20} />
      </View>
      <View style={styles.planCopy}>
        <View style={styles.planName}>
          <Text style={[styles.planTitle, styles.planTitleText]} numberOfLines={1}>{event.title}</Text>
          {now && <Text style={styles.nowTag}>{t('Now')}</Text>}
        </View>
        {!!where && <Text style={styles.planWhere} numberOfLines={1}>{where}</Text>}
      </View>
      <Text style={styles.planTime}>{event.startTime}</Text>
    </Pressable>
  );
}

/** Seven days with a dot under the ones that have plans. Swiping the days moves a week. */
function WeekCard({ selected, today, eventsByDate, onSelect, onFullCalendar }: {
  selected: string;
  today: string;
  eventsByDate: ReadonlyMap<string, readonly ScheduleEvent[]>;
  onSelect: (date: string) => void;
  onFullCalendar: () => void;
}) {
  const { t, language, locale } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const days = weekDays(selected);
  const swipe = useMemo(() => PanResponder.create({
    // Capture, because the finger starts on a day button.
    onMoveShouldSetPanResponderCapture: (_, move) => Math.abs(move.dx) > 12 && Math.abs(move.dx) > Math.abs(move.dy) * 2,
    onPanResponderRelease: (_, move) => {
      // `dx` counts from where the swipe was recognised, not from where the finger went down.
      const target = offsetDays(selected, move.dx > 0 ? -7 : 7);
      if (Math.abs(move.dx) > 30 && isValidDate(target)) onSelect(target);
    },
  }), [selected, onSelect]);

  return (
    <View style={styles.week}>
      <View style={styles.weekHeader}>
        <Text style={styles.weekTitle}>
          {days.includes(today) ? t('This week') : formatDate(selected, { month: 'long', year: 'numeric' }, locale)}
        </Text>
        <Pressable accessibilityRole="button" onPress={onFullCalendar} hitSlop={12} style={styles.fullCalendar}>
          <Text style={styles.fullCalendarText}>{t('Full calendar')}</Text>
          <AuthIcon name="chevronRight" size={14} tint={colors.muted} />
        </Pressable>
      </View>
      <View {...swipe.panHandlers} style={styles.days}>
        {days.map((day, index) => {
          if (!isValidDate(day)) return <View key={day} style={styles.day} />;
          const active = day === selected;
          const planned = eventsByDate.has(day);
          const label = formatDate(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, locale);
          return (
            <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }}
              accessibilityLabel={[label, day === today && t('Today'), planned && t('Has events')].filter(Boolean).join(', ')}
              onPress={() => onSelect(day)} style={({ pressed }) => [styles.day, pressed && styles.pressed]}>
              <Text style={[styles.weekday, active && styles.weekdayActive]}>{weekdays[language][index]}</Text>
              <View style={[styles.dayCircle, day < today && styles.dayPast, day === today && styles.dayToday, active && styles.dayActive]}>
                <Text style={[styles.dayNumber, active && styles.dayNumberActive]}>{Number(day.slice(-2))}</Text>
              </View>
              <View style={[styles.dot, planned && styles.dotPlanned]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  screen: { flex: 1 },
  statusBar: { position: 'absolute', left: 0, right: 0, backgroundColor: colors.hero },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingBottom: 24 },
  hero: { backgroundColor: colors.hero, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingBottom: 2 },
  // Keeps the peach going when the list is pulled down past the top.
  overscroll: { position: 'absolute', left: 0, right: 0, top: -400, height: 400, backgroundColor: colors.hero },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24, paddingTop: 4 },
  menu: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  menuSpace: { width: 44, height: 44 },
  date: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  // Above the glow, which starts behind the greeting.
  hello: { ...typography.title, textAlign: 'center', marginTop: 6, paddingHorizontal: 24, zIndex: 1 },
  companion: { height: 224, marginTop: -18, alignItems: 'center' },
  glow: { position: 'absolute', top: 4, width: 250, height: 250, borderRadius: 125, backgroundColor: colors.heroGlow },
  says: {
    position: 'absolute', top: 28, left: '50%', marginLeft: 66, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 16, borderBottomLeftRadius: 4, backgroundColor: colors.surface, boxShadow: '0px 4px 12px rgba(71, 36, 23, 0.1)',
  },
  saysAsleep: { top: 36, marginLeft: 114 },
  saysText: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  week: {
    marginTop: -40, marginHorizontal: 24, padding: 16, gap: 12, borderRadius: 28,
    backgroundColor: colors.surface, boxShadow: '0px 10px 28px rgba(71, 36, 23, 0.14)',
  },
  weekHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  weekTitle: { color: colors.ink, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  fullCalendar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fullCalendarText: { color: colors.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 5 },
  weekday: { color: colors.placeholder, fontSize: 11, lineHeight: 14, fontWeight: '700' },
  weekdayActive: { color: colors.ink },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream, borderWidth: 1.5, borderColor: 'transparent' },
  dayPast: { backgroundColor: colors.blush },
  // Today stays findable while another day is chosen.
  dayToday: { borderColor: colors.focus },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayNumber: { color: colors.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  dayNumberActive: { color: colors.onDark },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dotPlanned: { backgroundColor: colors.focus },
  section: { marginTop: 14, paddingHorizontal: 24, gap: 10 },
  heading: { ...typography.title, fontSize: 19, lineHeight: 25, fontWeight: '600' },
  plansHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plansTitle: { flex: 1 },
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.surface },
  addText: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  next: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 16, borderRadius: 24,
    backgroundColor: colors.primary, ...gradient(90, colors.primary, colors.primaryLight),
  },
  nextLabel: { color: colors.peach, fontSize: 11, lineHeight: 15, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  nextTitle: { ...typography.title, color: colors.onDark, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  nextMeta: { color: colors.peach, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  nextOpen: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 66, borderRadius: 20, backgroundColor: colors.surface },
  done: { opacity: 0.6 },
  planIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush },
  planCopy: { flex: 1, gap: 1 },
  planName: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planTitle: { color: colors.ink, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  // A long title is cut short rather than pushing the tag away.
  planTitleText: { flexShrink: 1 },
  nowTag: { flexShrink: 0, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 1, borderRadius: 8, backgroundColor: colors.primary, color: colors.onDark, fontSize: 11, lineHeight: 16, fontWeight: '700' },
  planWhere: { color: colors.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  planTime: { color: colors.muted, fontSize: 15, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  freeDay: { marginTop: 36, paddingHorizontal: 24, gap: 8, alignItems: 'center' },
  note: { ...typography.body, fontWeight: '500', textAlign: 'center' },
  freeActions: { alignSelf: 'stretch', marginTop: 18, gap: 8 },
  pressed: { opacity: 0.7 },
}));
