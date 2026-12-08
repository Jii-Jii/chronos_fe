import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthIcon } from '../../components/auth/AuthIcon';
import { AppScreen, type HeaderAction } from '../../components/main/AppScreen';
import { MonthCalendar } from '../../components/schedule/MonthCalendar';
import { dateKey, formatDate } from '../../services/scheduleDates';
import type { ScheduleEvent } from '../../types/schedule';
import { ScheduleHome } from './ScheduleHome';

export function ScheduleScreen({ monthly, selected, events, loadFailed, onRetry, onSelect, onAdd, onOpen, leftAction, onFullCalendar, onFindTable }: {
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
  onFindTable: () => void;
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

  if (!monthly) {
    return (
      <ScheduleHome selected={selected} events={events} eventsByDate={eventsByDate} loadFailed={loadFailed} onRetry={onRetry}
        onSelect={onSelect} onAdd={onAdd} onOpen={onOpen} menuAction={leftAction} onFullCalendar={onFullCalendar} onFindTable={onFindTable} />
    );
  }

  return (
    <AppScreen title={t('Full Calendar')} left={leftAction}
      right={{ label: 'Add event', icon: 'plus', onPress: onAdd, disabled: events === null }}>
      <MonthCalendar selected={selected} today={today} eventsByDate={eventsByDate} onSelect={onSelect} />
      <View style={styles.agenda}>
        <View style={styles.agendaHeader}>
          <Text accessibilityRole="header" style={styles.agendaTitle}>
            {formatDate(selected, { weekday: 'short', day: 'numeric', month: 'long' }, locale)}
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
          <View style={styles.empty}>
            <Text style={styles.cardTitle}>{t('Nothing planned')}</Text>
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
      </View>
    </AppScreen>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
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
  pressed: { opacity: 0.8 },
}));
