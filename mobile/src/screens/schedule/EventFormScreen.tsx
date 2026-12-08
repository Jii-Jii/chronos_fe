import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AppScreen } from '../../components/main/AppScreen';
import { localDate } from '../../services/events';
import { dateKey, formatTime, isValidDate, isValidEndTime, isValidTime, offsetDays } from '../../services/scheduleDates';
import type { EventDraft, ScheduleEvent } from '../../types/schedule';

function Field({ label, error, locked = false, ...input }: TextInputProps & { label: string; error?: string; locked?: boolean }) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const styles = useStyles();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...input} editable={!locked && input.editable !== false} accessibilityLabel={label}
        accessibilityState={{ disabled: locked }} placeholderTextColor={colors.placeholder} keyboardAppearance={preferences.appearance}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[styles.input, input.multiline && styles.multiline, focused && styles.focused, error && styles.invalid, locked && styles.locked]} />
      {error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    </View>
  );
}

// A new event can't start in the past, so on today (or a day that is over) suggest the next full hour.
function newDraft(date: string): EventDraft {
  const now = new Date();
  const today = dateKey(now);
  const hour = now.getHours() + 1;
  const time = (value: number) => `${String(value).padStart(2, '0')}:00`;
  if (date > today) return { title: '', date, startTime: '09:00', endTime: '10:00' };
  if (hour >= 23) return { title: '', date: offsetDays(today, 1), startTime: '09:00', endTime: '10:00' };
  return { title: '', date: today, startTime: time(hour), endTime: time(hour + 1) };
}

export function EventFormScreen({ date, event, saving, saveError, onSave, onBack }: {
  date: string;
  event?: ScheduleEvent;
  saving: boolean;
  saveError: string;
  onSave: (draft: EventDraft) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [draft, setDraft] = useState<EventDraft>(() => event ?? newDraft(date));
  const [submitted, setSubmitted] = useState(false);
  // The backend rejects changes to the time, location and category of an event that belongs to a booking.
  const locked = !!event?.bookingId;
  const title = draft.title.trim();
  const eventDate = draft.date.trim();
  const start = draft.startTime.trim();
  const end = draft.endTime.trim();
  const titleError = title ? undefined : 'Enter a title.';
  // Locked fields keep the booking's own values (a late table can end after midnight), so skip checking them.
  const dateError = locked || isValidDate(eventDate) ? undefined : 'Enter a valid date as YYYY-MM-DD.';
  // A fully typed time that doesn't work is reported at once instead of on saving.
  const noSuchStart = !locked && start.length === 5 && !isValidTime(start);
  const noSuchEnd = !locked && end.length === 5 && !isValidEndTime(end);
  const startError = locked || isValidTime(start) ? undefined
    : noSuchStart ? 'No such time. Use 00:00–23:59.' : 'Use 24-hour time, e.g. 09:00.';
  const endTooEarly = !locked && !startError && isValidEndTime(end) && end <= start;
  const endError = locked ? undefined
    : noSuchEnd ? 'No such time. Use 00:00–24:00.'
    : !isValidEndTime(end) ? 'Use 24-hour time, e.g. 17:30.'
    : endTooEarly ? 'End time must be after start time.' : undefined;

  // An event can't be created in, or moved to, the past. An existing event keeps its time, even once it has passed.
  const moved = !event || eventDate !== event.date || start !== event.startTime;
  const inPast = !locked && moved && !dateError && !startError && localDate(eventDate, start).getTime() < Date.now();
  const pastDateError = inPast && eventDate < dateKey(new Date()) ? 'This date has passed. Choose today or a later date.' : undefined;
  const pastTimeError = inPast && !pastDateError ? 'This time has passed. Choose a later start time.' : undefined;

  function update(field: keyof EventDraft, value: string) {
    setDraft(previous => ({ ...previous, [field]: value }));
  }

  function submit() {
    setSubmitted(true);
    if (titleError || dateError || startError || endError || inPast) return;
    onSave({
      title, date: eventDate, startTime: start, endTime: end,
      location: draft.location?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
    });
  }

  return (
    <AppScreen title={t(event ? 'Edit event' : 'Add event')}
      left={{ label: 'Go back', icon: 'back', onPress: onBack, disabled: saving }}>
      <View style={styles.form}>
        {locked && <Text style={styles.note}>{t("Booked events can’t be moved. Cancel the booking and book again to change the date, time or location.")}</Text>}
        <Field label={t("Title")} value={draft.title} onChangeText={text => update('title', text)} editable={!saving}
          error={submitted ? titleError : undefined} placeholder={t("e.g. Design sync")} autoCapitalize="sentences" />
        <Field label={t("Date (YYYY-MM-DD)")} value={draft.date} onChangeText={text => update('date', text)} editable={!saving} locked={locked}
          error={submitted ? dateError ?? pastDateError : undefined} placeholder="YYYY-MM-DD" autoCapitalize="none" autoCorrect={false} />
        <View style={styles.times}>
          <View style={styles.time}>
            <Field label={t("Start time (24h)")} value={draft.startTime} onChangeText={text => update('startTime', formatTime(text))} editable={!saving} locked={locked}
              error={submitted || noSuchStart ? startError ?? pastTimeError : undefined} placeholder="09:00" inputMode="numeric" selectTextOnFocus />
          </View>
          <View style={styles.time}>
            <Field label={t("End time (24h)")} value={draft.endTime} onChangeText={text => update('endTime', formatTime(text))} editable={!saving} locked={locked}
              error={submitted || noSuchEnd || endTooEarly ? endError : undefined} placeholder="10:00" inputMode="numeric" selectTextOnFocus />
          </View>
        </View>
        <Field label={t("Location (optional)")} value={draft.location ?? ''} onChangeText={text => update('location', text)}
          editable={!saving} locked={locked} placeholder={t("Add a location")} />
        <Field label={t("Notes (optional)")} value={draft.notes ?? ''} onChangeText={text => update('notes', text)}
          editable={!saving} placeholder={t("Add notes")} multiline />
      </View>
      {!!saveError && <Text accessibilityRole="alert" style={styles.error}>{t(saveError)}</Text>}
      <AuthButton label={t(saving ? 'Saving…' : 'Save event')} onPress={submit} disabled={saving} />
    </AppScreen>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  form: { gap: 16, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  field: { gap: 6 },
  label: { ...typography.small, ...typography.strong },
  // The field shows focus with its own border, so the browser's outline is hidden ('none' is a browser-only value).
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 16, outlineWidth: 0, ...({ outlineStyle: 'none' } as object) },
  focused: { borderColor: colors.focus },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  invalid: { borderColor: colors.error },
  locked: { opacity: 0.5 },
  note: { ...typography.small },
  error: { ...typography.small, color: colors.error },
  times: { flexDirection: 'row', gap: 12 },
  time: { flex: 1 },
}));
