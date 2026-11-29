import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthIcon } from '../../components/auth/AuthIcon';
import { AppScreen, type HeaderAction } from '../../components/main/AppScreen';
import { MonthCalendar } from '../../components/schedule/MonthCalendar';
import { dateKey, formatDate, isValidDate, offsetDays, weekDays } from '../../services/scheduleDates';
import type { ScheduleEvent } from '../../types/schedule';

export function ScheduleScreen({ monthly, selected, events, loadFailed, onRetry, onSelect, onAdd, onOpen, leftAction, onFullCalendar }: {
  monthly: boolean;
  selected: string;
  events: ScheduleEvent[] | null;
  loadFailed: boolean;
  onRetry: () => void;
  onSelect: (date: string) => void;
  onAdd: () => void;
  onOpen: (event: ScheduleEvent) => void;
  leftAction: HeaderAction;
  onFullCalendar: () => void;
}) {
  const { t, locale } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const today = dateKey(new Date());
  const eventsByDate = useMemo(() => {
    const grouped = new Map<string, ScheduleEvent[]>();
    for (const event of events ?? []) {
      const day = grouped.get(event.date) ?? [];
      day.push(event);
      grouped.set(event.date, day);
    }
    for (const day of grouped.values()) {
      day.sort((first, second) => first.startTime.localeCompare(second.startTime)
        || first.endTime.localeCompare(second.endTime)
        || first.id.localeCompare(second.id));
    }
    return grouped;
  }, [events]);
  const agenda = eventsByDate.get(selected) ?? [];
  const previousWeek = offsetDays(selected, -7);
  const nextWeek = offsetDays(selected, 7);

  return (
    <AppScreen title={t(monthly ? 'Full Calendar' : 'Schedule')} left={leftAction} showProfile={!monthly}
      right={monthly ? { label: 'Add event', icon: 'plus', onPress: onAdd, disabled: events === null } : undefined}>
      {monthly ? (
        <MonthCalendar selected={selected} today={today} eventsByDate={eventsByDate} onSelect={onSelect} />
      ) : (
        <View style={styles.week}>
          <View style={styles.agendaHeader}>
            <Text style={styles.weekTitle}>{formatDate(selected, { month: 'long', year: 'numeric' }, locale)}</Text>
            <Pressable accessibilityRole="button" onPress={onFullCalendar} style={styles.fullCalendar}>
              <Text style={styles.cardTitle}>{t('Full calendar')}</Text>
              <AuthIcon name="chevronRight" size={14} tint={colors.ink} />
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Previous week')}
              disabled={!isValidDate(previousWeek)} onPress={() => onSelect(previousWeek)} style={styles.weekArrow}>
              <AuthIcon name="chevronLeft" size={14} tint={colors.muted} />
            </Pressable>
            {weekDays(selected).map(day => {
              if (!isValidDate(day)) return <View key={day} style={styles.weekDay} />;

              const active = day === selected;
              return (
                <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }}
                  accessibilityLabel={formatDate(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, locale)}
                  onPress={() => onSelect(day)}
                  style={[styles.weekDay, day === today && styles.today, active && styles.selectedDay]}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.weekdayLabel, active && styles.selectedText]}>
                    {formatDate(day, { weekday: 'short' }, locale)}
                  </Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cardTitle, active && styles.selectedText]}>
                    {Number(day.slice(-2))}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" accessibilityLabel={t('Next week')}
              disabled={!isValidDate(nextWeek)} onPress={() => onSelect(nextWeek)} style={styles.weekArrow}>
              <AuthIcon name="chevronRight" size={14} tint={colors.muted} />
            </Pressable>
          </View>
        </View>
      )}
      <View style={styles.agenda}>
        <View style={styles.agendaHeader}>
          <Text accessibilityRole="header" style={styles.agendaTitle}>
            {!monthly && selected === today
              ? t('Today’s plan')
              : formatDate(selected, { weekday: 'short', day: 'numeric', month: 'long' }, locale)}
          </Text>
          {events !== null && <Text style={styles.count}>{t(agenda.length === 1 ? '{count} plan' : '{count} plans', { count: agenda.length })}</Text>}
        </View>
        {loadFailed && (
          <View style={styles.empty}>
            <Text accessibilityRole="alert" style={styles.copy}>{t("Couldn’t load your saved events.")}</Text>
            <AuthButton label={t("Try again")} variant="outline" onPress={onRetry} />
          </View>
        )}
        {events === null && !loadFailed && <ActivityIndicator accessibilityLabel={t("Loading events")} color={colors.ink} />}
        {events !== null && agenda.length === 0 && (
          <View style={[styles.empty, !monthly && styles.weekEmpty]}>
            {!monthly && <AuthIcon name="calendar" size={32} tint={colors.muted} />}
            <Text style={styles.cardTitle}>{t(monthly ? 'Nothing planned' : 'No Schedule')}</Text>
            <Text style={styles.copy}>{t("There are no events for this date.")}</Text>
          </View>
        )}
        {agenda.map(event => (
          <Pressable key={event.id} accessibilityRole="button" onPress={() => onOpen(event)}
            style={({ pressed }) => [styles.event, pressed && styles.pressed]}>
            <View style={styles.eventTimes}>
              <Text style={styles.start}>{event.startTime}</Text>
              <Text style={styles.end}>{event.endTime}</Text>
            </View>
            <View style={styles.eventCopy}>
              <Text style={styles.cardTitle}>{event.title}</Text>
              {!!event.location && <Text style={styles.copy}>{event.location}</Text>}
            </View>
            <AuthIcon name="chevronRight" size={16} tint={colors.muted} />
          </Pressable>
        ))}
        {!monthly && events !== null && (
          <Pressable accessibilityRole="button" onPress={onAdd}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
            <AuthIcon name="plus" size={18} tint={colors.muted} />
            <Text style={styles.cardTitle}>{t("Add event")}</Text>
          </Pressable>
        )}
      </View>
    </AppScreen>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  week: { gap: 12 },
  weekTitle: { ...typography.title, flex: 1, fontSize: 20, lineHeight: 25 },
  fullCalendar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  weekRow: { flexDirection: 'row', gap: 2, marginHorizontal: -16 },
  weekArrow: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  weekdayLabel: { ...typography.small, fontSize: 12, lineHeight: 18 },
  weekDay: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  today: { borderColor: colors.focus },
  selectedDay: { backgroundColor: colors.primary, borderColor: colors.primary },
  selectedText: { color: colors.onDark },
  agenda: { gap: 10 },
  agendaHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  agendaTitle: { ...typography.title, fontSize: 23, lineHeight: 29, flex: 1 },
  count: { color: colors.onPeach, fontSize: 13, backgroundColor: colors.peach, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, minHeight: 74, borderRadius: 16, backgroundColor: colors.surface, borderLeftWidth: 4, borderLeftColor: colors.focus },
  eventTimes: { minWidth: 44, gap: 3 },
  eventCopy: { flex: 1, gap: 2 },
  start: { color: colors.muted, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  end: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  copy: { ...typography.small },
  empty: { padding: 18, gap: 6, borderRadius: 16, backgroundColor: colors.surface },
  weekEmpty: { alignItems: 'center', paddingVertical: 30, gap: 10 },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: 16, backgroundColor: colors.surface },
  pressed: { opacity: 0.8 },
}));
