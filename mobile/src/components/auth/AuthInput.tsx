import { themedStyles, usePreferences, useTheme } from '../../providers/AppPreferences';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { AuthIcon, type IconName } from './AuthIcon';

type Props = TextInputProps & {
  label: string;
  icon: IconName;
  accessory?: ReactNode;
  hidePlaceholderOnFocus?: boolean;
};

export function AuthInput({ label, icon, accessory, hidePlaceholderOnFocus = false, placeholder, onChangeText, ...props }: Props) {
  const styles = useStyles();
  const { colors, typography } = useTheme();
  const { preferences } = usePreferences();
  const [focused, setFocused] = useState(false);
  const [placeholderHidden, setPlaceholderHidden] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={typography.small}>{label}</Text>
      <View style={[styles.box, focused && styles.focused]}>
        <AuthIcon name={icon} />
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          selectionColor={colors.focus}
          keyboardAppearance={preferences.appearance}
          {...props}
          placeholder={placeholderHidden ? '' : placeholder}
          onFocus={event => {
            setFocused(true);
            setPlaceholderHidden(hidePlaceholderOnFocus);
            props.onFocus?.(event);
          }}
          onBlur={event => {
            setFocused(false);
            setPlaceholderHidden(false);
            props.onBlur?.(event);
          }}
          onChangeText={hidePlaceholderOnFocus ? text => {
            setPlaceholderHidden(false);
            onChangeText?.(text);
          } : onChangeText}
          style={[styles.input, props.style]}
        />
        {accessory}
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => StyleSheet.create({
  field: { gap: 8 },
  box: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  focused: { borderColor: colors.focus, borderWidth: 2, paddingHorizontal: 15 },
  // The box already shows focus with its border, so hide the browser's own outline around the input.
  // ('none' is a browser-only value that React Native's types don't list.)
  input: { flex: 1, minHeight: 54, paddingVertical: 8, color: colors.ink, fontSize: 16, outlineWidth: 0, ...({ outlineStyle: 'none' } as object) },
}));
