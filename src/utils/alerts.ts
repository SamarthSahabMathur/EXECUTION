import { Alert, Platform } from 'react-native';

/**
 * Cross-platform confirmation dialog that works on both native and React Native Web.
 */
export function confirmAlert(
  title: string,
  message: string,
  onConfirm: () => void,
  confirmText = 'Confirm'
): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, onPress: onConfirm, style: 'destructive' },
  ]);
}

/**
 * Cross-platform informational alert that works on both native and React Native Web.
 */
export function showAlert(title: string, message: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }

  Alert.alert(title, message);
}
