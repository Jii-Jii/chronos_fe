import { Platform, StyleSheet } from 'react-native';
import type { colors } from './colors';

export const createTypography = (palette: typeof colors) => StyleSheet.create({
  title: {
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif' }),
    fontSize: 34,
    fontWeight: '700',
    lineHeight: 40,
    color: palette.ink,
  },
  body: { fontSize: 15, lineHeight: 22, color: palette.muted },
  small: { fontSize: 14, lineHeight: 20, color: palette.muted },
  strong: { color: palette.ink, fontWeight: '600' },
});
