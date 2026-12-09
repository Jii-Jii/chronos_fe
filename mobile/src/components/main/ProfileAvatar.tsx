import { StyleSheet, Text, View } from 'react-native';
import { themedStyles } from '../../providers/AppPreferences';

export function ProfileAvatar({ name, size = 84 }: { name: string; size?: number }) {
  const styles = useStyles();
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]).join('').toLocaleUpperCase();

  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, borderWidth: size < 50 ? 2 : 3 }]}>
      <Text style={[styles.initials, size < 50 && styles.smallInitials]}>{initials || 'C'}</Text>
    </View>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  avatar: {
    borderColor: colors.onDark,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.peach,
    experimental_backgroundImage: `linear-gradient(135deg, ${colors.peach}, ${colors.focus})`,
  },
  initials: { ...typography.title, color: colors.onPeach, fontSize: 29, lineHeight: 36 },
  smallInitials: { fontSize: 15, lineHeight: 20 },
}));
