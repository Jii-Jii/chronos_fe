import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { themedStyles } from '../../providers/AppPreferences';

export function ProfileAvatar({ name, image, size = 84 }: {
  name: string;
  /** `headers` carries the session token for pictures served by the API. */
  image?: { uri: string; headers?: Record<string, string> };
  size?: number;
}) {
  const styles = useStyles();
  const [failedUri, setFailedUri] = useState<string>();
  const uri = image?.uri;
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]).join('').toLocaleUpperCase();

  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, borderWidth: size < 50 ? 2 : 3 }]}>
      {uri && uri !== failedUri
        ? <Image source={image} onError={() => setFailedUri(uri)} style={styles.photo} />
        : <Text style={[styles.initials, size < 50 && styles.smallInitials]}>{initials || 'C'}</Text>}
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
  photo: { width: '100%', height: '100%' },
}));
