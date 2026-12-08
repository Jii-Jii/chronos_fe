import { useState } from 'react';
import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { calendarDays, dateKey, formatDate, isValidDate, shiftMonth } from '../../services/scheduleDates';
import type { ScheduleEvent } from '../../types/schedule';
import { AuthButton } from '../auth/AuthButton';
import { AuthIcon, type IconName } from '../auth/AuthIcon';

export const weekdays = {
  en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
  th: ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'],
};

// One dot per kind of plan on a day: your own events, and restaurant bookings.
const dotColors = {
  light: { event: '#8A590E', dining: '#2C6D49' },
  dark: { event: '#FFD07A', dining: '#86D8A6' },
};

function MonthPicker({ selected, onSelect, onClose }: {
  selected: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useTranslation();
  const { colors } = useTheme();
  const { preferences } = usePreferences();
  const styles = useStyles();
  const [selectedYear, selectedMonth] = selected.split('-').map(Number);
  const [year, setYear] = useState(String(selectedYear));
  const [month, setMonth] = useState(selectedMonth);
  const validYear = /^\d{1,4}$/.test(year) && Number(year) >= 1;

  function jump() {
    const offset = (Number(year) - selectedYear) * 12 + month - selectedMonth;
    onSelect(shiftMonth(selected, offset));
    onClose();
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.pickerContent}>
          <View accessibilityViewIsModal style={styles.picker}>
            <Text accessibilityRole="header" style={styles.month}>{t('Choose month and year')}</Text>
            <Text style={styles.pickerLabel}>{t('Year')}</Text>
            <TextInput accessibilityLabel={t('Year')} value={year} onChangeText={setYear}
              keyboardType="number-pad" keyboardAppearance={preferences.appearance}
              maxLength={4} selectTextOnFocus style={styles.yearInput} />
            <View style={styles.monthOptions}>
              {Array.from({ length: 12 }, (_, index) => {
                const option = index + 1;
                const key = `2000-${String(option).padStart(2, '0')}-01`;
                const active = month === option;
                return (
                  <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: active }}
                    accessibilityLabel={formatDate(key, { month: 'long' }, locale)}
                    onPress={() => setMonth(option)} style={[styles.monthOption, active && styles.selectedDay]}>
                    <Text style={[styles.dayNumber, active && styles.selectedText]}>{formatDate(key, { month: 'short' }, locale)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <AuthButton label={t('Go to month')} disabled={!validYear} onPress={jump} />
            <AuthButton label={t('Cancel')} variant="outline" onPress={onClose} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MonthButton({ icon, label, target, selected, onSelect }: {
  icon: IconName;
  label: string;
  target: string;
  selected: string;
  onSelect: (date: string) => void;
}) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={target === selected}
      onPress={() => onSelect(target)} style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}>
      <AuthIcon name={icon} size={19} />
    </Pressable>
  );
}

export function MonthCalendar({ selected, today, eventsByDate, onSelect }: {
  selected: string;
  today: string;
  eventsByDate: ReadonlyMap<string, readonly ScheduleEvent[]>;
  onSelect: (date: string) => void;
}) {
  const { t, language, locale } = useTranslation();
  const styles = useStyles();
  const { typography } = useTheme();
  const { preferences } = usePreferences();
  const [pickerOpen, setPickerOpen] = useState(false);
  const palette = dotColors[preferences.appearance];
  const days = calendarDays(selected);
  const month = selected.slice(0, 7);

  return (
    <View style={styles.calendar}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" accessibilityHint={t('Choose month and year')}
          onPress={() => setPickerOpen(true)} style={styles.monthHeading}>
          <Text style={styles.month}>{formatDate(selected, { month: 'long', year: 'numeric' }, locale)}</Text>
        </Pressable>
        <MonthButton icon="chevronLeft" label={t("Previous month")} target={shiftMonth(selected, -1)} selected={selected} onSelect={onSelect} />
        <MonthButton icon="chevronRight" label={t("Next month")} target={shiftMonth(selected, 1)} selected={selected} onSelect={onSelect} />
      </View>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.row}>
        {weekdays[language].map((day, index) => <Text key={index} style={styles.weekday}>{day}</Text>)}
      </View>
      {Array.from({ length: days.length / 7 }, (_, week) => (
        <View key={week} style={styles.row}>
          {days.slice(week * 7, week * 7 + 7).map(day => {
            if (!isValidDate(day)) return <View key={day} style={styles.cell} />;

            const active = day === selected;
            const dayEvents = eventsByDate.get(day) ?? [];
            const kinds = [
              dayEvents.some(event => event.category !== 'DINING') && 'event' as const,
              dayEvents.some(event => event.category === 'DINING') && 'dining' as const,
            ].filter(kind => kind !== false);
            const label = formatDate(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, locale);
            return (
              <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }}
                accessibilityLabel={[label, day === today && t('Today'), dayEvents.length > 0 && t('Has events')].filter(Boolean).join(', ')}
                onPress={() => onSelect(day)}
                style={({ pressed }) => [styles.cell, pressed && styles.pressed]}>
                <View style={[styles.day, day === today && styles.dayToday, active && styles.selectedDay]}>
                  <Text style={[styles.dayNumber, !day.startsWith(month) && styles.adjacent, active && styles.selectedText]}>
                    {Number(day.slice(-2))}
                  </Text>
                </View>
                <View style={styles.dots}>
                  {kinds.map(kind => <View key={kind} style={[styles.dot, { backgroundColor: palette[kind] }]} />)}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.calendarFooter}>
        <View style={styles.legends}>
          <View style={styles.legend}><View style={[styles.dot, { backgroundColor: palette.event }]} /><Text style={typography.small}>{t("Events")}</Text></View>
          <View style={styles.legend}><View style={[styles.dot, { backgroundColor: palette.dining }]} /><Text style={typography.small}>{t("Dining")}</Text></View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => onSelect(dateKey(new Date()))} style={styles.today}>
          <Text style={styles.todayText}>{t("Today")}</Text>
        </Pressable>
      </View>
      {pickerOpen && <MonthPicker selected={selected} onSelect={onSelect} onClose={() => setPickerOpen(false)} />}
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  calendar: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 24, padding: 12, gap: 2 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 6 },
  monthHeading: { flex: 1, minHeight: 44, justifyContent: 'center' },
  month: { ...typography.title, fontSize: 22, lineHeight: 28 },
  arrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.cream },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 7, color: colors.muted, fontSize: 12, fontWeight: '600' },
  cell: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', gap: 2 },
  day: { minWidth: 32, minHeight: 32, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: 'transparent' },
  dayToday: { borderColor: colors.focus },
  selectedDay: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayNumber: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  adjacent: { color: colors.muted, fontWeight: '400' },
  selectedText: { color: colors.onDark },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  dots: { flexDirection: 'row', gap: 2, height: 5 },
  calendarFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 6 },
  legends: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  today: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  todayText: { ...typography.small, ...typography.strong },
  pressed: { opacity: 0.65 },
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  pickerContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  picker: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 12, padding: 20, borderRadius: 24, backgroundColor: colors.surface },
  pickerLabel: { ...typography.small, ...typography.strong },
  yearInput: { minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 16 },
  monthOptions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 },
  monthOption: { width: '31%', minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.cream },
}));
