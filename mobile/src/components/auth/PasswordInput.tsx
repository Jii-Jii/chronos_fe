import { useTranslation } from '../../providers/AppPreferences';
import { useState, type ComponentProps } from 'react';
import { Pressable } from 'react-native';
import { AuthInput } from './AuthInput';
import { AuthIcon } from './AuthIcon';

export function PasswordInput({ label, ...props }: Omit<ComponentProps<typeof AuthInput>, 'icon' | 'label' | 'accessory'> & { label?: string }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <AuthInput {...props} label={label ?? t("Password")} icon="lock" autoCapitalize="none" autoCorrect={false}
      secureTextEntry={!visible}
      accessory={
        <Pressable accessibilityRole="button" accessibilityLabel={t(visible ? 'Hide password' : 'Show password')}
          hitSlop={10} onPress={() => setVisible(value => !value)}>
          <AuthIcon name="eye" />
        </Pressable>
      }
    />
  );
}
