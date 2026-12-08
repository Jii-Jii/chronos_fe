import { isRunningInExpoGo } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform, TurboModuleRegistry } from 'react-native';

export function canUseBrowserGoogleSignIn() {
  return Platform.OS === 'android' && !canUseNativeGoogleSignIn();
}

export function canUseNativeGoogleSignIn() {
  return !isRunningInExpoGo()
    && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
    && (Platform.OS === 'android' || Platform.OS === 'ios')
    && TurboModuleRegistry.get('RNGoogleSignin') !== null;
}

export async function requestNativeGoogleIdToken(webClientId: string) {
  if (!canUseNativeGoogleSignIn()) {
    throw new Error('Google sign-in requires a Chronos development build.');
  }

  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (Platform.OS === 'ios' && !iosClientId?.endsWith('.apps.googleusercontent.com')) {
    throw new Error('Google sign-in on iOS requires EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID. Set it and rebuild the app.');
  }

  const sdk = await import('@react-native-google-signin/google-signin').catch(() => {
    throw new Error('Google sign-in requires a Chronos development build. Rebuild and install the app.');
  });
  const { GoogleSignin } = sdk;
  try {
    GoogleSignin.configure({ webClientId, iosClientId });
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    // Clear the SDK's cached account before an explicit sign-in so the user can pick again.
    if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
    const result = await GoogleSignin.signIn();
    if (result.type === 'cancelled') return null;
    if (result.data.idToken) return result.data.idToken;
  } catch (error) {
    if (sdk.isErrorWithCode(error) && error.code === sdk.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Google Play services are unavailable. Install or update them and try again.');
    }
    throw new Error('Google sign-in failed. Check the Google configuration and try again.');
  }
  throw new Error('Google did not return an ID token. Check the Web OAuth client ID and try again.');
}
