import { Alert, Platform } from 'react-native';

/** Asks before a destructive action. `Alert.alert` does nothing in a browser, so the web build uses the browser's own dialog. */
export function confirmAction({ title, message, confirmLabel, cancelLabel, onConfirm }: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ], { cancelable: true });
}
