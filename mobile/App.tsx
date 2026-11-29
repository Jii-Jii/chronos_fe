import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from './src/navigation/AuthNavigator';
import { AppPreferences } from './src/providers/AppPreferences';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppPreferences>
        <AuthNavigator />
      </AppPreferences>
    </SafeAreaProvider>
  );
}
