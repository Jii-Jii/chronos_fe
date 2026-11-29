import { themedStyles, useTheme, useTranslation } from '../../providers/AppPreferences';
import { StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { AuthIcon, BrandIcon } from '../../components/auth/AuthIcon';
import { AuthLayout, Heading, authStyles } from '../../components/auth/AuthLayout';
import type { AuthNavigation } from '../../types/auth';

const features = [
  { icon: 'calendar', label: 'Plan' },
  { icon: 'restaurant', label: 'Book' },
  { icon: 'sparkles', label: 'Ask AI' },
] as const;

export function WelcomeScreen({ navigation }: { navigation: AuthNavigation }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <AuthLayout dark footer={
      <View style={authStyles.actions}>
        <AuthButton variant="peach" label={t("Get started")} onPress={() => navigation.push({ name: 'CreateAccount' })} />
        <AuthButton variant="outlineDark" label={t("I already have an account")} onPress={() => navigation.push({ name: 'SignIn' })} />
      </View>
    }>
      <View style={authStyles.hero}>
        <BrandIcon size={130} source={require('../../../assets/images/chronos-welcome.png')} />
        <Heading title="Chronos" center dark>{t("Your schedule, flights, stays and tables — planned around your time.")}</Heading>
        <View style={styles.features}>
          {features.map(({ icon, label }) => (
            <View key={label} style={styles.feature}>
              <AuthIcon name={icon} size={16} tint={colors.onDark} />
              <Text style={styles.label}>{t(label)}</Text>
            </View>
          ))}
        </View>
      </View>
    </AuthLayout>
  );
}

const useStyles = themedStyles((colors) => StyleSheet.create({
  features: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#FFFFFF25', backgroundColor: '#FFFFFF12' },
  label: { color: colors.onDark, fontSize: 13 },
}));
