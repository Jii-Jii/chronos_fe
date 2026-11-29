import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import appConfig from '../../../app.json';
import { demoProfile } from '../../services/authService';
import { photoUri } from '../../services/profilePhotos';
import type { AuthProfile } from '../../types/auth';
import { AuthIcon, type IconName } from '../auth/AuthIcon';
import { ProfileAvatar } from './ProfileAvatar';

type MenuItem = {
  label: string;
  icon: IconName;
  selected?: boolean;
  onPress: () => void;
};

export function AccountSidebar({ profile, items, settings, onClose, onSignOut, onEditProfile }: {
  profile: AuthProfile | null;
  items: MenuItem[];
  settings: MenuItem;
  onClose: () => void;
  onSignOut: () => void;
  onEditProfile: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const name = profile?.name.trim() || demoProfile.name;
  const email = profile?.email.trim() || demoProfile.email;
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(width * 0.86, 393);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <SafeAreaProvider style={styles.overlay}>
        <StatusBar style="light" />
        <Animated.View pointerEvents="none" style={[styles.backdrop, { opacity: progress }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={t("Dismiss account menu")}
          style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.panel, {
          width: panelWidth,
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] }) }],
        }]}>
          <SafeAreaView style={styles.safe} accessibilityViewIsModal onAccessibilityEscape={onClose}>
            <ScrollView contentContainerStyle={styles.content}>
              <View style={styles.profile}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('Edit profile for {name}', { name })}, ${email}`}
                  onPress={onEditProfile} style={({ pressed }) => [styles.profileLink, pressed && styles.pressed]}>
                  <ProfileAvatar name={name} uri={profile?.photo ? photoUri(profile.photo) : undefined} />
                  <View style={styles.identity}>
                    <Text style={styles.name}>{name}</Text>
                    <Text style={styles.email}>{email}</Text>
                  </View>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t("Close account menu")} onPress={onClose}
                  style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
                  <AuthIcon name="back" size={20} tint={colors.peach} />
                </Pressable>
              </View>
              <View style={styles.rows}>
                {items.map(item => <MenuRow key={item.label} {...item} />)}
              </View>
              <View style={styles.divider} />
              <View style={styles.rows}>
                <MenuRow {...settings} />
                <MenuRow label={t("Log out")} icon="logOut" onPress={onSignOut} />
              </View>
              <Text style={styles.version}>Chronos · v{appConfig.expo.version}</Text>
            </ScrollView>
          </SafeAreaView>
        </Animated.View>
      </SafeAreaProvider>
    </Modal>
  );
}

function MenuRow({ label, icon, selected, onPress }: MenuItem) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <Pressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress} style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}>
      <AuthIcon name={icon} size={22} tint={selected ? colors.onPeach : colors.peach} />
      <Text style={[styles.label, selected && styles.selectedLabel]}>{t(label)}</Text>
      {selected && <View style={styles.dot} />}
    </Pressable>
  );
}

const useStyles = themedStyles((colors, typography) => StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(27, 13, 8, 0.52)' },
  panel: {
    position: 'absolute', top: 0, bottom: 0, left: 0,
    backgroundColor: colors.darkBottom,
    experimental_backgroundImage: `linear-gradient(160deg, ${colors.darkTop}, ${colors.darkBottom})`,
  },
  safe: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16 },
  profile: { marginBottom: 26 },
  profileLink: { gap: 18 },
  close: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  identity: { gap: 4 },
  name: { ...typography.title, fontSize: 24, lineHeight: 30, color: colors.onDark },
  email: { ...typography.body, color: colors.peach },
  rows: { gap: 6 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18 },
  selected: { backgroundColor: colors.peach },
  label: { flex: 1, fontSize: 16, color: colors.peach },
  selectedLabel: { color: colors.onPeach, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.onPeach, marginRight: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.peach, marginVertical: 20 },
  version: { marginTop: 'auto', paddingTop: 28, paddingHorizontal: 16, fontSize: 12, color: colors.onDark },
  pressed: { opacity: 0.72 },
}));
