import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AppScreen } from '../../components/main/AppScreen';
import { isValidDate, isValidTime } from '../../services/scheduleDates';
import type { EventDraft, ScheduleEvent } from '../../types/schedule';

function Field({ label, error, ...input }: TextInputProps & { label: string; error?: string }) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} placeholderTextColor={colors.placeholder} keyboardAppearance={preferences.appearance}
        style={[styles.input, input.multiline && styles.multiline, error && styles.invalid]} />
      {error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    </View>
  );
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
  const [draft, setDraft] = useState<EventDraft>(() => event ?? {
    title: '', date, startTime: '09:00', endTime: '10:00',
  });
  const [submitted, setSubmitted] = useState(false);
  const title = draft.title.trim();
  const eventDate = draft.date.trim();
  const start = draft.startTime.trim();
  const end = draft.endTime.trim();
  const titleError = title ? undefined : 'Enter a title.';
  const dateError = isValidDate(eventDate) ? undefined : 'Enter a valid date as YYYY-MM-DD.';
  const startError = isValidTime(start) ? undefined : 'Use 24-hour time, e.g. 09:00.';
  const endError = !isValidTime(end) ? 'Use 24-hour time, e.g. 17:30.'
    : !startError && end <= start ? 'End time must be after start time.' : undefined;

  function update(field: keyof EventDraft, value: string) {
    setDraft(previous => ({ ...previous, [field]: value }));
  }

  function submit() {
    setSubmitted(true);
    if (titleError || dateError || startError || endError) return;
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
        <Field label={t("Title")} value={draft.title} onChangeText={text => update('title', text)} editable={!saving}
          error={submitted ? titleError : undefined} placeholder={t("e.g. Design sync")} autoCapitalize="sentences" />
        <Field label={t("Date (YYYY-MM-DD)")} value={draft.date} onChangeText={text => update('date', text)} editable={!saving}
          error={submitted ? dateError : undefined} placeholder="YYYY-MM-DD" autoCapitalize="none" autoCorrect={false} />
        <View style={styles.times}>
          <View style={styles.time}>
            <Field label={t("Start time (24h)")} value={draft.startTime} onChangeText={text => update('startTime', text)} editable={!saving}
              error={submitted ? startError : undefined} placeholder="09:00" autoCorrect={false} />
          </View>
          <View style={styles.time}>
            <Field label={t("End time (24h)")} value={draft.endTime} onChangeText={text => update('endTime', text)} editable={!saving}
              error={submitted ? endError : undefined} placeholder="10:00" autoCorrect={false} />
          </View>
        </View>
        <Field label={t("Location (optional)")} value={draft.location ?? ''} onChangeText={text => update('location', text)}
          editable={!saving} placeholder={t("Add a location")} />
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
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 16 },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  invalid: { borderColor: colors.error },
  error: { ...typography.small, color: colors.error },
  times: { flexDirection: 'row', gap: 12 },
  time: { flex: 1 },
}));
