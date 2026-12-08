import { StyleSheet, Text, View } from 'react-native';
import { themedStyles, useTranslation } from '../../providers/AppPreferences';
import { passwordRules } from '../../services/passwordRules';

/** The rules for a new password, ticked off as it is typed. */
export function PasswordRules({ password }: { password: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {passwordRules.map(rule => {
        const met = rule.met(password);
        return (
          <View key={rule.label} accessible accessibilityLabel={`${t(rule.label)}: ${t(met ? 'Done' : 'Not yet')}`} style={styles.rule}>
            <Text style={[styles.text, styles.mark, met && styles.met]}>{met ? '✓' : '○'}</Text>
            <Text style={[styles.text, met && styles.met]}>{t(rule.label)}</Text>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  list: { gap: 2 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { ...typography.small },
  mark: { width: 14, textAlign: 'center', fontWeight: '700' },
  met: { color: colors.success },
}));
