import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { createContext, useContext, useRef, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthIcon, type IconName } from '../auth/AuthIcon';
import { ProfileAvatar } from './ProfileAvatar';

export const HeaderProfileContext = createContext<{
  name: string;
  image?: { uri: string; headers?: Record<string, string> };
  onPress?: () => void;
} | null>(null);

export type HeaderAction = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accent?: boolean;
  selected?: boolean;
} & ({ icon: IconName; symbol?: never } | { icon?: never; symbol: string });

export function HeaderButton({ action, accent = false }: { action?: HeaderAction; accent?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const useAccent = accent || action?.accent;
  if (!action) return <View style={styles.headerButton} />;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(action.label)} disabled={action.disabled}
      accessibilityState={{ disabled: action.disabled, selected: action.selected }}
      onPress={action.onPress} style={({ pressed }) => [
        styles.headerButton, styles.buttonSurface, (accent || action.accent) && styles.accent, (pressed || action.disabled) && styles.pressed,
      ]}>
      {action.icon
        ? <AuthIcon name={action.icon} size={20} tint={useAccent ? colors.onPeach : colors.ink} />
        : <Text style={[styles.symbol, useAccent && styles.accentSymbol]}>{action.symbol}</Text>}
    </Pressable>
  );
}

export function AppScreen({ title, left, right, showProfile = false, fill = false, startAtEnd = false, avoidKeyboard = false, scrolls = true, footer, children }: {
  title: string;
  left?: HeaderAction;
  right?: HeaderAction;
  showProfile?: boolean;
  /** Stretch the content to the full height, so children can use flex spacers. */
  fill?: boolean;
  /** Start at the bottom and stay there while the reader is near the end. */
  startAtEnd?: boolean;
  /** Avoid keyboard overlap inside the navigator's top safe area. */
  avoidKeyboard?: boolean;
  /** False for a screen that fits the height and handles up/down swipes itself. The keyboard then covers its
   * lower part instead of squeezing it, so any text field must sit near the top. */
  scrolls?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const atEnd = useRef(true);
  const { top } = useSafeAreaInsets();
  const styles = useStyles();
  const { t } = useTranslation();
  const headerProfile = useContext(HeaderProfileContext);
  const profile = showProfile ? headerProfile : null;

  function followEnd() {
    if (atEnd.current) scroll.current?.scrollToEnd({ animated: false });
  }

  return (
    // A ScrollView closes the keyboard on a tap outside a text field by itself; a screen without one does it here.
    // It claims a touch only while the keyboard is up, so it never gets in the way of a child's swipe otherwise.
    <KeyboardAvoidingView style={styles.fill}
      behavior={scrolls && (Platform.OS === 'ios' || (avoidKeyboard && Platform.OS === 'android')) ? 'padding' : undefined}
      keyboardVerticalOffset={avoidKeyboard ? top : 0}
      onStartShouldSetResponder={() => !scrolls && Keyboard.isVisible()} onResponderRelease={() => Keyboard.dismiss()}>
      <View style={styles.header}>
        <HeaderButton action={left} />
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {(right || !profile) && <HeaderButton action={right} accent />}
        {profile && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Edit Profile')}
            accessibilityState={{ disabled: !profile.onPress }} disabled={!profile.onPress}
            onPress={profile.onPress} style={({ pressed }) => pressed && styles.pressed}>
            <ProfileAvatar name={profile.name} image={profile.image} size={44} />
          </Pressable>
        )}
      </View>
      {scrolls ? (
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={styles.fill} contentContainerStyle={[styles.content, fill && styles.grow]}
          onLayout={startAtEnd ? followEnd : undefined}
          onContentSizeChange={startAtEnd ? followEnd : undefined}
          scrollEventThrottle={startAtEnd ? 16 : undefined}
          onScroll={startAtEnd ? ({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            atEnd.current = contentSize.height - contentOffset.y - layoutMeasurement.height <= 24;
          } : undefined}>
          {children}
        </ScrollView>
      ) : <View style={[styles.fill, styles.content, styles.fixed]}>{children}</View>}
      {footer && <View style={styles.footer}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 12 },
  title: { ...typography.title, flex: 1, fontSize: 23, lineHeight: 29, textAlign: 'center' },
  headerButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonSurface: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  accent: { backgroundColor: colors.peach, borderColor: colors.peach },
  pressed: { opacity: 0.65 },
  symbol: { color: colors.ink, fontSize: 24 },
  accentSymbol: { color: colors.onPeach },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 4, paddingBottom: 24, gap: 18 },
  fixed: { gap: 10, paddingBottom: 8, overflow: 'hidden' },
  footer: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 12, gap: 8 },
}));
