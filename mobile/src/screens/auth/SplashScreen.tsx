import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { AuthLayout } from '../../components/auth/AuthLayout';

export function SplashScreen({ onReady }: { onReady: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  // 0: just the logo. 1: still loading after a moment. 2: taking long, so say why (the free server sleeps when idle).
  const [wait, setWait] = useState(0);
  useEffect(() => {
    const timer = setTimeout(onReady, 1100);
    return () => clearTimeout(timer);
  }, [onReady]);
  useEffect(() => {
    const first = setTimeout(() => setWait(1), 1600);
    const second = setTimeout(() => setWait(2), 6000);
    return () => {
      clearTimeout(first);
      clearTimeout(second);
    };
  }, []);

  return (
    <AuthLayout dark splash footer={
      <View style={styles.footer}>
        <Text style={styles.tagline}>{t("Plan your time. Book your world.")}</Text>
        <Text style={styles.version}>v1.0</Text>
      </View>
    }>
      <View style={styles.center}>
        <Image source={require('../../../assets/images/chronos-lockup.png')} resizeMode="contain"
          accessibilityLabel="Chronos" style={styles.logo} />
        {/* Always takes its space, so the logo doesn't move when the loader appears. */}
        <View style={styles.loader}>
          {wait > 0 && (
            <>
              <ActivityIndicator color={colors.peach} />
              <Text accessibilityLiveRegion="polite" style={styles.status}>
                {wait > 1 ? t('Waking up the server. This can take up to a minute.') : t('Getting things ready…')}
              </Text>
            </>
          )}
        </View>
      </View>
    </AuthLayout>
  );
}

const useStyles = themedStyles((colors) => StyleSheet.create({
  center: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  logo: { alignSelf: 'center', width: 330, maxWidth: '100%', aspectRatio: 330 / 282 },
  loader: { minHeight: 76, alignItems: 'center', justifyContent: 'flex-start', gap: 12, paddingTop: 8, paddingHorizontal: 24 },
  status: { color: colors.peach, fontSize: 15, textAlign: 'center' },
  footer: { alignItems: 'center', paddingBottom: 24, gap: 6 },
  tagline: { color: colors.peach, fontSize: 15 },
  version: { color: colors.peach, opacity: 0.7, fontSize: 12 },
}));
