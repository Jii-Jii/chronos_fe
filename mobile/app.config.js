module.exports = ({ config }) => {
  const androidPackage = process.env.CHRONOS_ANDROID_PACKAGE?.trim();
  const iosBundleIdentifier = process.env.CHRONOS_IOS_BUNDLE_IDENTIFIER?.trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const iosClientSuffix = '.apps.googleusercontent.com';
  const plugins = [...(config.plugins ?? [])];

  // Android uses native autolinking and the package/signing certificate registered in Google Cloud.
  if (iosClientId?.endsWith(iosClientSuffix)) {
    plugins.push([
      '@react-native-google-signin/google-signin',
      { iosUrlScheme: `com.googleusercontent.apps.${iosClientId.slice(0, -iosClientSuffix.length)}` },
    ]);
  }

  return {
    ...config,
    plugins,
    android: { ...config.android, ...(androidPackage && { package: androidPackage }) },
    ios: { ...config.ios, ...(iosBundleIdentifier && { bundleIdentifier: iosBundleIdentifier }) },
  };
};
