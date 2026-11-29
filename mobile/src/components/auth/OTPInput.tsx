import { themedStyles, usePreferences, useTranslation } from '../../providers/AppPreferences';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

const cells = [0, 1, 2, 3, 4, 5];

export function OTPInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.row}>
      {cells.map(index => (
        <View key={index} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.cell, focused && Math.min(value.length, 5) === index && styles.active]}>
          <Text style={styles.digit}>{value[index]}</Text>
        </View>
      ))}
      <TextInput accessibilityLabel={t("Six-digit verification code")} value={value}
        onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, 6))}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode"
        keyboardAppearance={preferences.appearance} cursorColor="transparent" selectionHandleColor="transparent"
        selectionColor="transparent" caretHidden style={styles.input} />
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1, height: 62, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  active: { borderColor: colors.focus, borderWidth: 2 },
  digit: { ...typography.title, fontSize: 30 },
  // Keep native hit testing and the edit menu available for paste.
  input: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent', backgroundColor: 'transparent', fontSize: 1 },
}));
